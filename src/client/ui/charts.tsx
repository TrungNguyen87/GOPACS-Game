import { GOOD_ENOUGH, type Chart } from '../../core/engine';
import { SEASONS, type Action } from '../../core/scenario';
import type { BoardBid } from '../../core/view';
import { Glyph, type GlyphName } from '../art/icons';
import { useT } from '../text/lang';
import './charts.css';

/**
 * Load of one area per hour against the limit of its cable. What is over the limit is
 * red; what the called contracts take away stays visible as a ghost in their colour, so
 * the audience can see who solved that hour.
 */
export function LoadChart({ chart, width = 1100, height = 560 }: { chart: Chart; width?: number; height?: number }) {
  const t = useT();
  const { from, hours, limit, byContract, tennet } = chart;
  const top = 112;
  const bottom = 48;
  const peak = Math.max(limit, ...hours);
  const step = width / hours.length;
  const y = (mw: number) => top + (height - top - bottom) * (1 - mw / peak);
  const base = y(0);
  const loads = hours.map((mw, i) => mw - byContract[i]!);
  const special = hours.map((mw, i) => mw > limit || loads[i]! < mw);
  return (
    <figure class="chart-box">
      <svg class="chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${t.wall.warmup.limit(limit)}. ${hours.flatMap((_, i) => (special[i] ? [`${t.f.clock(from + i)}: ${t.mw(loads[i]!)}`] : [])).join(', ')}`}>
        {hours.map((mw, i) => {
          const load = loads[i]!;
          const x = i * step + 2;
          const w = step - 4;
          const under = Math.min(load, limit);
          const ghost = y(load) - y(mw);
          return (
            <g key={i}>
              <rect x={x} y={y(under)} width={w} height={base - y(under)} rx={load > limit ? 0 : 4} class={special[i] ? 'load now' : 'load'} />
              <rect x={x} y={y(Math.max(load, limit))} width={w} height={Math.max(0, y(limit) - y(Math.max(load, limit)) - 2)} rx="4" class="over" />
              {ghost > 0 && <rect x={x + 1.5} y={y(mw) + 1.5} width={w - 3} height={ghost - 4} rx="4" class="called" />}
              {ghost >= 34 && <text x={x + w / 2} y={y(mw) + ghost / 2 + 9} font-size="26" text-anchor="middle" class="strong">−{t.f.num(mw - load)}</text>}
              {mw > limit && <text x={x + w / 2} y={y(mw) - 14} font-size="34" text-anchor="middle" class="strong halo">{t.f.num(mw)}</text>}
              <text x={x + w / 2} y={height - 12} font-size="25" text-anchor="middle" class={special[i] ? 'strong' : ''}>{step >= 84 || i % 2 === 0 ? t.f.clock(from + i) : ''}</text>
            </g>
          );
        })}
        <text x="0" y="28" font-size="29">{t.wall.chart.title[chart.season]}</text>
        <line class="axis" x1="0" x2={width} y1={base} y2={base} />
        <line class="limit" x1="0" x2={width} y1={y(limit)} y2={y(limit)} />
        <text x="4" y={y(limit) - 14} font-size="30" class="strong">{t.wall.warmup.limit(limit)}</text>
      </svg>
      {byContract.some(Boolean) && <figcaption class="key"><i />{t.wall.chart.contract}{tennet !== null && ` (${t.wall.chart.forTennet(t.f.clock(from + tennet))})`}</figcaption>}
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

const sumMw = (bids: readonly { mw: number }[]): number => bids.reduce((sum, b) => sum + b.mw, 0);
/** Does not fit, or would cause trouble elsewhere. */
const refused = (b: BoardBid): boolean => b.misfit !== null || b.blocked !== null;

/** How many MW have to fit in the picture: all bids, and always a bit more than is needed. */
export const mwRange = (bids: readonly BoardBid[], need: number): number => Math.max(sumMw(bids), sumMw(bids.filter(refused)) + need * 1.3);

interface Label { text: string; x: number; y: number; size: number; anchor: 'start' | 'middle' | 'end' }
/** Letters of the display font are about half as wide as they are high. */
const widthOf = (text: string, size: number): number => text.length * size * 0.5;

/** The first ones matter most; whatever would stand on top of an earlier one is left out. */
function withoutClashes(labels: readonly Label[]): Label[] {
  const from = (l: Label) => l.x - widthOf(l.text, l.size) * { start: 0, middle: 0.5, end: 1 }[l.anchor];
  const clash = (a: Label, b: Label) => Math.abs(a.y - b.y) < 28 && from(a) < from(b) + widthOf(b.text, b.size) + 8 && from(b) < from(a) + widthOf(a.text, a.size) + 8;
  return labels.reduce<Label[]>((kept, l) => (kept.some((k) => clash(k, l)) ? kept : [...kept, l]), []);
}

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
  const out = bids.filter(refused);
  const inside = bids.filter((b) => !refused(b));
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

  const block = (b: BoardBid, x: number) => {
    const w = b.mw * unit;
    const tall = Math.max(6, Math.abs(y(b.price) - zero));
    const from = Math.min(zero, y(b.price));
    const taken = b.taken > 0;
    // The last one in is often used only partly: then its picture stands in the part that is used.
    const part = taken ? Math.max(1, (w * b.taken) / b.mw) : w;
    const icon = Math.min(56, part - 12, tall - 12);
    const kind = b.kind ?? OTHERS[b.id];
    return (
      <g key={b.id}>
        <rect x={x + 1.5} y={from} width={w - 3} height={tall} rx="4" class={refused(b) ? 'bid refused' : 'bid'} />
        {taken && <rect x={x + 1.5} y={from} width={Math.max(1, part - 3)} height={tall} rx="4" class={`bid taken ${tone}`} />}
        {icon >= 26 && kind && <Glyph kind={kind} x={x + (part - icon) / 2} y={from + tall - icon - 6} size={icon} color={taken ? '#fff' : '#15181d'} tile={taken ? `var(--${tone})` : refused(b) ? '#fff' : '#8794a0'} />}
      </g>
    );
  };

  let at = 0;
  const outBlocks = out.map((b) => {
    const x = at * unit;
    at += b.mw;
    return (
      <g key={b.id}>
        {block(b, x)}
        <text x={x} y={Math.min(zero, y(b.price)) - 46} font-size="26" class="strong">{b.misfit ? t.wall.board.tooShort(DECOY_MINUTES) : t.wall.board.full}</text>
      </g>
    );
  });
  at = 0;
  const xs = inside.map((b) => {
    const x = start + at * unit;
    at += b.mw;
    return x;
  });
  const blocks = inside.map((b, i) => block(b, xs[i]!));
  const leftOf = (b: BoardBid) => xs[inside.indexOf(b)]!;

  // ---- prices
  const label = (b: BoardBid, x: number, anchor: Label['anchor'], size: number): Label => ({ text: t.f.eur(b.price), x, anchor, size, y: (b.price < 0 ? zero : y(b.price)) - 12 });
  const roomy = (b: BoardBid, w: number, size: number) => widthOf(t.f.eur(b.price), size) <= w - 6;
  // In a full room the blocks are thinner than their price: then the last one in and the first one out each look away from the edge.
  const beside = (b: BoardBid | undefined, side: 'end' | 'start') => {
    if (!b) return [];
    const x = leftOf(b);
    // The price of the last one in belongs to the part that is used.
    const w = (b.taken || b.mw) * unit;
    return [roomy(b, w, 26) ? label(b, x + w / 2, 'middle', roomy(b, w, 30) ? 30 : 26) : label(b, side === 'end' ? x + w - 8 : x + 8, side, 26)];
  };
  const refusedLabels = out.map((b, i) => label(b, (sumMw(out.slice(0, i)) + b.mw / 2) * unit, 'middle', 30));
  // A price above every block if they are wide enough, otherwise one for all neighbours with the same price.
  const each = inside.every((b) => roomy(b, b.mw * unit, 24));
  const steps: Label[] = [];
  for (let i = 0; i < inside.length; ) {
    const b = inside[i]!;
    let end = i + 1;
    while (!each && end < inside.length && inside[end]!.price === b.price && inside[end]!.taken > 0 === b.taken > 0) end++;
    const w = sumMw(inside.slice(i, end)) * unit;
    const size = [30, 26, 24].find((s) => roomy(b, w, s));
    const named = [lastIn, firstOut].some((n) => n && inside.indexOf(n) >= i && inside.indexOf(n) < end);
    if (size && !named) steps.push(label(b, xs[i]! + w / 2, 'middle', size));
    i = end;
  }
  const labels = withoutClashes([...refusedLabels, ...beside(lastIn, 'end'), ...beside(firstOut, 'start'), ...steps]);
  const needX = start + need * unit;
  const flag = needX > width * 0.7;
  return (
    <svg class="chart" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="xMinYMax meet" role="img" aria-label={`${needText}. ${lastIn ? `${t.wall.board.lastIn}: ${t.f.eur(lastIn.price)}` : ''}`}>
      {outBlocks}
      {blocks}
      <line class="axis" x1="0" x2={width} y1={zero} y2={zero} />
      <line class="need" x1={needX} x2={needX} y1="34" y2={height - bottom + 8} />
      {/* People meet this picture in the auction. The cheap bids stand on the left, so there is room above them. */}
      {tone === 'contract' && needX > widthOf(t.wall.board.axes, 26) && <text x="0" y="64" font-size="26">{t.wall.board.axes}</text>}
      <text x={needX + (flag ? -12 : 12)} y="28" font-size="30" class="strong" text-anchor={flag ? 'end' : 'start'}>{needText}</text>
      {/* On top of the dashed line. */}
      {labels.map((l) => <text key={`${l.text} ${l.x}`} x={l.x} y={l.y} font-size={l.size} text-anchor={l.anchor} class="strong halo">{l.text}</text>)}
      {lastIn && <text x={Math.max(leftOf(lastIn) + lastIn.taken * unit - 6, widthOf(t.wall.board.lastIn, 26))} y={height - 10} font-size="26" class="strong" text-anchor="end">{t.wall.board.lastIn}</text>}
      {firstOut && <text x={leftOf(firstOut) + 10} y={height - 10} font-size="26" text-anchor="start">{firstOut.price === lastIn!.price ? t.wall.board.sameLater : t.wall.board.firstOut}</text>}
    </svg>
  );
}

/**
 * The country as a see-saw. MW less on one side need as many MW more on the other,
 * otherwise it tips over. `null` is a side nobody has filled in yet. What is enough for the
 * meter hardly tips it.
 */
export function Beam({ less, more, width = 760 }: { less: number; more: number | null; width?: number }) {
  const t = useT();
  const level = more !== null && Math.abs(less - more) < 0.05;
  const nearly = more !== null && !level && Math.min(less, more) >= GOOD_ENOUGH * Math.max(less, more);
  const tilt = level || more === null ? 0 : Math.sign(less - more) * (nearly ? -2 : -9);
  const verdict = t.wall.beam[level ? 'country' : nearly ? 'nearly' : 'off'];
  const side = (x: number, action: Action, mw: number | null) => (
    <g transform={`translate(${x} 0) rotate(${-tilt})`}>
      <rect x="-118" y="-116" width="236" height="104" rx="14" class={mw === 0 ? 'weight empty' : 'weight'} />
      <text y="-54" font-size="54" text-anchor="middle" class={mw === 0 ? 'strong' : 'strong on'}>{mw === null ? '?' : t.mw(mw)}</text>
      <text y="-24" font-size="26" text-anchor="middle" class={mw === 0 ? '' : 'on'}>{t.less[action]}</text>
    </g>
  );
  return (
    <svg class="chart beam" viewBox={`0 0 ${width} ${more === null ? 262 : 300}`} role="img" aria-label={`${t.mw(less)} ${t.less.less}, ${more === null ? '?' : t.mw(more)} ${t.less.more}. ${verdict}`}>
      <g class="arm" style={{ transform: `rotate(${tilt}deg)`, transformOrigin: `${width / 2}px 176px` }}>
        <g transform={`translate(${width / 2} 176)`}>
          <rect x={-width / 2 + 20} y="-10" width={width - 40} height="18" rx="9" class="plank" />
          {side(-width / 2 + 150, 'less', less)}
          {side(width / 2 - 150, 'more', more)}
        </g>
      </g>
      <path d={`M${width / 2} 182L${width / 2 - 44} 252H${width / 2 + 44}z`} class="plank" />
      {more !== null && <text x={width / 2} y="288" font-size="30" text-anchor="middle" class="strong">{verdict}</text>}
    </svg>
  );
}
