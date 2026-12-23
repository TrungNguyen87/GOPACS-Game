import type { Link, RedispatchResult } from './market';
import type { Lang } from './protocol';
import type { Action, DayId, Season } from './scenario';
import type { Parts, Turn } from './script';

/** Profit on top of break-even that players ask with one slider, in EUR per MWh. */
export const MARGIN = { step: 10, max: 150, start: 30, computer: 50 } as const;

export interface Player {
  id: string;
  /** Secret of the phone; brings the player back after a lost connection. */
  token: string;
  name: string;
  seat: number;
  /** First beat this player could take part in from the start. Earlier decisions do not count for them. */
  since: number;
  /** Got a company that the computer had been running, with the contract it may have. */
  tookOver: boolean;
}

/** A bid of one seat, in the auction or for redispatch. */
export interface SeatBid {
  action: Action;
  margin: number;
  /** EUR per MWh; follows from the customer's cost and the margin. */
  price: number;
  /** Order of arrival. */
  seq: number;
  /** The player pressed the button. */
  final: boolean;
  /** The computer made this bid for a phone that was gone: no merit of the player. */
  helped?: true;
}

/** Keys are seat numbers. */
export type BySeat<T> = Record<string, T>;

/** The price with which a winner would have earned most, if everybody else had done the same. */
export interface Best {
  price: number;
  /** MW that would have been used at that price: the last order can be used partly. */
  mw: number;
  /** Price of the offer that would have been used instead. Null when there was none: then any price was good. */
  next: number | null;
}

/** One per winner. */
export type BestPrices = BySeat<Best>;

export interface SeasonState {
  /** The cable carries 40 x scale MW. */
  scale: number;
  /** MW in the flex request. */
  mw: number;
  bids: BySeat<SeatBid>;
  /** Players who chose not to bid. */
  out: number[];
  /** Seats with a contract, best bid first. */
  won: number[];
  contracted: number;
  limit: number | null;
  best: BestPrices;
}

/** A day of the first level has a call, a day of the second one orders; the other half stays empty. */
export interface DayState {
  /** Really called: less than what is needed when there are too few contracts. */
  callMw: number;
  called: { seat: number; mw: number }[];
  accepted: number[];
  /** Seats that let the phone ring the last time. A contract counts anyway. */
  silent: number[];
  /** Too much for the cable: in the hours of the contracts, or by surprise on the day itself. */
  needMw: number;
  orders: BySeat<SeatBid>;
  /** Players who chose not to place an order. */
  out: number[];
  match: RedispatchResult | null;
  best: BestPrices;
  links: Link[];
  /** Start of the first hour of "hold the line". */
  startsAt: number | null;
  /** Milliseconds held per quarter-hour, while it runs. */
  held: BySeat<number[]>;
  /** The same, but held by the computer: for a phone that was gone, until it came back. */
  covered: BySeat<number[]>;
  /** Hours that did not count because the finger was already down long before they began. */
  early: BySeat<number[]>;
  /** Delivered or not, per quarter-hour, once it is over. */
  meter: BySeat<boolean[]> | null;
}

/** A device with a control screen. */
export interface ControlKey {
  /** Public name of the device, for example `host:2`. */
  id: string;
  token: string;
}

/** What the game master can lay over the picture on the big screen. */
export type Cover = 'join' | 'break';

export interface State {
  v: 4;
  code: string;
  /** The first one started the game; it can hand the control to others. */
  keys: ControlKey[];
  /** Good for one device, for a short time: it stands on a screen that others may see. */
  lent: { key: string; until: number } | null;
  /** Of the big screen. */
  lang: Lang;
  parts: Parts;
  /** The game goes on by itself; otherwise every step waits for the game master. */
  auto: boolean;
  /** May the big screen make sounds? */
  sound: boolean;
  cover: Cover | null;
  /** The room has a break, also while the join code is on the big screen for whoever comes back. */
  rest: boolean;
  /** An earlier step that the big screen shows once more, as a position in the script. */
  look: number | null;
  /** The break or the look back stopped the clock, so the end of it starts the clock again. */
  stopped: boolean;
  /** Steps that the room has seen to the end. What was passed over has nothing to show. */
  played: string[];
  openedAt: number;
  /** Position in the script. */
  beat: number;
  stage: number;
  /** When this stage began. */
  startedAt: number;
  endsAt: number | null;
  pausedLeft: number | null;
  /** The time for the players is up: phones are locked, and the next step waits for the game master. */
  over: boolean;
  /** More time was given while everybody was ready: to think again. Then it does not end early once more. */
  unhurried: boolean;
  /** Player per seat; null is a computer company. */
  seats: (string | null)[];
  players: Player[];
  banned: string[];
  count: number;
  seq: number;
  seasons: Partial<Record<Season, SeasonState>>;
  days: Partial<Record<DayId, DayState>>;
  /** Picks per question (see `answerKey`) and player. */
  answers: Record<string, Record<string, number>>;
  /** Sentences that a player heard from a neighbour, per turn: in every pair two people listen, one after the other. */
  heard: Record<Turn, Record<string, number[]>>;
}
