import { HOUR_MS } from './engine';
import type { ClientMsg } from './protocol';
import { QUESTIONS } from './questions';
import type { Random } from './random';
import { helpingMove, MOVES, placeFor, type Action } from './scenario';
import type { PlayerView } from './view';

/**
 * Players for tests, the demo and the load test. They see what a phone sees and send what
 * a phone sends, nothing else.
 */
export interface Style {
  /** Chance of a right answer, before the game and during it. */
  knew: number;
  knows: number;
  /** Profit asked in the auction and for orders. */
  margin: (random: Random) => number;
  /** Chance of doing nothing in a step. */
  idle: number;
  /** Part of each own hour that the button is held. */
  holds: number;
}

export const CAREFUL: Style = { knew: 0.35, knows: 0.7, margin: (r) => r.int(2, 8) * 10, idle: 0, holds: 1 };
export const RANDOM: Style = { knew: 0.3, knows: 0.4, margin: (r) => r.int(0, 15) * 10, idle: 0.1, holds: 0.9 };
export const SILENT: Style = { knew: 0, knows: 0, margin: () => 30, idle: 1, holds: 0 };

export interface Act {
  /** Milliseconds from now. */
  after: number;
  msg: ClientMsg;
}

/** What a player does when a new moment begins. `short` is the side that lacks orders, for bots that watch the big screen. */
export function actsFor(view: PlayerView, random: Random, style: Style, now: number, short: Action | null = null): Act[] {
  const { at, kind, stage, season } = view;
  if (view.hold) {
    return view.hold.hours.filter((h) => h.mine).flatMap((hour) => {
      const start = Math.max(0, hour.startsAt - now + random.int(-600, 300));
      return [
        { after: start, msg: { t: 'hold', down: true } },
        { after: Math.max(1, start + (HOUR_MS + 500) * style.holds), msg: { t: 'hold', down: false } },
      ] satisfies Act[];
    });
  }
  if (random.next() < style.idle) return [];
  const after = random.int(1500, 9000);
  const pickFor = (q: keyof typeof QUESTIONS, options: readonly number[], chance: number): number => {
    const { right } = QUESTIONS[q];
    return random.next() < chance ? right : random.pick(options.filter((o) => o !== right));
  };

  if (view.checks) {
    return [
      ...view.checks.map(({ q, options }, i): Act => ({ after: after + i * 1200, msg: { t: 'answer', at, q, pick: pickFor(q, options, style.knew) } })),
      { after: after + 4000, msg: { t: 'hold', down: true } },
      { after: after + 6500, msg: { t: 'hold', down: false } },
    ];
  }
  if (kind === 'warmup' && stage === 'cook') return [{ after: after / 3, msg: { t: 'hold', down: true } }];
  if (kind === 'warmup' && stage === 'letgo') return [{ after: random.int(300, 3500), msg: { t: 'hold', down: false } }];
  if (view.ask && view.ask.right === null) return [{ after, msg: { t: 'answer', at, pick: pickFor(view.ask.q, view.ask.options, style.knows) } }];
  if (view.tapped && stage === 'open') {
    const right = helpingMove(season!);
    const first = random.next() < style.knows ? right : random.int(0, MOVES.length - 1);
    const tap = (pick: number, wait: number): Act => ({ after: wait, msg: { t: 'answer', at, pick } });
    return first === right ? [tap(right, after)] : [tap(first, after), tap(right, after + 1500)];
  }
  if (view.bid && stage === 'open') {
    const { mode, choices, now: current } = view.bid;
    const free = choices.filter((c) => !c.busy).map((c) => c.action);
    const action = current.action ?? (short && free.includes(short) ? short : random.pick(free));
    const margin = style.margin(random);
    const move = MOVES.findIndex((m) => m.action === action && m.place === placeFor(season!, action));
    return [
      // Without help some people first press what helped last time.
      { after, msg: { t: 'answer', at, pick: current.action || random.next() < style.knows ? move : helpingMove('winter') } },
      { after, msg: { t: 'bid', at, action, margin: Math.max(0, margin - 10), final: false } },
      { after: mode === 'contract' ? after + 1000 : after, msg: { t: 'bid', at, action, margin, final: true } },
    ];
  }
  if (view.ringing) return [{ after: Math.min(after, 5000), msg: { t: 'accept', at } }];
  if (kind === 'explain' && (stage === 'swap' || stage === 'last') && view.heard === null) {
    const forgot = random.int(0, 4);
    return [{ after, msg: { t: 'heard', items: [0, 1, 2, 3].filter((i) => i !== forgot) } }];
  }
  return [];
}
