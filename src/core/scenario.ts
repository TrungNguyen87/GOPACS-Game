import type { CongestionDirection } from './market';

/** The substations of the workshop. */
export type Area = 'hemweg' | 'noord' | 'kadijk' | 'meer';
/** Every player has one customer in each of these. The full cable is always the one to Kadijk. */
export type Place = 'kadijk' | 'hemweg';
/** What a player can do with a customer: take less from the grid, or more. */
export type Action = 'less' | 'more';
export type Season = 'winter' | 'summer';
/**
 * The timeline has a door in it: at 12:00 on the day before, the day-ahead market closes. Each
 * side of that door is a level of the game. Before it the grid operator calls contracts; after
 * it only redispatch is left.
 */
export type Level = 'ahead' | 'intra';
/** One round of the game is one day: three with a call, three with a surprise. */
export type DayId = 'evening' | 'tennet' | 'sunday' | 'eagles' | 'frost' | 'clouds';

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

/** What an hour of delivering is about. In a quiet hour nobody has to do anything: then it is a matter of waiting. */
export type HourWhy = 'tennet' | 'redispatch' | 'contract' | 'quiet';

export interface DayPlan {
  level: Level;
  season: Season;
  /** Part of the requested MW that the operator calls. Only in the first level. */
  callShare: number;
  /** Hours on the wall during the delivery, in order. */
  hours: readonly { hour: number; why: HourWhy }[];
  /** Best counter bid of the day, from a district that has no room for it. Only in the second level. */
  blocked: { area: Area; mw: number; price: number } | null;
  /** In reality contracts and redispatch work side by side. This is the day of which the call shows on the same cable. */
  besides: DayId | null;
}

const promised = { level: 'ahead', blocked: null, besides: null } as const;
const traded = { level: 'intra', callShare: 0 } as const;

/** In the order of the game. In the first level you wait for your own hour; in the second you hold together with your partner. */
export const DAYS: Record<DayId, DayPlan> = {
  evening: { ...promised, season: 'winter', callShare: 0.8, hours: [{ hour: 19, why: 'quiet' }, { hour: 20, why: 'contract' }] },
  tennet: { ...promised, season: 'winter', callShare: 1, hours: [{ hour: 18, why: 'tennet' }, { hour: 19, why: 'quiet' }, { hour: 20, why: 'contract' }] },
  sunday: { ...promised, season: 'summer', callShare: 0.8, hours: [{ hour: 12, why: 'quiet' }, { hour: 13, why: 'contract' }] },
  eagles: { ...traded, season: 'winter', hours: [{ hour: 19, why: 'redispatch' }], blocked: null, besides: 'evening' },
  frost: { ...traded, season: 'winter', hours: [{ hour: 19, why: 'redispatch' }], blocked: { area: 'noord', mw: 4, price: 145 }, besides: 'evening' },
  clouds: { ...traded, season: 'summer', hours: [{ hour: 14, why: 'redispatch' }], blocked: null, besides: 'sunday' },
};
export const DAY_IDS = Object.keys(DAYS) as DayId[];

/** Overload on the day itself, as a part of the number of companies. */
export const REDISPATCH_SHARE = 0.5;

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
