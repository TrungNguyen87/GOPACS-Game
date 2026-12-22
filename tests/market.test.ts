import { describe, expect, it } from 'vitest';
import { fillInOrder, matchRedispatch, meritOrder, totalMw, type Offer } from '../src/core/market';

let seq = 0;
const offer = (areaId: string, mw: number, price: number, id = `${areaId}-${mw}@${price}`): Offer => ({
  id,
  areaId,
  mw,
  price,
  seq: seq++,
});

/** Small deterministic generator so failures can be reproduced. */
function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}

describe('numbers from the FLEXCON 2024 workshop deck', () => {
  it('contract activation, slides 10-12: 6 MW at Hoogte Kadijk takes 1 + 3 + 2 MW', () => {
    const contracts = [offer('hk', 1, 80), offer('hk', 3, 110), offer('hk', 2, 200), offer('hk', 3, 280), offer('hk', 5, 320)];
    const fills = fillInOrder(meritOrder(contracts, 'sell'), 6);
    expect(fills.map((f) => [f.mw, f.price])).toEqual([[1, 80], [3, 110], [2, 200]]);
  });

  it('redispatch, slides 24-29: 5 MW costs 1150 - 660 = a spread of 490 euro', () => {
    const sells = [offer('hk', 2, 200), offer('hk', 3, 250), offer('hk', 3, 340), offer('hk', 2, 500)];
    const buys = [offer('hw', 4, 90), offer('hw', 3, 110), offer('hw', 1, 140), offer('hw', 1, 190)];
    const r = matchRedispatch({ areaId: 'hk', direction: 'offtake', mw: 5 }, sells, buys);
    expect(r.sellValue).toBe(1150);
    expect(r.buyValue).toBe(660);
    expect(r.spread).toBe(490);
    expect(r.unsolvedMw).toBe(0);
    expect(r.sells.map((f) => f.price)).toEqual([200, 250]);
    expect(r.buys.map((f) => f.price)).toEqual([190, 140, 110]);
  });
});

describe('redispatch rules', () => {
  it('ignores relief from outside and counter bids from inside the congested area', () => {
    const r = matchRedispatch(
      { areaId: 'hk', direction: 'offtake', mw: 2 },
      [offer('hw', 2, 1), offer('hk', 2, 300)],
      [offer('hk', 2, 999), offer('hw', 2, 100)],
    );
    expect(r.sells[0]!.price).toBe(300);
    expect(r.buys[0]!.price).toBe(100);
  });

  it('turns the sides around for feed-in congestion: buy inside, sell outside', () => {
    const r = matchRedispatch(
      { areaId: 'hk', direction: 'feedIn', mw: 3 },
      [offer('hw', 2, 60), offer('hw', 4, 75)],
      [offer('hk', 1, 5), offer('hk', 2, 30), offer('hk', 2, 20)],
    );
    expect(r.buys.map((f) => [f.mw, f.price])).toEqual([[2, 30], [1, 20]]);
    expect(r.sells.map((f) => [f.mw, f.price])).toEqual([[2, 60], [1, 75]]);
    expect(r.spread).toBe(2 * 60 + 75 - (2 * 30 + 20));
  });

  it('never activates relief without an equal counter volume, so the energy balance holds', () => {
    const r = matchRedispatch({ areaId: 'hk', direction: 'offtake', mw: 5 }, [offer('hk', 5, 200)], [offer('hw', 2, 100)]);
    expect(totalMw(r.sells)).toBe(2);
    expect(totalMw(r.buys)).toBe(2);
    expect(r.unsolvedMw).toBe(3);
  });

  it('skips a better counter bid when it would overload its own area, and says so', () => {
    const best = offer('full', 3, 190);
    const next = offer('hw', 3, 120);
    const r = matchRedispatch(
      { areaId: 'hk', direction: 'offtake', mw: 3, roomByArea: { full: 0, hw: 10 } },
      [offer('hk', 3, 200)],
      [best, next],
    );
    expect(r.buys.map((f) => f.offerId)).toEqual([next.id]);
    expect(r.blockedOfferIds).toEqual([best.id]);
  });

  it('gives an equal price to whoever came first', () => {
    const late = { ...offer('hk', 2, 200, 'late'), seq: 9 };
    const early = { ...offer('hk', 2, 200, 'early'), seq: 3 };
    expect(meritOrder([late, early], 'sell').map((o) => o.id)).toEqual(['early', 'late']);
    expect(meritOrder([late, early], 'buy').map((o) => o.id)).toEqual(['early', 'late']);
  });

  it('returns an empty, honest result when nobody bids', () => {
    const r = matchRedispatch({ areaId: 'hk', direction: 'offtake', mw: 4 }, [], []);
    expect(r).toMatchObject({ mw: 0, unsolvedMw: 4, spread: 0, sells: [], buys: [], blockedOfferIds: [] });
  });
});

describe('the match is optimal, checked against brute force', () => {
  /** Tries every split of `need` MW over the offers and returns the best total value. */
  function bestValue(offers: Offer[], need: number, sign: 1 | -1, cap: Record<string, number>): number {
    let best = Infinity;
    const walk = (i: number, left: number, value: number, used: Record<string, number>) => {
      if (left === 0) best = Math.min(best, sign * value);
      if (left === 0 || i === offers.length) return;
      const o = offers[i]!;
      const room = (cap[o.areaId] ?? Infinity) - (used[o.areaId] ?? 0);
      for (let mw = 0; mw <= Math.min(o.mw, left, room); mw++) {
        walk(i + 1, left - mw, value + mw * o.price, { ...used, [o.areaId]: (used[o.areaId] ?? 0) + mw });
      }
    };
    walk(0, need, 0, {});
    return sign * best;
  }

  it('for 300 random order books with per-area limits', () => {
    const rand = rng(7);
    const int = (lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1));
    for (let t = 0; t < 300; t++) {
      const sells = Array.from({ length: int(1, 5) }, (_, i) => offer('hk', int(1, 4), int(100, 400), `s${i}`));
      const areas = ['a', 'b', 'c'];
      const buys = Array.from({ length: int(1, 5) }, (_, i) => offer(areas[int(0, 2)]!, int(1, 4), int(20, 200), `b${i}`));
      const roomByArea = { a: int(0, 5), b: int(0, 5), c: int(0, 5) };
      const r = matchRedispatch({ areaId: 'hk', direction: 'offtake', mw: int(1, 9), roomByArea }, sells, buys);

      expect(totalMw(r.sells)).toBe(r.mw);
      expect(totalMw(r.buys)).toBe(r.mw);
      const usedByArea: Record<string, number> = {};
      for (const f of r.buys) {
        const area = buys.find((o) => o.id === f.offerId)!.areaId;
        usedByArea[area] = (usedByArea[area] ?? 0) + f.mw;
      }
      for (const [area, mw] of Object.entries(usedByArea)) expect(mw).toBeLessThanOrEqual(roomByArea[area as 'a']);
      if (r.mw > 0) {
        expect(r.sellValue).toBe(bestValue(sells, r.mw, 1, {}));
        expect(r.buyValue).toBe(bestValue(buys, r.mw, -1, roomByArea));
      }
    }
  });
});
