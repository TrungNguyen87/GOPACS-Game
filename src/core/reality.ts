/**
 * The closing "this is real" slide: open requests on the actual GOPACS Auctions, from
 * the public endpoint https://api.gopacs-services.eu/auctions/v1/offerings.
 */
export interface Reality {
  /** Date of the figures, YYYY-MM-DD. */
  date: string;
  requests: number;
  mw: number;
  byOperator: { name: string; requests: number; mw: number }[];
  /** Requests because of too much consumption / too much generation. */
  offtake: number;
  feedIn: number;
  examples: { place: string; mw: number; from: string; operator: string }[];
}

/** The fields we use; everything else in the response is ignored. */
interface Offering {
  municipality?: unknown;
  contractStartDate?: unknown;
  requestedControllableCapacityW?: unknown;
  congestionDirection?: unknown;
  systemOperatorName?: unknown;
}

const EXAMPLES = 4;

/** Returns null when the answer does not look like a list of requests. */
export function summariseOfferings(raw: unknown, date: string): Reality | null {
  if (!Array.isArray(raw)) return null;
  const rows = (raw as Offering[]).flatMap((o) => {
    const watt = o?.requestedControllableCapacityW;
    if (typeof watt !== 'number' || !(watt > 0) || typeof o.systemOperatorName !== 'string') return [];
    return [{
      place: typeof o.municipality === 'string' ? o.municipality.split(',').map((s) => s.trim()).join(', ') : '',
      mw: watt / 1e6,
      from: typeof o.contractStartDate === 'string' ? o.contractStartDate.slice(0, 10) : '',
      operator: o.systemOperatorName,
      feedIn: o.congestionDirection === 'feedIn',
    }];
  });
  if (rows.length === 0) return null;

  const operators = new Map<string, { name: string; requests: number; mw: number }>();
  for (const r of rows) {
    const op = operators.get(r.operator) ?? { name: r.operator, requests: 0, mw: 0 };
    op.requests++;
    op.mw += r.mw;
    operators.set(r.operator, op);
  }
  const round = (x: number) => Math.round(x * 10) / 10;
  const feedIn = rows.filter((r) => r.feedIn).length;
  return {
    date,
    requests: rows.length,
    mw: round(rows.reduce((sum, r) => sum + r.mw, 0)),
    byOperator: [...operators.values()].map((o) => ({ ...o, mw: round(o.mw) })).sort((a, b) => b.requests - a.requests),
    offtake: rows.length - feedIn,
    feedIn,
    examples: rows
      .filter((r) => r.place)
      .sort((a, b) => b.mw - a.mw)
      .slice(0, EXAMPLES)
      .map(({ place, mw, from, operator }) => ({ place, mw: round(mw), from, operator })),
  };
}

/** For a classroom without internet, or when the public endpoint is slow or has changed. */
export const SNAPSHOT: Reality = {
  date: '2026-12-22',
  requests: 68,
  mw: 526.4,
  byOperator: [
    { name: 'Liander', requests: 52, mw: 337.4 },
    { name: 'Enexis', requests: 12, mw: 139 },
    { name: 'Stedin', requests: 4, mw: 50 },
  ],
  offtake: 68,
  feedIn: 0,
  examples: [
    { place: 'Haarlemmermeer', mw: 41, from: '2027-01-01', operator: 'Liander' },
    { place: 'Utrecht', mw: 30, from: '2026-10-31', operator: 'Stedin' },
    { place: 'Eindhoven', mw: 23.6, from: '2027-01-01', operator: 'Enexis' },
    { place: "'s-Hertogenbosch", mw: 21.4, from: '2027-01-01', operator: 'Enexis' },
  ],
};
