import { pairOfSeat, type CustomerKind, type Pair } from './customers';
import {
  billAtCost, bookOf, cableOf, chartOf, contractBids, contractCost, customerOf, hourStart, orderCost,
  outcomeOf, pressCounts, quartersOf, requestOf, seatOf, shareOf, shareSoFar, tanks, ticketsOf, waitingPrice,
  type Book, type Chart, type DayOutcome, type Ticket,
} from './engine';
import { meritOrder, misfit, type Misfit } from './market';
import type { Lang, Signal } from './protocol';
import { CHECKS, QUESTIONS, type CheckId, type QuestionId } from './questions';
import { DAY_IDS, DAYS, helpingMove, MOVES, placeFor, POWER_PRICE, SEASONS, type Action, type Area, type DayId, type HourWhy, type Level, type Season } from './scenario';
import type { Beat, Kind, Parts, Section } from './script';
import { answerKey, answerPoints, contractResult, guessKey, orderResult, tallyOf, tapKey, type BidResult, type OrderResult, type Tally } from './score';
import { MARGIN, type Cover, type Player, type SeatBid, type State } from './state';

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
  section: Section;
  round: DayId | null;
  /** Which round of this level it is, from 1: some can be left out. */
  nth: number | null;
  season: Season | null;
  day: DayId | null;
  stage: string;
  endsAt: number | null;
  pausedLeft: number | null;
  /** This clock is only the time to read, before the game goes on by itself; nobody has to do anything. */
  reading: boolean;
  /** The time for the players is up: nothing can be changed any more, and the game master decides when to go on. */
  over: boolean;
  /** At zero the next step comes by itself. */
  itself: boolean;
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
  /** Nobody traded, so `sells` and `buys` are only an example. */
  supposed: boolean;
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

export interface WallAsk extends Ask {
  /** Answers per option id; hidden while people are still thinking. */
  counts: number[] | null;
  /** Part of the answers that was right the first time, for questions that are asked twice. */
  before: number | null;
  /** The same part now, for the questions from before the game: of the people who answered both times. */
  after: number | null;
  /** Level 2 asks the question of level 1 again at another moment: the part that was right then. */
  earlier: number | null;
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

/** What the room did in one level. */
export interface LevelReview {
  level: Level;
  rounds: { day: DayId; outcome: DayOutcome }[];
  stars: Stars;
  /** Right answers to the key question of the level, the first time and in the end. */
  insight: { first: number | null; last: number | null };
  bill: Bill | null;
  /** In level 2: the bill of level 1, to compare. */
  earlier: Bill | null;
}

/** The same three in both levels, and each of them measures a part of the goal. */
export interface Stars {
  /** Enough on offer: the whole request in the auction, or both sides of every trade. */
  offers: boolean;
  /** In every round nine tenths of what was promised was delivered, on both sides. */
  delivered: boolean;
  /** More than half of the room had the key question right; null when it was not asked. */
  understood: boolean | null;
}

/** What the operator pays for a number of MWh, and what it would have paid if everybody had asked exactly the own cost. */
export interface Bill {
  mwh: number;
  paid: number;
  atCost: number;
}

export interface Review {
  days: { day: DayId; outcome: DayOutcome }[];
  checks: { q: CheckId; before: number | null; after: number | null }[];
  /** Right answers to the question that was asked twice in one day. */
  early: number | null;
  late: number | null;
  bills: Record<Level, Bill | null>;
  /** What the MWh under contract would have cost when bought on the day itself. */
  waited: number | null;
  best: { market: NameList | null; know: NameList | null; deliver: NameList | null };
}

/** What the big screen shows. Anybody can open one, so nothing in here may be a secret. */
export interface ScreenView extends Moment {
  role: 'screen' | 'control';
  code: string;
  lang: Lang;
  sound: boolean;
  cover: Cover | null;
  /** This is an earlier step, shown once more. */
  past: boolean;
  /** Counts the sounds that the game master made. */
  signal: { what: Signal; n: number };
  parts: Parts;
  /** Time that the rest of the game takes. */
  minutes: number;
  /** Position in the game, for the progress line. */
  step: number;
  steps: number;
  /** On the big screen only while the names are needed: in the lobby and in the warm-up. */
  people: Person[];
  computers: number;
  done: { n: number; of: number } | null;
  facts: Facts | null;
  chart: Chart | null;
  ask: WallAsk | null;
  bids: BoardBid[] | null;
  /** First taps on the four buttons (see MOVES), once the answer is known. */
  taps: number[] | null;
  tanks: Record<Action, number> | null;
  call: { ringing: number; accepted: number; companies: number } | null;
  sells: BoardBid[] | null;
  buys: BoardBid[] | null;
  /** Level 2: who delivers with whom. */
  pairs: { less: string | null; more: string | null; mw: number }[] | null;
  /** Level 1: the people who were called; all others are computers. */
  crew: { names: string[]; computers: number } | null;
  hold: HoldHour[] | null;
  outcome: DayOutcome | null;
  level: LevelReview | null;
  heard: { part: number[]; listeners: number } | null;
  review: Review | null;
}

/** What the room really gets to see: told by the big screens themselves. */
export interface ScreenStatus {
  /** Connected big screens. */
  n: number;
  /** The step that is on it. */
  at: string | null;
  visible: boolean;
  full: boolean;
  /** Its browser allows sounds: somebody has clicked on it. */
  sound: boolean;
}

/** Where a jump leads, and how many minutes it leaves out. */
export interface JumpTarget {
  at: string;
  minutes: number;
}

/**
 * What the control screen knows on top of that, so that the game master can lead without
 * seeing the big screen. This one needs a key: the right answers are in it.
 */
export interface ControlView extends ScreenView {
  role: 'control';
  /** This device, for example `host:1`. */
  me: string;
  auto: boolean;
  /** Who still has something to do. */
  waiting: string[];
  /** The answers so far, and which one is right, also while people are thinking. */
  peek: { right: number; counts: number[] } | null;
  /** The next step, as `at`; null at the end. */
  next: string | null;
  jumps: { round: JumpTarget | null; level: JumpTarget | null };
  screens: ScreenStatus;
  /** What should be on the big screen now: an earlier step while the room looks back. */
  shows: string;
  /** Connected control screens, this one included. */
  controls: number;
  /** Until when another device can take the key that was lent; null when there is none. */
  lentUntil: number | null;
}

export interface PhoneAsk extends Ask {
  pick: number | null;
  /** Has answered now; in a second vote the first answer stands until then. */
  given: boolean;
  points: number | null;
  /** The own answer to the same question in the first level; null when there was none. */
  earlier: number | null;
}

export interface PhoneBid {
  mode: 'contract' | 'order';
  /** What can be offered, with the price at which the customer earns nothing. */
  choices: { action: Action; own: number }[];
  /** `counts`: this price is a bid already, signed or not. Before that it is only an example. */
  now: { action: Action | null; margin: number; final: boolean; out: boolean; counts: boolean };
  /** Only while trading: everybody sees where the last price stands. */
  book: Book | null;
}

export interface Earning extends Ticket {
  own: number;
  /** What the meter saw, per quarter-hour. */
  quarters: boolean[];
  profit: number;
}

/** What somebody did in one level, for the end of it. */
export interface Deeds {
  /** Contracts won or orders used, of the auctions or trades that this player could join. */
  deals: number;
  of: number;
  /** Quarter-hours to deliver, and how many were. */
  quarters: number;
  held: number;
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
  /** `rank`: the cheapest contract is called first. `signed`: false for who only moved the price until time was up. */
  contract: (BidResult & { mw: number; signed: boolean; rank: { n: number; of: number } | null }) | null;
  /** The phone is ringing for this player right now. */
  ringing: 'tennet' | 'operator' | null;
  tickets: Ticket[];
  order: (OrderResult & { mw: number; filled: number }) | null;
  /** The biggest partner, who may be a computer, and the other people. */
  partner: { name: string | null; action: Action; mw: number; also: string[] } | null;
  hold: { startsAt: number; hours: { hour: number; mine: boolean; startsAt: number }[] } | null;
  /** For who has nothing to deliver: will the line hold? And later: did it? */
  guess: { holds: boolean | null; held: boolean | null } | null;
  earnings: Earning[] | null;
  deeds: Deeds | null;
  /** The score so far; after a level the score in that level. */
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

function momentOf(s: State, live: Live): Moment {
  const beat = live.script[s.beat]!;
  const { id: stage, seconds, follows } = beat.stages[s.stage]!;
  const { id, kind, section, round, season, day } = beat;
  const { endsAt, pausedLeft, over } = s;
  const rounds = new Set(live.script.slice(0, s.beat + 1).filter((b) => b.section === section && b.round !== null).map((b) => b.round));
  return {
    at: `${id}/${stage}`, beat: id, kind, section, round, nth: round ? rounds.size : null, season, day, stage, endsAt, pausedLeft, over,
    reading: (seconds === undefined || over) && (endsAt !== null || pausedLeft !== null), itself: s.auto || follows === true,
  };
}

/** Prices in EUR per MWh for a question about a trade that did not happen. */
const SUPPOSED = { sell: POWER_PRICE + 50, buy: POWER_PRICE - 60 } as const;

function factsOf(s: State, live: Live, beat: Beat): Facts | null {
  const season = beat.season ? s.seasons[beat.season] : undefined;
  if (!season || !beat.season) return null;
  const plan = SEASONS[beat.season];
  const day = beat.day ? s.days[beat.day] : undefined;
  const chart = chartOf(s, beat.season, day ? beat.day : null);
  const match = beat.day !== null && shown(s, live, `match:${beat.day}`) ? day?.match : null;
  // The question about the money has to be asked with some amounts, also when there was no trade.
  const supposed = beat.q === 'spread' && match?.mw === 0;
  const need = day?.needMw ?? 0;
  return {
    companies: s.seats.length,
    cable: cableOf(season),
    power: POWER_PRICE,
    request: season.mw,
    minHours: plan.minHours,
    call: day ? day.callMw : Math.max(...chart.hours) - chart.limit,
    need,
    sells: supposed ? need * SUPPOSED.sell : match?.sellValue ?? 0,
    buys: supposed ? need * SUPPOSED.buy : match?.buyValue ?? 0,
    blockedPrice: beat.day ? DAYS[beat.day].blocked?.price ?? 0 : 0,
    decoyPrice: plan.decoy?.price ?? 0,
    decoyHours: plan.decoy?.maxHours ?? 0,
    supposed,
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

/** The state as it was at the end of an earlier step: everything that was decided there is still known. */
const lookingAt = (s: State, live: Live, index: number): State => ({ ...s, beat: index, stage: live.script[index]!.stages.length - 1, endsAt: null, pausedLeft: null, over: false });

export function screenView(now: State, live: Live, extra: Pick<ScreenView, 'done' | 'minutes' | 'signal'> & { ready: ReadonlySet<string> }): ScreenView {
  const s = now.look === null ? now : lookingAt(now, live, now.look);
  const beat = live.script[s.beat]!;
  const moment = momentOf(s, live);
  const { kind, stage, day: dayId, season, section } = moment;
  const day = dayId ? s.days[dayId] : undefined;
  const revealed = isShown(s, live, s.beat);
  const playing = kind === 'lobby' || kind === 'warmup';

  let ask: WallAsk | null = null;
  const base = askOf(beat, revealed);
  if (base) {
    let shift: ReturnType<typeof checkShift> = { before: null, after: null };
    if (revealed && kind === 'again') shift = checkShift(s, beat.q as CheckId);
    else if (revealed && kind === 'debate') shift.before = partRight(s, 'late1', QUESTIONS.late.right);
    // Not during the first vote: then everybody has to think for themselves.
    const earlier = kind === 'debate' && stage !== 'open' ? partRight(s, 'early', QUESTIONS.early.right) : null;
    ask = { ...base, counts: revealed ? countsOf(s, beat) : null, ...shift, earlier };
  }

  const auctionBoard = kind === 'award' || beat.q === 'cheapest';
  const matchBoard = day?.match && (kind === 'match' || beat.q === 'spread' || beat.q === 'noord');
  const starting = day && kind === 'hold' && stage === 'ready';
  return {
    role: 'screen',
    ...moment,
    code: s.code,
    lang: s.lang,
    sound: s.sound,
    cover: s.cover,
    past: s.look !== null,
    signal: extra.signal,
    parts: s.parts,
    minutes: extra.minutes,
    step: s.beat,
    steps: live.script.length,
    people: s.players.map((p) => ({ id: p.id, name: p.name, online: live.online.has(p.id), ready: extra.ready.has(p.id), lit: playing && live.down.has(p.id) })),
    computers: Math.max(0, s.seats.length - s.players.length),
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
    pairs: starting && day.match ? day.links.map((l) => ({ less: nameAt(s, l.sellId), more: nameAt(s, l.buyId), mw: l.mw })) : null,
    crew: starting && !day.match ? crewOf(s, day.called.map((c) => c.seat)) : null,
    hold: day && kind === 'hold' ? holdHours(s, live, dayId!) : null,
    outcome: day && kind === 'result' ? outcomeOf(s, dayId!) : null,
    level: kind === 'done' ? levelReview(s, live, section as Level) : null,
    heard: kind === 'explain' && stage === 'shown' ? {
      part: [0, 1, 2, 3].map((i) => Object.values(s.heard).filter((items) => items.includes(i)).length / Math.max(1, Object.keys(s.heard).length)),
      listeners: Object.keys(s.heard).length,
    } : null,
    review: kind === 'final' || kind === 'debrief' ? reviewOf(s, live) : null,
  };
}

/** Answers per option. */
function countsOf(s: State, beat: Beat): number[] {
  const { first } = QUESTIONS[beat.q!];
  const picks = Object.values(s.answers[answerKey(beat)] ?? {});
  return first.map((_, option) => picks.filter((p) => p === option).length);
}

/** Everything the big screen shows, and what the room may not see yet. */
export function controlView(s: State, live: Live, extra: Pick<ScreenView, 'done' | 'minutes' | 'signal'> & { ready: ReadonlySet<string> }, more: Pick<ControlView, 'me' | 'waiting' | 'next' | 'jumps' | 'screens' | 'controls'>): ControlView {
  const beat = live.script[s.beat]!;
  let peek: ControlView['peek'] = null;
  if (beat.q) peek = { right: QUESTIONS[beat.q].right, counts: countsOf(s, beat) };
  else if (beat.kind === 'who') peek = { right: helpingMove(beat.season!), counts: firstTaps(s, beat.id) };
  // While the room looks back, the control screen stays with the game.
  const here = screenView({ ...s, look: null }, live, extra);
  return {
    ...here, role: 'control', auto: s.auto, peek, past: s.look !== null,
    shows: s.look === null ? here.at : momentOf(lookingAt(s, live, s.look), live).at,
    lentUntil: s.lent?.until ?? null,
    ...more,
  };
}

/** How the room understood it: only first taps count, and only where the game had not helped. */
function tapsOf(s: State, beat: Beat, revealed: boolean): number[] | null {
  if (!revealed) return null;
  let from: string | null = null;
  if (beat.kind === 'who') from = beat.id;
  else if (beat.kind === 'award' && beat.season === 'summer') from = 'auction:summer';
  else if (beat.kind === 'match' && beat.day !== 'eagles') from = `order:${beat.day}`;
  return from ? firstTaps(s, from) : null;
}

function firstTaps(s: State, beat: string): number[] {
  const picks = Object.values(s.answers[tapKey(beat)] ?? {});
  return MOVES.map((_, i) => picks.filter((p) => p === i).length);
}

const ACTIONS: readonly Action[] = ['less', 'more'];

const kindAt = (season: Season, seat: number, action: Action): CustomerKind => customerOf(season, seat, action).kind;

function nameAt(s: State, id: string): string | null {
  const seat = seatOf(id);
  const player = seat === null ? null : s.seats[seat];
  return s.players.find((p) => p.id === player)?.name ?? null;
}

function crewOf(s: State, seats: readonly number[]): ScreenView['crew'] {
  const names = seats.map((seat) => nameAt(s, `s${seat}`)).filter((x) => x !== null);
  return { names, computers: seats.length - names.length };
}

function chartFor(s: State, live: Live, beat: Beat, stage: string): Chart | null {
  if (!beat.season || !s.seasons[beat.season]) return null;
  const { day } = beat;
  if (!day) return chartOf(s, beat.season, null);
  const state = s.days[day]!;
  const matched = beat.kind === 'match' || shown(s, live, `match:${day}`);
  return chartOf(s, beat.season, day, { called: beat.kind !== 'call' || stage === 'shown', redispatch: matched ? state.match?.mw ?? 0 : 0 });
}

/** The place in the row and not the seat: from a seat anybody could work out who asked this price. */
const boardId = (id: string, place: number): string => (seatOf(id) === null ? id : `bid${place}`);

function auctionBids(s: State, season: Season, revealed: boolean): BoardBid[] {
  const state = s.seasons[season]!;
  const request = requestOf(season, state);
  return meritOrder(contractBids(season, state), 'sell').map((b, i) => {
    const seat = seatOf(b.id);
    return {
      id: boardId(b.id, i),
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
  return meritOrder(offers, action === 'less' ? 'sell' : 'buy').map((o, i) => ({
    id: boardId(o.id, i),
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
    need: why === 'quiet' ? 0 : day.needMw, relief: 0, counter: 0, read: { relief: 0, counter: 0 },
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

const finished = (s: State, section: Section | null = null) => DAY_IDS.filter((day) => section === null || DAYS[day].level === section).flatMap((day) => {
  const outcome = outcomeOf(s, day);
  return outcome ? [{ day, outcome }] : [];
});

/** Was any round of this level played to the end? */
export const hasRounds = (s: State, section: Section): boolean => finished(s, section).length > 0;

/** Is there anything yet that the room can look back on? */
export const hasReview = (s: State): boolean =>
  finished(s).length > 0 || (s.parts.check && CHECKS.some((q) => checkShift(s, q).after !== null));

function billOf(s: State, level: Level): Bill | null {
  const rounds = finished(s, level);
  const sum = (f: (r: (typeof rounds)[number]) => number) => rounds.reduce((total, r) => total + f(r), 0);
  const mwh = sum((r) => r.outcome.agreed.mwh);
  return mwh === 0 ? null : { mwh, paid: sum((r) => r.outcome.agreed.bill), atCost: sum((r) => billAtCost(s, r.day)) };
}

/** A star for a part: nine tenths is good enough, because nobody has perfect thumbs. */
const MOSTLY = 0.9;

function levelReview(s: State, live: Live, level: Level): LevelReview {
  const rounds = finished(s, level);
  // Seen before and after the talking in level 2; in level 1 there is one answer.
  const q = level === 'ahead' ? 'early' : 'late';
  const { right } = QUESTIONS[q];
  const last = shown(s, live, level === 'ahead' ? 'question:early' : 'debate:late') ? partRight(s, q, right) : null;
  const requests = level === 'ahead' ? Object.values(s.seasons).filter((x) => x.limit !== null) : [];
  return {
    level,
    rounds,
    stars: {
      offers: requests.every((x) => x.contracted >= x.mw) && rounds.every((r) => r.outcome.unsolved === 0),
      delivered: rounds.some(({ outcome }) => outcome.agreed.mwh > 0) && rounds.every(({ outcome: { hours, unsolved } }) => hours.every((h) => h.relief >= MOSTLY * (h.need - unsolved) && (!h.counter || h.counter.done >= MOSTLY * h.counter.need))),
      understood: last === null ? null : last > 0.5,
    },
    insight: { first: level === 'intra' ? partRight(s, 'late1', right) : last, last },
    bill: billOf(s, level),
    earlier: level === 'intra' ? billOf(s, 'ahead') : null,
  };
}

function reviewOf(s: State, live: Live): Review {
  const days = finished(s);
  const promised = finished(s, 'ahead').filter((d) => d.outcome.agreed.mwh > 0);
  return {
    days,
    checks: s.parts.check ? CHECKS.map((q) => ({ q, ...checkShift(s, q) })) : [],
    early: partRight(s, 'early', QUESTIONS.early.right),
    late: partRight(s, 'late1', QUESTIONS.late.right),
    bills: { ahead: billOf(s, 'ahead'), intra: billOf(s, 'intra') },
    waited: promised.length === 0 ? null : promised.reduce((sum, d) => sum + waitingPrice(s, d.day) * d.outcome.agreed.mwh, 0),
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
    ask: base ? {
      ...base, pick,
      given: stage === 'again' ? s.answers.lateAgain?.[player.id] !== undefined : pick !== null,
      points: base.right === null ? null : answerPoints(beat.q!, pick ?? undefined),
      earlier: kind === 'debate' && stage !== 'open' ? s.answers.early?.[player.id] ?? null : null,
    } : null,
    checks: kind === 'lobby' && s.parts.check ? CHECKS.map((q) => {
      const chosen = s.answers[q]?.[player.id] ?? null;
      return { q, options: QUESTIONS[q].first, right: null, pick: chosen, given: chosen !== null, points: null, earlier: null };
    }) : null,
    tapped: kind === 'who' ? {
      first: s.answers[tapKey(beat.id)]?.[player.id] ?? null,
      last: s.answers.whoNow?.[player.id] ?? null,
      right: helpingMove(season!),
    } : null,
    bid: bidFor(s, beat, stage, player),
    contract: contract && {
      ...contract,
      mw: customerOf(season!, seat, SEASONS[season!].action).mw,
      signed: s.seasons[season!]!.bids[seat]?.final ?? false,
      rank: rankOf(s.seasons[season!]!.won, seat),
    },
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
    guess: guessOf(s, moment, player, tickets.length > 0),
    earnings: kind === 'result' && day?.meter ? earningsOf(s, dayId!, seat) : null,
    deeds: kind === 'done' ? deedsOf(s, live, player, moment.section as Level) : null,
    tally: ['result', 'done', 'final', 'debrief', 'reality'].includes(kind) ? tallyOf(s, live.script, player, (i) => isShown(s, live, i), kind === 'done' ? moment.section as Level : null) : null,
    heard: s.heard[player.id] ?? null,
  };
}

/** Place in the row of contracts: the operator calls the cheapest first. */
function rankOf(won: readonly number[], seat: number): { n: number; of: number } | null {
  const i = won.indexOf(seat);
  return i < 0 ? null : { n: i + 1, of: won.length };
}

function guessOf(s: State, { kind, stage, day }: Moment, player: Player, delivers: boolean): PlayerView['guess'] {
  if (!day || delivers || !((kind === 'hold' && stage === 'ready') || kind === 'result')) return null;
  const pick = s.answers[guessKey(day)]?.[player.id];
  // Who was not asked, or did not say anything, hears nothing about it afterwards.
  if (kind === 'result' && pick === undefined) return null;
  return { holds: pick === undefined ? null : pick === 0, held: kind === 'result' ? outcomeOf(s, day)?.ok ?? null : null };
}

function deedsOf(s: State, live: Live, player: Player, level: Level): Deeds {
  const { seat } = player;
  const deeds: Deeds = { deals: 0, of: 0, quarters: 0, held: 0, profit: 0 };
  live.script.forEach((beat, index) => {
    if (beat.section !== level || index < player.since || index > s.beat) return;
    if (beat.kind === 'auction' && s.seasons[beat.season!]?.limit != null) {
      deeds.of++;
      if (s.seasons[beat.season!]!.won.includes(seat)) deeds.deals++;
    } else if (beat.kind === 'order' && s.days[beat.day!]?.match) {
      deeds.of++;
      if (ticketsOf(s, beat.day!, seat).length > 0) deeds.deals++;
    } else if (beat.kind === 'hold' && s.days[beat.day!]?.meter) {
      for (const e of earningsOf(s, beat.day!, seat)) {
        deeds.quarters += e.quarters.length;
        deeds.held += e.quarters.filter(Boolean).length;
        deeds.profit += e.profit;
      }
    }
  });
  return deeds;
}

/** What each hour brought, once the meter has been read. */
function earningsOf(s: State, dayId: DayId, seat: number): Earning[] {
  const day = s.days[dayId]!;
  const { season } = DAYS[dayId];
  return ticketsOf(s, dayId, seat).map((t) => {
    const own = t.why === 'redispatch' ? orderCost(season, seat, t.action) : contractCost(season, seat);
    const perMwh = t.why === 'redispatch' && t.action === 'more' ? own - t.price : t.price - own;
    return { ...t, own, quarters: quartersOf(day, seat, t.i)!, profit: t.mw * shareOf(day, seat, t.i) * perMwh };
  });
}

function bidFor(s: State, beat: Beat, stage: string, player: Player): PhoneBid | null {
  const { seat } = player;
  const stateOf = (bid: SeatBid | undefined, out: readonly number[], action: Action | null): PhoneBid['now'] => ({
    action: bid?.action ?? action, margin: bid?.margin ?? MARGIN.start, final: bid?.final ?? false, out: out.includes(seat), counts: bid !== undefined,
  });
  if (beat.kind === 'auction' && stage === 'open') {
    const season = beat.season!;
    const { action } = SEASONS[season];
    const { bids, out } = s.seasons[season]!;
    return {
      mode: 'contract',
      choices: [{ action, own: contractCost(season, seat) }],
      // In winter the right button was found one step earlier; in summer it is up to the player.
      now: stateOf(bids[seat], out, season === 'winter' ? action : null),
      book: null,
    };
  }
  if (beat.kind === 'order' && stage === 'open') {
    const day = beat.day!;
    const { orders, out } = s.days[day]!;
    return {
      mode: 'order',
      choices: ACTIONS.map((a) => ({ action: a, own: orderCost(DAYS[day].season, seat, a) })),
      now: stateOf(orders[seat], out, null),
      book: bookOf(s, day, seat),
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

