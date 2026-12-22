import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { makeToken, MAX_NAME_LENGTH } from '../../core/ids';
import type { Lang } from '../../core/protocol';
import type { PlayerView } from '../../core/view';
import { openSocket } from '../link';
import { useAwake, useSession, type Session } from '../session';
import { recall, remember } from '../storage';
import { chooseLang, startLang, TextContext, TEXTS, usePageLang, useT } from '../text/lang';
import { Connecting } from '../ui/connecting';
import { useSecondsLeft } from '../ui/controls';
import { MeetPanel, Panel } from './panels';
import { Customers } from './parts';
import './phone.css';

/** Screens without the two customers at the bottom: they are in the middle there, or not known yet. */
const NO_FOOTER: readonly PlayerView['kind'][] = ['lobby', 'warmup', 'meet', 'who', 'auction', 'order', 'again', 'explain', 'final', 'debrief', 'reality'];
/** Moments at which the customers have been introduced to everybody who was there. */
const BEFORE_MEETING: readonly PlayerView['kind'][] = ['lobby', 'warmup', 'meet'];

function TimeBar({ view, serverNow }: { view: PlayerView; serverNow: () => number }) {
  const { hurry } = useT().phone;
  const left = useSecondsLeft(view.endsAt, serverNow);
  const most = useRef({ at: '', seconds: 1 });
  // The delivery has its own clock, and a ringing phone must not look like a quiz.
  if (left === null || view.kind === 'hold' || view.kind === 'call') return null;
  if (most.current.at !== view.at) most.current = { at: view.at, seconds: 1 };
  most.current.seconds = Math.max(most.current.seconds, left);
  return (
    <div class="time-bar" role="timer">
      <i style={{ width: `${(left / most.current.seconds) * 100}%` }} /><b class="num">{left}</b>
      <span class="hide" aria-live="polite">{left <= 10 && most.current.seconds > 15 ? hurry : ''}</span>
    </div>
  );
}

/** Panels that are one message are read out completely; of the others only the first line. */
const MESSAGES = '.incoming, .look-up, .verdict, .done-card, .talk-panel';
const wordsOf = (el: Element): string => [...el.childNodes].map((n) => (n instanceof Element ? ` ${n.textContent} ` : n.textContent)).join('').replace(/\s+/g, ' ').trim();
/** Running text, so that a voice pauses in the right places. */
const asText = (parts: readonly string[]): string => parts.reduce((all, x) => `${all}${/[.!?…]$/.test(all) || /^\p{Ll}/u.test(x) ? ' ' : '. '}${x}`);

/**
 * Says aloud what is new on this screen, for who cannot see that something changed. Whoever
 * plays with a keyboard goes on from there, because the button that was pressed is gone.
 */
function Spoken() {
  const box = useRef<HTMLParagraphElement>(null);
  const [said, say] = useState('');
  useEffect(() => {
    const phone = box.current!.parentElement!;
    let last: readonly string[] = [];
    let at: Element | null = null;
    let keyed = false;
    const read = () => {
      const first = phone.querySelector<HTMLElement>('main :is(h1, .question-text, .hold > span)');
      if (!first) return;
      const hold = first.closest<HTMLElement>('.hold');
      const message = first.closest(MESSAGES);
      const parts = message ? [...message.querySelectorAll('h1, h2, p')].map(wordsOf) : [hold ? first.firstChild?.textContent ?? '' : wordsOf(first)];
      // What a button does, or which one was right.
      parts.push(...[...phone.querySelectorAll('main .effect')].map(wordsOf));
      const fresh = parts.filter((x) => x && !last.includes(x));
      if (first === at && fresh.length === 0) return;
      last = parts;
      at = first;
      if (fresh.length > 0) say(asText(fresh));
      if (!keyed || document.activeElement !== document.body) return;
      if (!hold) first.tabIndex = -1;
      (hold ?? first).focus({ preventScroll: true });
    };
    const key = (e: KeyboardEvent) => (keyed = e.target instanceof Node && phone.contains(e.target));
    const pointer = () => (keyed = false);
    read();
    const watch = new MutationObserver(read);
    watch.observe(phone, { childList: true, characterData: true, subtree: true });
    window.addEventListener('keydown', key, true);
    window.addEventListener('pointerdown', pointer, true);
    return () => {
      watch.disconnect();
      window.removeEventListener('keydown', key, true);
      window.removeEventListener('pointerdown', pointer, true);
    };
  }, []);
  return <p ref={box} class="hide" aria-live="assertive">{said}</p>;
}

/** One phone in the game, wherever its messages go. */
export function PhoneScreen({ session, lang, onLang }: { session: Session<PlayerView>; lang: Lang; onLang: (lang: Lang) => void }) {
  const { view, send, serverNow, status } = session;
  const t = TEXTS[lang];
  const main = useRef<HTMLElement>(null);
  const met = useRef(false);
  const [late, setLate] = useState(false);

  // Whoever comes in later first sees which customers they take over.
  useEffect(() => {
    if (!view || met.current) return;
    met.current = true;
    if (!BEFORE_MEETING.includes(view.kind) && recall(`met:${view.code}`) === null) setLate(true);
  }, [view === null]);
  useEffect(() => {
    if (view?.kind === 'meet') remember(`met:${view.code}`, '1');
    main.current?.scrollTo(0, 0);
  }, [view?.at]);

  // A clock that ran out here has run out for everybody; the server may still be asleep.
  const left = useSecondsLeft(view?.endsAt ?? null, serverNow);
  useEffect(() => {
    if (left !== 0) return;
    const id = setTimeout(() => send({ t: 'due' }), 400);
    return () => clearTimeout(id);
  }, [left === 0, view?.at]);

  if (!view) return null;
  const seen = () => {
    remember(`met:${view.code}`, '1');
    setLate(false);
  };
  return (
    <TextContext.Provider value={t}>
      <div class={`phone is-${view.kind}`} lang={lang} data-at={view.at}>
        <header class="ph-head">
          <b>{view.name}</b>
          <span class="ph-turn">{t.phone.turn}</span>
          <button type="button" lang={lang === 'en' ? 'nl' : 'en'} onClick={() => onLang(lang === 'en' ? 'nl' : 'en')}>{t.phone.lang}</button>
        </header>
        <TimeBar view={view} serverNow={serverNow} />
        {/* Only what must keep its state between two stages is kept: the finger on the button. The
            last screen is long and has no buttons, so there the keyboard scrolls. */}
        <main ref={main} tabIndex={view.kind === 'reality' ? 0 : undefined} key={view.kind === 'warmup' || view.kind === 'lobby' ? view.kind : view.at}>
          {late ? <MeetPanel view={view} late onSeen={seen} /> : <Panel view={view} send={send} serverNow={serverNow} />}
        </main>
        <Spoken />
        {!late && !NO_FOOTER.includes(view.kind) && !view.hold && <Customers view={view} />}
        {status === 'lost' && <p class="ph-lost" role="alert">{t.lost}</p>}
      </div>
    </TextContext.Provider>
  );
}

// ---------------------------------------------------------------- the real thing

/** One tap to the other language, written in that language. */
function OtherLang({ lang, onLang }: { lang: Lang; onLang: (lang: Lang) => void }) {
  const other = lang === 'en' ? 'nl' : 'en';
  return <button type="button" class="link lang" lang={other} onClick={() => onLang(other)}>{TEXTS[lang].phone.lang}</button>;
}

function JoinForm({ lang, onLang, onJoin, lost }: { lang: Lang; onLang: (lang: Lang) => void; onJoin: (name: string) => void; lost: boolean }) {
  const t = useT();
  const J = t.phone.join;
  const [name, setName] = useState('');
  return (
    <form class="join-form" onSubmit={(e) => { e.preventDefault(); if (name.trim()) onJoin(name.trim()); }}>
      <OtherLang lang={lang} onLang={onLang} />
      <h1>{t.title}</h1>
      <p>{t.subtitle}</p>
      <label>{J.name}<input value={name} maxLength={MAX_NAME_LENGTH} autocomplete="given-name" autocapitalize="words" enterkeyhint="go" required onInput={(e) => setName(e.currentTarget.value)} /></label>
      <button type="submit" class="btn" disabled={!name.trim()}>{J.go}</button>
      {lost && <p role="alert">{t.lost}</p>}
      <small>{J.privacy}</small>
    </form>
  );
}

function Message({ children, home }: { children: ComponentChildren; home: string }) {
  return <div class="join-form"><h1>{children}</h1><a class="btn quiet" href="/">{home}</a></div>;
}

/** `/KVTM` on somebody's own phone. */
export function PhoneApp({ code }: { code: string }) {
  const tokenKey = `token:${code}`;
  const [token] = useState(() => {
    const saved = recall(tokenKey) ?? makeToken();
    remember(tokenKey, saved);
    return saved;
  });
  const [lang, setLang] = useState<Lang>(() => startLang());
  const named = useRef<string | null>(null);
  const socketUrl = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws/${code}`;
  const session = useSession<PlayerView>(
    (handlers) => openSocket(socketUrl, handlers),
    () => ({ t: 'join', token, ...(named.current ? { name: named.current } : {}) }),
  );
  useAwake();
  // The room has a language; a phone follows it until its owner chooses another one.
  useEffect(() => {
    const stop = new AbortController();
    fetch(`/api/rooms/${code}`, { signal: stop.signal })
      .then(async (r) => r.ok && setLang(startLang(((await r.json()) as { lang?: unknown }).lang)))
      .catch(() => undefined);
    return () => stop.abort();
  }, []);
  usePageLang(lang);
  const pickLang = (next: Lang) => {
    chooseLang(next);
    setLang(next);
  };
  const t = TEXTS[lang];
  const { refused, view, status } = session;
  let screen: ComponentChildren;
  if (refused === 'no-room') screen = <Message home={t.phone.join.other}>{t.phone.join.noRoom}</Message>;
  else if (refused === 'full') screen = <Message home={t.home}>{t.phone.join.full}</Message>;
  else if (refused === 'removed') screen = <Message home={t.home}>{t.phone.join.removed}</Message>;
  else if (view) screen = <PhoneScreen session={session} lang={lang} onLang={pickLang} />;
  else if (refused === 'name') {
    const join = (name: string) => {
      named.current = name;
      session.send({ t: 'join', token, name });
    };
    screen = <JoinForm lang={lang} onLang={pickLang} onJoin={join} lost={status === 'lost'} />;
  } else screen = <Connecting lost={status === 'lost'} phone><OtherLang lang={lang} onLang={pickLang} /></Connecting>;
  return <TextContext.Provider value={t}><div class="full-page">{screen}</div></TextContext.Provider>;
}
