import { HOUR_MS } from './engine';
import type { ClientMsg } from './protocol';
import { QUESTIONS } from './questions';
import type { Random } from './random';
import { helpingMove, MOVES, placeFor, type Action, type Season } from './scenario';
import { MARGIN } from './state';
import type { PhoneBid, PlayerView } from './view';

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
  /** A trader decides at the last moment, with the phone as it looks then. */
  msg: ClientMsg | ((view: PlayerView) => ClientMsg | null);
}

/** Carries out what is due; a phone that has moved on in the meantime is left alone. */
export function perform({ msg }: Act, view: PlayerView | null, at: string, send: (msg: ClientMsg) => void): void {
  if (typeof msg !== 'function') send(msg);
  else if (view?.at === at) {
    const now = msg(view);
    if (now) send(now);
  }
}

/** What a player does when a new moment begins. */
export function actsFor(view: PlayerView, random: Random, style: Style, now: number): Act[] {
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
  if (view.bid?.mode === 'contract') {
    const { action } = view.bid.choices[0]!;
    const margin = style.margin(random);
    // In summer some people first press what helped in winter.
    const move = view.bid.now.action || random.next() < style.knows ? helpingMove(season!) : helpingMove('winter');
    return [
      { after, msg: { t: 'answer', at, pick: move } },
      { after, msg: { t: 'bid', at, action, margin: Math.max(0, margin - 10), final: false } },
      { after: after + 1000, msg: { t: 'bid', at, action, margin, final: true } },
    ];
  }
  if (view.bid) return trade(at, season!, random, style);
  if (view.ringing) return [{ after: Math.min(after, 5000), msg: { t: 'accept', at } }];
  if (view.guess) return [{ after: after / 3, msg: { t: 'guess', at, holds: random.next() < 0.75 } }];
  if (kind === 'explain' && (stage === 'swap' || stage === 'last') && view.heard === null) {
    const forgot = random.int(0, 4);
    return [{ after, msg: { t: 'heard', at, items: [0, 1, 2, 3].filter((i) => i !== forgot) } }];
  }
  return [];
}

/** An order on the side that is short, and later a second look: is it still used? */
function trade(at: string, season: Season, random: Random, style: Style): Act[] {
  const margin = style.margin(random);
  const sensible = random.next() < style.knows;
  const short = ({ book }: PhoneBid): Action => (book!.less.mw <= book!.more.mw ? 'less' : 'more');
  const order = (action: Action, asked: number, final: boolean): ClientMsg => ({ t: 'bid', at, action, margin: asked, final });
  let chosen: Action = 'less';
  const start = random.int(3000, 24_000);
  return [
    {
      after: start,
      msg: ({ bid }) => {
        chosen = sensible ? short(bid!) : random.pick(bid!.choices).action;
        return { t: 'answer', at, pick: MOVES.findIndex((m) => m.action === chosen && m.place === placeFor(season, chosen)) };
      },
    },
    { after: start + 1, msg: () => order(chosen, margin, false) },
    { after: start + random.int(1500, 4000), msg: () => order(chosen, margin, true) },
    {
      after: random.int(32_000, 55_000),
      msg: ({ bid }) => {
        const { book, now } = bid!;
        if (!sensible || !now.action || book!.mine === 'in') return null;
        // Too dear: come down a little. Too few on the other side: go there.
        return book!.mine === 'price' ? order(now.action, Math.max(0, now.margin - 20), true) : order(short(bid!), MARGIN.start, true);
      },
    },
  ];
}
