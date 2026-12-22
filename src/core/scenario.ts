import type { CongestionDirection } from './market';

/** The substations of the workshop. */
export type Area = 'hemweg' | 'noord' | 'kadijk' | 'meer';
/** Every player has one customer in each of these. The full cable is always the one to Kadijk. */
export type Place = 'kadijk' | 'hemweg';
/** What a player can do with a customer: take less from the grid, or more. */
export type Action = 'less' | 'more';
export type Season = 'winter' | 'summer';
export type DayId = 'winter1' | 'winter2' | 'summer';

/** The four buttons on a phone. Picks are stored as an index in this list. */
export const MOVES: readonly { place: Place; action: Action }[] = [
  { place: 'kadijk', action: 'less' },
  { place: 'kadijk', action: 'more' },
  { place: 'hemweg', action: 'less' },
  { place: 'hemweg', action: 'more' },
];

/** Capacity of the cable for ten companies, in MW. Everything grows with the group. */
export const CABLE_MW = 40;
/**
 * EUR per MWh on the ordinary power market, the same all game so that there is only one
 * number to remember. Game rule: in reality it changes every quarter-hour.
 */
export const POWER_PRICE = 150;
/** Computer companies join until there is a real market. */
export const MIN_COMPANIES = 10;

export interface SeasonPlan {
  area: Place;
  direction: CongestionDirection;
  /** What helps in that area; elsewhere the opposite is needed. */
  action: Action;
  minHours: number;
  /** A bid that is cheap but cannot last as long as a call; it wins nothing and teaches a lot. */
  decoy: { mw: number; price: number; maxHours: number } | null;
}

export const SEASONS: Record<Season, SeasonPlan> = {
  winter: { area: 'kadijk', direction: 'offtake', action: 'less', minHours: 1, decoy: { mw: 3, price: 30, maxHours: 0.5 } },
  summer: { area: 'kadijk', direction: 'feedIn', action: 'more', minHours: 1, decoy: null },
};

/** Where an action is useful: the relieving one behind the full cable, its opposite anywhere else. */
export const placeFor = (season: Season, action: Action): Place => (action === SEASONS[season].action ? 'kadijk' : 'hemweg');
/** Index in MOVES of the button that relieves the cable. */
export const helpingMove = (season: Season): number => MOVES.findIndex((m) => m.place === 'kadijk' && m.action === SEASONS[season].action);

export type HourWhy = 'tennet' | 'redispatch' | 'contract';

export interface DayPlan {
  season: Season;
  /** Part of the contracted MW that the operator calls. */
  callShare: number;
  /** Hours to deliver, in order. */
  hours: readonly { hour: number; why: HourWhy }[];
  /** Best counter bid of the day, from a district that has no room for it. */
  blocked: { area: Area; mw: number; price: number } | null;
}

export const DAYS: Record<DayId, DayPlan> = {
  winter1: { season: 'winter', callShare: 0.6, hours: [{ hour: 19, why: 'redispatch' }, { hour: 20, why: 'contract' }], blocked: null },
  winter2: {
    season: 'winter',
    callShare: 0.9,
    hours: [{ hour: 18, why: 'tennet' }, { hour: 19, why: 'redispatch' }, { hour: 20, why: 'contract' }],
    blocked: { area: 'noord', mw: 4, price: 145 },
  },
  summer: { season: 'summer', callShare: 0.8, hours: [{ hour: 13, why: 'contract' }, { hour: 14, why: 'redispatch' }], blocked: null },
};

/** Overload on the day itself, as a part of the number of companies. */
export const REDISPATCH_SHARE = 0.45;

/** Load per hour for a 40 MW cable: winter is the chart of the workshop deck, summer is feed-in. */
export const PROFILE: Record<Season, { from: number; mw: readonly number[] }> = {
  winter: { from: 14, mw: [24, 25, 27, 33, 37, 40, 40, 39, 36, 27] },
  summer: { from: 9, mw: [14, 22, 30, 37, 40, 40, 38, 31, 24, 15] },
};

export function round(x: number): number {
  return Math.floor(x + 0.5);
}

export function scaleFor(companies: number): number {
  return Math.max(1, round(companies / MIN_COMPANIES));
}
