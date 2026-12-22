import type { Link, RedispatchResult } from './market';
import type { Lang } from './protocol';
import type { Action, DayId, Season } from './scenario';
import type { Parts } from './script';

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
}

/** Keys are seat numbers. */
export type BySeat<T> = Record<string, T>;

/**
 * Per winner: the best price for its customer that would also have won, if everybody else
 * had done the same. Null when there was too little without this one: any price would have won.
 */
export type BestPrices = BySeat<number | null>;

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

export interface DayState {
  callMw: number;
  called: { seat: number; mw: number }[];
  accepted: number[];
  /** Overload on the day itself. */
  needMw: number;
  orders: BySeat<SeatBid>;
  /** Players who chose not to place an order. */
  out: number[];
  /** The side the game suggests to players who do this for the first time. */
  advice: BySeat<Action>;
  match: RedispatchResult | null;
  best: BestPrices;
  links: Link[];
  /** Start of the first hour of "hold the line". */
  startsAt: number | null;
  /** Milliseconds held per quarter-hour, while it runs. */
  held: BySeat<number[]>;
  /** Delivered or not, per quarter-hour, once it is over. */
  meter: BySeat<boolean[]> | null;
}

export interface State {
  v: 1;
  code: string;
  hostToken: string;
  lang: Lang;
  parts: Parts;
  openedAt: number;
  /** Position in the script. */
  beat: number;
  stage: number;
  /** When this stage began. */
  startedAt: number;
  endsAt: number | null;
  pausedLeft: number | null;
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
  /** Sentences ticked while listening to a neighbour. */
  heard: Record<string, number[]>;
}
