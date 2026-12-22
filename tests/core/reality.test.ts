import { describe, expect, it } from 'vitest';
import { SNAPSHOT, summariseOfferings } from '../../src/core/reality';

const offering = (municipality: string, mw: number, systemOperatorName: string, congestionDirection = 'offtake') => ({
  municipality, requestedControllableCapacityW: mw * 1e6, systemOperatorName, congestionDirection, contractStartDate: '2027-01-01T00:00:00Z', other: 1,
});

describe('the real auctions', () => {
  it('are added up per operator', () => {
    const summary = summariseOfferings([offering('Utrecht', 30, 'Stedin'), offering('Haarlem, Heemstede', 5.25, 'Liander'), offering('Arnhem', 2, 'Liander', 'feedIn')], '2026-12-22')!;
    expect(summary).toMatchObject({ date: '2026-12-22', requests: 3, mw: 37.3, offtake: 2, feedIn: 1 });
    expect(summary.byOperator[0]).toEqual({ name: 'Liander', requests: 2, mw: 7.3 });
    expect(summary.examples[0]).toEqual({ place: 'Utrecht', mw: 30, from: '2027-01-01', operator: 'Stedin' });
  });

  it('are left out when the answer looks different from what we know', () => {
    for (const strange of [null, {}, [], 'down for maintenance', [{ hello: 1 }], [{ requestedControllableCapacityW: '5', systemOperatorName: 'X' }]]) {
      expect(summariseOfferings(strange, '2026-12-22')).toBeNull();
    }
  });

  it('have a dated copy that adds up', () => {
    const sum = (f: (o: (typeof SNAPSHOT.byOperator)[number]) => number) => SNAPSHOT.byOperator.reduce((t, o) => t + f(o), 0);
    expect(sum((o) => o.requests)).toBe(SNAPSHOT.requests);
    expect(sum((o) => o.mw)).toBeCloseTo(SNAPSHOT.mw, 0);
    expect(SNAPSHOT.offtake + SNAPSHOT.feedIn).toBe(SNAPSHOT.requests);
  });
});
