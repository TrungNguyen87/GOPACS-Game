import { HOLD, HOUR_MS } from '../../core/engine';
import { AGREED } from '../../core/questions';
import { SNAPSHOT, type Reality } from '../../core/reality';
import { SEASONS, type Level } from '../../core/scenario';
import { cardOf } from '../../core/script';
import type { Bill, BoardBid, ControlView, ScreenView } from '../../core/view';
import { heldIn, hourAt, isEnough, levelOf, NO_FACTS, pricePaid, stillWinter, takenMw, warmupOf, whyLost } from '../reads';
import type { Texts } from '../text/lang';
import type { Words } from './words.en';

/** What is on the big screen, with the answers so far. */
export type Seen = ScreenView & Pick<ControlView, 'peek'>;

/** More names than this are not read out loud. */
const MANY = 8;
/** Whoever stood out is named, also when many did equally well: the big screen then only shows how many. */
const WINNERS = 24;

/** "Ann, Bob and Joe", or "Ann, Bob … and 12 others". */
const some = (names: readonly string[], t: Texts, more: (n: number) => string, most = MANY): string =>
  (names.length > most ? `${names.slice(0, most - 1).join(', ')} ${more(names.length - most + 1)}` : t.f.list(names));

/** A line that is a label on the big screen is a sentence here. */
const ended = (x: string): string => (/[.?!]$/.test(x) ? x : `${x}.`);

/** Part of the answers that is right. Null when nobody answered. */
export function partRight({ peek }: Pick<ControlView, 'peek'>): number | null {
  const all = peek?.counts.reduce((a, b) => a + b, 0) ?? 0;
  return all === 0 ? null : peek!.counts[peek!.right]! / all;
}

/** The price of the last one in: bids stand in order of price. */
const lastIn = (bids: readonly BoardBid[]): number => bids.findLast((b) => b.taken > 0)!.price;

export interface Live {
  /** The hour, or the seconds until the first one begins. */
  big: string;
  /** Which quarter-hour is running: 0 before the hour, 5 after it. Null while the seconds are counted down. */
  quarter: number | null;
  lines: string[];
}

/** A delivery, moment by moment: what the big screen counts, for whoever stands with their back to it. */
export function liveAt(view: Pick<ControlView, 'hold'>, now: number, t: Texts, w: Words): Live {
  const R = w.results;
  const hours = view.hold!;
  const { startsAt } = hours[0]!;
  if (now < startsAt) return { big: String(Math.max(1, Math.ceil((startsAt - now) / 1000))), quarter: null, lines: [t.wall.hold.soon] };
  const hour = hourAt(hours, now);
  const at = { big: t.f.clock(hour.hour), quarter: Math.min(HOLD.quarters, Math.floor((now - hour.startsAt) / HOLD.quarter)) + 1 };
  if (now < hour.startsAt) return { ...at, quarter: 0, lines: [hour.why === 'quiet' ? R.wait : t.wall.hold.soon] };
  if (hour.why === 'quiet') return { ...at, lines: [R.wait] };
  const { relief, counter } = heldIn(hour, now);
  const enough = isEnough(relief, hour.need);
  const first = hour.why === 'redispatch' ? R.inside(relief, hour.need)
    : hour.why === 'tennet' ? (enough ? R.doneTennet : R.toGoTennet(hour.need - relief))
      : enough ? R.below : R.above(hour.need - relief);
  return { ...at, lines: [now < hour.startsAt + HOUR_MS ? R.hold(first) : first, ...(hour.why === 'redispatch' ? [R.outside(counter, hour.need)] : [])] };
}

/**
 * What the picture on the big screen says, in short sentences: enough to talk about a
 * result without turning round. Only what the headline does not say already.
 */
export function inWords(view: Seen, t: Texts, w: Words, reality: Reality = SNAPSHOT): string[] {
  const R = w.results;
  const facts = view.facts ?? NO_FACTS;
  const { pct, clock } = t.f;
  const right = partRight(view);
  switch (`${view.kind}/${view.stage}`) {
    case 'warmup/cook': {
      const { load, limit } = warmupOf(view);
      return [load > limit ? R.above(load - limit) : R.below, R.holding(view.people.filter((p) => p.lit).length, view.people.filter((p) => p.online).length)];
    }
    case 'level/show': return t.card[levelOf(view)!].steps.map(({ h, s }, i) => `${i + 1}. ${ended(h)} ${s}`);
    case 'question/shown': return right === null ? [] : [R.right(pct(right))];
    case 'award/show': {
      const fits = view.bids!.filter((b) => !b.misfit);
      const won = fits.filter((b) => b.taken > 0);
      const lost = fits.filter((b) => b.taken === 0);
      const winter = view.season === 'summer' ? stillWinter(view) : 0;
      return [
        R.contracts(won.length, takenMw(view.bids), facts.request),
        ...(won.length > 0 ? [R.lastIn(lastIn(won))] : []),
        // With the same price, whoever was first wins.
        ...(lost.length > 0 ? [(won.length > 0 && lost[0]!.price === lastIn(won) ? R.tooLate : R.firstOut)(lost[0]!.price)] : []),
        ...(winter > 0 ? [t.wall.award.same(pct(winter))] : []),
      ];
    }
    case 'call/tennet': case 'call/ring': return view.call!.companies > 0 ? [R.picked(view.call!.accepted, view.call!.companies)] : [t.wall.call.nobody];
    case 'call/shown': return [...(view.call!.companies > 0 ? [R.called(view.call!.companies, facts.call)] : []), ...(facts.need > facts.call ? [R.missing(facts.need - facts.call)] : [])];
    case 'debate/shown': {
      const { earlier, before } = view.ask!;
      const D = t.wall.debate;
      const votes = (now: number) => (before !== null ? R.votes(pct(before), pct(now)) : now >= AGREED ? R.onlyVote(pct(now)) : ended(D.only(pct(now))));
      return [...(earlier === null ? [] : [ended(D.earlier(pct(earlier)))]), ...(right === null ? [] : [votes(right)])];
    }
    case 'order/open': {
      const inside = SEASONS[view.season!].action;
      return [R.inside(view.tanks![inside], facts.need), R.outside(view.tanks![inside === 'less' ? 'more' : 'less'], facts.need)];
    }
    case 'match/inside': {
      const sold = takenMw(view.sells);
      return sold > 0 ? [R.scales(sold, 0)] : [];
    }
    case 'match/both': {
      const taken = takenMw(view.sells);
      const winter = view.day === 'clouds' ? stillWinter(view) : 0;
      return [
        R.solved(taken, facts.need),
        ...(taken > 0 ? [R.lastSell(lastIn(view.sells!)), R.lastBuy(lastIn(view.buys!))] : []),
        // On the first day the money is the question that follows.
        ...(taken > 0 && view.day !== 'eagles' ? [R.cost(`${t.wall.order.exampleOut}:`, facts.sells - facts.buys, null)] : []),
        ...(winter > 0 ? [ended(t.wall.match.same(pct(winter)))] : []),
      ];
    }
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
      const level = levelOf(view)!;
      const { action } = SEASONS[view.season!];
      const price = pricePaid(o, level);
      return [
        ...(o.ok ? [R.held] : [R.notHeld, whyLost(view, t)!]),
        ...o.hours.flatMap(({ hour, why, relief, need, counter }) => (counter
          ? [
            R.side(t.area.kadijk, t.LESS[action], relief, need),
            ...(counter.need > 0 ? [R.side(t.wall.match.elsewhere, t.LESS[action === 'less' ? 'more' : 'less'], counter.done, counter.need)] : []),
          ]
          : [R.hour(clock(hour), why === 'tennet' ? t.phone.call.tennet : t.area.kadijk, relief, need)])),
        R.cost(t.wall.result.bill[level], o.bill, price),
        ...(view.day === 'eagles' && price !== null && facts.contractPrice > 0 ? [`${t.wall.result.earlier(facts.contractPrice)}.`] : []),
      ];
    }
    case 'done/show': {
      const { level, stars, insight: { first, last }, bill, earlier } = view.level!;
      const D = t.wall.done;
      const star = (got: boolean | null, name: string, why: string) => (got ? R.star(name) : `${R.noStar(name)} ${why}`.trimEnd());
      return [
        star(stars.offers, D.stars.offers, D.offers[level].no),
        star(stars.delivered, D.stars.delivered, bill ? D.delivered.no[level] : D.delivered.none),
        star(stars.understood, D.stars.understood, last === null ? D.unasked : ''),
        ...(last === null ? [] : [first === null ? D.understood(pct(last)) : R.votes(pct(first), pct(last))]),
        // In the end only what one MWh cost can be compared.
        ...(bill ? [earlier?.price != null && bill.price !== null ? R.prices(earlier.price, bill.price) : R.cost(D.bill, bill.paid, bill.price)] : []),
      ];
    }
    case 'again/shown': {
      const { before, after } = view.ask!;
      return before !== null && after !== null ? [R.both(pct(before), pct(after))] : right === null ? [] : [R.right(pct(right))];
    }
    case 'explain/shown': {
      const { part, listeners } = view.heard!;
      const least = Math.min(...part);
      return listeners === 0 ? [] : [R.least(t.heard[part.indexOf(least)]!, pct(least))];
    }
    case 'final/room': {
      const { days, checks } = view.review!;
      const shifts = checks.flatMap(({ before, after }, i) => (before !== null && after !== null ? [{ key: t.lessons[i]!.key, before: pct(before), after: pct(after) }] : []));
      return [...(days.length > 0 ? [R.rounds(days.filter((d) => d.outcome.ok).length, days.length)] : []), ...(shifts.length > 0 ? [R.learned(shifts)] : [])];
    }
    case 'final/names': {
      const { market, know, deliver } = view.review!.best;
      const F = t.wall.final;
      const line = (title: string, best: typeof market) => (best ? [`${title}: ${some(best.names, t, F.others, WINNERS)}, ${F.of(best.value)}.`] : []);
      return [...line(F.market, market), ...line(F.know, know), ...line(F.deliver, deliver)];
    }
    case 'reality/show': {
      const { requests, mw, offtake, feedIn, examples } = reality;
      return [
        R.requests(requests, Math.round(mw), t.wall.reality.direction(offtake, feedIn)),
        ...(examples.length > 0 ? [R.largest(examples.map((e) => `${e.place.replaceAll("'", '’')} ${t.mw(Math.round(e.mw * 10) / 10)}`))] : []),
      ];
    }
    default: return view.kind === 'debrief' ? cardInWords(view, t, w) : [];
  }
}

/** The cards at the end: everything that stands on them, so that nobody has to read from the wall. */
function cardInWords(view: Seen, t: Texts, w: Words): string[] {
  const R = w.results;
  const M = t.wall.debriefMore;
  const { early, late, bills, waited } = view.review!;
  const { card, answered } = cardOf(view.stage);
  const paid = (level: Level, bill: Bill) => [R.paid[level](bill.paid), ...(bill.price === null ? [] : [R.price(bill.price)])].join(' ');
  switch (card) {
    case 'clocks': {
      const vote = (time: string, answer: string, part: number | null) => `${time}: ${answer}${part === null ? '' : `, ${M.said(t.f.pct(part))}`}.`;
      return [vote(M.vote.early, t.q.early.options(NO_FACTS)[1]!, early), vote(M.vote.late, t.q.late.options(NO_FACTS)[0]!, late)];
    }
    case 'choice': return [[t.phone.ticket.contract, M.choice.contract] as const, [t.phone.ticket.redispatch, M.choice.redispatch] as const].map(([title, items]) => `${[title, ...items].join('. ')}.`);
    // Who paid whom is the question, so the amounts belong to the answer.
    case 'money': return answered ? (['ahead', 'intra'] as const).flatMap((level) => (bills[level] ? [R.paid[level](bills[level].paid)] : [])) : [];
    case 'bill': return [
      ...(bills.ahead ? [paid('ahead', bills.ahead)] : []),
      ...(waited === null ? [] : [R.cost(`${M.waited}:`, waited, null)]),
      ...(bills.intra ? [paid('intra', bills.intra), R.cost(`${M.atCost}:`, bills.intra.atCost, null)] : []),
    ];
    case 'left': return [...M.left];
    default: return [];
  }
}

/**
 * What to say when nobody offered, was called or stood out. The usual words would then claim
 * something that did not happen. Null in every normal room.
 */
export function ifNobody(view: Seen, w: Words): string | null {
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
