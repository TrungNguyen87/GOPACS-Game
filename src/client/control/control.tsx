import { useEffect, useRef, useState } from 'preact/hooks';
import type { Lang } from '../../core/protocol';
import type { Cover } from '../../core/state';
import type { ControlView } from '../../core/view';
import { Sign } from '../art/icons';
import { connectTo, useJoinOrigin } from '../room';
import { useAwake, useSession, type Session } from '../session';
import { recall, remember } from '../storage';
import { chooseLang, startLang, TextContext, TEXTS, usePageLang } from '../text/lang';
import { Connecting } from '../ui/connecting';
import { Safe } from '../ui/safe';
import { Bar, useNext } from './bar';
import { CueCard, LobbyCard } from './cue';
import { nameOf } from './cues';
import { Drawer, Jumps, Key, Lend, More, People, RunSheet, type DrawerName } from './drawer';
import { canLengthen, clockDoes, coverFor, isDelivering, timeLeft } from './next';
import { planOf } from './plan';
import { Setup, WhoIsIn } from './setup';
import { DoneAt, ModeSwitch, ShortLine, ThisRound, Timeline } from './timeline';
import { Picture, WallStatus } from './wallstatus';
import { WORDS, WordsContext } from './words';
import './control.css';

/** Whoever starts a game has a token for it. Another device brings the key that it scanned, and makes a token of its own. */
function useHello(code: string): () => { t: 'host'; token: string; key?: string } {
  const key = useRef(new URLSearchParams(location.hash.slice(1)).get('k'));
  return () => {
    const token = recall(`host:${code}`) ?? crypto.getRandomValues(new Uint8Array(18)).reduce((s, x) => s + x.toString(16).padStart(2, '0'), '');
    remember(`host:${code}`, token);
    return { t: 'host', token, ...(key.current ? { key: key.current } : {}) };
  };
}

/** The page of the game master. It knows the answers, so it never goes on the projector. */
export function ControlApp({ code }: { code: string }) {
  const session = useSession<ControlView>(connectTo(code), useHello(code));
  const joinOrigin = useJoinOrigin();
  const { view, refused } = session;
  const [chosen, setChosen] = useState<Lang | null>(null);
  // It starts in the language of the big screen, but does not follow when that one changes for a moment.
  const first = useRef<Lang | null>(null);
  if (view && !first.current) first.current = startLang(view.lang);
  const lang = chosen ?? first.current ?? startLang();
  usePageLang(lang);
  useAwake();
  const title = `${WORDS[lang].title} · ${code}`;
  useEffect(() => {
    document.title = title;
  }, [title]);
  const inside = view !== null;
  useEffect(() => {
    // A key works once. It should not stay in the address, where somebody else could copy it.
    if (inside && location.hash) history.replaceState(null, '', location.pathname);
  }, [inside]);
  const t = TEXTS[lang];
  return (
    <TextContext.Provider value={t}>
      {refused || !view ? (
        <div class="full-page" lang={lang}>
          {refused ? (
            <div class="join-form">
              <h1>{refused === 'no-room' ? t.noRoom : inside ? WORDS[lang].lend.gone : t.wrongHost}</h1>
              <a class="btn" href="/">{t.home}</a>
            </div>
          ) : <Connecting lost={session.status === 'lost'} />}
        </div>
      ) : (
        <div class="full-page">
          <ControlScreen
            session={{ ...session, view }} joinOrigin={joinOrigin} online lang={lang}
            onLang={(next) => {
              chooseLang(next);
              setChosen(next);
            }}
          />
        </div>
      )}
    </TextContext.Provider>
  );
}

interface Props {
  session: Session<ControlView> & { view: ControlView };
  joinOrigin: string;
  /** False in the demo, where the big screen is on the same page. */
  online: boolean;
  lang: Lang;
  onLang: (lang: Lang) => void;
}

const FROM_HERE_WIDE = '(min-width: 900px)';

function useWide(): boolean {
  const [wide, setWide] = useState(() => matchMedia(FROM_HERE_WIDE).matches);
  useEffect(() => {
    const query = matchMedia(FROM_HERE_WIDE);
    const change = () => setWide(query.matches);
    query.addEventListener('change', change);
    return () => query.removeEventListener('change', change);
  }, []);
  return wide;
}

/** Keys that do something wherever the focus is; the others belong to the button or the list that has it. */
const PRESSES = new Set([' ', 'Enter']);
const WALKS = new Set([' ', 'Enter', 'PageDown', 'PageUp', 'ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp', 'Home', 'End']);

/**
 * The keyboard and the clicker of a lecture room, on this page and on the window with the big
 * screen, which passes its keys on. A key that is held down counts once.
 */
function useKeys(code: string, press: (key: string) => boolean): void {
  const latest = useRef(press);
  latest.current = press;
  useEffect(() => {
    const listen = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
      const on = e.target instanceof Element ? e.target : null;
      if (on?.closest('input, .phone, .stage') || (PRESSES.has(e.key) && on?.closest('button, a')) || (WALKS.has(e.key) && on?.closest('.drawer'))) return;
      if (e.repeat || latest.current(e.key)) e.preventDefault();
    };
    window.addEventListener('keydown', listen);
    const wall = new BroadcastChannel(`gopacs:${code}`);
    wall.onmessage = ({ data }: MessageEvent<{ key: string; repeat: boolean }>) => {
      if (!data.repeat) latest.current(data.key);
    };
    return () => {
      window.removeEventListener('keydown', listen);
      wall.close();
    };
  }, [code]);
}

/** After a click a button or a check box keeps the focus, and then the space bar would press that one instead of Next. */
const letGo = (e: MouseEvent) => {
  const at = document.activeElement;
  if (e.detail > 0 && at instanceof HTMLElement && at.matches('button, input[type=checkbox]')) at.blur();
};

/** What is on the big screen now. */
export const shown = ({ shows, cover }: Pick<ControlView, 'shows' | 'cover'>): string => `${shows} ${cover}`;

const goFull = () => {
  if (document.fullscreenElement) void document.exitFullscreen();
  else void document.documentElement.requestFullscreen?.().catch(() => undefined);
};

export function ControlScreen(props: Props) {
  return (
    <TextContext.Provider value={TEXTS[props.lang]}>
      <WordsContext.Provider value={WORDS[props.lang]}><Desk {...props} /></WordsContext.Provider>
    </TextContext.Provider>
  );
}

function Desk({ session, joinOrigin, online, lang, onLang }: Props) {
  const { view, send, serverNow } = session;
  const w = WORDS[lang];
  const connected = session.status === 'open';
  const [open, setOpen] = useState<DrawerName | null>(null);
  const wide = useWide();
  const plan = planOf(view.parts);
  const named = (at: string) => nameOf(lang, at);
  const next = useNext(view, connected, serverNow, send, named);
  const lobby = view.kind === 'lobby';
  // Without a big screen there is nothing to copy yet, and nothing to talk about.
  const ready = !lobby || !online || view.screens.n > 0;
  const cover = (key: Cover) => send(coverFor(view, key));
  const toggle = (name: DrawerName) => setOpen(open === name ? null : name);
  // The card counts along during a delivery, and on a phone a drawer lies on top of it. The copy of the big screen may stay.
  const delivering = isDelivering(view);
  useEffect(() => {
    if (delivering) setOpen((name) => (name === 'picture' ? name : null));
  }, [delivering]);

  useKeys(view.code, (key) => {
    const does: Record<string, () => void> = {
      ' ': next.press, enter: next.press, arrowright: next.press, pagedown: next.press,
      p: hold, arrowleft: hold, pageup: hold,
      '+': longer, '=': longer,
      j: () => cover('join'), b: () => cover('break'), '.': () => cover('break'),
      a: () => send({ t: 'setup', auto: !view.auto }),
      s: () => send({ t: 'setup', sound: !view.sound }),
      l: () => send({ t: 'setup', lang: view.lang === 'en' ? 'nl' : 'en' }),
      t: () => toggle('sheet'), n: () => toggle('people'), f: goFull,
    };
    if (key === 'Escape' && open) setOpen(null);
    else if (does[key.toLowerCase()]) does[key.toLowerCase()]!();
    else return false;
    return true;
  });
  function hold() {
    const does = clockDoes(view);
    if (does) send({ t: does });
  }
  function longer() {
    if (canLengthen(view)) send({ t: 'longer', at: view.at, left: timeLeft(view, serverNow()) });
  }

  return (
    <div class="control" lang={lang} onClick={letGo}>
      <div class={`control-box${lobby ? ' before' : ''}${open ? ' opened' : ''}`}>
        <header class="control-top">
          <Timeline view={view} plan={plan} onOpen={() => toggle('sheet')} />
          <ShortLine view={view} plan={plan} onOpen={() => toggle('sheet')} />
          <DoneAt view={view} />
          <ModeSwitch view={view} send={send} />
          <button type="button" class="ctl-key dots" aria-expanded={open === 'more'} aria-label={w.more} title={w.more} onClick={() => toggle('more')}><Sign name="dots" /></button>
        </header>
        <div class="control-middle">
          <main>
            {lobby ? <Setup view={view} lang={lang} onLang={onLang} send={send} joinOrigin={joinOrigin} online={online} onLend={() => setOpen('lend')} /> : <Safe at={shown(view)}><CueCard view={view} lang={lang} online={online} serverNow={serverNow} /></Safe>}
          </main>
          <aside>
            {online && ready && <WallStatus view={view} send={send} nameOf={named} />}
            {online && wide && ready && <Picture view={view} joinOrigin={joinOrigin} serverNow={serverNow} />}
            {lobby && ready && <LobbyCard view={view} lang={lang} />}
            {lobby ? <WhoIsIn view={view} send={send} /> : (
              <div class="quick">
                <Key sign="list" name={w.sheet.h} onPress={() => toggle('sheet')} />
                <Key sign="people" name={w.people.h(view.people.length)} onPress={() => toggle('people')} />
                <Key sign="qr" name={view.cover === 'join' ? w.join.off : w.join.on} on={view.cover === 'join'} disabled={isDelivering(view)} onPress={() => cover('join')} />
                <Key sign="cup" name={view.rest ? w.pauseCover.off : w.pauseCover.on} on={view.rest} disabled={isDelivering(view)} onPress={() => cover('break')} />
              </div>
            )}
            {!lobby && <ThisRound view={view} plan={plan} nameOf={named} />}
          </aside>
        </div>
        {open === 'sheet' && <Drawer title={w.sheet.h} onClose={() => setOpen(null)} foot={(view.jumps.round || view.jumps.level) && <Jumps key={view.at} view={view} lang={lang} send={send} onDone={() => setOpen(null)} />}><RunSheet view={view} plan={plan} lang={lang} send={send} onDone={() => setOpen(null)} /></Drawer>}
        {open === 'people' && <Drawer title={w.people.h(view.people.length)} onClose={() => setOpen(null)}><People view={view} send={send} /></Drawer>}
        {open === 'lend' && <Drawer title={w.lend.h} onClose={() => setOpen(null)}><Lend view={view} send={send} joinOrigin={joinOrigin} serverNow={serverNow} /></Drawer>}
        {open === 'picture' && <Drawer title={w.wall.picture} onClose={() => setOpen(null)}><Picture view={view} joinOrigin={joinOrigin} serverNow={serverNow} /></Drawer>}
        {open === 'more' && <Drawer title={w.more} onClose={() => setOpen(null)}><More view={view} lang={lang} onLang={onLang} send={send} onOpen={setOpen} online={online} /></Drawer>}
        <Bar view={view} connected={connected} serverNow={serverNow} send={send} next={next} />
      </div>
    </div>
  );
}
