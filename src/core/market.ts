/**
 * Pure market maths. No timers, no network, no randomness: the same input always
 * gives the same output, so every rule players are taught can be unit-tested.
 *
 * Units: power in whole MW, prices in EUR/MWh, one market hour per problem unless
 * stated otherwise (so MW and MWh have the same number, as in the workshop deck).
 */

export type Side = 'sell' | 'buy';

/**
 * Which way the grid is overloaded.
 * - `offtake`: too much consumption behind the substation (winter evening).
 * - `feedIn`: too much generation behind the substation (sunny afternoon).
 * The names are those of the public GOPACS Auctions API.
 */
export type CongestionDirection = 'offtake' | 'feedIn';

/** A bid with one price. `seq` is the order of arrival and breaks price ties. */
export interface Offer {
  id: string;
  areaId: string;
  mw: number;
  price: number;
  seq: number;
}

/** Part (or all) of an offer that was selected. */
export interface Fill {
  offerId: string;
  mw: number;
  price: number;
}

/**
 * The side that relieves congestion INSIDE the congested area.
 * Offtake congestion: consume less or generate more there, which is a sell order.
 * Feed-in congestion: consume more or generate less there, which is a buy order.
 * The counter bid outside the area is always the opposite side.
 */
export function reliefSide(direction: CongestionDirection): Side {
  return direction === 'offtake' ? 'sell' : 'buy';
}

export function oppositeSide(side: Side): Side {
  return side === 'sell' ? 'buy' : 'sell';
}

/**
 * Merit order: best for the system operator first.
 * Sellers are paid, so cheap first. Buyers pay, so high first.
 * Equal prices: whoever came first.
 */
export function meritOrder<T extends Offer>(offers: readonly T[], side: Side): T[] {
  return [...offers].sort(
    (a, b) => (side === 'sell' ? a.price - b.price : b.price - a.price) || a.seq - b.seq,
  );
}

/** Sum of selected MW. */
export function totalMw(fills: readonly { mw: number }[]): number {
  return fills.reduce((sum, f) => sum + f.mw, 0);
}

/** Sum of MW x price, for one hour. */
export function totalValue(fills: readonly Fill[]): number {
  return fills.reduce((sum, f) => sum + f.mw * f.price, 0);
}

/**
 * Take offers in the given order until `need` MW is reached. The last one taken may
 * be used partly. `capByArea` limits how much may be taken per area; an area that is
 * not listed has no limit.
 */
export function fillInOrder<T extends Offer>(
  ordered: readonly T[],
  need: number,
  capByArea?: Readonly<Record<string, number>>,
): Fill[] {
  const used: Record<string, number> = {};
  const fills: Fill[] = [];
  let left = need;
  for (const offer of ordered) {
    if (left <= 0) break;
    const cap = capByArea?.[offer.areaId];
    const room = cap === undefined ? Infinity : Math.max(0, cap - (used[offer.areaId] ?? 0));
    const mw = Math.min(offer.mw, left, room);
    if (mw <= 0) continue;
    used[offer.areaId] = (used[offer.areaId] ?? 0) + mw;
    fills.push({ offerId: offer.id, mw, price: offer.price });
    left -= mw;
  }
  return fills;
}

// ---------------------------------------------------------------------------
// GOPACS Auctions: a contract for the best bids
// ---------------------------------------------------------------------------

export interface FlexRequest {
  areaId: string;
  direction: CongestionDirection;
  /** Controllable power asked for, in MW. */
  mw: number;
  /** A bid must be able to keep going for at least this long. */
  minHours: number;
}

/** `price` is the fee per MWh each time the contract is called. */
export interface ContractBid extends Offer {
  direction: CongestionDirection;
  maxHours: number;
}

export type Misfit = 'area' | 'direction' | 'hours';

/** Why a bid cannot serve the request at all, whatever its price; null when it fits. */
export function misfit(request: FlexRequest, bid: ContractBid): Misfit | null {
  if (bid.areaId !== request.areaId) return 'area';
  if (bid.direction !== request.direction) return 'direction';
  if (bid.maxHours < request.minHours) return 'hours';
  return null;
}

export interface AuctionResult {
  /** Winning bids, best first. */
  won: string[];
  mw: number;
  /** Highest fee that still won, or null when nothing fitted. */
  limit: number | null;
}

/**
 * First: does it fit? Then: what does it cost? Whole bids are taken, cheapest first,
 * until the request is covered, so the last one may go a little over. Every winner is
 * paid the fee it asked. GOPACS does not publish how operators weigh bids; this is the
 * simplest rule that keeps "the cheapest does not always win" true.
 */
export function awardAuction(request: FlexRequest, bids: readonly ContractBid[]): AuctionResult {
  const won: ContractBid[] = [];
  let mw = 0;
  for (const bid of meritOrder(bids.filter((b) => misfit(request, b) === null), 'sell')) {
    if (mw >= request.mw) break;
    won.push(bid);
    mw += bid.mw;
  }
  return { won: won.map((b) => b.id), mw, limit: won.at(-1)?.price ?? null };
}

// ---------------------------------------------------------------------------
// Redispatch
// ---------------------------------------------------------------------------

export interface RedispatchProblem {
  /** The congested area. */
  areaId: string;
  direction: CongestionDirection;
  /** Overload to remove, in MW. */
  mw: number;
  /**
   * Free room for the counter bid per other area, in MW. The counter bid pushes the
   * load of ITS area the opposite way, so an area without room must not be used:
   * that would only move the congestion. Areas not listed are unrestricted.
   */
  roomByArea?: Readonly<Record<string, number>>;
}

export interface RedispatchResult {
  sells: Fill[];
  buys: Fill[];
  /** MW actually matched. Relief and counter volume are always equal. */
  mw: number;
  /** MW of overload that could not be solved. */
  unsolvedMw: number;
  sellValue: number;
  buyValue: number;
  /** What the system operator pays: the spread between sell and buy orders. */
  spread: number;
  /** Counter bids that were better priced but skipped because their area is full. */
  blockedOfferIds: string[];
}

/**
 * Match relief orders inside the congested area with equal counter orders outside it,
 * at the lowest cost for the system operator.
 *
 * Offers can be used partly, so taking each side in merit order is optimal: on the
 * relief side there is one area, and on the counter side the per-area limits do not
 * change that the best-priced remaining MW is always the right next one to take.
 */
export function matchRedispatch(problem: RedispatchProblem, sells: readonly Offer[], buys: readonly Offer[]): RedispatchResult {
  const relief = reliefSide(problem.direction);
  const reliefOffers = (relief === 'sell' ? sells : buys).filter((o) => o.areaId === problem.areaId);
  const counterOffers = (relief === 'sell' ? buys : sells).filter((o) => o.areaId !== problem.areaId);

  const reliefOrder = meritOrder(reliefOffers, relief);
  const counterOrder = meritOrder(counterOffers, oppositeSide(relief));

  // Both sides must be equal, so the scarcer side decides the volume.
  const reliefAvailable = totalMw(fillInOrder(reliefOrder, problem.mw));
  const counterAvailable = totalMw(fillInOrder(counterOrder, problem.mw, problem.roomByArea));
  const mw = Math.min(reliefAvailable, counterAvailable);

  const reliefFills = fillInOrder(reliefOrder, mw);
  const counterFills = fillInOrder(counterOrder, mw, problem.roomByArea);

  const taken = new Map(counterFills.map((f) => [f.offerId, f.mw]));
  const lastTaken = counterOrder.findLastIndex((o) => taken.has(o.id));
  const blockedOfferIds = counterOrder
    .filter((o, i) => i < lastTaken && (taken.get(o.id) ?? 0) < o.mw)
    .map((o) => o.id);

  const sellFills = relief === 'sell' ? reliefFills : counterFills;
  const buyFills = relief === 'sell' ? counterFills : reliefFills;
  const sellValue = totalValue(sellFills);
  const buyValue = totalValue(buyFills);
  return {
    sells: sellFills,
    buys: buyFills,
    mw,
    unsolvedMw: problem.mw - mw,
    sellValue,
    buyValue,
    spread: sellValue - buyValue,
    blockedOfferIds,
  };
}

/** Two orders that hold each other in balance. */
export interface Link {
  sellId: string;
  buyId: string;
  mw: number;
}

/**
 * Pairs the MW of both sides, best with best. In reality the whole set is matched at
 * once; the pairs only show players that every MW here has a counterpart elsewhere.
 */
export function linkPartners(result: Pick<RedispatchResult, 'sells' | 'buys'>): Link[] {
  const links: Link[] = [];
  const sells = result.sells.map((f) => ({ ...f }));
  const buys = result.buys.map((f) => ({ ...f }));
  while (sells[0] && buys[0]) {
    const mw = Math.min(sells[0].mw, buys[0].mw);
    links.push({ sellId: sells[0].offerId, buyId: buys[0].offerId, mw });
    if ((sells[0].mw -= mw) <= 0) sells.shift();
    if ((buys[0].mw -= mw) <= 0) buys.shift();
  }
  return links;
}
