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

export function placeContractBid(s: State, season: Season, seat: number, margin: number, final: boolean): void {
  const { action } = SEASONS[season];
  const state = s.seasons[season]!;
  const price = contractCost(season, seat) + margin;
  state.bids[seat] = { action, margin, price, seq: state.bids[seat]?.seq ?? s.seq++, final };
  state.out = state.out.filter((x) => x !== seat);
}

export function openAuction(s: State, season: Season): void {
  s.seats.forEach((player, seat) => {
    if (player === null) placeContractBid(s, season, seat, MARGIN.computer, true);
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
 * With which price would each winner have earned most, given what all others did? For every
 * place in the queue the best price is that of the next one in line. Further back the price
 * is better, but the last order may be used only partly. `offers` are only those that can be
 * used; `parts`: the last one in is used partly, as with orders and not with contracts.
 */
export function bestPrices(offers: readonly Offer[], side: Side, need: number, won: ReadonlySet<string>, costOf: (seat: number) => number, parts: boolean): BestPrices {
  const order = meritOrder(offers, side);
  const sign = side === 'sell' ? 1 : -1;
  const best: BestPrices = {};
  for (const mine of order) {
    if (!won.has(mine.id)) continue;
    const seat = seatOf(mine.id)!;
    const cost = costOf(seat);
    const others = order.filter((o) => o !== mine);
    // Nobody can ask more than the slider allows.
    const edge = cost + sign * MARGIN.max;
    let top = -Infinity;
    let before = 0;
    // The last round, without a rival, is behind everybody else.
    for (const rival of [...others, null]) {
      if (before >= need) break;
      // At the same price the one who came first goes first.
      const price = rival ? rival.price - (rival.seq < mine.seq ? sign * MARGIN.step : 0) : edge;
      const asked = Math.min(sign * price, sign * edge) * sign;
      const mw = parts ? Math.min(mine.mw, need - before) : mine.mw;
      const profit = mw * sign * (asked - cost);
      // As much profit with less power would be no better advice.
      if (profit > top) {
        top = profit;
        best[seat] = { price: asked, mw, next: rival?.price ?? null };
      }
      before += rival?.mw ?? 0;
    }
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
    if (state.bids[seat] || state.out.includes(seat) || !absent(seat)) return;
    placeContractBid(s, season, seat, startMargin(s, seat), true);
    if (!isComputer(s, seat)) state.bids[seat]!.helped = true;
  });
  const request = requestOf(season, state);
  const bids = contractBids(season, state).filter((b) => misfit(request, b) === null);
  const result = awardAuction(request, bids);
  state.won = result.won.map((id) => seatOf(id)!);
  state.contracted = result.mw;
  state.limit = result.limit;
  state.best = bestPrices(bids, 'sell', request.mw, new Set(result.won), (seat) => contractCost(season, seat), false);
}

// ---------------------------------------------------------------- a day: either a call, or a surprise and orders

export function prepareDay(s: State, day: DayId): DayState {
  const { level } = DAYS[day];
  return (s.days[day] = {
    ...(level === 'ahead' ? callFor(s, day) : { callMw: 0, called: [], needMw: round(REDISPATCH_SHARE * s.seats.length) }),
    accepted: [],
    silent: [],
    orders: {},
    out: [],
    match: null,
    best: {},
    links: [],
    startsAt: null,
    held: {},
    covered: {},
    early: {},
    meter: null,
  });
}

/** Which contracts the operator calls for this day: the cheapest first, the last one partly if that is enough. */
function callFor(s: State, day: DayId): Pick<DayState, 'callMw' | 'called' | 'needMw'> {
  const plan = DAYS[day];
  const season = s.seasons[plan.season]!;
  const { action } = SEASONS[plan.season];
  const contracts: Offer[] = season.won.map((seat) => ({
    id: offerId(seat), areaId: placeFor(plan.season, action), mw: customerOf(plan.season, seat, action).mw, price: season.bids[seat]!.price, seq: season.bids[seat]!.seq,
  }));
  const call = (mw: number) => fillInOrder(meritOrder(contracts, 'sell'), mw).map((f) => ({ seat: seatOf(f.offerId)!, mw: f.mw }));
  const people = (seats: number[]) => seats.some((seat) => !isComputer(s, seat));

  const asked = round(plan.callShare * season.mw);
  let callMw = Math.min(season.contracted, asked);
  let called = call(callMw);
  // A round in which no phone rings teaches nothing, so the call goes on until it reaches one.
  if (people(season.won)) while (!people(called.map((c) => c.seat))) called = call(++callMw);
  // With too few contracts the rest stays on the cable, and everybody sees that.
  return { callMw, called, needMw: Math.max(asked, callMw) };
}

/** A phone starts to ring (again). Computer companies pick up at once. */
export function ring(s: State, day: DayState): void {
  day.accepted = day.called.map((c) => c.seat).filter((seat) => isComputer(s, seat));
}

export function placeOrder(s: State, day: DayId, seat: number, action: Action, margin: number, final: boolean): void {
  const state = s.days[day]!;
  const price = orderPrice(DAYS[day].season, seat, action, margin);
  const old = state.orders[seat];
  // As on an exchange: whoever changes the order goes to the back of the queue at the new price.
  const seq = old && old.action === action && old.price === price ? old.seq : s.seq++;
  state.orders[seat] = { action, margin, price, seq, final };
  state.out = state.out.filter((x) => x !== seat);
}

/** MW on offer per side. */
export function tanks(s: State, day: DayId): Record<Action, number> {
  const sum = { less: 0, more: 0 };
  for (const [seat, o] of Object.entries(s.days[day]!.orders)) sum[o.action] += customerOf(DAYS[day].season, Number(seat), o.action).mw;
  return sum;
}

const shortSide = (offered: Record<Action, number>): Action => (offered.less <= offered.more ? 'less' : 'more');

/** Computer companies are the first ones in, and each takes the side that is short. */
export function openOrders(s: State, day: DayId): void {
  s.seats.forEach((_, seat) => {
    if (isComputer(s, seat)) placeOrder(s, day, seat, shortSide(tanks(s, day)), MARGIN.computer, true);
  });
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

/** One side of the market while the clock runs. */
export interface BookSide {
  /** On offer so far. */
  mw: number;
  /** The last price that is still in; null as long as there is room for any price. */
  last: number | null;
}

/** What a trader sees: the orders of all others in a nutshell, and where the own order stands. */
export interface Book {
  need: number;
  less: BookSide;
  more: BookSide;
  /** Null without an order. `other`: a good price, but too few orders on the other side. */
  mine: 'in' | 'price' | 'other' | null;
}

export function bookOf(s: State, day: DayId, seat: number): Book {
  const { needMw, orders } = s.days[day]!;
  const { sells, buys } = orderOffers(s, day);
  // An order from a district that is full itself does not take anybody's place.
  const queue = { less: meritOrder(sells, 'sell'), more: meritOrder(buys.filter((o) => seatOf(o.id) !== null), 'buy') };
  const mwOf = (action: Action) => queue[action].reduce((sum, o) => sum + o.mw, 0);
  const mw = { less: mwOf('less'), more: mwOf('more') };
  const side = (action: Action): BookSide => ({ mw: mw[action], last: mw[action] >= needMw ? fillInOrder(queue[action], needMw).at(-1)?.price ?? null : null });
  const own = orders[seat]?.action;
  let mine: Book['mine'] = null;
  if (own) {
    const fits = (need: number) => fillInOrder(queue[own], need).some((f) => f.offerId === offerId(seat));
    // Only as many MW are used as there are on the shorter side.
    mine = !fits(needMw) ? 'price' : fits(Math.min(needMw, mw[opposite(own)])) ? 'in' : 'other';
  }
  return { need: needMw, less: side('less'), more: side('more'), mine };
}

/** The same as in the auction: nobody has to place an order, and only a lost phone gets help. */
export function closeOrders(s: State, day: DayId, absent: (seat: number) => boolean): void {
  const state = s.days[day]!;
  s.seats.forEach((_, seat) => {
    if (state.orders[seat] || state.out.includes(seat) || !absent(seat)) return;
    placeOrder(s, day, seat, shortSide(tanks(s, day)), startMargin(s, seat), true);
    if (!isComputer(s, seat)) state.orders[seat]!.helped = true;
  });
  const { sells, buys } = orderOffers(s, day);
  const match = matchRedispatch(problemOf(day, state.needMw), sells, buys);
  state.match = match;
  state.links = linkPartners(match);
  const won = (fills: readonly { offerId: string }[]) => new Set(fills.map((f) => f.offerId));
  // Nobody wins with an order from an area that is full itself.
  const usable = buys.filter((o) => seatOf(o.id) !== null);
  const costOf = (action: Action) => (seat: number) => orderCost(DAYS[day].season, seat, action);
  state.best = { ...bestPrices(sells, 'sell', match.mw, won(match.sells), costOf('less'), true), ...bestPrices(usable, 'buy', match.mw, won(match.buys), costOf('more'), true) };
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
    if (why === 'quiet') return [];
    const called = day.called.find((c) => c.seat === seat);
    return called ? [{ i, hour, why, action, mw: called.mw, price: s.seasons[plan.season]!.bids[seat]!.price }] : [];
  });
}

/**
 * Timing of "hold the line", in milliseconds. One hour takes four seconds: one for every
 * quarter-hour, because that is how the real meter reads. A quarter-hour counts completely
 * or not at all; half a second of holding is enough, so a slow thumb or network is forgiven.
 */
export const HOLD = { countdown: 6000, quarter: 1000, quarters: 4, gap: 1500, enough: 500 } as const;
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

/** Milliseconds between two moments that fall in one quarter-hour of the delivery, counted from its first hour. */
function overlap(day: DayState, k: number, from: number, to: number): number {
  const start = hourStart(day.startsAt!, Math.floor(k / HOLD.quarters)) + (k % HOLD.quarters) * HOLD.quarter;
  return Math.max(0, Math.min(to, start + HOLD.quarter) - Math.max(from, start));
}

/** A phone is back in the middle of a delivery, or somebody takes over a computer company. What the computer held until now stays. */
export function keepHelp(s: State, dayId: DayId, seat: number, now: number): void {
  const day = s.days[dayId]!;
  day.covered[seat] = Array.from({ length: DAYS[dayId].hours.length * HOLD.quarters }, (_, k) => overlap(day, k, -Infinity, now));
}

/** Adds one press to every quarter-hour it counts for. */
export function addHeld(s: State, dayId: DayId, seat: number, from: number, to: number): void {
  const day = s.days[dayId]!;
  const mine = ticketsOf(s, dayId, seat).map((t) => t.i);
  const held = (day.held[seat] ??= Array.from({ length: DAYS[dayId].hours.length * HOLD.quarters }, () => 0));
  for (const i of mine) {
    if (!pressCounts(day.startsAt!, i, from, mine)) {
      const begins = hourStart(day.startsAt!, i);
      if (from < begins && to >= begins + HOLD.enough) (day.early[seat] ??= []).push(i);
      continue;
    }
    for (let k = i * HOLD.quarters; k < (i + 1) * HOLD.quarters; k++) held[k]! += overlap(day, k, from, to);
  }
}

/** Milliseconds that count for one quarter-hour, whoever held the button. */
const heldFor = (day: DayState, seat: number, k: number): number => (day.held[seat]?.[k] ?? 0) + (day.covered[seat]?.[k] ?? 0);

/** The part of an hour that will count if nothing changes any more. `since` is when the finger that is still down went down. */
export function shareSoFar(day: DayState, seat: number, i: number, since: number | null): number {
  let counts = 0;
  for (let k = i * HOLD.quarters; k < (i + 1) * HOLD.quarters; k++) {
    const still = since === null ? 0 : overlap(day, k, since, Infinity);
    if (heldFor(day, seat, k) + still >= HOLD.enough) counts++;
  }
  return counts / HOLD.quarters;
}

/** The meter is read. `automatic` seats (computers, lost phones) always deliver. */
export function readMeters(s: State, dayId: DayId, automatic: (seat: number) => boolean): void {
  const day = s.days[dayId]!;
  day.meter = {};
  for (let seat = 0; seat < s.seats.length; seat++) {
    day.meter[seat] = Array.from({ length: DAYS[dayId].hours.length * HOLD.quarters }, (_, k) => automatic(seat) || heldFor(day, seat, k) >= HOLD.enough);
  }
}

/** The quarter-hours of one hour, or null while the meter has not been read. */
export const quartersOf = (day: DayState, seat: number, i: number): boolean[] | null =>
  day.meter?.[seat]?.slice(i * HOLD.quarters, (i + 1) * HOLD.quarters) ?? null;

/** The same, seen from the player: null for a quarter-hour in which only the computer held the button. */
export const ownQuarters = (day: DayState, seat: number, i: number): (boolean | null)[] =>
  (quartersOf(day, seat, i) ?? []).map((ok, q) => (ok && (day.held[seat]?.[i * HOLD.quarters + q] ?? 0) < HOLD.enough ? null : ok));

type Online = Pick<Set<string>, 'has'>;
/** Nobody there: a company of the computer, or a phone that is gone. */
const unattended = (s: State, seat: number, online: Online): boolean => isComputer(s, seat) || !online.has(s.seats[seat]!);
/** Whoever comes in when a step is nearly over, or during a delivery, starts with the next one. */
const startsLater = (s: State, seat: number): boolean => s.players.some((p) => p.seat === seat && p.since > s.beat);
/** Until then the computer finishes what it began, but it begins nothing new: so it delivers for them, and makes no bid or order. */
export const computerDecides = (s: State, seat: number, online: Online): boolean => unattended(s, seat, online) && !startsLater(s, seat);
export const computerDelivers = (s: State, seat: number, online: Online): boolean => unattended(s, seat, online) || startsLater(s, seat);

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
  /** The line held; in the second level also: the country stayed in balance. */
  ok: boolean;
  /** EUR paid by the operator: contracts per delivered quarter-hour, redispatch the difference that was agreed. */
  bill: number;
  /** What was agreed, whatever people did with the button after that: MWh off the cable, and their price. */
  agreed: { mwh: number; bill: number };
}

/** An hour is fine when at least this part of what had to happen did happen: nobody has perfect thumbs. */
export const GOOD_ENOUGH = 0.9;

/** After the meter has been read nothing changes any more on a day, and every phone asks for it at every step. */
const results = new WeakMap<object, { outcome: DayOutcome; atCost: number }>();

function resultOf(s: State, dayId: DayId): { outcome: DayOutcome; atCost: number } | null {
  const meter = s.days[dayId]?.meter;
  if (!meter) return null;
  const known = results.get(meter) ?? { outcome: workOutOutcome(s, dayId), atCost: workOutAtCost(s, dayId) };
  results.set(meter, known);
  return known;
}

/** What the day brought; null while the meter has not been read. */
export const outcomeOf = (s: State, dayId: DayId): DayOutcome | null => resultOf(s, dayId)?.outcome ?? null;

/** The bill for the same MWh if everybody had asked exactly its own cost. */
export const billAtCost = (s: State, dayId: DayId): number => resultOf(s, dayId)!.atCost;

function workOutOutcome(s: State, dayId: DayId): DayOutcome {
  const day = s.days[dayId]!;
  const { action } = SEASONS[DAYS[dayId].season];
  const { mw, unsolvedMw, spread } = day.match ?? { mw: 0, unsolvedMw: day.needMw - day.callMw, spread: 0 };
  // By index of the hour on the wall, because a quiet hour in between has no outcome.
  const hours = new Map<number, HourOutcome>();
  DAYS[dayId].hours.forEach(({ hour, why }, i) => {
    if (why === 'redispatch') hours.set(i, { hour, why, need: day.needMw, relief: 0, counter: { need: mw, done: 0 } });
    else if (why !== 'quiet') hours.set(i, { hour, why, need: day.needMw, relief: 0, counter: null });
  });
  const out: DayOutcome = { promised: 0, metered: 0, hours: [...hours.values()], unsolved: unsolvedMw, ok: false, bill: spread, agreed: { mwh: mw, bill: spread } };
  s.seats.forEach((_, seat) => {
    for (const t of ticketsOf(s, dayId, seat)) {
      const mwh = t.mw * shareOf(day, seat, t.i);
      out.promised += t.mw;
      out.metered += mwh;
      const hour = hours.get(t.i)!;
      if (t.action === action) hour.relief += mwh;
      else hour.counter!.done += mwh;
      if (t.why === 'redispatch') continue;
      out.bill += mwh * t.price;
      out.agreed.mwh += t.mw;
      out.agreed.bill += t.mw * t.price;
    }
  });
  out.ok = out.hours.every((h) => h.relief >= GOOD_ENOUGH * h.need && (!h.counter || h.counter.done >= GOOD_ENOUGH * h.need));
  return out;
}

function workOutAtCost(s: State, dayId: DayId): number {
  const day = s.days[dayId]!;
  const { level, season } = DAYS[dayId];
  if (level === 'ahead') {
    const { bids } = s.seasons[season]!;
    const offers = Object.entries(bids).map(([key, b]): Offer => {
      const { mw, cost } = customerOf(season, Number(key), b.action);
      return { id: offerId(Number(key)), areaId: placeFor(season, b.action), mw, price: cost, seq: b.seq };
    });
    return fillInOrder(meritOrder(offers, 'sell'), day.callMw).reduce((sum, f) => sum + f.mw * f.price, 0) * DAYS[dayId].hours.filter((h) => h.why !== 'quiet').length;
  }
  const { sells, buys } = orderOffers(s, dayId);
  const atCost = (o: Offer): Offer => {
    const seat = seatOf(o.id);
    return seat === null ? o : { ...o, price: orderCost(season, seat, day.orders[seat]!.action) };
  };
  return matchRedispatch(problemOf(dayId, day.needMw), sells.map(atCost), buys.map(atCost)).spread;
}

/**
 * What one MWh under contract would have cost without contracts: bought as redispatch on the
 * day itself, from the same companies, with the profit that each of them asked in the auction.
 * This is the price of waiting, computed from the room's own numbers.
 */
export function waitingPrice(s: State, dayId: DayId): number {
  const { season } = DAYS[dayId];
  const { bids } = s.seasons[season]!;
  const offers = (action: Action): Offer[] =>
    s.seats.map((_, seat) => ({
      id: offerId(seat), areaId: placeFor(season, action), mw: customerOf(season, seat, action).mw, seq: seat,
      price: orderPrice(season, seat, action, bids[seat]?.margin ?? MARGIN.start),
    }));
  const { mw, spread } = matchRedispatch(problemOf(dayId, s.days[dayId]!.callMw), offers('less'), offers('more'));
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
  /** MW taken away by redispatch so far. */
  redispatch?: number;
}

/** Without a day: the forecast that the flex request is about. */
export function chartOf(s: State, season: Season, dayId: DayId | null, moment: ChartMoment = {}): Chart {
  const state = s.seasons[season]!;
  const { from, mw } = PROFILE[season];
  const limit = cableOf(state);
  const chart: Chart = {
    area: SEASONS[season].area, season, from, limit, hours: mw.map((x) => x * state.scale), byContract: mw.map(() => 0), byRedispatch: mw.map(() => 0), tennet: null,
  };
  /** Too much in this hour, of which `off` has been taken away. */
  const peak = (hour: number, over: number, side: number[], off: number) => {
    chart.hours[hour - from] = limit + over;
    side[hour - from] = off;
  };
  const calls = (id: DayId, needMw: number, callMw: number, called: boolean) => {
    for (const { hour, why } of DAYS[id].hours) {
      if (why === 'contract') peak(hour, needMw, chart.byContract, called ? callMw : 0);
      else if (why === 'tennet' && called) {
        chart.byContract[hour - from] = callMw;
        chart.tennet = hour - from;
      }
    }
  };
  if (!dayId) {
    const first: DayId = season === 'winter' ? 'evening' : 'sunday';
    calls(first, round(DAYS[first].callShare * state.mw), 0, false);
    return chart;
  }
  const { besides, hours } = DAYS[dayId];
  const day = s.days[dayId]!;
  calls(dayId, day.needMw, day.callMw, moment.called ?? false);
  // On the same day the contracts that were called for another hour simply go on.
  const other = besides ? s.days[besides] : undefined;
  if (other) calls(besides!, other.needMw, other.callMw, true);
  for (const { hour, why } of hours) if (why === 'redispatch') peak(hour, day.needMw, chart.byRedispatch, moment.redispatch ?? 0);
  return chart;
}
