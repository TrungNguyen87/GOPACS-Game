import { pairOfSeat, type CustomerKind, type Pair } from './customers';
import {
  billAtCost, cableOf, canOrder, chartOf, contractBids, contractCost, customerOf, hourStart, orderCost,
  outcomeOf, pressCounts, quartersOf, requestOf, seatOf, shareOf, shareSoFar, tanks, ticketsOf, waitingPrice,
  type Chart, type DayOutcome, type Ticket,
} from './engine';
import { meritOrder, misfit, type Misfit } from './market';
import type { Lang } from './protocol';
import { CHECKS, QUESTIONS, type CheckId, type QuestionId } from './questions';
import { DAYS, helpingMove, MOVES, placeFor, POWER_PRICE, SEASONS, type Action, type Area, type DayId, type HourWhy, type Season } from './scenario';
import type { Beat, Chapter, Kind, Parts } from './script';
import { answerKey, answerPoints, contractResult, orderResult, tallyOf, tapKey, type BidResult, type OrderResult, type Tally } from './score';
import { MARGIN, type Player, type State } from './state';

/** What a view needs besides the saved state. */
export interface Live {
  script: readonly Beat[];
  online: ReadonlySet<string>;
  /** Players with a finger on the button, and since when. */
  down: ReadonlyMap<string, number>;
}

export interface Moment {
  /** Unique name of this moment; goes back with every message. */
  at: string;
  beat: string;
  kind: Kind;
  chapter: Chapter;
  season: Season | null;
  day: DayId | null;
  stage: string;
  endsAt: number | null;
  pausedLeft: number | null;
}

/** Amounts that appear in sentences. */
export interface Facts {
  companies: number;
  cable: number;
  power: number;
  request: number;
  minHours: number;
  call: number;
  need: number;
  sells: number;
  buys: number;
  blockedPrice: number;
  decoyPrice: number;
  decoyHours: number;
}

export interface Ask {
  q: QuestionId;
  /** Options in the order of the screen. */
  options: readonly number[];
  /** Known once the answer is revealed. */
  right: number | null;
}

export interface Person {
  id: string;
  name: string;
  online: boolean;
  /** Has done what is asked right now. */
  ready: boolean;
  /** Holds the button, in the lobby or in the warm-up. */
  lit: boolean;
}

export interface HostAsk extends Ask {
  /** Answers per option id; hidden while people are still thinking. */
  counts: number[] | null;
  /** Part of the answers that was right the first time, for questions that are asked twice. */
  before: number | null;
  /** The same part now, for the questions from before the game: of the people who answered both times. */
  after: number | null;
}

export interface BoardBid {
  id: string;
  mw: number;
  price: number;
  /** MW that was taken. */
  taken: number;
  /** The company, never the player; null for bids that belong to nobody in the room. */
  kind: CustomerKind | null;
  misfit: Misfit | null;
  /** District without room for this counter bid. */
  blocked: Area | null;
}

export interface HoldHour {
  hour: number;
  why: HourWhy;
  area: Area;
  startsAt: number;
  limit: number;
  need: number;
  /** MW of the pressed buttons, inside and outside the full area. */
  relief: number;
  counter: number;
  /** The same two in MWh, as the meter will read them if nobody presses or lets go any more. */
  read: { relief: number; counter: number };
}

export interface NameList {
  names: string[];
  value: number;
}

export interface Review {
  days: { day: DayId; outcome: DayOutcome }[];
  checks: { q: CheckId; before: number | null; after: number | null }[];
  /** Right answers to the question that was asked twice in one day. */
  early: number | null;
  late: number | null;
  redispatchBill: number;
  redispatchAtCost: number;
  contractBill: number;
  /** The same MWh bought on the day itself. */
  withoutContracts: number;
  best: { market: NameList | null; know: NameList | null; deliver: NameList | null };
}

export interface HostView extends Moment {
  role: 'host';
  code: string;
  lang: Lang;
  parts: Parts;
  minutes: number;
  /** Position in the game, for the progress line. */
  step: number;
  steps: number;
  people: Person[];
  computers: number;
  done: { n: number; of: number } | null;
  facts: Facts | null;
  chart: Chart | null;
  ask: HostAsk | null;
  bids: BoardBid[] | null;
  /** First taps on the four buttons (see MOVES), once the answer is known. */
  taps: number[] | null;
  tanks: Record<Action, number> | null;
  call: { ringing: number; accepted: number; companies: number } | null;
  sells: BoardBid[] | null;
  buys: BoardBid[] | null;
  pairs: { less: string | null; more: string | null; mw: number }[] | null;
  hold: HoldHour[] | null;
  outcome: DayOutcome | null;
  heard: { part: number[]; listeners: number } | null;
  review: Review | null;
}

export interface PhoneAsk extends Ask {
  pick: number | null;
  /** Has answered now; in a second vote the first answer stands until then. */
  given: boolean;
  points: number | null;
}

export interface PhoneBid {
  mode: 'contract' | 'order';
  /** What can be offered, with the price at which the customer earns nothing. */
  choices: { action: Action; own: number; busy: boolean }[];
  now: { action: Action | null; margin: number; final: boolean; out: boolean };
  /** Last accepted prices of the previous day. */
  yesterday: Record<Action, number> | null;
  /** First time for this player: the game suggests a side. */
  advice: Action | null;
}

export interface Earning extends Ticket {
  own: number;
  /** What the meter saw, per quarter-hour. */
  quarters: boolean[];
  profit: number;
}

export interface PlayerView extends Moment {
  role: 'player';
  code: string;
  lang: Lang;
  name: string;
  /** The two customers, with their costs in this season. */
  pair: Pair;
  /** They were the computer's until this player came in. */
  tookOver: boolean;
  facts: Facts | null;
  ask: PhoneAsk | null;
  /** The questions in the lobby. */
  checks: PhoneAsk[] | null;
  /** Buttons pressed in "who can help?", as an index in MOVES. */
  tapped: { first: number | null; last: number | null; right: number } | null;
  bid: PhoneBid | null;
  contract: (BidResult & { mw: number }) | null;
  /** The phone is ringing for this player right now. */
  ringing: 'tennet' | 'operator' | null;
  tickets: Ticket[];
  order: (OrderResult & { mw: number; filled: number }) | null;
  /** The biggest partner, who may be a computer, and the other people. */
  partner: { name: string | null; action: Action; mw: number; also: string[] } | null;
  hold: { startsAt: number; hours: { hour: number; mine: boolean; startsAt: number }[] } | null;
  earnings: Earning[] | null;
  tally: Tally | null;
  /** Sentences the neighbour did say; null until this player has reported. */
  heard: number[] | null;
}

// ---------------------------------------------------------------- what may be known already

const indexOf = (live: Live, id: string): number => live.script.findIndex((b) => b.id === id);

/** Has the result of this beat been shown to the room? Every beat ends with its reveal. */
export function isShown(s: State, live: Live, index: number): boolean {
  if (index < 0) return false;
  return index < s.beat || (index === s.beat && s.stage === live.script[index]!.stages.length - 1);
}

const shown = (s: State, live: Live, id: string): boolean => isShown(s, live, indexOf(live, id));

/** Is this the first time that this player can place an order? Then the game helps. */
export function firstOrder(script: readonly Beat[], beat: number, player: Player | undefined): boolean {
  return player !== undefined && script.findIndex((b, i) => b.kind === 'order' && i >= player.since) >= beat;
}

function momentOf(s: State, live: Live): Moment {
  const beat = live.script[s.beat]!;
  const stage = beat.stages[s.stage]!.id;
  return {
    at: `${beat.id}/${stage}`, beat: beat.id, kind: beat.kind, chapter: beat.chapter, season: beat.season, day: beat.day, stage,
    endsAt: s.endsAt, pausedLeft: s.pausedLeft,
  };
}

function factsOf(s: State, live: Live, beat: Beat): Facts | null {
  const season = beat.season ? s.seasons[beat.season] : undefined;
  if (!season || !beat.season) return null;
  const plan = SEASONS[beat.season];
  const day = beat.day ? s.days[beat.day] : undefined;
  const chart = chartOf(s, beat.season, day ? beat.day : null);
  const matched = beat.day !== null && shown(s, live, `match:${beat.day}`);
  return {
    companies: s.seats.length,
    cable: cableOf(season),
    power: POWER_PRICE,
    request: season.mw,
    minHours: plan.minHours,
    call: day ? day.callMw : Math.max(...chart.hours) - chart.limit,
    need: day?.needMw ?? 0,
    sells: matched ? day?.match?.sellValue ?? 0 : 0,
    buys: matched ? day?.match?.buyValue ?? 0 : 0,
    blockedPrice: beat.day ? DAYS[beat.day].blocked?.price ?? 0 : 0,
    decoyPrice: plan.decoy?.price ?? 0,
    decoyHours: plan.decoy?.maxHours ?? 0,
  };
}

function askOf(beat: Beat, revealed: boolean): Ask | null {
  if (!beat.q) return null;
  const question: { right: number; first: readonly number[]; again?: readonly number[] } = QUESTIONS[beat.q];
  return { q: beat.q, options: beat.kind === 'again' ? question.again ?? question.first : question.first, right: revealed ? question.right : null };
}

/** Part of the given answers that was right. */
function partRight(s: State, key: string, right: number, only?: ReadonlySet<string>): number | null {
  const picks = Object.entries(s.answers[key] ?? {}).filter(([id]) => !only || only.has(id));
  return picks.length === 0 ? null : picks.filter(([, pick]) => pick === right).length / picks.length;
}

/** Before and after only make sense for people who answered both times. */
function checkShift(s: State, q: CheckId): { before: number | null; after: number | null } {
  const both = new Set(Object.keys(s.answers[q] ?? {}).filter((id) => s.answers[`${q}2`]?.[id] !== undefined));
  const { right } = QUESTIONS[q];
  return { before: partRight(s, q, right, both), after: partRight(s, `${q}2`, right, both) };
}

// ---------------------------------------------------------------- the big screen

export function hostView(s: State, live: Live, extra: Pick<HostView, 'done' | 'minutes'> & { ready: ReadonlySet<string> }): HostView {
  const beat = live.script[s.beat]!;
  const moment = momentOf(s, live);
  const { kind, stage, day: dayId, season } = moment;
  const day = dayId ? s.days[dayId] : undefined;
  const revealed = isShown(s, live, s.beat);
  const humans = s.players.length;
  const playing = kind === 'lobby' || kind === 'warmup';

  let ask: HostAsk | null = null;
  const base = askOf(beat, revealed);
  if (base) {
    const counts = Array.from({ length: base.options.length }, () => 0);
    for (const pick of Object.values(s.answers[answerKey(beat)] ?? {})) counts[pick]!++;
    let shift: ReturnType<typeof checkShift> = { before: null, after: null };
    if (revealed && kind === 'again') shift = checkShift(s, beat.q as CheckId);
    else if (revealed && kind === 'debate') shift.before = partRight(s, 'late1', QUESTIONS.late.right);
    ask = { ...base, counts: revealed ? counts : null, ...shift };
  }

  const auctionBoard = kind === 'award' || beat.q === 'cheapest';
  const matchBoard = day?.match && (kind === 'match' || beat.q === 'spread' || beat.q === 'noord');
  return {
    role: 'host',
    ...moment,
    code: s.code,
    lang: s.lang,
    parts: s.parts,
    minutes: extra.minutes,
    step: s.beat,
    steps: live.script.length,
    people: s.players.map((p) => ({ id: p.id, name: p.name, online: live.online.has(p.id), ready: extra.ready.has(p.id), lit: playing && live.down.has(p.id) })),
    computers: Math.max(0, s.seats.length - humans),
    done: extra.done,
    facts: factsOf(s, live, beat),
    chart: chartFor(s, live, beat, stage),
    ask,
    bids: auctionBoard && season ? auctionBids(s, season, kind === 'award') : null,
    taps: tapsOf(s, beat, revealed),
    tanks: day && kind === 'order' ? tanks(s, dayId!) : null,
    call: day && kind === 'call' ? {
      ringing: day.called.length - day.accepted.length,
      accepted: day.accepted.length,
      companies: day.called.length,
    } : null,
    sells: matchBoard ? marketBids(s, dayId!, 'less', kind === 'match' || beat.q === 'spread') : null,
    buys: matchBoard ? marketBids(s, dayId!, 'more', kind === 'match' || beat.q === 'spread') : null,
    pairs: day && kind === 'hold' && stage === 'partners' ? day.links.map((l) => ({ less: nameAt(s, l.sellId), more: nameAt(s, l.buyId), mw: l.mw })) : null,
    hold: day && kind === 'hold' ? holdHours(s, live, dayId!) : null,
    outcome: day && kind === 'result' ? outcomeOf(s, dayId!) : null,
    heard: kind === 'explain' && stage === 'shown' ? {
      part: [0, 1, 2, 3].map((i) => Object.values(s.heard).filter((items) => items.includes(i)).length / Math.max(1, Object.keys(s.heard).length)),
      listeners: Object.keys(s.heard).length,
    } : null,
    review: kind === 'final' || kind === 'debrief' ? reviewOf(s, live) : null,
  };
}

/** How the room understood it: only first taps count, and only where the game had not helped. */
function tapsOf(s: State, beat: Beat, revealed: boolean): number[] | null {
  if (!revealed) return null;
  let from: string | null = null;
  if (beat.kind === 'who') from = beat.id;
  else if (beat.kind === 'award' && beat.season === 'summer') from = 'auction:summer';
  else if (beat.kind === 'match' && beat.day !== 'winter1') from = `order:${beat.day}`;
  if (!from) return null;
  const picks = Object.values(s.answers[tapKey(from)] ?? {});
  return MOVES.map((_, i) => picks.filter((p) => p === i).length);
}

const ACTIONS: readonly Action[] = ['less', 'more'];

const kindAt = (season: Season, seat: number, action: Action): CustomerKind => customerOf(season, seat, action).kind;

function nameAt(s: State, id: string): string | null {
  const seat = seatOf(id);
  const player = seat === null ? null : s.seats[seat];
  return s.players.find((p) => p.id === player)?.name ?? null;
}

function chartFor(s: State, live: Live, beat: Beat, stage: string): Chart | null {
  if (!beat.season || !s.seasons[beat.season]) return null;
  const { day } = beat;
  if (!day) return chartOf(s, beat.season, null);
  const state = s.days[day]!;
  const matched = beat.kind === 'match' || shown(s, live, `match:${day}`);
  return chartOf(s, beat.season, day, {
    called: beat.kind !== 'call' || stage === 'shown',
    surprise: beat.kind === 'gate' ? stage === 'surprise' : s.beat > indexOf(live, `gate:${day}`),
    redispatch: matched ? state.match?.mw ?? 0 : 0,
  });
}

function auctionBids(s: State, season: Season, revealed: boolean): BoardBid[] {
  const state = s.seasons[season]!;
  const request = requestOf(season, state);
  return meritOrder(contractBids(season, state), 'sell').map((b) => {
    const seat = seatOf(b.id);
    return {
      id: b.id,
      mw: b.mw,
      price: b.price,
      taken: revealed && seat !== null && state.won.includes(seat) ? b.mw : 0,
      kind: seat === null ? null : kindAt(season, seat, SEASONS[season].action),
      misfit: revealed ? misfit(request, b) : null,
      blocked: null,
    };
  });
}

function marketBids(s: State, dayId: DayId, action: Action, revealed: boolean): BoardBid[] {
  const day = s.days[dayId]!;
  const match = day.match!;
  const fills = action === 'less' ? match.sells : match.buys;
  const { blocked, season } = DAYS[dayId];
  const scale = s.seasons[season]!.scale;
  const offers = Object.entries(day.orders)
    .filter(([, o]) => o.action === action)
    .map(([key, o]) => ({ id: `s${key}`, areaId: placeFor(season, action) as string, mw: customerOf(season, Number(key), action).mw, price: o.price, seq: o.seq }));
  if (blocked && action === 'more') offers.push({ id: 'blocked', areaId: blocked.area, mw: blocked.mw * scale, price: blocked.price, seq: -1 });
  return meritOrder(offers, action === 'less' ? 'sell' : 'buy').map((o) => ({
    id: o.id,
    mw: o.mw,
    price: o.price,
    taken: revealed ? fills.find((f) => f.offerId === o.id)?.mw ?? 0 : 0,
    kind: o.id === 'blocked' ? null : kindAt(season, seatOf(o.id)!, action),
    misfit: null,
    blocked: revealed && o.id === 'blocked' ? blocked!.area : null,
  }));
}

function holdHours(s: State, live: Live, dayId: DayId): HoldHour[] {
  const day = s.days[dayId]!;
  const plan = DAYS[dayId];
  const { area, action } = SEASONS[plan.season];
  const limit = cableOf(s.seasons[plan.season]!);
  const hours = plan.hours.map(({ hour, why }, i): HoldHour => ({
    hour, why, area, limit, startsAt: day.startsAt === null ? 0 : hourStart(day.startsAt, i),
    need: why === 'redispatch' ? day.needMw : day.callMw, relief: 0, counter: 0, read: { relief: 0, counter: 0 },
  }));
  s.seats.forEach((id, seat) => {
    const automatic = id === null || !live.online.has(id);
    const since = id === null ? undefined : live.down.get(id);
    const tickets = ticketsOf(s, dayId, seat);
    const mine = tickets.map((t) => t.i);
    for (const t of tickets) {
      const h = hours[t.i]!;
      const side = t.action === action ? 'relief' : 'counter';
      const pressed = since !== undefined && day.startsAt !== null && pressCounts(day.startsAt, t.i, since, mine);
      if (automatic || pressed) h[side] += t.mw;
      h.read[side] += t.mw * (automatic ? 1 : day.startsAt === null ? 0 : shareSoFar(day, seat, t.i, pressed ? since : null));
    }
  });
  return hours;
}

/** Is there anything yet that the room can look back on? */
export const hasReview = (s: State): boolean =>
  (Object.keys(DAYS) as DayId[]).some((day) => outcomeOf(s, day)) || (s.parts.check && CHECKS.some((q) => checkShift(s, q).after !== null));

function reviewOf(s: State, live: Live): Review {
  const days = (Object.keys(DAYS) as DayId[]).flatMap((day) => {
    const outcome = outcomeOf(s, day);
    return outcome ? [{ day, outcome }] : [];
  });
  const sum = (f: (d: { day: DayId; outcome: DayOutcome }) => number) => days.reduce((total, d) => total + f(d), 0);
  return {
    days,
    checks: s.parts.check ? CHECKS.map((q) => ({ q, ...checkShift(s, q) })) : [],
    early: partRight(s, 'early', QUESTIONS.early.right),
    late: partRight(s, 'late1', QUESTIONS.late.right),
    redispatchBill: sum((d) => d.outcome.redispatchBill),
    redispatchAtCost: sum((d) => billAtCost(s, d.day)),
    contractBill: sum((d) => d.outcome.contractBill),
    withoutContracts: sum((d) => waitingPrice(s, d.day) * d.outcome.contractMwh),
    best: bestOf(s, live),
  };
}

/** Three different ways to be the best; nobody is ever shown at the bottom of a list. */
function bestOf(s: State, live: Live): Review['best'] {
  const tallies = s.players.map((p) => ({ name: p.name, t: tallyOf(s, live.script, p, (i) => isShown(s, live, i)) }));
  const present = tallies.filter(({ t }) => t.items >= 0.6 * t.ofItems);
  const best = (pick: (t: Tally) => { got: number; of: number }): NameList | null => {
    const rated = present.flatMap(({ name, t }) => (pick(t).of > 0 ? [{ name, value: Math.round((100 * pick(t).got) / pick(t).of) }] : []));
    if (rated.length === 0) return null;
    const value = Math.max(...rated.map((r) => r.value));
    // In a small rehearsal it can be that nobody did it: nothing to be proud of.
    if (value === 0) return null;
    return { value, names: rated.filter((r) => r.value === value).map((r) => r.name) };
  };
  return { market: best((t) => t.market), know: best((t) => t.know), deliver: best((t) => t.deliver) };
}

// ---------------------------------------------------------------- a phone

export function playerView(s: State, live: Live, player: Player): PlayerView {
  const beat = live.script[s.beat]!;
  const moment = momentOf(s, live);
  const { kind, stage, day: dayId, season } = moment;
  const { seat } = player;
  const revealed = isShown(s, live, s.beat);
  const day = dayId ? s.days[dayId] : undefined;
  const awarded = season !== null && shown(s, live, `award:${season}`);
  const matched = dayId !== null && shown(s, live, `match:${dayId}`);

  const base = askOf(beat, revealed);
  const pick = base ? s.answers[answerKey(beat)]?.[player.id] ?? null : null;
  const contract = awarded ? contractResult(s, season, seat) : null;
  const order = matched ? orderResult(s, dayId, seat) : null;
  const mustAccept = !!day && day.called.some((c) => c.seat === seat) && !day.accepted.includes(seat);

  let tickets: Ticket[] = [];
  if (dayId && day) {
    // A call is known once the phone has rung; a match once the room has seen it.
    tickets = ticketsOf(s, dayId, seat).filter((t) => (t.why === 'redispatch' ? matched : kind !== 'call' || stage !== 'tennet' || t.why === 'tennet'));
  }
  const place = dayId ? DAYS[dayId].season : season;

  return {
    role: 'player',
    ...moment,
    code: s.code,
    lang: s.lang,
    name: player.name,
    pair: pairOfSeat(seat, place ?? 'winter'),
    tookOver: player.tookOver,
    facts: factsOf(s, live, beat),
    ask: base ? { ...base, pick, given: stage === 'again' ? s.answers.lateAgain?.[player.id] !== undefined : pick !== null, points: base.right === null ? null : answerPoints(beat.q!, pick ?? undefined) } : null,
    checks: kind === 'lobby' && s.parts.check ? CHECKS.map((q) => {
      const chosen = s.answers[q]?.[player.id] ?? null;
      return { q, options: QUESTIONS[q].first, right: null, pick: chosen, given: chosen !== null, points: null };
    }) : null,
    tapped: kind === 'who' ? {
      first: s.answers[tapKey(beat.id)]?.[player.id] ?? null,
      last: s.answers.whoNow?.[player.id] ?? null,
      right: helpingMove(season!),
    } : null,
    bid: bidFor(s, live, beat, stage, player),
    contract: contract && { ...contract, mw: customerOf(season!, seat, SEASONS[season!].action).mw },
    ringing: kind === 'call' && mustAccept ? (stage === 'tennet' ? 'tennet' : stage === 'ring' ? 'operator' : null) : null,
    tickets,
    order: order ? {
      ...order,
      mw: customerOf(place!, seat, order.action).mw,
      filled: tickets.find((t) => t.why === 'redispatch')?.mw ?? 0,
    } : null,
    partner: matched ? partnerOf(s, dayId, seat) : null,
    hold: day?.startsAt && kind === 'hold' && stage === 'run' ? {
      startsAt: day.startsAt,
      hours: DAYS[dayId!].hours.map(({ hour }, i) => ({ hour, startsAt: hourStart(day.startsAt!, i), mine: tickets.some((t) => t.i === i) })),
    } : null,
    earnings: kind === 'result' && day?.meter ? tickets.map((t) => {
      const own = t.why === 'redispatch' ? orderCost(place!, seat, t.action) : contractCost(place!, seat);
      const perMwh = t.why === 'redispatch' && t.action === 'more' ? own - t.price : t.price - own;
      return { ...t, own, quarters: quartersOf(day, seat, t.i)!, profit: t.mw * shareOf(day, seat, t.i) * perMwh };
    }) : null,
    tally: kind === 'result' || kind === 'final' || kind === 'debrief' || kind === 'reality' ? tallyOf(s, live.script, player, (i) => isShown(s, live, i)) : null,
    heard: s.heard[player.id] ?? null,
  };
}

function bidFor(s: State, live: Live, beat: Beat, stage: string, player: Player): PhoneBid | null {
  const { seat } = player;
  if (beat.kind === 'auction') {
    const season = beat.season!;
    const { action } = SEASONS[season];
    const { bids, out } = s.seasons[season]!;
    const bid = bids[seat];
    return {
      mode: 'contract',
      choices: [{ action, own: contractCost(season, seat), busy: false }],
      // In winter the right button was found one step earlier; in summer it is up to the player.
      now: { action: bid || season === 'winter' ? action : null, margin: bid?.margin ?? MARGIN.start, final: bid?.final ?? false, out: out.includes(seat) },
      yesterday: null,
      advice: null,
    };
  }
  if (beat.kind === 'order' && stage !== 'example') {
    const dayId = beat.day!;
    const { season } = DAYS[dayId];
    const { orders, out, advice } = s.days[dayId]!;
    const order = orders[seat];
    const before = dayId === 'winter2' && !firstOrder(live.script, s.beat, player) ? s.days.winter1?.match : null;
    return {
      mode: 'order',
      choices: ACTIONS.map((a) => ({ action: a, own: orderCost(season, seat, a), busy: !canOrder(s, dayId, seat, a) })),
      now: { action: order?.action ?? advice[seat] ?? null, margin: order?.margin ?? MARGIN.start, final: order?.final ?? false, out: out.includes(seat) },
      yesterday: before && before.sells.length > 0 && before.buys.length > 0 ? { less: Math.max(...before.sells.map((f) => f.price)), more: Math.min(...before.buys.map((f) => f.price)) } : null,
      advice: advice[seat] ?? null,
    };
  }
  return null;
}

/** Who does the opposite of this seat. Everybody is named, so that nobody waves at a phone that does not know. */
function partnerOf(s: State, dayId: DayId, seat: number): PlayerView['partner'] {
  const mine = s.days[dayId]!.links.filter((l) => seatOf(l.sellId) === seat || seatOf(l.buyId) === seat);
  const [biggest, ...rest] = mine.sort((a, b) => b.mw - a.mw);
  if (!biggest) return null;
  const selling = seatOf(biggest.sellId) === seat;
  const other = (l: typeof biggest) => nameAt(s, selling ? l.buyId : l.sellId);
  return { name: other(biggest), action: selling ? 'more' : 'less', mw: biggest.mw, also: rest.map(other).filter((x) => x !== null) };
}

