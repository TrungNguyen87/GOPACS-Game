import { SEASONS } from '../../core/scenario';
import type { ControlView } from '../../core/view';
import { NO_FACTS, takenMw, warmupOf, whyLost } from '../reads';
import type { Texts } from '../text/lang';
import type { Words } from './words.en';

/** More names than this are not read out loud. */
const MANY = 8;

/** "Ann, Bob and Joe", or "Ann, Bob … and 12 others". */
const some = (names: readonly string[], t: Texts, more: (n: number) => string): string =>
  (names.length > MANY ? `${names.slice(0, MANY - 1).join(', ')} ${more(names.length - MANY + 1)}` : t.f.list(names));

/**
 * What the picture on the big screen says, in short sentences: enough to talk about a
 * result without turning round. Only what the headline does not say already.
 */
export function inWords(view: ControlView, t: Texts, w: Words): string[] {
  const R = w.results;
  const facts = view.facts ?? NO_FACTS;
  const { pct, eur } = t.f;
  switch (`${view.kind}/${view.stage}`) {
    case 'warmup/cook': {
      const { load, limit } = warmupOf(view);
      return [load > limit ? R.above(load - limit) : R.below, R.holding(view.people.filter((p) => p.lit).length, view.people.filter((p) => p.online).length)];
    }
    case 'award/show': {
      const fits = view.bids!.filter((b) => !b.misfit);
      const won = fits.filter((b) => b.taken > 0);
      const lost = fits.filter((b) => b.taken === 0);
      return [
        R.contracts(won.length, takenMw(view.bids), facts.request),
        ...(won.length > 0 ? [R.lastIn(Math.max(...won.map((b) => b.price)))] : []),
        ...(lost.length > 0 ? [R.firstOut(Math.min(...lost.map((b) => b.price)))] : []),
      ];
    }
    case 'call/tennet': case 'call/ring': return view.call!.companies > 0 ? [R.picked(view.call!.accepted, view.call!.companies)] : [t.wall.call.nobody];
    case 'call/shown': return [...(view.call!.companies > 0 ? [R.called(view.call!.companies, facts.call)] : []), ...(facts.need > facts.call ? [R.missing(facts.need - facts.call)] : [])];
    case 'debate/shown': return view.ask!.before === null || view.peek === null ? [] : [R.votes(pct(view.ask!.before), pct(share(view.peek)))];
    case 'order/open': {
      const inside = SEASONS[view.season!].action;
      return [R.inside(view.tanks![inside], facts.need), R.outside(view.tanks![inside === 'less' ? 'more' : 'less'], facts.need)];
    }
    case 'match/both': return [R.solved(takenMw(view.sells), facts.need), ...(takenMw(view.sells) > 0 ? [R.money(facts.sells, facts.buys)] : [])];
    case 'hold/ready': {
      if (view.crew) {
        const { names, computers } = view.crew;
        return names.length > 0 ? [R.crew(some(names, t, t.wall.final.others))] : computers > 0 ? [R.crewNone] : [];
      }
      const pairs = (view.pairs ?? []).filter((p) => p.less !== null || p.more !== null).map((p) => R.pair(p.less ?? R.computer, p.more ?? R.computer));
      return pairs.length > 0 ? [R.pairs(some(pairs, t, t.wall.hold.more))] : [];
    }
    case 'result/show': {
      const o = view.outcome!;
      return [
        ...(o.ok ? [R.held] : [R.notHeld, whyLost(view, t)!]),
        R.metered(o.metered, o.promised),
        ...(o.agreed.mwh > 0 ? [R.price(o.agreed.bill / o.agreed.mwh)] : []),
      ];
    }
    case 'done/show': {
      const { level, stars, insight, bill, earlier } = view.level!;
      const D = t.wall.done;
      const star = (got: boolean | null, name: string, why: string) => (got ? R.star(name) : `${R.noStar(name)} ${got === null ? D.unasked : why}`);
      return [
        star(stars.offers, D.stars.offers, D.offers[level].no),
        star(stars.delivered, D.stars.delivered, bill ? D.delivered.no : D.delivered.none),
        star(stars.understood, D.stars.understood, insight.last === null ? D.unasked : D.understood(pct(insight.last))),
        ...(insight.first !== null && insight.last !== null && level === 'intra' ? [R.votes(pct(insight.first), pct(insight.last))] : []),
        ...(bill ? [earlier ? R.prices(earlier.paid / earlier.mwh, bill.paid / bill.mwh) : R.price(bill.paid / bill.mwh)] : []),
      ];
    }
    case 'again/shown': return view.ask!.before === null || view.ask!.after === null ? [] : [R.both(pct(view.ask!.before), pct(view.ask!.after))];
    case 'explain/shown': {
      const { part, listeners } = view.heard!;
      return listeners === 0 ? [] : [R.least(t.heard[part.indexOf(Math.min(...part))]!)];
    }
    case 'final/room': return [R.rounds(view.review!.days.filter((d) => d.outcome.ok).length, view.review!.days.length)];
    case 'final/names': {
      const { market, know, deliver } = view.review!.best;
      const F = t.wall.final;
      const line = (title: string, best: typeof market) => (best ? [`${title}: ${some(best.names, t, F.others)}.`] : []);
      return [...line(F.market, market), ...line(F.know, know), ...line(F.deliver, deliver)];
    }
    case 'debrief/bill': case 'debrief/bill-answer': {
      const { ahead, intra } = view.review!.bills;
      const line = (name: string, bill: typeof ahead) => (bill && bill.mwh > 0 ? [`${name}: ${eur(bill.paid)}, ${R.price(bill.paid / bill.mwh)}`] : []);
      return [...line(t.wall.debriefMore.ahead, ahead), ...line(t.wall.debriefMore.intra, intra)];
    }
    default: return [];
  }
}

/**
 * What to say when nobody offered, was called or stood out. The usual words would then claim
 * something that did not happen. Null in every normal room.
 */
export function ifNobody(view: ControlView, w: Words): string | null {
  const N = w.nobody;
  switch (`${view.kind}/${view.stage}`) {
    case 'award/show': return takenMw(view.bids) === 0 ? N.award : null;
    case 'call/shown': return view.call!.companies === 0 ? N.call : null;
    case 'match/inside': return takenMw(view.sells) === 0 ? N.inside : null;
    case 'match/both': return takenMw(view.sells) === 0 ? N.both : null;
    case 'hold/ready': return (view.pairs?.length ?? view.crew!.names.length + view.crew!.computers) === 0 ? N.ready : null;
    case 'explain/shown': return view.heard!.listeners === 0 ? N.explain : null;
    case 'final/names': return Object.values(view.review!.best).every((x) => x === null) ? N.names : null;
    default: return null;
  }
}

const share = ({ right, counts }: { right: number; counts: readonly number[] }): number => counts[right]! / Math.max(1, counts.reduce((a, b) => a + b, 0));
