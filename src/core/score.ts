import { contractCost, offerId, orderCost, shareOf, ticketsOf } from './engine';
import { QUESTIONS, type QuestionId } from './questions';
import { SEASONS, type DayId, type Season } from './scenario';
import type { Beat } from './script';
import { MARGIN, type Player, type State } from './state';

/** Points for good judgement, never for good cards or fast fingers. */
export const POINTS = { bid: 100, right: 50, tried: 10, deliver: 50 } as const;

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

export interface Item {
  got: number;
  of: number;
}

/** A judged price with everything needed to explain it. */
export interface BidResult {
  price: number;
  own: number;
  /**
   * The best price that would have won. For a winner that is just below the first one out;
   * for the others it is the last one in.
   */
  limit: number;
  chosen: boolean;
  /** Null when nothing could be won with this customer. */
  points: number | null;
}

function judge(price: number, own: number, chosen: boolean, selling: boolean, won: number[], lost: number[]): BidResult | null {
  if (won.length === 0) return null;
  const [last, best] = selling ? [Math.max(...won), Math.min(...lost) - MARGIN.step] : [Math.min(...won), Math.max(...lost) + MARGIN.step];
  let limit = last;
  if (chosen && lost.length > 0) limit = selling ? Math.max(last, best) : Math.min(last, best);
  return { price, own, limit, chosen, points: bidPoints(price, limit, own, chosen, selling) };
}

export function contractResult(s: State, season: Season, seat: number): BidResult | null {
  const state = s.seasons[season];
  const bid = state?.bids[seat];
  if (!state || !bid || state.limit === null) return null;
  const prices = (chosen: boolean) =>
    Object.entries(state.bids).flatMap(([other, b]) => (state.won.includes(Number(other)) === chosen ? [b.price] : []));
  return judge(bid.price, contractCost(seat, SEASONS[season].action), state.won.includes(seat), true, prices(true), prices(false));
}

export function orderResult(s: State, dayId: DayId, seat: number): BidResult | null {
  const day = s.days[dayId];
  const order = day?.orders[seat];
  if (!day?.match || !order) return null;
  const selling = order.action === 'less';
  const fills = new Set((selling ? day.match.sells : day.match.buys).map((f) => f.offerId));
  const prices = (chosen: boolean) =>
    Object.entries(day.orders).flatMap(([other, o]) => (o.action === order.action && fills.has(offerId(Number(other))) === chosen ? [o.price] : []));
  return judge(order.price, orderCost(seat, order.action), fills.has(offerId(seat)), selling, prices(true), prices(false));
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
 * Adds up what has been revealed so far; `shown` tells whether the result of a beat may
 * be known. Only decisions this player could still take count.
 */
export function tallyOf(s: State, script: readonly Beat[], player: Player, shown: (index: number) => boolean): Tally {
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
    if (!shown(index)) return;
    if (beat.kind === 'award') {
      addBid(contractResult(s, beat.season!, player.seat), decidedAt(`auction:${beat.season}`));
    } else if (beat.kind === 'match') {
      addBid(orderResult(s, beat.day!, player.seat), decidedAt(`order:${beat.day}`));
    } else if (beat.kind === 'question' || beat.kind === 'debate' || beat.kind === 'again') {
      add(tally.know, index, answerPoints(beat.q!, s.answers[answerKey(beat)]?.[player.id]), POINTS.right);
    } else if (beat.kind === 'hold') {
      const share = deliveredShare(s, beat.day!, player.seat);
      if (share !== null) add(tally.deliver, index, POINTS.deliver * share, POINTS.deliver);
    }
  });
  const got = tally.market.got + tally.know.got + tally.deliver.got;
  const of = tally.market.of + tally.know.of + tally.deliver.of;
  tally.score = of === 0 ? 0 : Math.round((100 * got) / of);
  return tally;
}
