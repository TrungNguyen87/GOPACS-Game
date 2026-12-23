import { useEffect, useRef, useState } from 'preact/hooks';
import { HOUR_MS } from '../../core/engine';
import type { ClientMsg } from '../../core/protocol';
import type { ControlView } from '../../core/view';
import { Sign } from '../art/icons';
import { heldIn, hourAt, isEnough } from '../reads';
import { useT, type Texts } from '../text/lang';
import { useNow, useSecondsLeft } from '../ui/controls';
import { canLengthen, clockFace, faceOf, isDelivering, minSec, needsTwo, timeLeft, type Face } from './next';
import { useWords } from './words';
import type { Words } from './words.en';

/** Right after a change, a press was meant for the step before: a clicker bounces, and a clock may run out just before it. */
const SETTLE_MS = 1000;
/** The second press has to be a decision, not the end of the first one. */
const SURE_FROM_MS = 400;
const SURE_UNTIL_MS = 4000;
const LOST_AFTER_MS = 2000;

/** True once `flag` has been true for `ms`. */
export function useFor(flag: boolean, ms: number): boolean {
  const [long, setLong] = useState(false);
  useEffect(() => {
    setLong(false);
    if (!flag) return;
    const id = setTimeout(() => setLong(true), ms);
    return () => clearTimeout(id);
  }, [flag, ms]);
  return flag && long;
}

export interface NextButton {
  face: Face;
  press: () => void;
  /** Just after a change, or while nothing can be done: the button is there but does not listen. */
  resting: boolean;
}

export function useNext(view: ControlView, connected: boolean, serverNow: () => number, send: (msg: ClientMsg) => void, nameOf: (at: string) => string): NextButton {
  const w = useWords();
  const seconds = useSecondsLeft(view.endsAt, serverNow);
  const began = useRef({ at: '', time: 0 });
  const [armedAt, arm] = useState<{ at: string; time: number } | null>(null);
  const [sentAt, setSent] = useState<string | null>(null);
  if (began.current.at !== view.at) began.current = { at: view.at, time: Date.now() };
  const settled = Date.now() - began.current.time >= SETTLE_MS;
  const [, redraw] = useState(0);
  useEffect(() => {
    arm(null);
    setSent(null);
    const id = setTimeout(() => redraw((n) => n + 1), SETTLE_MS + 20);
    return () => clearTimeout(id);
  }, [view.at]);
  useEffect(() => {
    if (!armedAt) return;
    const id = setTimeout(() => arm(null), SURE_UNTIL_MS);
    return () => clearTimeout(id);
  }, [armedAt]);
  const sent = sentAt === view.at;
  const lost = useFor(sent, LOST_AFTER_MS);
  const armed = armedAt?.at === view.at;
  const face = faceOf(view, { armed, sent: sent ? (lost ? 'lost' : 'now') : null }, connected, seconds, w, nameOf);
  const press = () => {
    if (face.tone === 'off' || Date.now() - began.current.time < SETTLE_MS) return;
    if (needsTwo(view) && !sent) {
      if (!armed) {
        arm({ at: view.at, time: Date.now() });
        return;
      }
      if (Date.now() - armedAt!.time < SURE_FROM_MS) return;
    }
    arm(null);
    setSent(view.at);
    send({ t: 'next', at: view.at });
  };
  return { face, press, resting: face.tone === 'off' || !settled };
}

/** Everything that the game master needs at any moment, always in the same place: the clock, more time, who is ready, and Next. */
export function Bar({ view, connected, serverNow, send, next }: {
  view: ControlView;
  connected: boolean;
  serverNow: () => number;
  send: (msg: ClientMsg) => void;
  next: NextButton;
}) {
  const w = useWords();
  const seconds = useSecondsLeft(endOf(view), serverNow);
  const since = useSince(view.at);
  const clock = clockFace(view, seconds, since, w);
  const { face } = next;
  // In automatic the game master mostly wants to stop it for a moment, so that key is as large as Next.
  const holdsBack = view.itself && view.reading && clock.does === 'pause';
  const status = statusOf(view, useT(), w);
  // Nobody has to do anything: then only the way on matters.
  const calm = connected && !canLengthen(view) && !isDelivering(view) && !status;
  return (
    <footer class={`control-bar${holdsBack ? ' auto' : ''}${calm ? ' calm' : ''}`}>
      <button
        type="button" class={`ctl-key clock${holdsBack ? ' wait' : ''}${view.pausedLeft !== null ? ' paused' : ''}`} disabled={!clock.does || !connected}
        aria-label={clock.does === 'resume' ? w.resume : w.pause} onClick={() => clock.does && send({ t: clock.does })}
      >
        {clock.does && <Sign name={clock.does === 'resume' ? 'play' : 'pause'} />}
        <span>
          {holdsBack ? <b class="words">{w.wait}</b> : clock.seconds !== null && <b class="num">{minSec(clock.seconds)}</b>}
          <small>{clock.does === 'resume' ? `${clock.label} · ${w.resume}` : clock.label}</small>
        </span>
      </button>
      <button type="button" class="ctl-key longer" disabled={!canLengthen(view) || !connected} onClick={() => send({ t: 'longer', at: view.at, left: timeLeft(view, serverNow()) })}>{w.longer}</button>
      {!connected
        ? <p class="status warning" role="alert"><Sign name="warn" /> {w.lost}</p>
        : isDelivering(view) ? <Delivering view={view} serverNow={serverNow} /> : <Status {...status} />}
      <button type="button" class={`next ${face.tone}`} aria-disabled={next.resting} onClick={next.press}>
        {face.fills && <Fill view={view} serverNow={serverNow} />}
        <span><b>{face.big}</b>{face.small && <small>{face.small}</small>}</span>
        {face.tone !== 'off' && <Sign name="arrow" />}
      </button>
    </footer>
  );
}

/** In large and in small letters. */
interface Told {
  big?: string;
  small?: string;
}

function Status({ big, small }: Told) {
  return <p class="status">{big && <b class="num">{big}</b>}{small && <span>{small}</span>}</p>;
}

/** More names than this do not fit next to the clock. */
const NAMES = 4;

/** Who still has something to do, and whose phone is gone. Null when there is nothing to tell. */
export function statusOf(view: ControlView, t: Texts, w: Words): Told | null {
  if (view.kind === 'lobby') return null;
  const { done, waiting, guessed, over } = view;
  const offline = view.people.filter((p) => !p.online).length;
  const lines = offline > 0 ? [w.offline(offline)] : [];
  if (guessed) return { big: w.guessed(guessed.n, guessed.of), small: lines[0] };
  // Without anybody who can do something, "everybody is ready" would say the opposite of what is going on.
  if (!done || done.of === 0) return offline > 0 ? { small: lines[0] } : null;
  const few = waiting.length <= NAMES;
  lines.unshift(waiting.length === 0 ? w.everybody : over ? (few ? w.notDone(waiting) : w.notDoneN(waiting.length)) : few ? w.waiting(waiting) : w.busy(waiting.length));
  return { big: t.frame.ready(done.n, done.of), small: lines.join(' · ') };
}

/** The delivery in words: what the big screen counts, for whoever stands with their back to it. */
export function toldAt(view: ControlView, now: number, t: Texts, w: Words): Told {
  const R = w.results;
  const hours = view.hold!;
  const first = hours[0]!;
  if (now < first.startsAt) return { big: String(Math.max(1, Math.ceil((first.startsAt - now) / 1000))), small: t.wall.hold.soon };
  const hour = hourAt(hours, now);
  const big = t.f.clock(hour.hour);
  if (hour.why === 'quiet') return { big, small: R.wait };
  if (now < hour.startsAt) return { big, small: t.wall.hold.soon };
  const { relief, counter } = heldIn(hour, now);
  const enough = isEnough(relief, hour.need);
  const text = hour.why === 'redispatch' ? `${R.inside(relief, hour.need)} ${R.outside(counter, hour.need)}`
    : hour.why === 'tennet' ? (enough ? R.doneTennet : R.toGoTennet(hour.need - relief))
      : enough ? R.below : R.above(hour.need - relief);
  return { big, small: now < hour.startsAt + HOUR_MS ? R.hold(text) : text };
}

function Delivering({ view, serverNow }: { view: ControlView; serverNow: () => number }) {
  return <Status {...toldAt(view, useNow(serverNow, 200), useT(), useWords())} />;
}

/** When this step is over; during delivery that is the end of the last hour. */
const endOf = (view: ControlView): number | null => (isDelivering(view) && view.hold ? view.hold.at(-1)!.startsAt + HOUR_MS : view.endsAt);

/** Seconds that this step has been on. */
function useSince(at: string): number {
  const start = useRef({ at, time: Date.now() });
  if (start.current.at !== at) start.current = { at, time: Date.now() };
  const [, redraw] = useState(0);
  useEffect(() => {
    const id = setInterval(() => redraw((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, []);
  return Math.floor((Date.now() - start.current.time) / 1000);
}

/** How long a clock is, is not sent; the most that was left in this step is good enough. */
function Fill({ view, serverNow }: { view: ControlView; serverNow: () => number }) {
  const ends = endOf(view)!;
  const [, redraw] = useState(0);
  const most = useRef({ at: '', ms: 1 });
  useEffect(() => {
    const id = setInterval(() => redraw((n) => n + 1), 100);
    return () => clearInterval(id);
  }, []);
  const left = Math.max(0, ends - serverNow());
  if (most.current.at !== view.at) most.current = { at: view.at, ms: 1 };
  most.current.ms = Math.max(most.current.ms, left);
  return <i class="fill" style={{ width: `${(1 - left / most.current.ms) * 100}%` }} />;
}
