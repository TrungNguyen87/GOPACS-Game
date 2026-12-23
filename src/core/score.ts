import { contractCost, orderCost, orderOffers, offerId, outcomeOf, seatOf, shareOf, ticketsOf } from './engine';
import { fillInOrder, meritOrder } from './market';
import { QUESTIONS, type QuestionId } from './questions';
import { DAYS, type Action, type DayId, type Level, type Season } from './scenario';
import type { Beat } from './script';
import { MARGIN, type Player, type State } from './state';

/** Points for good judgement, never for good cards or fast fingers. */
export const POINTS = { bid: 100, right: 50, tried: 10, deliver: 50, guess: 10 } as const;

/**
 * How well a price was judged: the part of the possible profit that this company got.
 * No deal, no profit, no points. `limit` is the best price that would have won.
 * Null when the customer's own cost is beyond the limit: then nothing could be won,
 * which is bad luck and not bad judgement, so it does not count.
 */
export function bidPoints(price: number, limit: number, own: number, chosen: boolean, selling: boolean): number | null {
  const possible = selling ? limit - own : own - limit;
  if (possible < 0 || (possible === 0 && !chosen)) return null;
  if (!chosen) return 0;
  const asked = selling ? price - own : own - price;
  return possible === 0 ? POINTS.bid : Math.round((POINTS.bid * asked) / possible);
}

export function answerPoints(q: QuestionId, pick: number | undefined): number {
  if (pick === undefined) return 0;
  return pick === QUESTIONS[q].right ? POINTS.right : POINTS.tried;
}

/** Where the picks for a question are kept; the closing check asks the same question again. */
export const answerKey = (beat: Beat): string => (beat.kind === 'again' ? `${beat.q}2` : beat.q ?? beat.kind);

/** Where the first tap on one of the four buttons is kept. */
export const tapKey = (beat: string): string => `tap:${beat}`;

/** Who has nothing to deliver says beforehand whether the line will hold: 0 is yes, 1 is no. */
export const guessKey = (day: DayId): string => `guess:${day}`;

export interface Item {
  got: number;
  of: number;
}

/** A judged price with everything needed to explain it. */
export interface BidResult {
  /** Null for who stayed out. */
  price: number | null;
  own: number;
  /**
   * The best price that would have won: for a winner until somebody else takes the place,
   * for the others the last one in. Null when nobody won, because the other side was empty.
   */
  limit: number | null;
  chosen: boolean;
  /** A winner without whom there was too little: any price would have won. */
  free: boolean;
  /** Same price as the last one in, but that bid came first. No deal, yet judged as well as the winner's. */
  tied: boolean;
  /** Null when nothing could be won with this customer. */
  points: number | null;
}

/** `won` are the prices that won on this side; `best` is what this winner could have asked (see BestPrices). */
function judge(price: number | null, own: number, chosen: boolean, selling: boolean, won: readonly number[], best: number | null | undefined): BidResult {
  if (won.length === 0) return { price, own, limit: null, chosen, free: false, tied: false, points: null };
  const last = selling ? Math.max(...won) : Math.min(...won);
  let limit = last;
  // Nobody can ask more than the slider allows.
  if (chosen && best != null) limit = selling ? Math.min(best, own + MARGIN.max) : Math.max(best, own - MARGIN.max);
  // There are no points for speed, so being later with the same price costs none.
  const tied = !chosen && price === last;
  return { price, own, limit, chosen, free: chosen && best == null, tied, points: bidPoints(price ?? own, limit, own, chosen || tied, selling) };
}

export function contractResult(s: State, season: Season, seat: number): BidResult | null {
  const state = s.seasons[season];
  const bid = state?.bids[seat];
  // No limit means that the auction has not closed, or that nobody bid at all.
  if (!state || state.limit === null) return null;
  return judge(bid?.price ?? null, contractCost(season, seat), state.won.includes(seat), true, state.won.map((x) => state.bids[x]!.price), state.best[seat]);
}

export type OrderResult = BidResult & {
  action: Action;
  /** MW on the other side, if that is what kept this order out and not its own price. */
  short: number | null;
};

export function orderResult(s: State, dayId: DayId, seat: number): OrderResult | null {
  const day = s.days[dayId];
  if (!day?.match) return null;
  const { sells, buys } = day.match;
  const onSide = (action: Action, price: number | null): OrderResult => {
    const fills = action === 'less' ? sells : buys;
    return { action, short: null, ...judge(price, orderCost(DAYS[dayId].season, seat, action), seat in day.best, action === 'less', fills.map((f) => f.price), day.best[seat]) };
  };
  const order = day.orders[seat];
  if (order) {
    const result = onSide(order.action, order.price);
    // With enough orders on the other side this one would have been used: that is nobody's bad judgement.
    const others = orderOffers(s, dayId);
    const queue = order.action === 'less' ? meritOrder(others.sells, 'sell') : meritOrder(others.buys.filter((o) => seatOf(o.id) !== null), 'buy');
    const good = !result.chosen && fillInOrder(queue, day.needMw).some((f) => f.offerId === offerId(seat));
    return good ? { ...result, short: day.match.mw, points: null } : result;
  }
  // Who stayed out is shown the better of the chances that were there.
  const chance = (r: OrderResult) => (r.points === null || r.limit === null ? 0 : Math.abs(r.limit - r.own));
  const [less, more] = [onSide('less', null), onSide('more', null)];
  return chance(less) >= chance(more) ? less : more;
}

/** Average delivered part over the hours of one day, or null for a day without any. */
export function deliveredShare(s: State, dayId: DayId, seat: number): number | null {
  const day = s.days[dayId];
  const tickets = day?.meter ? ticketsOf(s, dayId, seat) : [];
  return tickets.length === 0 ? null : tickets.reduce((sum, t) => sum + shareOf(day!, seat, t.i), 0) / tickets.length;
}

export interface Tally {
  market: Item;
  know: Item;
  deliver: Item;
  /** 0 to 100: points earned as a part of what was possible since this player came in. */
  score: number;
  /** Judged moments since this player came in, and in the whole game so far. */
  items: number;
  ofItems: number;
}

/**
 * Adds up what has been revealed so far, in the whole game or in one level; `shown` tells
 * whether the result of a beat may be known. Only decisions this player could still take count.
 */
export function tallyOf(s: State, script: readonly Beat[], player: Player, shown: (index: number) => boolean, level: Level | null = null): Tally {
  const tally: Tally = { market: { got: 0, of: 0 }, know: { got: 0, of: 0 }, deliver: { got: 0, of: 0 }, score: 0, items: 0, ofItems: 0 };
  const decidedAt = (id: string) => script.findIndex((b) => b.id === id);
  const add = (item: Item, decided: number, got: number, of: number) => {
    tally.ofItems++;
    if (decided < player.since) return;
    item.got += got;
    item.of += of;
    tally.items++;
  };
  const addBid = (r: BidResult | null, decided: number) => {
    if (r) add(tally.market, decided, r.points ?? 0, r.points === null ? 0 : POINTS.bid);
  };
  script.forEach((beat, index) => {
    if (!shown(index) || (level && beat.section !== level)) return;
    if (beat.kind === 'award') {
      addBid(contractResult(s, beat.season!, player.seat), decidedAt(`auction:${beat.season}`));
    } else if (beat.kind === 'match') {
      addBid(orderResult(s, beat.day!, player.seat), decidedAt(`order:${beat.day}`));
    } else if (beat.kind === 'question' || beat.kind === 'debate' || beat.kind === 'again') {
      // In a part that was skipped nobody has been asked anything.
      const picks = s.answers[answerKey(beat)] ?? {};
      if (Object.keys(picks).length > 0) add(tally.know, index, answerPoints(beat.q!, picks[player.id]), POINTS.right);
    } else if (beat.kind === 'hold') {
      const share = deliveredShare(s, beat.day!, player.seat);
      if (share !== null) add(tally.deliver, index, POINTS.deliver * share, POINTS.deliver);
      const guess = s.answers[guessKey(beat.day!)]?.[player.id];
      if (guess !== undefined) add(tally.know, index, (guess === 0) === outcomeOf(s, beat.day!)?.ok ? POINTS.guess : 0, POINTS.guess);
    }
  });
  const got = tally.market.got + tally.know.got + tally.deliver.got;
  const of = tally.market.of + tally.know.of + tally.deliver.of;
  tally.score = of === 0 ? 0 : Math.round((100 * got) / of);
  return tally;
}
