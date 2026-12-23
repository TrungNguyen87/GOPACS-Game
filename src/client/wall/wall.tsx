import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ScreenView } from '../../core/view';
import { City } from '../art/city';
import { Sign } from '../art/icons';
import { levelOf } from '../reads';
import { connectTo, useJoinOrigin } from '../room';
import { useAwake, useSession, type Session } from '../session';
import { isLang, startLang, TextContext, TEXTS, usePageLang, useT } from '../text/lang';
import { Connecting } from '../ui/connecting';
import { Safe } from '../ui/safe';
import { Corner, Cover, Foot, hasClock, Strip } from './frame';
import { useSounds } from './hear';
import { Scene } from './scene';
import { Sound } from './sound';
import { Stage } from './stage';
import './wall.css';

/** The page /screen/CODE. It needs no key: nothing on it is a secret, and nothing on it can be pressed. */
export function WallApp({ code }: { code: string }) {
  const session = useSession<ScreenView>(connectTo(code), () => ({ t: 'watch' }));
  const joinOrigin = useJoinOrigin();
  const { view, refused } = session;
  const lang = isLang(view?.lang) ? view.lang : startLang();
  const t = TEXTS[lang];
  usePageLang(lang);
  // The game master has two windows, and has to drag the right one to the projector.
  useEffect(() => {
    document.title = `${t.demo.big} · ${t.title}`;
  }, [t]);
  return (
    <TextContext.Provider value={t}>
      <div class="full-page wall-page">
        {refused === 'no-room' || refused === 'full'
          ? <div class="join-form"><p>{refused === 'full' ? t.screensFull : t.noRoom}</p><p><a href="/">{t.home}</a></p></div>
          : view
            ? <WallScreen session={session} joinOrigin={joinOrigin} online />
            : <Connecting lost={session.status === 'lost'} />}
      </div>
    </TextContext.Provider>
  );
}

interface PictureProps {
  view: ScreenView;
  /** Where phones go; the code is added to it. */
  joinOrigin: string;
  serverNow: () => number;
  /** False for the trial of one person, which has no server. */
  online: boolean;
}

/** Only the picture, for the small live copy on the control screen: no sound, no reports, no keys, nothing to click. */
export function WallPicture(props: PictureProps) {
  return <Picture {...props} />;
}

function Picture({ view, joinOrigin, serverNow, online, children }: PictureProps & { children?: ComponentChildren }) {
  const t = TEXTS[isLang(view.lang) ? view.lang : 'en'];
  return (
    <TextContext.Provider value={t}>
      <Stage at={view.at}>
        <div class={`wall ${levelOf(view) ?? ''}`} lang={view.lang}>
          {view.cover
            ? <Cover view={view} joinOrigin={joinOrigin}><City scene="dusk" sky={460} /></Cover>
            : (
              <>
                <Strip view={view} />
                <main key={view.beat} class={view.past ? 'past' : hasClock(view) ? 'has-clock' : ''}>
                  <Safe at={`${view.at} ${view.past}`}><Scene view={view} serverNow={serverNow} joinOrigin={joinOrigin} online={online} /></Safe>
                  <Corner view={view} serverNow={serverNow} />
                </main>
                <Foot view={view} joinOrigin={joinOrigin} serverNow={serverNow} />
              </>
            )}
          {children}
        </div>
      </Stage>
    </TextContext.Provider>
  );
}

// ---------------------------------------------------------------- the window on the projector

/** The one screen for the whole room. Leading happens on the control screen. */
export function WallScreen({ session, joinOrigin, online }: { session: Session<ScreenView>; joinOrigin: string; online: boolean }) {
  const { send, serverNow, status } = session;
  const view = session.view!;
  const [clicked, setClicked] = useState(false);
  const [audible, setAudible] = useState(false);
  const [sound] = useState(() => new Sound(() => setAudible(sound.running)));
  const visible = useVisible();
  const full = useFull();
  useAwake();
  useEffect(() => sound.setOn(view.sound), [view.sound]);
  useEffect(() => () => sound.close(), []);
  useSounds(view, serverNow, sound);
  // In the trial the picture is a part of the page, and that is as it should be.
  useReports({ at: view.at, visible, full: full || !online, sound: audible || !online, open: status === 'open' }, send);
  useKeys(online ? view.code : null, () => sound.unlock());
  useEffect(() => {
    if (online) return;
    // In the trial nobody has a reason to click on this picture, so any press on the page will do.
    const unlock = () => sound.unlock();
    const presses = ['pointerup', 'click', 'keydown'] as const;
    for (const press of presses) window.addEventListener(press, unlock);
    return () => {
      for (const press of presses) window.removeEventListener(press, unlock);
    };
  }, [online]);

  const click = () => {
    sound.unlock();
    if (online && !isFull()) goFull();
    setClicked(true);
  };
  return (
    <div class="wall-window" onClick={click}>
      <Picture view={view} joinOrigin={joinOrigin} serverNow={serverNow} online={online}>
        {online && !clicked && view.kind === 'lobby' && !view.cover && <Opening />}
        {status === 'lost' && <Lost />}
      </Picture>
    </div>
  );
}

/** What the game master does once with this window. After the first click it has done its work. */
function Opening() {
  const { drag, click, keys } = useT().frame;
  return (
    <aside class="opening">
      <p><Sign name="screen" /> {drag}</p>
      <p class="opening-click"><Sign name="hold" /> <b>{click}</b></p>
      <p>{keys}</p>
    </aside>
  );
}

function Lost() {
  return <p class="pill offline" role="alert">{useT().lost}</p>;
}

/** Tells the control screen what the room really sees: only after it has been painted. */
function useReports({ at, visible, full, sound, open }: { at: string; visible: boolean; full: boolean; sound: boolean; open: boolean }, send: Session<ScreenView>['send']): void {
  const painted = useRef<string | null>(null);
  useEffect(() => {
    if (!open) return;
    const tell = () => painted.current && send({ t: 'seen', at: painted.current, visible, full, sound });
    if (!visible) {
      // A hidden window paints nothing, so it still has the step from before.
      tell();
      return;
    }
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        painted.current = at;
        tell();
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [at, visible, full, sound, open]);
}

function useVisible(): boolean {
  const [visible, set] = useState(document.visibilityState === 'visible');
  useEffect(() => {
    const look = () => set(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', look);
    return () => document.removeEventListener('visibilitychange', look);
  }, []);
  return visible;
}

// ---------------------------------------------------------------- full screen

/** Safari before 16.4 has its own names. */
type OldSafari<T> = T & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => void; webkitRequestFullscreen?: () => void };

/** By this page, or with the key of the browser itself (F11). */
const FULL = '(display-mode: fullscreen)';
const isFull = (): boolean => Boolean(document.fullscreenElement ?? (document as OldSafari<Document>).webkitFullscreenElement) || matchMedia(FULL).matches;

function goFull(): void {
  const page: OldSafari<HTMLElement> = document.documentElement;
  if (page.requestFullscreen) void page.requestFullscreen().catch(() => undefined);
  else page.webkitRequestFullscreen?.();
}

function leaveFull(): void {
  if (document.exitFullscreen) void document.exitFullscreen().catch(() => undefined);
  else (document as OldSafari<Document>).webkitExitFullscreen?.();
}

function useFull(): boolean {
  const [full, set] = useState(isFull);
  useEffect(() => {
    const look = () => set(isFull());
    const media = matchMedia(FULL);
    const events = ['fullscreenchange', 'webkitfullscreenchange'];
    for (const e of events) document.addEventListener(e, look);
    media.addEventListener('change', look);
    return () => {
      for (const e of events) document.removeEventListener(e, look);
      media.removeEventListener('change', look);
    };
  }, []);
  return full;
}

// ---------------------------------------------------------------- keys

/** These would move the page, and a clicker sends exactly these. */
const MOVES_PAGE: readonly string[] = [' ', 'PageUp', 'PageDown', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];

/**
 * This window has no buttons, but the game master may stand at it with a clicker. So it passes
 * every key on to the control screen in the same browser.
 */
function useKeys(code: string | null, unlock: () => void): void {
  useEffect(() => {
    if (code === null) return;
    const control = new BroadcastChannel(`gopacs:${code}`);
    const press = (e: KeyboardEvent) => {
      unlock();
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key.toLowerCase() === 'f') {
        if (!e.repeat) (isFull() ? leaveFull : goFull)();
        return;
      }
      control.postMessage({ key: e.key, repeat: e.repeat });
      if (MOVES_PAGE.includes(e.key)) e.preventDefault();
    };
    window.addEventListener('keydown', press);
    return () => {
      window.removeEventListener('keydown', press);
      control.close();
    };
  }, [code]);
}
