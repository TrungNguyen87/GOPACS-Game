import type { QuestionId } from './questions';
import { CHECKS } from './questions';
import type { DayId, Season } from './scenario';

/**
 * A game is one fixed list of beats, each with one or more stages. A stage with
 * `seconds` ends by itself (or when everybody is done); all others wait for the
 * facilitator. Nothing else decides what happens next.
 */
export type Kind =
  | 'lobby' | 'warmup' | 'meet' | 'who' | 'auction' | 'award' | 'call' | 'question' | 'debate' | 'gate'
  | 'order' | 'match' | 'hold' | 'result' | 'story' | 'again' | 'explain' | 'final' | 'debrief' | 'reality';

export type Chapter = 'start' | 'winter' | 'winter1' | 'winter2' | 'summer' | 'end';

export interface Stage {
  id: string;
  seconds?: number;
}

export interface Beat {
  /** Unique, for example `order:winter1`. */
  id: string;
  kind: Kind;
  chapter: Chapter;
  season: Season | null;
  day: DayId | null;
  q: QuestionId | null;
  stages: readonly Stage[];
}

/** What the facilitator can switch on and off. */
export interface Parts {
  /** Winter day 2: TenneT calls too, and a neighbouring district is full. */
  winter2: boolean;
  /** The mirror image: too much solar power on the same cable. */
  summer: boolean;
  /** Three questions, on the phones in the lobby and again at the end. */
  check: boolean;
}

export const ALL_PARTS: Parts = { winter2: true, summer: true, check: true };

export const DEBRIEF_CARDS = ['clocks', 'money', 'auction', 'choice', 'bill', 'left'] as const;
export type DebriefCard = (typeof DEBRIEF_CARDS)[number];

const ASK = [{ id: 'open', seconds: 25 }, { id: 'shown' }];
/** The clock of `run` is set by the engine: it depends on the number of hours. */
const HOLD = [{ id: 'partners' }, { id: 'run', seconds: 1 }];

export function buildScript(parts: Parts): Beat[] {
  const beats: Beat[] = [];
  let chapter: Chapter = 'start';
  let season: Season | null = null;
  let day: DayId | null = null;
  const add = (kind: Kind, stages: readonly Stage[], q: QuestionId | null = null) => {
    const what = q ?? day ?? season;
    beats.push({ id: what ? `${kind}:${what}` : kind, kind, chapter, season, day, q, stages });
  };

  add('lobby', [{ id: 'open' }]);
  add('warmup', [{ id: 'story' }, { id: 'cook', seconds: 20 }, { id: 'letgo', seconds: 7 }, { id: 'dark' }]);
  add('meet', [{ id: 'show' }]);

  chapter = season = 'winter';
  add('who', ASK);
  add('auction', [{ id: 'open', seconds: 75 }]);
  add('question', ASK, 'cheapest');
  add('award', [{ id: 'show' }]);

  chapter = day = 'winter1';
  add('call', [{ id: 'ring', seconds: 12 }, { id: 'shown' }]);
  add('question', ASK, 'early');
  add('gate', [{ id: 'gate' }, { id: 'surprise' }]);
  add('debate', [{ id: 'open', seconds: 25 }, { id: 'talk', seconds: 40 }, { id: 'again', seconds: 20 }, { id: 'shown' }], 'late');
  add('order', [{ id: 'example' }, { id: 'open', seconds: 75 }]);
  add('match', [{ id: 'inside' }, { id: 'both' }]);
  add('question', ASK, 'spread');
  add('hold', HOLD);
  add('result', [{ id: 'show' }]);

  // From here on the help fades and the pace goes up.
  if (parts.winter2) {
    chapter = day = 'winter2';
    add('call', [{ id: 'tennet', seconds: 12 }, { id: 'ring', seconds: 12 }]);
    add('question', ASK, 'latest');
    add('gate', [{ id: 'surprise' }]);
    add('order', [{ id: 'open', seconds: 60 }]);
    add('question', ASK, 'noord');
    add('match', [{ id: 'both' }]);
    add('hold', HOLD);
    add('result', [{ id: 'show' }]);
  }

  if (parts.summer) {
    chapter = season = 'summer';
    day = null;
    add('story', [{ id: 'show' }]);
    add('auction', [{ id: 'open', seconds: 75 }]);
    add('award', [{ id: 'show' }]);
    day = 'summer';
    add('call', [{ id: 'ring', seconds: 12 }, { id: 'shown' }]);
    add('gate', [{ id: 'surprise' }]);
    add('order', [{ id: 'open', seconds: 60 }]);
    add('match', [{ id: 'both' }]);
    add('hold', HOLD);
    add('result', [{ id: 'show' }]);
  }

  chapter = 'end';
  season = day = null;
  if (parts.check) for (const q of CHECKS) add('again', ASK, q);
  add('explain', [{ id: 'ready' }, { id: 'first', seconds: 45 }, { id: 'swap', seconds: 20 }, { id: 'second', seconds: 45 }, { id: 'last', seconds: 20 }, { id: 'shown' }]);
  add('final', [{ id: 'room' }, { id: 'names' }]);
  add('debrief', DEBRIEF_CARDS.map((id) => ({ id })));
  add('reality', [{ id: 'show' }]);
  return beats;
}
