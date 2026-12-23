import { CHECKS, type QuestionId } from './questions';
import { DAYS, type DayId, type Level, type Season } from './scenario';

/**
 * A game is one fixed list of beats, each with one or more stages: the timeline that the
 * game master walks through. Time for the players ends by itself, at zero or when everybody
 * is done. What comes after that waits for the game master, or comes by itself when the game
 * is set to automatic. Nothing else decides what happens next.
 */
export type Kind =
  | 'lobby' | 'warmup' | 'meet' | 'level' | 'who' | 'auction' | 'award' | 'call' | 'question' | 'debate' | 'gate' | 'surprise'
  | 'order' | 'match' | 'hold' | 'result' | 'story' | 'done' | 'again' | 'explain' | 'final' | 'debrief' | 'reality';

/** The four stretches of the timeline: two levels, with something before and after them. */
export type Section = 'start' | Level | 'end';
export const SECTIONS: readonly Section[] = ['start', 'ahead', 'intra', 'end'];

export interface Stage {
  id: string;
  /** Time for the players. Everybody sees this clock, and at zero the phones are locked. */
  seconds?: number;
  /** Time to read, before an automatic game goes on. Without it, the game always waits for the game master. */
  read?: number;
  /** Runs straight on into the next stage, also when the game master leads by hand: the timing is the scene. */
  follows?: true;
}

export interface Beat {
  /** Unique, for example `order:eagles`. */
  id: string;
  kind: Kind;
  section: Section;
  /** The round this belongs to; null for what a level begins and ends with. */
  round: DayId | null;
  season: Season | null;
  /** Null as long as there is no call yet, for example during the auction. */
  day: DayId | null;
  q: QuestionId | null;
  stages: readonly Stage[];
}

/** What the game master can leave out, also during the game. The first round of a level always belongs to it. */
export interface Parts {
  /** Level 1: TenneT calls too. */
  tennet: boolean;
  /** Level 1: the mirror image, too much solar power on the same cable. */
  sunday: boolean;
  /** Level 2: the best order comes from a district that is full itself. */
  frost: boolean;
  /** Level 2: the mirror image again. Only for who has seen the first one. */
  clouds: boolean;
  /** Three questions, on the phones in the lobby and again at the end. */
  check: boolean;
  /** All talk cards at the end, not only the three most important ones. */
  talk: boolean;
}

export const PART_KEYS = ['tennet', 'sunday', 'frost', 'clouds', 'check', 'talk'] as const satisfies readonly (keyof Parts)[];
export type PartKey = (typeof PART_KEYS)[number];

/** How long do you have? In minutes, with coming in, talking and everything. */
export const LENGTHS = {
  35: { tennet: false, sunday: false, frost: false, clouds: false, check: false, talk: false },
  45: { tennet: false, sunday: true, frost: false, clouds: true, check: true, talk: false },
  60: { tennet: false, sunday: true, frost: true, clouds: true, check: true, talk: true },
} as const satisfies Record<number, Parts>;
export type Length = keyof typeof LENGTHS;

export const DEBRIEF_CARDS = ['clocks', 'choice', 'money', 'auction', 'bill', 'left'] as const;
export type DebriefCard = (typeof DEBRIEF_CARDS)[number];
/** To these the game has an answer of its own, which comes after the talking. */
const WITH_ANSWER: readonly DebriefCard[] = ['clocks', 'money', 'auction', 'bill'];
const ANSWER = '-answer';

/** The card on the wall during a stage of the closing talk, and whether our answer is on it. */
export const cardOf = (stage: string): { card: DebriefCard; answered: boolean } => ({
  card: stage.replace(ANSWER, '') as DebriefCard,
  answered: stage.endsWith(ANSWER),
});

/** Stages in which the listeners say what they have heard. */
export const TURNS = ['swap', 'last'] as const;
export type Turn = (typeof TURNS)[number];

const ASK: readonly Stage[] = [{ id: 'open', seconds: 25 }, { id: 'shown', read: 15 }];
const AUCTION: readonly Stage[] = [{ id: 'request', read: 20 }, { id: 'open', seconds: 75 }];
/** The clock of `run` is set by the engine: it depends on the number of hours. */
const HOLD: readonly Stage[] = [{ id: 'ready', read: 20 }, { id: 'run', seconds: 1, follows: true }];
const RING: readonly Stage[] = [{ id: 'ring', seconds: 12, follows: true }, { id: 'shown', read: 15 }];
const show = (read: number): readonly Stage[] => [{ id: 'show', read }];

export function buildScript(parts: Parts): Beat[] {
  const beats: Beat[] = [];
  let section: Section = 'start';
  let season: Season | null = null;
  let round: DayId | null = null;
  const add = (kind: Kind, what: string | null, stages: readonly Stage[], more: Partial<Pick<Beat, 'day' | 'q'>> = {}) => {
    beats.push({ id: what ? `${kind}:${what}` : kind, kind, section, round, season, day: null, q: null, ...more, stages });
  };
  const ask = (q: QuestionId, kind: Kind = 'question', stages = ASK) => add(kind, q, stages, { q, day: round });
  /** A step on the day of this round itself. */
  const today = (kind: Kind, stages: readonly Stage[]) => add(kind, round, stages, { day: round });
  const begin = (day: DayId) => {
    round = day;
    season = DAYS[day].season;
  };
  const deliver = () => {
    today('hold', HOLD);
    today('result', show(20));
  };

  // The lobby always waits: only the game master knows when everybody is in.
  add('lobby', null, [{ id: 'open' }]);
  add('warmup', null, [{ id: 'story', read: 15 }, { id: 'cook', read: 20 }, { id: 'letgo', seconds: 7, follows: true }, { id: 'dark', read: 12 }]);
  add('meet', null, show(35));

  // Level 1. A promise in an auction, a call before the day-ahead market closes, and keeping your word.
  section = 'ahead';
  season = 'winter';
  add('level', 'ahead', show(30));
  add('who', season, ASK);
  add('auction', season, AUCTION);
  ask('cheapest');
  add('award', season, show(25));

  begin('evening');
  today('call', RING);
  ask('early');
  deliver();

  if (parts.tennet) {
    begin('tennet');
    today('call', [{ id: 'tennet', seconds: 12, follows: true }, ...RING]);
    ask('latest');
    deliver();
  }

  if (parts.sunday) {
    begin('sunday');
    add('story', 'summer', show(15));
    add('auction', 'summer', AUCTION);
    add('award', 'summer', show(20));
    today('call', RING);
    deliver();
  }

  round = null;
  season = 'winter';
  add('done', 'ahead', show(30));

  // Level 2. The market has closed, something changes, and first the room has to find out what
  // that means. The card with the goal and the actions would give it away, so that comes after.
  section = 'intra';
  add('gate', null, show(15));

  begin('eagles');
  today('surprise', show(20));
  ask('late', 'debate', [{ id: 'open', seconds: 25 }, { id: 'talk', seconds: 40 }, { id: 'again', seconds: 20 }, { id: 'shown', read: 45 }]);
  add('level', 'intra', show(30));
  today('order', [{ id: 'example', read: 30 }, { id: 'open', seconds: 75 }]);
  today('match', [{ id: 'inside', read: 15 }, { id: 'both', read: 20 }]);
  ask('spread');
  deliver();

  if (parts.frost) {
    begin('frost');
    today('surprise', show(15));
    today('order', [{ id: 'open', seconds: 60 }]);
    ask('noord');
    today('match', [{ id: 'both', read: 20 }]);
    deliver();
  }

  if (parts.clouds) {
    begin('clouds');
    today('surprise', show(15));
    today('order', [{ id: 'open', seconds: 60 }]);
    today('match', [{ id: 'both', read: 20 }]);
    deliver();
  }

  round = null;
  season = 'winter';
  add('done', 'intra', show(30));

  section = 'end';
  season = null;
  if (parts.check) for (const q of CHECKS) ask(q, 'again');
  add('explain', null, [
    { id: 'ready', read: 20 }, { id: 'first', seconds: 45, follows: true }, { id: 'swap', seconds: 20, follows: true },
    { id: 'second', seconds: 45, follows: true }, { id: 'last', seconds: 20, follows: true }, { id: 'shown', read: 20 },
  ]);
  add('final', null, [{ id: 'room', read: 20 }, { id: 'names', read: 15 }]);
  // Nobody can say how long a good conversation takes, so these cards wait for the game master.
  // What is only a rule of this game, everybody has to hear.
  const cards = DEBRIEF_CARDS.filter((card) => parts.talk || ['clocks', 'choice', 'left'].includes(card));
  add('debrief', null, cards.flatMap((card) => (WITH_ANSWER.includes(card) ? [{ id: card }, { id: `${card}${ANSWER}` }] : [{ id: card }])));
  add('reality', null, [{ id: 'show' }]);
  return beats;
}

/** What the game master can cut short: this round, or the whole level. */
export type Jump = 'round' | 'level';

/**
 * Where a jump leads, as an index in the script; null when there is nothing to cut short.
 * A round ends at the next round or at the result of the level; a level always ends at its
 * result. Before and after the levels a "round" is one kind of step, for example the warm-up.
 * The auction of the first level belongs to no round: everything after it builds on the contracts.
 */
export function jumpTo(script: readonly Beat[], from: number, jump: Jump): number | null {
  const { kind, section, round } = script[from]!;
  if (kind === 'lobby') return null;
  const first = (test: (b: Beat) => boolean): number | null => {
    const i = script.findIndex((b, index) => index > from && test(b));
    return i < 0 ? null : i;
  };
  const level = section === 'ahead' || section === 'intra';
  if (jump === 'level') {
    if (kind === 'done' || section === 'end') return null;
    return first((b) => (level ? b.kind === 'done' : b.section !== section));
  }
  if (!level) return first((b) => b.kind !== kind);
  return round === null ? null : first((b) => b.round !== round);
}

/** Seconds a step takes: the clocks, which often stop early because everybody is ready, and the time to read and talk. */
export function lengthOf(beat: Beat): number {
  return beat.stages.reduce((sum, { id, seconds = 0, read = 0 }) => sum + (beat.kind === 'hold' && id === 'run' ? 14 : beat.kind === 'order' ? seconds : seconds * 0.7) + read, 0);
}

export const minutesOf = (beats: readonly Beat[]): number => Math.round(beats.reduce((sum, b) => sum + lengthOf(b), 0) / 60);
