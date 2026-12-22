import { pairOfSeat, type Customer } from './customers';
import {
  awardAuction, fillInOrder, linkPartners, matchRedispatch, meritOrder, misfit,
  type ContractBid, type FlexRequest, type Offer, type Side,
} from './market';
import {
  CABLE_MW, DAYS, placeFor, POWER_PRICE, PROFILE, REDISPATCH_SHARE, round, scaleFor, SEASONS,
  type Action, type Area, type DayId, type HourWhy, type Season,
} from './scenario';
import { MARGIN, type BestPrices, type DayState, type SeasonState, type State } from './state';

/** The rules of the game on top of the market maths. Changes the state it is given; knows nothing about time or screens. */

export const opposite = (action: Action): Action => (action === 'less' ? 'more' : 'less');
export const offerId = (seat: number): string => `s${seat}`;
/** Seat behind an offer, or null for the decoy and the bid from a full district. */
export const seatOf = (id: string): number | null => (/^s\d+$/.test(id) ? Number(id.slice(1)) : null);
/** The customer of this seat with which an action is useful in this season. */
export const customerOf = (season: Season, seat: number, action: Action): Customer => pairOfSeat(seat, season)[placeFor(season, action)];
export const isComputer = (s: State, seat: number): boolean => s.seats[seat] == null;

/** Price at which a contract call neither earns nor costs anything. */
export const contractCost = (season: Season, seat: number): number => customerOf(season, seat, SEASONS[season].action).cost;

/**
 * The same for a redispatch order. The day-ahead market is over, so the power is already
 * bought: using less means selling it back, using more means buying extra.
 */
export function orderCost(season: Season, seat: number, action: Action): number {
  const { cost } = customerOf(season, seat, action);
  return action === 'less' ? POWER_PRICE + cost : POWER_PRICE - cost;
}

/** A buy price can drop below zero: then the buyer is paid to use more, as in the real market. */
const orderPrice = (season: Season, seat: number, action: Action, margin: number): number =>
  action === 'less' ? orderCost(season, seat, action) + margin : orderCost(season, seat, action) - margin;

const startMargin = (s: State, seat: number): number => (isComputer(s, seat) ? MARGIN.computer : MARGIN.start);

// ---------------------------------------------------------------- season: request, bids, contracts

export function prepareSeason(s: State, season: Season): SeasonState {
  const companies = s.seats.length;
  // It is the same cable in summer, also when more people have come in since.
  const scale = s.seasons.winter?.scale ?? scaleFor(companies);
  return (s.seasons[season] = { scale, mw: companies, bids: {}, out: [], won: [], contracted: 0, limit: null, best: {} });
}

export const cableOf = (season: SeasonState): number => CABLE_MW * season.scale;

export function placeContractBid(s: State, season: Season, seat: number, margin: number, final: boolean, auto = false): void {
  const { action } = SEASONS[season];
  const state = s.seasons[season]!;
  const price = contractCost(season, seat) + margin;
  state.bids[seat] = { action, margin, price, seq: state.bids[seat]?.seq ?? s.seq++, final, auto };
  state.out = state.out.filter((x) => x !== seat);
}

export function openAuction(s: State, season: Season): void {
  s.seats.forEach((player, seat) => {
    if (player === null) placeContractBid(s, season, seat, MARGIN.computer, true, true);
  });
}

export function requestOf(season: Season, state: SeasonState): FlexRequest {
  const plan = SEASONS[season];
  return { areaId: plan.area, direction: plan.direction, mw: state.mw, minHours: plan.minHours };
}

/** All bids in the auction, including the one that does not fit. */
export function contractBids(season: Season, state: SeasonState): ContractBid[] {
  const plan = SEASONS[season];
  const common = { areaId: plan.area, direction: plan.direction };
  const bids: ContractBid[] = Object.entries(state.bids).map(([seat, b]) => ({
    ...common,
    id: offerId(Number(seat)),
    mw: customerOf(season, Number(seat), plan.action).mw,
    price: b.price,
    seq: b.seq,
    maxHours: 4,
  }));
  const { decoy } = plan;
  if (decoy) bids.push({ ...common, id: 'decoy', mw: decoy.mw * state.scale, price: decoy.price, seq: -1, maxHours: decoy.maxHours });
  return bids;
}

/**
 * A winner keeps winning up to the offer with which the others would cover the need on
 * their own. `offers` are only the ones that can be used.
 */
export function bestPrices(offers: readonly Offer[], side: Side, need: number, won: ReadonlySet<string>): BestPrices {
  const order = meritOrder(offers, side);
  const best: BestPrices = {};
  for (const mine of order) {
    if (!won.has(mine.id)) continue;
    let mw = 0;
    const rival = order.find((o) => o !== mine && (mw += o.mw) >= need);
    // At the same price the one who came first goes first.
    const step = rival && rival.seq < mine.seq ? MARGIN.step : 0;
    best[seatOf(mine.id)!] = rival ? rival.price + (side === 'sell' ? -step : step) : null;
  }
  return best;
}

/**
 * The clock stopped. A price somebody chose counts, also when the button was not pressed
 * yet; who did nothing has no bid. Only for a lost phone (`absent`) the computer bids.
 */
export function closeAuction(s: State, season: Season, absent: (seat: number) => boolean): void {
  const state = s.seasons[season]!;
  s.seats.forEach((_, seat) => {
    if (!state.bids[seat] && !state.out.includes(seat) && absent(seat)) placeContractBid(s, season, seat, startMargin(s, seat), true, true);
  });
  const request = requestOf(season, state);
  const bids = contractBids(season, state).filter((b) => misfit(request, b) === null);
  const result = awardAuction(request, bids);
  state.won = result.won.map((id) => seatOf(id)!);
  state.contracted = result.mw;
  state.limit = result.limit;
  state.best = bestPrices(bids, 'sell', request.mw, new Set(result.won));
}

// ---------------------------------------------------------------- day: call, orders, match

export function prepareDay(s: State, day: DayId): DayState {
  const plan = DAYS[day];
  const season = s.seasons[plan.season]!;
  const { action } = SEASONS[plan.season];
  // The operator calls the cheapest contracts first; the last one partly if that is enough.
  const contracts: Offer[] = season.won.map((seat) => ({
    id: offerId(seat), areaId: placeFor(plan.season, action), mw: customerOf(plan.season, seat, action).mw, price: season.bids[seat]!.price, seq: season.bids[seat]!.seq,
  }));
  const call = (mw: number) => fillInOrder(meritOrder(contracts, 'sell'), mw).map((f) => ({ seat: seatOf(f.offerId)!, mw: f.mw }));
  const people = (seats: number[]) => seats.some((seat) => !isComputer(s, seat));

  let callMw = Math.min(season.contracted, round(plan.callShare * season.mw));
  let called = call(callMw);
  if (day === 'winter1' && people(season.won)) {
    // The first call of the game has to reach a real phone.
    while (!people(called.map((c) => c.seat))) called = call(++callMw);
  }
  return (s.days[day] = {
    callMw,
    called,
    accepted: [],
    needMw: round(REDISPATCH_SHARE * s.seats.length),
    orders: {},
    out: [],
    advice: {},
    match: null,
    best: {},
    links: [],
    startsAt: null,
    held: {},
    meter: null,
  });
}

/** A phone starts to ring (again). Computer companies pick up at once. */
export function ring(s: State, day: DayState): void {
  day.accepted = day.called.map((c) => c.seat).filter((seat) => isComputer(s, seat));
}

/** Seats whose customer is already helping under its contract that day. */
export const isCalled = (day: DayState, seat: number): boolean => day.called.some((c) => c.seat === seat);

export function canOrder(s: State, day: DayId, seat: number, action: Action): boolean {
  return !(isCalled(s.days[day]!, seat) && action === SEASONS[DAYS[day].season].action);
}

export function placeOrder(s: State, day: DayId, seat: number, action: Action, margin: number, final: boolean, auto = false): void {
  const state = s.days[day]!;
  const { orders } = state;
  orders[seat] = {
    action, margin, price: orderPrice(DAYS[day].season, seat, action, margin), seq: orders[seat]?.seq ?? s.seq++, final, auto,
  };
  state.out = state.out.filter((x) => x !== seat);
}

/** MW on offer per side. */
export function tanks(s: State, day: DayId): Record<Action, number> {
  const sum = { less: 0, more: 0 };
  for (const [seat, o] of Object.entries(s.days[day]!.orders)) sum[o.action] += customerOf(DAYS[day].season, Number(seat), o.action).mw;
  return sum;
}

/** The side that is short, unless this customer is busy. */
function shortSide(s: State, day: DayId, seat: number, offered: Record<Action, number>): Action {
  if (isCalled(s.days[day]!, seat)) return opposite(SEASONS[DAYS[day].season].action);
  return offered.less <= offered.more ? 'less' : 'more';
}

/**
 * Computer companies take the side that is short. Players who do this for the first time
 * (`coached`) get the same as advice, so that the two sides are about equal if they follow it.
 */
export function openOrders(s: State, day: DayId, coached: (seat: number) => boolean): void {
  const state = s.days[day]!;
  const { season } = DAYS[day];
  const expected = { less: 0, more: 0 };
  const all = s.seats.map((_, seat) => seat);
  for (const seat of [...all.filter((x) => isCalled(state, x)), ...all.filter((x) => !isCalled(state, x))]) {
    const computer = isComputer(s, seat);
    if (!computer && !coached(seat)) continue;
    const action = shortSide(s, day, seat, expected);
    expected[action] += customerOf(season, seat, action).mw;
    if (computer) placeOrder(s, day, seat, action, MARGIN.computer, true, true);
    else state.advice[seat] = action;
  }
}

/** A latecomer decides instead of the computer that sat here, and hears which side is short. */
export function freeOrder(s: State, day: DayId, seat: number): void {
  const state = s.days[day]!;
  delete state.orders[seat];
  state.advice[seat] = shortSide(s, day, seat, tanks(s, day));
}

export function orderOffers(s: State, day: DayId): { sells: Offer[]; buys: Offer[] } {
  const plan = DAYS[day];
  const state = s.days[day]!;
  const offers = (action: Action): Offer[] =>
    Object.entries(state.orders)
      .filter(([, o]) => o.action === action)
      .map(([seat, o]) => ({
        id: offerId(Number(seat)), areaId: placeFor(plan.season, action), mw: customerOf(plan.season, Number(seat), action).mw, price: o.price, seq: o.seq,
      }));
  const sells = offers('less');
  const buys = offers('more');
  if (plan.blocked) {
    const { area, mw, price } = plan.blocked;
    buys.push({ id: 'blocked', areaId: area, mw: mw * s.seasons[plan.season]!.scale, price, seq: -1 });
  }
  return { sells, buys };
}

/** The same as in the auction: nobody has to place an order, and only a lost phone gets help. */
export function closeOrders(s: State, day: DayId, absent: (seat: number) => boolean): void {
  const state = s.days[day]!;
  s.seats.forEach((_, seat) => {
    if (!state.orders[seat] && !state.out.includes(seat) && absent(seat)) placeOrder(s, day, seat, shortSide(s, day, seat, tanks(s, day)), startMargin(s, seat), true, true);
  });
  const { sells, buys } = orderOffers(s, day);
  const match = matchRedispatch(problemOf(day, state.needMw), sells, buys);
  state.match = match;
  state.links = linkPartners(match);
  const won = (fills: readonly { offerId: string }[]) => new Set(fills.map((f) => f.offerId));
  // Nobody wins with an order from an area that is full itself.
  const usable = buys.filter((o) => seatOf(o.id) !== null);
  state.best = { ...bestPrices(sells, 'sell', match.mw, won(match.sells)), ...bestPrices(usable, 'buy', match.mw, won(match.buys)) };
}

export function problemOf(day: DayId, mw: number) {
  const { area, direction } = SEASONS[DAYS[day].season];
  const { blocked } = DAYS[day];
  return { areaId: area, direction, mw, ...(blocked ? { roomByArea: { [blocked.area]: 0 } } : {}) };
}

// ---------------------------------------------------------------- hours to deliver

export interface Ticket {
  /** Index in the hours of the day. */
  i: number;
  hour: number;
  why: HourWhy;
  action: Action;
  mw: number;
  /** What the operator pays per MWh; for a buy order what the customer pays. */
  price: number;
}

/** Everything one seat has to deliver that day, in order of time. */
export function ticketsOf(s: State, dayId: DayId, seat: number): Ticket[] {
  const plan = DAYS[dayId];
  const day = s.days[dayId]!;
  const { action } = SEASONS[plan.season];
  return plan.hours.flatMap(({ hour, why }, i): Ticket[] => {
    if (why === 'redispatch') {
      const fill = [...(day.match?.sells ?? []), ...(day.match?.buys ?? [])].find((f) => f.offerId === offerId(seat));
      return fill ? [{ i, hour, why, action: day.orders[seat]!.action, mw: fill.mw, price: fill.price }] : [];
    }
    const called = day.called.find((c) => c.seat === seat);
    return called ? [{ i, hour, why, action, mw: called.mw, price: s.seasons[plan.season]!.bids[seat]!.price }] : [];
  });
}

/**
 * Timing of "hold the line", in milliseconds. One hour takes four seconds: one for every
 * quarter-hour, because that is how the real meter reads. A quarter-hour counts completely
 * or not at all; half a second of holding is enough, so a slow thumb or network is forgiven.
 */
export const HOLD = { countdown: 4000, quarter: 1000, quarters: 4, gap: 1500, enough: 500 } as const;
export const HOUR_MS = HOLD.quarters * HOLD.quarter;

export const hourStart = (startsAt: number, i: number): number => startsAt + i * (HOUR_MS + HOLD.gap);
export const holdLength = (hours: number): number => HOLD.countdown + hours * (HOUR_MS + HOLD.gap) - HOLD.gap + 300;

/**
 * Does a press that began at `since` count for hour `i`? People have to watch the clock:
 * simply holding from the start does not deliver a later hour. Pressing during the
 * countdown is fine, and so is holding on from your own previous hour.
 */
export function pressCounts(startsAt: number, i: number, since: number, mine: readonly number[]): boolean {
  return mine.includes(i) && (i === 0 || mine.includes(i - 1) || since >= hourStart(startsAt, i) - HOLD.gap);
}

/** Adds one press to every quarter-hour it counts for. */
export function addHeld(s: State, dayId: DayId, seat: number, from: number, to: number): void {
  const day = s.days[dayId]!;
  const mine = ticketsOf(s, dayId, seat).map((t) => t.i);
  const held = (day.held[seat] ??= Array.from({ length: DAYS[dayId].hours.length * HOLD.quarters }, () => 0));
  for (const i of mine) {
    if (!pressCounts(day.startsAt!, i, from, mine)) continue;
    for (let q = 0; q < HOLD.quarters; q++) {
      const start = hourStart(day.startsAt!, i) + q * HOLD.quarter;
      held[i * HOLD.quarters + q]! += Math.max(0, Math.min(to, start + HOLD.quarter) - Math.max(from, start));
    }
  }
}

/** The part of an hour that will count if nothing changes any more. `since` is when the finger that is still down went down. */
export function shareSoFar(day: DayState, seat: number, i: number, since: number | null): number {
  let counts = 0;
  for (let q = 0; q < HOLD.quarters; q++) {
    const end = hourStart(day.startsAt!, i) + (q + 1) * HOLD.quarter;
    const still = since === null ? 0 : Math.min(HOLD.quarter, Math.max(0, end - since));
    if ((day.held[seat]?.[i * HOLD.quarters + q] ?? 0) + still >= HOLD.enough) counts++;
  }
  return counts / HOLD.quarters;
}

/** The meter is read. `automatic` seats (computers, lost phones) always deliver. */
export function readMeters(s: State, dayId: DayId, automatic: (seat: number) => boolean): void {
  const day = s.days[dayId]!;
  day.meter = {};
  for (let seat = 0; seat < s.seats.length; seat++) {
    const held = day.held[seat] ?? [];
    day.meter[seat] = Array.from({ length: DAYS[dayId].hours.length * HOLD.quarters }, (_, k) => automatic(seat) || (held[k] ?? 0) >= HOLD.enough);
  }
}

/** The quarter-hours of one hour, or null while the meter has not been read. */
export const quartersOf = (day: DayState, seat: number, i: number): boolean[] | null =>
  day.meter?.[seat]?.slice(i * HOLD.quarters, (i + 1) * HOLD.quarters) ?? null;

/** Delivered part of one hour. */
export const shareOf = (day: DayState, seat: number, i: number): number =>
  (quartersOf(day, seat, i) ?? []).filter(Boolean).length / HOLD.quarters;

// ---------------------------------------------------------------- outcome of a day

export interface HourOutcome {
  hour: number;
  why: HourWhy;
  /** MW that had to go, and what really went. */
  need: number;
  relief: number;
  /** The other half of redispatch: as many MW the other way, elsewhere. */
  counter: { need: number; done: number } | null;
}

export interface DayOutcome {
  promised: number;
  metered: number;
  hours: HourOutcome[];
  unsolved: number;
  ok: boolean;
  /** What the meter saw under contracts, in all hours of the day together. */
  contractMwh: number;
  /** EUR paid by the operator: contracts per delivered quarter-hour, redispatch the difference that was agreed. */
  contractBill: number;
  redispatchBill: number;
}

/** A day is fine when at least this part of every overload was taken away. */
const GOOD_ENOUGH = 0.9;

export function outcomeOf(s: State, dayId: DayId): DayOutcome | null {
  const day = s.days[dayId];
  if (!day?.meter || !day.match) return null;
  const { action } = SEASONS[DAYS[dayId].season];
  const { mw, unsolvedMw } = day.match;
  const hours: HourOutcome[] = DAYS[dayId].hours.map(({ hour, why }) => (why === 'redispatch'
    ? { hour, why, need: day.needMw, relief: 0, counter: { need: mw, done: 0 } }
    : { hour, why, need: day.callMw, relief: 0, counter: null }));
  const out: DayOutcome = { promised: 0, metered: 0, hours, unsolved: unsolvedMw, ok: false, contractMwh: 0, contractBill: 0, redispatchBill: day.match.spread };
  s.seats.forEach((_, seat) => {
    for (const t of ticketsOf(s, dayId, seat)) {
      const mwh = t.mw * shareOf(day, seat, t.i);
      out.promised += t.mw;
      out.metered += mwh;
      const hour = hours[t.i]!;
      if (t.action === action) hour.relief += mwh;
      else hour.counter!.done += mwh;
      if (t.why !== 'redispatch') {
        out.contractMwh += mwh;
        out.contractBill += mwh * t.price;
      }
    }
  });
  out.ok = hours.every((h) => h.need === 0 || h.relief >= GOOD_ENOUGH * h.need);
  return out;
}

/** The redispatch bill if everybody had asked exactly its own cost. */
export function billAtCost(s: State, dayId: DayId): number {
  const day = s.days[dayId]!;
  const { season } = DAYS[dayId];
  const { sells, buys } = orderOffers(s, dayId);
  const atCost = (o: Offer): Offer => {
    const seat = seatOf(o.id);
    return seat === null ? o : { ...o, price: orderCost(season, seat, day.orders[seat]!.action) };
  };
  return matchRedispatch(problemOf(dayId, day.needMw), sells.map(atCost), buys.map(atCost)).spread;
}

/**
 * What one MWh under contract would have cost without contracts: bought as redispatch on the
 * day itself, from the same companies, with the profit they asked for that day. This is the
 * price of waiting, computed from the room's own numbers.
 */
export function waitingPrice(s: State, dayId: DayId): number {
  const day = s.days[dayId]!;
  const { season } = DAYS[dayId];
  const offers = (action: Action): Offer[] =>
    s.seats.map((_, seat) => ({
      id: offerId(seat), areaId: placeFor(season, action), mw: customerOf(season, seat, action).mw, seq: seat,
      price: orderPrice(season, seat, action, day.orders[seat]?.margin ?? MARGIN.start),
    }));
  const { mw, spread } = matchRedispatch(problemOf(dayId, day.callMw), offers('less'), offers('more'));
  return mw === 0 ? 0 : spread / mw;
}

// ---------------------------------------------------------------- the load chart

export interface Chart {
  area: Area;
  season: Season;
  /** Hour of the first bar. */
  from: number;
  /** MW per hour before anything was done about it. */
  hours: number[];
  limit: number;
  /** MW taken away per hour. */
  byContract: number[];
  byRedispatch: number[];
  /** Which of the bars TenneT called for: that is not about this cable. */
  tennet: number | null;
}

export interface ChartMoment {
  /** The call has been made. */
  called?: boolean;
  /** The forecast on the day itself. */
  surprise?: boolean;
  /** MW taken away by redispatch so far. */
  redispatch?: number;
}

export function chartOf(s: State, season: Season, dayId: DayId | null, moment: ChartMoment = {}): Chart {
  const state = s.seasons[season]!;
  const day = dayId ? s.days[dayId]! : null;
  const plan = DAYS[dayId ?? (season === 'winter' ? 'winter1' : 'summer')];
  const { from, mw } = PROFILE[season];
  const limit = cableOf(state);
  const hours = mw.map((x) => x * state.scale);
  const byContract = hours.map(() => 0);
  const byRedispatch = hours.map(() => 0);
  const callMw = day?.callMw ?? round(plan.callShare * state.mw);
  let tennet: number | null = null;
  for (const { hour, why } of plan.hours) {
    const i = hour - from;
    if (why === 'contract') {
      hours[i] = limit + callMw;
      if (moment.called) byContract[i] = callMw;
    } else if (why === 'tennet') {
      if (!moment.called) continue;
      byContract[i] = callMw;
      tennet = i;
    } else if (moment.surprise && day) {
      hours[i] = limit + day.needMw;
      byRedispatch[i] = moment.redispatch ?? 0;
    }
  }
  return { area: SEASONS[season].area, season, from, hours, limit, byContract, byRedispatch, tennet };
}
