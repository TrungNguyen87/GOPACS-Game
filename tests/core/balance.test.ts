import { beforeAll, describe, expect, it } from 'vitest';
import { PAIRS } from '../../src/core/customers';
import {
  billAtCost, canOrder, closeAuction, closeOrders, openAuction, openOrders, outcomeOf, placeContractBid, placeOrder,
  prepareDay, prepareSeason, readMeters, tanks, ticketsOf, waitingPrice,
} from '../../src/core/engine';
import { Random } from '../../src/core/random';
import { Room } from '../../src/core/room';
import { DAYS, MIN_COMPANIES, type DayId, type Season } from '../../src/core/scenario';
import { contractResult, orderResult, type BidResult } from '../../src/core/score';
import { MARGIN, type State } from '../../src/core/state';

type Style = 'shy' | 'sensible' | 'greedy';
const MARGINS: Record<Style, [number, number]> = { shy: [0, 0], sensible: [2, 5], greedy: [10, 15] };
const DAY_IDS = Object.keys(DAYS) as DayId[];

/** Plays only the market side, without rooms and phones: a thousand games take about a second. */
function market(players: number, seed: number) {
  const random = new Random(seed);
  const s = JSON.parse(Room.create({ code: 'KVTM', hostToken: 'x', lang: 'en', now: 0 }).serialise()) as State;
  const seats = Math.max(players, MIN_COMPANIES);
  s.seats = Array.from({ length: seats }, (_, i) => (i < players ? `p${i}` : null));
  const style = s.seats.map(() => random.pick<Style>(['shy', 'sensible', 'sensible', 'greedy']));
  const margin = (seat: number) => random.int(...MARGINS[style[seat]!]) * 10;
  const order = () => random.shuffle(Array.from({ length: players }, (_, seat) => seat));
  const points = s.seats.map(() => [] as number[]);
  const note = (seat: number, r: BidResult | null) => {
    if (r && r.points !== null) points[seat]!.push(r.points);
  };
  const busy = s.seats.map(() => 0);
  const days: { day: DayId; ok: boolean; unsolved: number; called: number; bill: number; atCost: number; calls: number; waited: number }[] = [];

  for (const season of ['winter', 'summer'] as const) {
    prepareSeason(s, season);
    openAuction(s, season);
    // Equal prices: first come, first served. So people have to come in a random order.
    for (const seat of order()) placeContractBid(s, season, seat, margin(seat), true);
    closeAuction(s, season, () => true);
    for (let seat = 0; seat < players; seat++) note(seat, contractResult(s, season, seat));
    for (const day of DAY_IDS.filter((d) => DAYS[d].season === season)) {
      prepareDay(s, day);
      openOrders(s, day, () => false);
      for (const seat of order()) {
        const { less, more } = tanks(s, day);
        // Like people who watch the two tanks: help the side that is short.
        const wanted = less <= more ? 'less' : 'more';
        const action = canOrder(s, day, seat, wanted) ? wanted : wanted === 'less' ? 'more' : 'less';
        placeOrder(s, day, seat, action, margin(seat), true);
      }
      closeOrders(s, day, () => true);
      for (let seat = 0; seat < players; seat++) {
        note(seat, orderResult(s, day, seat));
        if (ticketsOf(s, day, seat).length > 0) busy[seat]!++;
      }
      readMeters(s, day, () => true);
      const o = outcomeOf(s, day)!;
      const state = s.days[day]!;
      days.push({ day, ok: o.ok, unsolved: o.unsolved, called: state.called.length, bill: o.redispatchBill, atCost: billAtCost(s, day), calls: o.contractBill, waited: waitingPrice(s, day) * o.contractMwh });
    }
  }
  return { s, style, points, busy, days, players };
}

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

describe.each([3, 10, 25, 60])('a room with %i players', (n) => {
  let games: ReturnType<typeof market>[];
  beforeAll(() => {
    games = Array.from({ length: n > 30 ? 60 : 200 }, (_, i) => market(n, 1000 * n + i));
  });
  const scores = (pick: (g: ReturnType<typeof market>, seat: number) => boolean) =>
    games.flatMap((g) => g.points.flatMap((p, seat) => (seat < n && pick(g, seat) ? p : [])));

  it('rewards a sensible price more than fear or greed', () => {
    const by = (style: Style) => mean(scores((g, seat) => g.style[seat] === style));
    expect(by('sensible')).toBeGreaterThan(by('shy') + 10);
    expect(by('sensible')).toBeGreaterThan(by('greedy') + 20);
  });

  it('gives nearly everybody who is not greedy something to deliver', () => {
    const busy = games.flatMap((g) => g.busy.slice(0, n).filter((_, seat) => g.style[seat] !== 'greedy'));
    expect(busy.filter((b) => b === 0).length / busy.length).toBeLessThan(0.1);
    for (const g of games) for (const d of g.days) expect(d.called).toBeGreaterThan(0);
  });

  it('usually finds enough on both sides, but not always', () => {
    const solved = games.flatMap((g) => g.days).filter((d) => d.unsolved === 0).length / (games.length * 3);
    expect(solved).toBeGreaterThan(0.85);
  });

  it('makes waiting for the day itself dearer than the contracts, nearly always', () => {
    const sum = (g: ReturnType<typeof market>, pick: 'calls' | 'waited') => g.days.reduce((total, d) => total + d[pick], 0);
    expect(games.filter((g) => sum(g, 'waited') > sum(g, 'calls')).length / games.length).toBeGreaterThan(0.95);
  });

  it('never costs less than what it costs the companies', () => {
    for (const g of games) for (const d of g.days) if (d.unsolved === 0) expect(d.bill).toBeGreaterThanOrEqual(d.atCost);
  });
});

describe('the best price that a phone shows afterwards', () => {
  /** Everybody does the same again, only one price is different. */
  const auctionAgain = (s: State, season: Season, seat: number) => (price: number) => {
    const copy = structuredClone(s);
    copy.seasons[season]!.bids[seat]!.price = price;
    closeAuction(copy, season, () => false);
    return copy.seasons[season]!.won.includes(seat);
  };
  const ordersAgain = (s: State, day: DayId, seat: number) => (price: number) => {
    const copy = structuredClone(s);
    copy.days[day]!.orders[seat]!.price = price;
    closeOrders(copy, day, () => false);
    const { sells, buys } = copy.days[day]!.match!;
    return [...sells, ...buys].some((f) => f.offerId === `s${seat}`);
  };

  it.each([[3, 60], [12, 40], [30, 12]])('would have won, and one step more would not, with %i players', (n, rounds) => {
    const seen = { better: 0, free: 0, last: 0, lost: 0 };
    const check = (r: BidResult | null, selling: boolean, winsAt: (price: number) => boolean) => {
      if (!r || r.price === null || r.limit === null) return;
      const step = selling ? MARGIN.step : -MARGIN.step;
      const edge = r.own + (selling ? MARGIN.max : -MARGIN.max);
      expect(winsAt(r.price)).toBe(r.chosen);
      if (!r.chosen) {
        // The last one in is no longer the last with a slightly better offer next to it.
        expect(winsAt(r.limit - step)).toBe(true);
        seen.lost++;
        return;
      }
      expect(winsAt(r.limit)).toBe(true);
      if (r.free) expect(winsAt(edge)).toBe(true);
      else if (r.limit !== edge) expect(winsAt(r.limit + step)).toBe(false);
      seen[r.free ? 'free' : r.limit === r.price ? 'last' : 'better']++;
    };
    for (let i = 0; i < rounds; i++) {
      const { s } = market(n, 500 * n + i);
      for (let seat = 0; seat < n; seat++) {
        for (const season of ['winter', 'summer'] as const) check(contractResult(s, season, seat), true, auctionAgain(s, season, seat));
      }
      for (const day of DAY_IDS) {
        const checkDay = () => {
          for (let seat = 0; seat < n; seat++) {
            const r = orderResult(s, day, seat);
            check(r, r?.action === 'less', ordersAgain(s, day, seat));
          }
        };
        checkDay();
        // The same day in a room where hardly anybody offered less.
        const { orders } = s.days[day]!;
        for (const [seat] of Object.entries(orders).filter(([, o]) => o.action === 'less').slice(1)) delete orders[seat];
        closeOrders(s, day, () => false);
        checkDay();
      }
    }
    // Every kind of result came by, so nothing passed only because it never happened.
    for (const [kind, times] of Object.entries(seen)) expect(times, kind).toBeGreaterThan(5);
  });
});

it('gives every pair of customers about the same chance', () => {
  // 12 players, so every pair is on the table exactly once; all with the same style.
  const perPair: number[][] = PAIRS.map(() => []);
  for (let i = 0; i < 400; i++) {
    const g = market(12, 77_000 + i);
    g.points.forEach((p, seat) => {
      if (g.style[seat] === 'sensible') perPair[seat]!.push(...p);
    });
  }
  const means = perPair.map(mean);
  expect(Math.max(...means) - Math.min(...means)).toBeLessThan(12);
});
