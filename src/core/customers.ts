/**
 * Every player is a congestion service provider (CSP) with two customers, one on each
 * side of town: one that can take LESS from the grid and one that can take MORE. So
 * nobody is ever in the wrong place with nothing to do, and the question "who can help
 * here?" always has an answer on the player's own phone.
 */

export type LessKind = 'ferry' | 'office' | 'icerink' | 'hotel' | 'pool' | 'datacentre' | 'bakery' | 'zoo';
export type MoreKind = 'buses' | 'greenhouse' | 'pumps' | 'coldstore' | 'battery' | 'terminal' | 'brewery' | 'cocoa';

export interface Customer<Kind extends string = string> {
  kind: Kind;
  /** Flexible power in MW, always offered as a whole. */
  mw: number;
  /**
   * What it costs the customer to change its plan, in EUR per MWh, on top of the power
   * price. One number decides everything the player needs to know:
   *   contract (called before the day-ahead market closes): break-even = cost
   *   redispatch, less from the grid (sell order):          break-even = power price + cost
   *   redispatch, more from the grid (buy order):           break-even = power price - cost
   */
  cost: number;
}

export interface Pair {
  less: Customer<LessKind>;
  more: Customer<MoreKind>;
}

const pair = (less: LessKind, mw: number, cost: number, more: MoreKind, moreMw: number, moreCost: number): Pair => ({
  less: { kind: less, mw, cost },
  more: { kind: more, mw: moreMw, cost: moreCost },
});

/**
 * Each pair holds 4 MW and the two costs add up to 110: whoever has a cheap customer on
 * one side has an expensive one on the other. Simulated games show that the cards then
 * explain only a few percent of the differences in score.
 */
export const PAIRS: readonly Pair[] = [
  pair('ferry', 2, 40, 'brewery', 2, 70),
  pair('office', 1, 50, 'buses', 3, 60),
  pair('icerink', 3, 50, 'pumps', 1, 60),
  pair('hotel', 2, 60, 'greenhouse', 2, 50),
  pair('pool', 1, 60, 'coldstore', 3, 50),
  pair('datacentre', 3, 70, 'terminal', 1, 40),
  pair('zoo', 2, 70, 'battery', 2, 40),
  pair('office', 1, 80, 'greenhouse', 3, 30),
  pair('icerink', 3, 80, 'cocoa', 1, 30),
  pair('hotel', 2, 90, 'buses', 2, 20),
  pair('bakery', 1, 90, 'coldstore', 3, 20),
  pair('bakery', 3, 100, 'battery', 1, 10),
];

/** Order in which pairs are dealt, chosen so that any first few seats hold a fair mix. */
const DEAL = [5, 2, 9, 0, 7, 11, 3, 8, 1, 6, 10, 4];

export function pairOfSeat(seat: number): Pair {
  return PAIRS[DEAL[seat % DEAL.length]!]!;
}
