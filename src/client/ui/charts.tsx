import './charts.css';

/**
 * Load of one area per hour against the limit of its cable. What is over the limit is
 * red; what flexibility took away stays visible as a ghost in the colour of the product
 * that did it, so the audience can see who solved the problem.
 */
export function LoadChart({ hours, limit, now, byContract = 0, byRedispatch = 0, limitLabel, unit = 'MW', width = 900, height = 420 }: {
  hours: readonly number[];
  limit: number;
  /** The hour the game is about. */
  now: number;
  /** MW taken away in that hour, per product. */
  byContract?: number;
  byRedispatch?: number;
  limitLabel: string;
  unit?: string;
  width?: number;
  height?: number;
}) {
  const left = 8;
  const right = 8;
  const top = 56;
  const bottom = 40;
  const peak = Math.max(limit, ...hours);
  const step = (width - left - right) / hours.length;
  const y = (mw: number) => top + (height - top - bottom) * (1 - mw / (peak * 1.02));
  const base = y(0);
  const bars = hours.map((mw, h) => {
    const removed = h === now ? byContract + byRedispatch : 0;
    const load = mw - removed;
    const x = left + h * step + 1.5;
    const w = step - 3;
    const under = Math.min(load, limit);
    return (
      <g key={h}>
        <rect x={x} y={y(under)} width={w} height={base - y(under)} rx={load > limit ? 0 : 3} class={h === now ? 'load now' : 'load'} />
        {load > limit && <rect x={x} y={y(load)} width={w} height={y(limit) - y(load) - 1.5} rx="3" class="over" />}
        {h === now && byContract > 0 && <rect x={x} y={y(mw - byRedispatch)} width={w} height={y(load) - y(mw - byRedispatch) - 2} rx="3" class="removed by-contract" />}
        {h === now && byRedispatch > 0 && <rect x={x} y={y(mw)} width={w} height={y(mw - byRedispatch) - y(mw) - 2} rx="3" class="removed by-redispatch" />}
      </g>
    );
  });
  const load = hours[now]! - byContract - byRedispatch;
  const xNow = left + (now + 0.5) * step;
  return (
    <svg class="chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${limitLabel}: ${limit} ${unit}. ${now}:00: ${load} ${unit}`}>
      <line class="axis" x1={left} x2={width - right} y1={base} y2={base} />
      {bars}
      <line class="limit" x1={left} x2={width - right} y1={y(limit)} y2={y(limit)} />
      <text x={left} y={y(limit) - 12} font-size="26" class="strong">{limitLabel} {limit} {unit}</text>
      <text x={xNow} y={y(Math.max(load + byContract + byRedispatch, limit)) - 12} font-size="34" text-anchor={now > 18 ? 'end' : 'middle'} class="strong" dx={now > 18 ? step / 2 : 0}>{load} {unit}</text>
      {[0, 6, 12, 18].map((h) => (
        <text key={h} x={left + h * step + 2} y={height - 10} font-size="22">{`${String(h).padStart(2, '0')}:00`}</text>
      ))}
      <text x={width - right} y={height - 10} font-size="22" text-anchor="end">24:00</text>
    </svg>
  );
}

export interface MeritBid {
  id: string;
  mw: number;
  price: number;
  taken: number;
  blocked?: boolean;
}

/**
 * Merit order of one side of the market: every bid is a block, as wide as its MW and as
 * high as its price, best bid first. Colour marks what the system operator took.
 */
export function MeritChart({ bids, need, needLabel, maxPrice, maxMw, tone = 'redispatch', width = 640, height = 400 }: {
  bids: readonly MeritBid[];
  need: number;
  needLabel: string;
  /** Shared by the two sides, so that heights can be compared. */
  maxPrice: number;
  maxMw: number;
  tone?: 'redispatch' | 'contract';
  width?: number;
  height?: number;
}) {
  const left = 6;
  const top = 64;
  const bottom = 38;
  const x = (mw: number) => left + ((width - left - 6) * mw) / maxMw;
  const y = (price: number) => top + (height - top - bottom) * (1 - price / maxPrice);
  const base = y(0);
  let at = 0;
  const blocks = bids.map((b) => {
    const from = at;
    at += b.mw;
    const px = x(b.mw) - x(0);
    const h = base - y(b.price);
    const label = `${b.price}`;
    const size = Math.min(30, px / (label.length * 0.52));
    return (
      <g key={b.id}>
        <rect x={x(from) + 1.5} y={y(b.price)} width={px - 3} height={h} rx="4" class="bid" />
        {b.taken > 0 && <rect x={x(from) + 1.5} y={y(b.price)} width={(px * b.taken) / b.mw - 3} height={h} rx="4" class={`bid taken ${tone}`} />}
        {b.blocked && <path d={`M${x(from) + 8} ${y(b.price) + 8}L${x(at) - 8} ${base - 6}M${x(at) - 8} ${y(b.price) + 8}L${x(from) + 8} ${base - 6}`} class="axis" style={{ stroke: 'var(--over)', strokeWidth: 3 }} />}
        {size >= 13 && <text x={x(from) + px / 2} y={y(b.price) - 8} font-size={size} text-anchor="middle" class="strong">{label}</text>}
      </g>
    );
  });
  return (
    <svg class="chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${needLabel}: ${need} MW`}>
      <line class="axis" x1={left} x2={width - 6} y1={base} y2={base} />
      {blocks}
      <line class="need" x1={x(need)} x2={x(need)} y1={top - 26} y2={base + 6} />
      <text x={x(need) - 8} y={top - 34} font-size="24" class="strong" text-anchor={need > maxMw * 0.75 ? 'end' : 'middle'}>{needLabel}</text>
      <text x={left} y={height - 8} font-size="22">0 MW</text>
      <text x={width - 6} y={height - 8} font-size="22" text-anchor="end">{maxMw} MW</text>
    </svg>
  );
}
