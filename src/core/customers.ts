import type { Season } from './scenario';

/**
 * Every player is a congestion service provider (CSP) with two customers, one in Kadijk
 * and one in Hemweg. Both can take LESS from the grid or MORE, so there is always a
 * wrong button to press; but nobody is ever in the wrong place with nothing to do.
 */

export type KadijkKind = 'ferry' | 'office' | 'icerink' | 'hotel' | 'pool' | 'datacentre' | 'bakery' | 'zoo';
export type HemwegKind = 'buses' | 'greenhouse' | 'pumps' | 'coldstore' | 'battery' | 'terminal' | 'brewery' | 'cocoa';
export type CustomerKind = KadijkKind | HemwegKind;

/** One customer in one season. */
export interface Customer {
  kind: CustomerKind;
  /** Flexible power in MW, always offered as a whole. */
  mw: number;
  /**
   * What it costs the customer to change its plan, in EUR per MWh. One number decides
   * everything the player needs to know:
   *   contract (called before the day-ahead market closes): break-even = cost
   *   redispatch, less from the grid (sell order):          break-even = power price + cost
   *   redispatch, more from the grid (buy order):           break-even = power price - cost
   */
  cost: number;
}

export interface Pair {
  kadijk: Customer;
  hemweg: Customer;
}

const pair = (kadijk: KadijkKind, mw: number, cost: number, hemweg: HemwegKind, otherMw: number, otherCost: number): Pair => ({
  kadijk: { kind: kadijk, mw, cost },
  hemweg: { kind: hemweg, mw: otherMw, cost: otherCost },
});

/**
 * The cards in winter. Each pair holds 3 MW and the two costs add up to 110: whoever has a
 * cheap customer on one side has an expensive one on the other. In summer the two costs
 * change places, so that others get their chance in the auction. Nobody has more than 2 MW,
 * so that it takes many people to relieve the cable. Simulated games show that the cards
 * then explain only a few percent of the differences in score.
 */
export const PAIRS: readonly Pair[] = [
  pair('ferry', 2, 40, 'brewery', 1, 70),
  pair('office', 1, 50, 'buses', 2, 60),
  pair('icerink', 2, 50, 'pumps', 1, 60),
  pair('hotel', 1, 60, 'greenhouse', 2, 50),
  pair('pool', 1, 60, 'coldstore', 2, 50),
  pair('datacentre', 2, 70, 'terminal', 1, 40),
  pair('zoo', 1, 70, 'battery', 2, 40),
  pair('office', 1, 80, 'greenhouse', 2, 30),
  pair('icerink', 2, 80, 'cocoa', 1, 30),
  pair('hotel', 1, 90, 'buses', 2, 20),
  pair('bakery', 2, 90, 'coldstore', 1, 20),
  pair('bakery', 2, 100, 'battery', 1, 10),
];

/** Order in which pairs are dealt, chosen so that any first few seats hold a fair mix. */
const DEAL = [5, 2, 9, 0, 7, 11, 3, 8, 1, 6, 10, 4];

export function pairOfSeat(seat: number, season: Season): Pair {
  const { kadijk, hemweg } = PAIRS[DEAL[seat % DEAL.length]!]!;
  if (season === 'winter') return { kadijk, hemweg };
  return { kadijk: { ...kadijk, cost: hemweg.cost }, hemweg: { ...hemweg, cost: kadijk.cost } };
}
