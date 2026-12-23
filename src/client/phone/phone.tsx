import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { makeToken, MAX_NAME_LENGTH } from '../../core/ids';
import type { Lang } from '../../core/protocol';
import type { Season } from '../../core/scenario';
import type { Kind } from '../../core/script';
import type { PlayerView } from '../../core/view';
import { levelOf } from '../reads';
import { connectTo } from '../room';
import { useAwake, useSession, type Session } from '../session';
import { recall, remember } from '../storage';
import { chooseLang, startLang, TextContext, TEXTS, usePageLang, useT } from '../text/lang';
import { Connecting } from '../ui/connecting';
import { useSecondsLeft } from '../ui/controls';
import { Safe } from '../ui/safe';
import { isSecret, LevelCard, Sheet } from './card';
import { Head, TimeBar, useSkipped } from './frame';
import { MeetPanel, Panel } from './panels';
import { Customers } from './parts';
import { Spoken } from './spoken';
import './phone.css';

/** Screens with both customers at the bottom. On all others they are in the middle, not known yet, or not needed. */
const WITH_FOOTER: readonly Kind[] = ['award', 'call', 'question', 'gate', 'surprise', 'debate', 'match', 'result', 'story'];
/** Moments at which the customers have not been introduced to everybody yet. */
const BEFORE_MEETING: readonly Kind[] = ['lobby', 'warmup', 'meet'];
/** Steps that show what a customer costs, or that begin a season. */
const WITH_COSTS: readonly Kind[] = ['auction', 'gate', 'surprise', 'order'];

/** Goes before everything else on this screen. */
const isUrgent = (view: PlayerView): boolean => view.ringing !== null || (view.kind === 'hold' && view.tickets.length > 0);
/** Has this player something to do now, before a clock runs out? */
const isMyTurn = (view: PlayerView): boolean =>
  isUrgent(view) || view.kind === 'hold' || view.bid !== null || (view.kind === 'who' && view.stage === 'open') || (view.ask !== null && view.ask.right === null && view.stage !== 'talk');

/** What this phone has shown its owner: who the customers are, and in which season their costs were. */
const metKey = (view: PlayerView) => `met:${view.code}`;
const seasonKey = (view: PlayerView) => `season:${view.code}`;

/** With the season the costs of the customers change. The first step after that says so, once. */
function useTurned(view: PlayerView | null): Season | null {
  // Everybody meets their customers in winter.
  const season = view?.kind === 'meet' ? 'winter' : view && WITH_COSTS.includes(view.kind) ? view.season : null;
  const turned = useMemo(() => {
    const last = view && recall(seasonKey(view));
    return last && season !== last ? season : null;
  }, [view?.at]);
  useEffect(() => {
    if (view && season) remember(seasonKey(view), season);
  }, [view?.at]);
  return turned;
}

/** One phone in the game, wherever its messages go. */
export function PhoneScreen({ session, lang, onLang }: { session: Session<PlayerView>; lang: Lang; onLang: (lang: Lang) => void }) {
  const { view, send, serverNow, status } = session;
  const t = TEXTS[lang];
  const main = useRef<HTMLElement>(null);
  const goal = useRef<HTMLButtonElement>(null);
  /** Lies over the panel: the card of this level, or how the whole game works. */
  const [sheet, setSheet] = useState<'level' | 'game' | null>(null);
  /** Whoever comes in later first sees which customers they have, and then what this level is about. */
  const [intro, setIntro] = useState<'meet' | 'card' | null>(null);
  const turned = useTurned(view);
  const skipped = useSkipped(view, status === 'open');

  useEffect(() => {
    if (view?.kind === 'meet') remember(metKey(view), '1');
    // Came in later, or the phone was asleep when everybody met their customers.
    else if (view && !BEFORE_MEETING.includes(view.kind) && recall(metKey(view)) === null) setIntro('meet');
  }, [view?.at]);
  useEffect(() => {
    main.current?.scrollTo(0, 0);
  }, [view?.at, intro]);
  useEffect(() => {
    if (view && isMyTurn(view)) setSheet(null);
  }, [view?.at, view?.ringing]);

  // A clock that ran out here has run out for everybody; the server may still be asleep.
  const left = useSecondsLeft(view?.endsAt ?? null, serverNow);
  useEffect(() => {
    if (left !== 0) return;
    const id = setTimeout(() => send({ t: 'due' }), 400);
    return () => clearTimeout(id);
  }, [left === 0, view?.at]);

  if (!view) return null;
  const { kind } = view;
  const level = levelOf(view);
  const first = isUrgent(view) ? null : intro;
  const seen = () => {
    remember(metKey(view), '1');
    remember(seasonKey(view), view.season ?? 'winter');
    // The card itself is on the screen already when a level begins.
    setIntro(level && kind !== 'level' ? 'card' : null);
  };
  const close = () => {
    setSheet(null);
    goal.current?.focus();
  };
  return (
    <TextContext.Provider value={t}>
      <div class={`phone is-${kind} ${level ?? ''}`} lang={lang} data-at={view.at}>
        <Head view={view} lang={lang} onLang={onLang} goal={goal} onGoal={() => setSheet(sheet ? null : 'level')} />
        <TimeBar view={view} serverNow={serverNow} />
        {/* Only what must keep its state between two stages is kept: the finger on the button. The
            last screen is long and has no buttons, so there the keyboard scrolls. */}
        <main ref={main} inert={sheet !== null} tabIndex={kind === 'reality' ? 0 : undefined} key={first ?? (kind === 'warmup' || kind === 'lobby' ? kind : view.at)}>
          {first === 'meet' ? <MeetPanel view={view} late onSeen={seen} />
            : first === 'card' && level ? (
              <>
                <LevelCard level={level} secret={isSecret(view)} />
                <div class="ph-act"><button type="button" class="btn" onClick={() => setIntro(null)}>{t.phone.meet.go}</button></div>
              </>
            ) : <Safe at={view.at}><Panel view={view} send={send} serverNow={serverNow} turned={turned} onHelp={() => setSheet('game')} /></Safe>}
        </main>
        <Spoken />
        {!first && !turned && WITH_FOOTER.includes(kind) && <Customers view={view} />}
        {sheet && <Sheet view={view} lang={lang} general={sheet === 'game'} onClose={close} />}
        {status === 'lost' ? <p class="ph-note" role="alert">{t.lost}</p> : skipped && <p class="ph-note" role="status">{t.phone.skipped}</p>}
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
  const session = useSession<PlayerView>(connectTo(code), () => ({ t: 'join', token, ...(named.current ? { name: named.current } : {}) }));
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
  return <TextContext.Provider value={t}><div class="full-page phone-page">{screen}</div></TextContext.Provider>;
}
