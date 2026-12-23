import { TURNS } from '../../core/script';
import type { Cover } from '../../core/state';
import type { ClientMsg } from '../../core/protocol';
import type { ControlView } from '../../core/view';
import type { Words } from './words.en';

/** What the big button looks like and says. */
export interface Face {
  /** `go`: one press. `line`: people are busy, so two presses. `sure`: the second press. `off`: not now. */
  tone: 'go' | 'line' | 'sure' | 'off';
  big: string;
  small: string;
  /** Fills up while the game is about to go on by itself. */
  fills: boolean;
}

export interface Pressing {
  /** The first of two presses was given, and the button asks again. */
  armed: boolean;
  /** A press is on its way to the server: just now, or too long ago. */
  sent: 'now' | 'lost' | null;
}

/** m:ss */
export const minSec = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

export const isDelivering = (view: Pick<ControlView, 'kind' | 'stage'>): boolean => view.kind === 'hold' && view.stage === 'run';

/** Somebody is still answering, bidding or picking up: then one press of a clicker may not stop it. */
const isBusy = (view: ControlView): boolean => view.waiting.length > 0 && !view.over;
export const needsTwo = (view: ControlView): boolean => view.kind === 'lobby' || isBusy(view);

/** What a press does, in words: closing something is more than going on. */
function verb({ kind, stage, reading, over, endsAt, pausedLeft }: ControlView, w: Words): string {
  const N = w.next;
  if (reading || over || (endsAt === null && pausedLeft === null)) return N.next;
  if (kind === 'auction') return N.close.auction;
  if (kind === 'order') return N.close.orders;
  if (kind === 'debate' && stage === 'talk') return N.talk;
  return kind === 'question' || kind === 'again' || kind === 'who' || kind === 'debate' ? N.close.answers : N.next;
}

export function faceOf(view: ControlView, { armed, sent }: Pressing, online: boolean, seconds: number | null, w: Words, nameOf: (at: string) => string): Face {
  const N = w.next;
  const off = (big: string, small = '', fills = false): Face => ({ tone: 'off', big, small, fills });
  if (!online) return off(N.next);
  if (view.next === null) return off(N.last);
  if (isDelivering(view)) return off(N.delivering, N.meter, true);
  if (sent === 'now') return off(N.sent);
  if (sent === 'lost') return { tone: 'sure', big: N.lost, small: '', fills: false };
  if (armed && needsTwo(view)) return { tone: 'sure', big: view.kind === 'lobby' ? N.startSure : N.sure(view.waiting.length), small: view.kind === 'lobby' ? '' : N.more, fills: false };
  const then = N.then(nameOf(view.next));
  if (view.kind === 'lobby') return { tone: 'go', big: N.start(view.people.length), small: then, fills: false };
  const fills = view.itself && view.endsAt !== null;
  return { tone: isBusy(view) ? 'line' : 'go', big: view.reading && fills && seconds !== null ? N.on(minSec(seconds)) : verb(view, w), small: then, fills };
}

/** The clock key: what is running, and what a press on it does. */
export interface Clock {
  does: 'pause' | 'resume' | null;
  seconds: number | null;
  label: string;
}

/** What the pause button and the P key do at this moment. Nothing stops a delivery. */
export function clockDoes(view: ControlView): Clock['does'] {
  if (isDelivering(view)) return null;
  if (view.pausedLeft !== null) return 'resume';
  return view.endsAt !== null && !view.over ? 'pause' : null;
}

export function clockFace(view: ControlView, seconds: number | null, since: number, w: Words): Clock {
  const C = w.clock;
  const face = (label: string, left = seconds): Clock => ({ does: clockDoes(view), seconds: left, label });
  if (isDelivering(view)) return face(C.real);
  if (view.pausedLeft !== null) return face(C.paused, Math.ceil(view.pausedLeft / 1000));
  if (view.over) return face(C.over, 0);
  if (view.endsAt === null) return face(view.kind === 'lobby' ? '' : C.since(minSec(since)), null);
  if (view.reading) return face(C.reading);
  if (view.kind === 'call') return face(C.ring);
  if (view.stage === 'talk') return face(C.talk);
  if (TURNS.some((turn) => turn === view.stage)) return face(C.tap);
  return face(view.kind === 'explain' || view.stage === 'letgo' ? C.by : C.open);
}

/** What is left at this moment. It goes with a request for more time, so that two presses at once count as one. */
export const timeLeft = ({ endsAt, pausedLeft }: Pick<ControlView, 'endsAt' | 'pausedLeft'>, now: number): number =>
  Math.round(Math.max(0, pausedLeft ?? (endsAt === null ? 0 : endsAt - now)));

/** What the button for the join code or the break asks for. */
export const coverFor = ({ cover, rest }: Pick<ControlView, 'cover' | 'rest'>, what: Cover): ClientMsg =>
  ({ t: 'cover', what, on: what === 'join' ? cover !== 'join' : !rest });

/** At once, whatever lies on top of the game: an earlier step, a break, the join code, or two of them. */
export const BACK_TO_GAME: ClientMsg = { t: 'look', beat: null };

/** The server gives 20 seconds more only where players have a clock, also just after it has run out. */
export const canLengthen = (view: ControlView): boolean => !isDelivering(view) && !view.reading && (view.endsAt !== null || view.pausedLeft !== null || view.over);
