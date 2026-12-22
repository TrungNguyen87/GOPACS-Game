import { useEffect, useRef, useState } from 'preact/hooks';
import type { HostView } from '../../core/view';
import { useAwake, type Session } from '../session';
import { isLang, TextContext, TEXTS } from '../text/lang';
import { Auction, Award, Called, Debate, Debrief, Example, HoldBoard, Match, Orders, Partners, Question, Result, Who } from './boards';
import { canSkip, ControlBar, JoinWindow, otherLang, PeopleWindow, SkipWindow, Strip } from './frame';
import { Explain, Final, Gate, Lobby, Meet, RealWorld, Ring, Story, Warmup, warmupLoad } from './pictures';
import { Sound } from './sound';
import { Stage } from './stage';
import './host.css';

type Window = 'people' | 'join' | 'skip' | null;

/** A new step does not listen to "Next" at once, see `next`. */
const SETTLE_MS = 1000;

export interface HostProps {
  session: Session<HostView>;
  /** Where phones go; the code is added to it. */
  joinOrigin: string;
  /** False for the demo, which has no server. */
  online: boolean;
}

/** The central screen: a scene, the time strip above it, and the facilitator's bar below. */
export function HostScreen({ session, joinOrigin, online }: HostProps) {
  const { send, serverNow } = session;
  const view = session.view!;
  const t = TEXTS[isLang(view.lang) ? view.lang : 'en'];
  const [open, setOpen] = useState<Window>(null);
  const [answer, setAnswer] = useState('');
  // Null until somebody has decided about the sound: Start then switches it on, and the button already says so.
  const [decided, setSound] = useState<boolean | null>(null);
  const sound = decided ?? (online && view.kind === 'lobby');
  const player = useRef<Sound | null>(null);
  player.current ??= new Sound();
  useAwake();
  useSounds(view, serverNow, player.current);

  const joinUrl = `${joinOrigin}/${view.code}`;
  const joinAt = joinOrigin.replace(/^https?:\/\//, '');
  const switchSound = (on: boolean) => {
    if (on) {
      player.current!.switchOn();
      // So that it can be tried out before anybody is there.
      player.current!.chime();
    } else player.current!.switchOff();
    setSound(on);
  };
  const fullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen?.().catch(() => undefined);
  };
  const began = useRef({ at: view.at, time: 0 });
  if (began.current.at !== view.at) began.current = { at: view.at, time: Date.now() };
  const next = () => {
    // A clicker is easily pressed twice, and a clock may run out just before the press. There
    // is no way back, so a press right after a change is taken as meant for the step before.
    if (Date.now() - began.current.time < SETTLE_MS) return;
    // Browsers allow sound from the first click, and a game with ringing phones needs it.
    if (online && view.kind === 'lobby' && decided === null) switchSound(true);
    send({ t: 'next', at: view.at });
  };
  /** After a click the space bar belongs to "Next" again, and not to the button that was clicked. */
  const release = (e: MouseEvent) => {
    if (e.detail > 0) setTimeout(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
  };
  const showAnswer = () => setAnswer(view.at);

  const keys = useRef<(e: KeyboardEvent) => void>(() => undefined);
  keys.current = (e) => {
    const on = e.target instanceof Element ? e.target : null;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const forward = e.key === ' ' || e.key === 'Enter' || e.key === 'PageDown' || e.key === 'ArrowRight';
    // In the trial for one the phone is on the same page. There these keys press its buttons and move its price.
    if (forward && on?.closest('.phone')) return;
    // A focused button or switch already reacts to these two itself.
    if ((e.key === ' ' || e.key === 'Enter') && on?.closest('button, input')) return;
    const key = forward ? 'next' : e.key.toLowerCase();
    if (key === 'escape') setOpen(null);
    else if (key === 'next') {
      // The presenter's clicker repeats when it is held down.
      if (!open && !e.repeat && !(view.kind === 'lobby' && view.people.length === 0)) next();
    } else if (key === 'p') send({ t: view.pausedLeft !== null ? 'resume' : 'pause' });
    else if (key === '+' || key === '=') send({ t: 'longer' });
    else if (key === 's') switchSound(!sound);
    else if (key === 'f') fullscreen();
    else if (key === 'l') send({ t: 'setup', lang: otherLang(view.lang) });
    else if (key === 'n') setOpen(open === 'people' ? null : 'people');
    else if (key === 'j') setOpen(open === 'join' ? null : 'join');
    else if (key === 'k' && canSkip(view)) setOpen('skip');
    else if (key === 'a') showAnswer();
    else return;
    e.preventDefault();
  };
  useEffect(() => {
    const listen = (e: KeyboardEvent) => keys.current(e);
    window.addEventListener('keydown', listen);
    return () => {
      window.removeEventListener('keydown', listen);
      player.current!.switchOff();
    };
  }, []);

  const scene = { view, serverNow };
  return (
    <TextContext.Provider value={t}>
      <Stage at={view.at}>
        <div class="host" lang={view.lang} onClick={release}>
          <Strip view={view} />
          <main key={`${view.beat}`}>{sceneFor(view, scene, { send, joinAt, joinUrl, online, answer: answer === view.at, onAnswer: showAnswer })}</main>
          <ControlBar
            view={view} joinAt={joinAt} onNext={next} send={send} serverNow={serverNow}
            sound={sound} onSound={() => switchSound(!sound)}
            onPeople={() => setOpen('people')} onJoin={() => setOpen('join')} onSkip={() => setOpen('skip')} onFull={fullscreen}
          />
          {open === 'people' && <PeopleWindow view={view} send={send} onClose={() => setOpen(null)} />}
          {open === 'join' && <JoinWindow url={joinUrl} joinAt={joinAt} code={view.code} onClose={() => setOpen(null)} />}
          {open === 'skip' && <SkipWindow onClose={() => setOpen(null)} onYes={() => { send({ t: 'skip', at: view.at }); setOpen(null); }} />}
          {session.status === 'lost' && <p class="lost" role="alert">{t.lost}</p>}
        </div>
      </Stage>
    </TextContext.Provider>
  );
}

type SceneExtras = Pick<Parameters<typeof Lobby>[0], 'send' | 'joinAt' | 'joinUrl'> & { online: boolean; answer: boolean; onAnswer: () => void };

function sceneFor(view: HostView, scene: { view: HostView; serverNow: () => number }, extra: SceneExtras) {
  switch (view.kind) {
    case 'lobby': return <Lobby {...scene} send={extra.send} joinAt={extra.joinAt} joinUrl={extra.joinUrl} />;
    case 'warmup': return <Warmup {...scene} />;
    case 'meet': return <Meet {...scene} />;
    case 'who': return <Who {...scene} />;
    case 'auction': return <Auction {...scene} />;
    case 'award': return <Award {...scene} />;
    case 'call': return view.stage === 'shown' ? <Called {...scene} /> : <Ring {...scene} />;
    case 'question': case 'again': return <Question {...scene} />;
    case 'debate': return <Debate {...scene} />;
    case 'gate': return <Gate {...scene} />;
    case 'order': return view.stage === 'example' ? <Example {...scene} /> : <Orders {...scene} />;
    case 'match': return <Match {...scene} />;
    case 'hold': return view.stage === 'partners' ? <Partners {...scene} /> : <HoldBoard {...scene} />;
    case 'result': return <Result {...scene} />;
    case 'story': return <Story {...scene} />;
    case 'explain': return <Explain {...scene} />;
    case 'final': return <Final {...scene} />;
    case 'debrief': return <Debrief {...scene} answer={extra.answer} onAnswer={extra.onAnswer} />;
    case 'reality': return <RealWorld {...scene} live={extra.online} />;
  }
}

// ---------------------------------------------------------------- what the room hears

/** One sound when a moment begins; none for most of them. */
function opening(view: HostView, sound: Sound): void {
  switch (view.at) {
    case 'warmup/dark': sound.blackout(); return;
    case 'gate:winter1/gate': sound.slam(); return;
  }
  if (view.kind === 'gate') sound.alarm();
  else if (view.kind === 'award' || (view.kind === 'match' && view.stage === 'both')) sound.chime();
  else if (view.kind === 'result') {
    if (view.outcome?.ok) sound.success();
    else sound.alarm();
  } else if (view.kind === 'final' && view.stage === 'names') sound.success();
}

function useSounds(view: HostView, serverNow: () => number, sound: Sound): void {
  const latest = useRef(view);
  latest.current = view;
  const greeted = useRef(false);
  useEffect(() => {
    // Not for the moment that was already going on when this screen was opened.
    if (greeted.current) opening(latest.current, sound);
    greeted.current = true;
    let second = -1;
    let rang = 0;
    const id = setInterval(() => {
      const v = latest.current;
      const now = serverNow();
      if (v.kind === 'call' && v.call && v.call.ringing > 0 && v.stage !== 'shown' && now - rang > 2200) {
        rang = now;
        sound.ring();
      }
      sound.setHum(humOf(v, now));
      const until = v.kind === 'hold' && v.hold && v.stage === 'run' ? v.hold[0]!.startsAt : v.endsAt;
      if (until === null || v.kind === 'call') return;
      const left = Math.ceil((until - now) / 1000);
      if (left !== second && left > 0 && left <= (v.kind === 'hold' ? 3 : 5)) sound.tick();
      second = left;
    }, 100);
    return () => {
      clearInterval(id);
      sound.setHum(0);
    };
  }, [view.at]);
}

/** The transformer hums louder when the cable is too full; 1 is exactly full. */
function humOf(view: HostView, now: number): number {
  if (view.kind === 'warmup' && (view.stage === 'cook' || view.stage === 'letgo')) return 0.6 + Math.max(0, warmupLoad(view.people) - 36) / 9;
  const hour = view.kind === 'hold' && view.stage === 'run' ? view.hold?.find((h) => now >= h.startsAt - 1500 && now < h.startsAt + 4000) : undefined;
  return hour ? 1 + (hour.need > 0 ? Math.max(0, hour.need - hour.relief) / hour.need : 0) * 0.9 : 0;
}
