import { beforeAll, describe, expect, it } from 'vitest';
import { PAIRS } from '../../src/core/customers';
import {
  billAtCost, closeAuction, closeOrders, openAuction, openOrders, outcomeOf, placeContractBid, placeOrder,
  prepareDay, prepareSeason, readMeters, tanks, ticketsOf, waitingPrice,
} from '../../src/core/engine';
import { Random } from '../../src/core/random';
import { Room } from '../../src/core/room';
import { DAY_IDS, DAYS, MIN_COMPANIES, type DayId, type Season } from '../../src/core/scenario';
import { contractResult, orderResult, type BidResult } from '../../src/core/score';
import { MARGIN, type State } from '../../src/core/state';

type Style = 'shy' | 'sensible' | 'greedy';
const MARGINS: Record<Style, [number, number]> = { shy: [0, 0], sensible: [2, 5], greedy: [10, 15] };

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
  /** Rounds with something to deliver, per level. */
  const busy = { ahead: s.seats.map(() => 0), intra: s.seats.map(() => 0) };
  const days: { day: DayId; ok: boolean; unsolved: number; busy: number; bill: number; atCost: number; mwh: number; waited: number }[] = [];

  for (const season of ['winter', 'summer'] as const) {
    prepareSeason(s, season);
    openAuction(s, season);
    // Equal prices: first come, first served. So people have to come in a random order.
    for (const seat of order()) placeContractBid(s, season, seat, margin(seat), true);
    closeAuction(s, season, () => true);
    for (let seat = 0; seat < players; seat++) note(seat, contractResult(s, season, seat));
    for (const day of DAY_IDS.filter((d) => DAYS[d].season === season)) {
      const { level } = DAYS[day];
      prepareDay(s, day);
      if (level === 'intra') {
        openOrders(s, day);
        // Like people who watch the two tanks: help the side that is short.
        for (const seat of order()) {
          const { less, more } = tanks(s, day);
          placeOrder(s, day, seat, less <= more ? 'less' : 'more', margin(seat), true);
        }
        closeOrders(s, day, () => true);
        for (let seat = 0; seat < players; seat++) note(seat, orderResult(s, day, seat));
      }
      const deliver = s.seats.map((_, seat) => ticketsOf(s, day, seat).length > 0);
      deliver.forEach((d, seat) => (busy[level][seat]! += Number(d)));
      readMeters(s, day, () => true);
      const o = outcomeOf(s, day)!;
      days.push({
        day, ok: o.ok, unsolved: o.unsolved, busy: deliver.slice(0, players).filter(Boolean).length / players,
        bill: o.agreed.bill, atCost: billAtCost(s, day), mwh: o.agreed.mwh, waited: level === 'ahead' ? waitingPrice(s, day) * o.agreed.mwh : 0,
      });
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

  it('gives most people something to deliver in every round of level 1, and nearly everybody in the end', () => {
    const part = (day: DayId) => mean(games.flatMap((g) => g.days.filter((d) => d.day === day).map((d) => d.busy)));
    for (const day of DAY_IDS) expect(part(day)).toBeGreaterThan(0.45);
    const calm = games.flatMap((g) => g.busy.ahead.slice(0, n).map((x, seat) => x + g.busy.intra[seat]!).filter((_, seat) => g.style[seat] !== 'greedy'));
    expect(calm.filter((x) => x === 0).length / calm.length).toBeLessThan(0.03);
  });

  it('usually finds enough on both sides, but not always', () => {
    const traded = games.flatMap((g) => g.days).filter((d) => DAYS[d.day].level === 'intra');
    expect(traded.filter((d) => d.unsolved === 0).length / traded.length).toBeGreaterThan(0.85);
  });

  it('makes waiting for the day itself dearer than the contracts, nearly always', () => {
    const sum = (g: ReturnType<typeof market>, pick: 'bill' | 'waited') => g.days.filter((d) => DAYS[d.day].level === 'ahead').reduce((total, d) => total + d[pick], 0);
    expect(games.filter((g) => sum(g, 'waited') > sum(g, 'bill')).length / games.length).toBeGreaterThan(0.95);
  });

  it('never costs less than what it costs the companies', () => {
    for (const g of games) for (const d of g.days) if (d.unsolved === 0) expect(d.bill).toBeGreaterThanOrEqual(d.atCost);
  });

  it('costs about as much per MWh as the instructions say', () => {
    const price = (level: 'ahead' | 'intra', pick: 'bill' | 'atCost') => {
      const days = games.flatMap((g) => g.days).filter((d) => DAYS[d.day].level === level);
      return days.reduce((sum, d) => sum + d[pick], 0) / days.reduce((sum, d) => sum + d.mwh, 0);
    };
    const between = (x: number, lo: number, hi: number) => expect(lo < x && x < hi, `${x}`).toBe(true);
    between(price('ahead', 'bill'), 75, 95);
    between(price('intra', 'bill'), 145, 190);
  });
});

describe('the best price that a phone shows afterwards', () => {
  /** Everybody does the same again, only one price is different: how many MW are used of this one? */
  const auctionAgain = (s: State, season: Season, seat: number) => (price: number) => {
    const copy = structuredClone(s);
    copy.seasons[season]!.bids[seat]!.price = price;
    closeAuction(copy, season, () => false);
    return contractResult(copy, season, seat)!.used;
  };
  const ordersAgain = (s: State, day: DayId, seat: number) => (price: number) => {
    const copy = structuredClone(s);
    copy.days[day]!.orders[seat]!.price = price;
    closeOrders(copy, day, () => false);
    const { sells, buys } = copy.days[day]!.match!;
    return [...sells, ...buys].find((f) => f.offerId === `s${seat}`)?.mw ?? 0;
  };

  it.each([[3, 40], [12, 14], [30, 3]])('brings more than any other price would have done, with %i players', (n, rounds) => {
    const seen = { better: 0, exact: 0, free: 0, partly: 0, whole: 0, lost: 0 };
    const check = (r: BidResult | null, selling: boolean, usedAt: (price: number) => number) => {
      if (!r || r.price === null || r.limit === null) return;
      const sign = selling ? 1 : -1;
      const profit = (price: number) => usedAt(price) * sign * (price - r.own) || 0;
      expect(usedAt(r.price)).toBe(r.used);
      expect(r.used > 0).toBe(r.chosen);
      if (!r.best) {
        // The last one in is no longer the last with a slightly better offer next to it.
        expect(usedAt(r.limit - sign * MARGIN.step)).toBeGreaterThan(0);
        seen.lost++;
        return;
      }
      // Tries every price on the slider.
      const most = Math.max(...Array.from({ length: MARGIN.max / MARGIN.step + 1 }, (_, i) => profit(r.own + sign * i * MARGIN.step)));
      expect(profit(r.limit)).toBe(most);
      expect(usedAt(r.limit)).toBe(r.best.mw);
      expect(r.points).toBe(most === 0 ? 100 : Math.round((100 * profit(r.price)) / most));
      if (r.best.next === null) expect(usedAt(r.own + sign * MARGIN.max)).toBeGreaterThan(0);
      seen[r.best.next === null ? 'free' : r.best.mw < r.used ? 'partly' : r.best.mw > r.used ? 'whole' : r.limit === r.price ? 'exact' : 'better']++;
    };
    for (let i = 0; i < rounds; i++) {
      const { s } = market(n, 500 * n + i);
      for (let seat = 0; seat < n; seat++) {
        for (const season of ['winter', 'summer'] as const) check(contractResult(s, season, seat), true, auctionAgain(s, season, seat));
      }
      for (const day of DAY_IDS.filter((d) => DAYS[d].level === 'intra')) {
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
    for (const [kind, times] of Object.entries(seen)) expect(times, kind).toBeGreaterThan(0);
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
