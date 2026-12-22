import type { JSX } from 'preact';
import type { Chart } from '../../core/engine';
import { SEASONS, type Action } from '../../core/scenario';
import type { BoardBid } from '../../core/view';
import { Glyph, type GlyphName } from '../art/icons';
import { useT } from '../text/lang';
import './charts.css';

/**
 * Load of one area per hour against the limit of its cable. What is over the limit is
 * red; what flexibility took away stays visible as a ghost in the colour of the product
 * that did it, so the audience can see who solved the problem.
 */
export function LoadChart({ chart, width = 1100, height = 560 }: { chart: Chart; width?: number; height?: number }) {
  const t = useT();
  const { from, hours, limit, byContract, byRedispatch } = chart;
  const top = 70;
  const bottom = 48;
  const peak = Math.max(limit, ...hours);
  const step = width / hours.length;
  const y = (mw: number) => top + (height - top - bottom) * (1 - mw / peak);
  const base = y(0);
  const loads = hours.map((mw, i) => mw - byContract[i]! - byRedispatch[i]!);
  const special = hours.map((mw, i) => mw > limit || loads[i]! < mw);
  const products = [byContract.some(Boolean) && 'contract', byRedispatch.some(Boolean) && 'redispatch'].filter((p) => p !== false);
  return (
    <figure class="chart-box">
      <svg class="chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${t.host.warmup.limit(limit)}. ${hours.flatMap((_, i) => (special[i] ? [`${t.f.clock(from + i)}: ${t.mw(loads[i]!)}`] : [])).join(', ')}`}>
        {hours.map((mw, i) => {
          const load = loads[i]!;
          const x = i * step + 2;
          const w = step - 4;
          const under = Math.min(load, limit);
          const contract = y(mw - byContract[i]!) - y(mw);
          const redispatch = y(mw - byRedispatch[i]!) - y(mw);
          const ghost = contract + redispatch;
          return (
            <g key={i}>
              <rect x={x} y={y(under)} width={w} height={base - y(under)} rx={load > limit ? 0 : 4} class={special[i] ? 'load now' : 'load'} />
              <rect x={x} y={y(Math.max(load, limit))} width={w} height={Math.max(0, y(limit) - y(Math.max(load, limit)) - 2)} rx="4" class="over" />
              {contract > 0 && <rect x={x + 1.5} y={y(mw) + 1.5} width={w - 3} height={contract - 4} rx="4" class="removed by-contract" />}
              {redispatch > 0 && <rect x={x + 1.5} y={y(mw) + 1.5} width={w - 3} height={redispatch - 4} rx="4" class="removed by-redispatch" />}
              {ghost >= 34 && <text x={x + w / 2} y={y(mw) + ghost / 2 + 9} font-size="26" text-anchor="middle" class="strong">−{t.f.num(mw - load)}</text>}
              {mw > limit && <text x={x + w / 2} y={y(mw) - 14} font-size="34" text-anchor="middle" class="strong halo">{t.f.num(mw)}</text>}
              <text x={x + w / 2} y={height - 12} font-size="25" text-anchor="middle" class={special[i] ? 'strong' : ''}>{step >= 84 || i % 2 === 0 ? t.f.clock(from + i) : ''}</text>
            </g>
          );
        })}
        <line class="axis" x1="0" x2={width} y1={base} y2={base} />
        <line class="limit" x1="0" x2={width} y1={y(limit)} y2={y(limit)} />
        <text x="4" y={y(limit) - 14} font-size="30" class="strong">{t.host.warmup.limit(limit)}</text>
      </svg>
      {products.length > 0 && (
        <figcaption class="key">
          {products.map((p) => <span key={p}><i class={p} />{p === 'contract' ? t.host.result.calls : t.host.result.redispatch}</span>)}
        </figcaption>
      )}
    </figure>
  );
}

/** Lowest and highest price of several lists, always including zero. */
export function priceRange(...lists: readonly (readonly { price: number }[])[]): [number, number] {
  const prices = lists.flat().map((b) => b.price);
  return [Math.min(0, ...prices), Math.max(1, ...prices)];
}

/** The two bids that belong to nobody in the room. */
const OTHERS: Record<string, GlyphName> = { decoy: 'charger', blocked: 'shipyard' };
const DECOY_MINUTES = (SEASONS.winter.decoy?.maxHours ?? 0) * 60;

export const sumMw = (bids: readonly { mw: number }[]): number => bids.reduce((sum, b) => sum + b.mw, 0);

/**
 * All bids of one side in order of price: every bid is a block, as wide as its MW and as
 * high as its price, best bid first. Bids that do not fit stand apart on the left and do
 * not count. Colour marks what was taken; the last one in and the first one out are named.
 */
export function MeritChart({ bids, need, needText, tone, range, mw, width = 860, height = 470 }: {
  bids: readonly BoardBid[];
  need: number;
  needText: string;
  tone: 'contract' | 'redispatch';
  /** Prices and MW that fit in the picture; shared by two charts that are compared. */
  range: [number, number];
  mw: number;
  width?: number;
  height?: number;
}) {
  const t = useT();
  const out = bids.filter((b) => b.misfit || b.blocked);
  const inside = bids.filter((b) => !b.misfit && !b.blocked);
  const gap = out.length > 0 ? 36 : 0;
  const top = 96;
  const bottom = 44;
  const unit = (width - gap - 8) / mw;
  const [lo, hi] = range;
  const y = (price: number) => top + ((height - top - bottom) * (hi - price)) / (hi - lo);
  const zero = y(0);
  const start = sumMw(out) * unit + gap;
  const lastIn = inside.findLast((b) => b.taken > 0);
  const firstOut = lastIn && inside.find((b) => b.taken === 0);

  // Drawn last, on top of the dashed line.
  const labels: JSX.Element[] = [];
  const block = (b: BoardBid, x: number, named: 'refused' | 'in' | 'out' | null) => {
    const w = b.mw * unit;
    const tall = Math.max(6, Math.abs(y(b.price) - zero));
    const from = Math.min(zero, y(b.price));
    const label = t.f.eur(b.price);
    const size = Math.min(30, (w - 6) / (label.length * 0.5));
    const refused = b.misfit !== null || b.blocked !== null;
    const taken = b.taken > 0;
    // The last one in is often used only partly: then its picture stands in the part that is used.
    const part = taken ? Math.max(1, (w * b.taken) / b.mw) : w;
    const icon = Math.min(56, part - 12, tall - 12);
    const kind = b.kind ?? OTHERS[b.id];
    const above = (b.price < 0 ? zero : y(b.price)) - 12;
    const show = size >= 22 || named !== null;
    if (show) {
      // In a full room the blocks are thinner than their price: then the last one in and the first one out each look away from the edge.
      const side = size >= 22 || named === 'refused' ? null : named;
      const [tx, anchor] = side === 'in' ? [x + w - 8, 'end'] as const : side === 'out' ? [x + 8, 'start'] as const : [x + w / 2, 'middle'] as const;
      labels.push(<text key={b.id} x={tx} y={above} font-size={named ? Math.max(26, size) : size} text-anchor={anchor} class="strong halo">{label}</text>);
    }
    return (
      <g key={b.id}>
        <rect x={x + 1.5} y={from} width={w - 3} height={tall} rx="4" class={refused ? 'bid refused' : 'bid'} />
        {taken && <rect x={x + 1.5} y={from} width={Math.max(1, part - 3)} height={tall} rx="4" class={`bid taken ${tone}`} />}
        {icon >= 26 && kind && <Glyph kind={kind} x={x + (part - icon) / 2} y={from + tall - icon - 6} size={icon} color={taken ? '#fff' : '#4a525d'} tile={taken ? `var(--${tone})` : refused ? '#fff' : '#dfe4e8'} />}
      </g>
    );
  };

  let at = 0;
  const outBlocks = out.map((b) => {
    const x = at * unit;
    at += b.mw;
    return (
      <g key={b.id}>
        {block(b, x, 'refused')}
        <text x={x} y={Math.min(zero, y(b.price)) - 46} font-size="26" class="strong">{b.misfit ? t.host.board.tooShort(DECOY_MINUTES) : t.host.board.full}</text>
      </g>
    );
  });
  at = 0;
  const blocks = inside.map((b) => {
    const x = start + at * unit;
    at += b.mw;
    return block(b, x, b === lastIn ? 'in' : b === firstOut ? 'out' : null);
  });
  const edge = lastIn ? start + sumMw(inside.slice(0, inside.indexOf(lastIn) + 1)) * unit : 0;
  const needX = start + need * unit;
  const flag = needX > width * 0.7;
  return (
    <svg class="chart" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="xMinYMax meet" role="img" aria-label={`${needText}. ${lastIn ? `${t.host.board.lastIn}: ${t.f.eur(lastIn.price)}` : ''}`}>
      {outBlocks}
      {blocks}
      <line class="axis" x1="0" x2={width} y1={zero} y2={zero} />
      <line class="need" x1={needX} x2={needX} y1="34" y2={height - bottom + 8} />
      <text x={needX + (flag ? -12 : 12)} y="28" font-size="30" class="strong" text-anchor={flag ? 'end' : 'start'}>{needText}</text>
      {labels}
      {lastIn && <text x={edge - 6} y={height - 10} font-size="26" class="strong" text-anchor="end">{t.host.board.lastIn}</text>}
      {firstOut && <text x={edge + 10} y={height - 10} font-size="26" text-anchor="start">{t.host.board.firstOut}</text>}
    </svg>
  );
}

/**
 * The country as a see-saw. MW less on one side need as many MW more on the other,
 * otherwise it tips over. `null` is a side nobody has filled in yet.
 */
export function Beam({ less, more, width = 760 }: { less: number; more: number | null; width?: number }) {
  const t = useT();
  const level = more !== null && Math.abs(less - more) < 0.05;
  const tilt = level || more === null ? 0 : Math.sign(less - more) * -9;
  const side = (x: number, action: Action, mw: number | null) => (
    <g transform={`translate(${x} 0) rotate(${-tilt})`}>
      <rect x="-118" y="-116" width="236" height="104" rx="14" class={mw === 0 ? 'weight empty' : 'weight'} />
      <text y="-54" font-size="54" text-anchor="middle" class={mw === 0 ? 'strong' : 'strong on'}>{mw === null ? '?' : t.mw(mw)}</text>
      <text y="-24" font-size="26" text-anchor="middle" class={mw === 0 ? '' : 'on'}>{t.less[action]}</text>
    </g>
  );
  return (
    <svg class="chart beam" viewBox={`0 0 ${width} 300`} role="img" aria-label={`${t.mw(less)} ${t.less.less}, ${more === null ? '?' : t.mw(more)} ${t.less.more}. ${level ? t.host.beam.country : t.host.beam.off}`}>
      <g class="arm" style={{ transform: `rotate(${tilt}deg)`, transformOrigin: `${width / 2}px 176px` }}>
        <g transform={`translate(${width / 2} 176)`}>
          <rect x={-width / 2 + 20} y="-10" width={width - 40} height="18" rx="9" class="plank" />
          {side(-width / 2 + 150, 'less', less)}
          {side(width / 2 - 150, 'more', more)}
        </g>
      </g>
      <path d={`M${width / 2} 182L${width / 2 - 44} 252H${width / 2 + 44}z`} class="plank" />
      {more !== null && <text x={width / 2} y="288" font-size="30" text-anchor="middle" class="strong">{level ? t.host.beam.country : t.host.beam.off}</text>}
    </svg>
  );
}
