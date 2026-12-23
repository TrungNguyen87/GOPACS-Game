import { CABLE_MW, DAYS, helpingMove, POWER_PRICE, scaleFor, SEASONS, type Level } from '../core/scenario';
import { cardOf } from '../core/script';
import type { Facts, Moment, Person, ScreenView } from '../core/view';
import type { Texts } from './text/lang';

/**
 * What the room reads at every step, and where the story is in time. The big screen shows
 * it in large letters, the control screen repeats it for whoever does not look up, and the
 * phones use the same clock. One place, so that they can never say different things.
 */

export const NO_FACTS: Facts = { companies: 0, cable: 0, power: 0, request: 0, minHours: 1, call: 0, need: 0, sells: 0, buys: 0, blockedPrice: 0, decoyPrice: 0, decoyHours: 0, supposed: false };

/** The bakery and the greenhouse in the example of level 2: easy numbers to say aloud, in EUR per MWh. */
export const EXAMPLE = { sell: POWER_PRICE + 90, buy: POWER_PRICE - 70 } as const;

export const levelOf = (view: Pick<Moment, 'section'>): Level | null => (view.section === 'ahead' || view.section === 'intra' ? view.section : null);

// ---------------------------------------------------------------- the warm-up

/** For ten companies. The room together can take a third off the peak; six in ten people are enough. */
const PEAK_MW = 50;
const TOGETHER_MW = 16.7;
/** Before everybody starts to cook. */
const QUIET_MW = 38;

export interface WarmupLoad {
  /** MW, in the size of this room. */
  load: number;
  limit: number;
  peak: number;
}

export function warmupOf(view: Pick<ScreenView, 'stage' | 'computers'> & { people: readonly Person[] }): WarmupLoad {
  // The same cable as in the rest of the game: it grows with the group.
  const scale = scaleFor(view.people.length + view.computers);
  const online = Math.max(1, view.people.filter((p) => p.online).length);
  const load = view.stage === 'story' ? QUIET_MW : view.stage === 'dark' ? 0 : PEAK_MW - TOGETHER_MW * (view.people.filter((p) => p.lit).length / online);
  return { load: Math.round(load * scale), limit: CABLE_MW * scale, peak: PEAK_MW * scale };
}

// ---------------------------------------------------------------- numbers that sentences need

export const takenMw = (bids: ScreenView['bids']): number => bids?.reduce((sum, b) => sum + b.taken, 0) ?? 0;

/** Part of the room that pressed the right one of the four buttons first. */
export function firstTry(view: Pick<ScreenView, 'taps' | 'season'>): number | null {
  const all = view.taps?.reduce((a, b) => a + b, 0) ?? 0;
  return all === 0 ? null : view.taps![helpingMove(view.season!)]! / all;
}

/** Why a round was lost, as a sentence. Null when it was not. */
export function whyLost(view: Pick<ScreenView, 'outcome' | 'section'>, t: Texts): string | null {
  const o = view.outcome;
  if (!o || o.ok) return null;
  const R = t.wall.result;
  if (o.unsolved > 0) return (view.section === 'ahead' ? R.shortAhead : R.shortIntra)(o.unsolved);
  const other = o.hours.some((h) => h.counter && h.relief >= h.need * 0.9 && h.counter.done < h.counter.need * 0.9);
  return other ? R.country : R.notDelivered;
}

// ---------------------------------------------------------------- the headline

export interface Reading {
  h: string;
  s?: string;
}

const part = (t: Texts, x: number | null): string | null => (x === null ? null : t.f.pct(x));

export function headOf(view: ScreenView, t: Texts): Reading {
  const W = t.wall;
  const facts = view.facts ?? NO_FACTS;
  const { stage } = view;
  switch (view.kind) {
    case 'lobby': return { h: W.lobby.h };
    case 'warmup': {
      const { load, limit, peak } = warmupOf(view);
      if (stage === 'story') return { h: W.warmup.story.h, s: W.warmup.story.s(limit, peak) };
      if (stage === 'cook') return { h: W.warmup.cook.h, s: (load > limit ? W.warmup.cook.s : W.warmup.cook.ok)(limit) };
      return stage === 'dark' ? W.warmup.dark : { h: W.warmup.letgo.h };
    }
    case 'meet': return { h: W.meet.h, s: W.meet.s };
    case 'level': {
      const { n, name } = t.level[levelOf(view)!];
      return { h: `${n}: ${name}`, s: t.card[levelOf(view)!].goal };
    }
    case 'who': {
      const right = part(t, firstTry(view));
      return { h: W.who.h(facts.cable + facts.call, facts.cable), s: stage === 'open' ? W.who.s : right === null ? undefined : W.who.shown(right) };
    }
    case 'auction':
      return stage === 'request'
        ? { h: W.auction.h[view.season!], s: W.auction.promise[view.season!] }
        : { h: W.auction.openH, s: W.auction.openS(facts.request, SEASONS[view.season!].action) };
    case 'award': {
      const short = facts.request - takenMw(view.bids);
      return { h: W.award.h, s: short > 0 ? W.award.short(short) : W.award.s(view.bids!.filter((b) => b.taken > 0).length) };
    }
    case 'call': {
      const C = W.call;
      if (stage === 'tennet') return { h: C.tennet.h, s: C.tennet.s };
      if (stage === 'ring') return view.day === 'tennet' ? { h: C.again.h, s: C.again.s } : { h: C.ring.h, s: C.ring.s };
      const { companies } = view.call!;
      if (companies === 0) return { h: C.nobody };
      return { h: C.h, s: C.s(companies, facts.call, SEASONS[view.season!].action, DAYS[view.day!].hours.find((x) => x.why === 'contract')!.hour) };
    }
    case 'question': case 'again': {
      const { q, right } = view.ask!;
      const Q = t.q[q];
      return { h: Q.ask(facts), s: right !== null ? Q.why(facts) : view.kind === 'again' ? W.again.h : undefined };
    }
    case 'debate': {
      const ask = t.q.late.ask(facts);
      if (stage === 'talk') return { h: W.debate.talk, s: ask };
      if (stage === 'shown') return { h: W.debate.shown, s: `${W.debate.then} ${W.debate.now}` };
      return { h: ask, s: stage === 'again' ? W.debate.again : undefined };
    }
    case 'gate': return { h: W.gate.h.replace('\u2060', ''), s: W.gate.s };
    case 'surprise': {
      const S = W.surprise[view.day as 'eagles' | 'frost' | 'clouds'];
      return { h: S.h, s: S.s(facts.need) };
    }
    case 'order': {
      const O = W.order;
      if (stage === 'example') return { h: O.example, s: O.exampleOut };
      return { h: O.h(facts.need, DAYS[view.day!].hours[0]!.hour, SEASONS[view.season!].action), s: O.s };
    }
    case 'match': {
      const M = W.match;
      // As many MW are taken on the other side.
      const taken = takenMw(view.sells);
      const left = facts.need - taken;
      if (stage === 'inside') return { h: M.inside, s: left <= 0 ? M.insideS : taken > 0 ? M.insideNot : M.bothNot };
      return { h: M.both[view.day as 'eagles' | 'frost' | 'clouds'], s: left > 0 ? M.left(left) : M.bothS };
    }
    case 'hold': return stage === 'ready' ? { h: W.hold.ready[levelOf(view)!], s: W.hold.s } : { h: W.hold.run };
    case 'result': return view.outcome!.ok ? { h: W.result.ok, s: t.lessons[3]!.text } : { h: W.result.notOk, s: whyLost(view, t)! };
    case 'story': return { h: W.story.h, s: W.story.s };
    case 'done': return { h: W.done.h[levelOf(view)!], s: t.lessons[view.section === 'ahead' ? 1 : 2]!.text };
    case 'explain': return W.explain[stage as keyof typeof W.explain];
    case 'final': return { h: stage === 'names' ? W.final.names : W.final.room };
    case 'debrief': {
      const { card, answered } = cardOf(stage);
      const D = W.debrief[card];
      return { h: D.h, s: answered ? D.a : card === 'clocks' ? W.debriefMore.question : card === 'auction' ? W.debriefMore.quote : undefined };
    }
    case 'reality': return { h: W.reality.h };
  }
}

// ---------------------------------------------------------------- the clock of the story

export interface StoryClock {
  /** Null when the hour does not matter. */
  time: string | null;
  when: string;
}

/** What time it is in the story, and how that relates to the day that it is about. */
export function clockOf(view: Pick<Moment, 'kind' | 'stage' | 'season' | 'round' | 'beat' | 'section'>, t: Texts): StoryClock | null {
  const { kind, stage, round } = view;
  const W = t.wall;
  if (!levelOf(view)) return null;
  if (kind === 'auction' || kind === 'award' || view.beat === 'question:cheapest') {
    return { time: null, when: view.season === 'summer' ? t.when.spring : t.when.months };
  }
  if (kind === 'call') return stage === 'tennet' ? { time: W.call.tennet.time, when: t.when.twoDays } : { time: W.call.ring.time, when: t.when.dayBefore };
  if (view.beat === 'question:early' || view.beat === 'question:latest') return { time: W.call.ring.time, when: t.when.dayBefore };
  if (kind === 'gate') return { time: W.gate.time, when: t.when.dayBefore };
  if (kind === 'hold' || kind === 'result') return { time: null, when: t.when.today };
  if (round !== 'eagles' && round !== 'frost' && round !== 'clouds') return null;
  return { time: W.surprise[round].time, when: round === 'frost' ? t.when.evening : t.when.today };
}

/**
 * Where a step belongs on the line of time of its level: an index in `t.strip.rail`, or null
 * when nothing is happening yet. After the last one everything lies behind us.
 */
export function stationOf(view: Pick<Moment, 'kind' | 'beat' | 'section'>): number | null {
  const { kind, beat } = view;
  if (kind === 'who' || kind === 'story') return null;
  if (kind === 'level') return view.section === 'intra' ? 1 : null;
  if (kind === 'done') return 5;
  if (kind === 'hold') return 3;
  if (kind === 'result') return 4;
  if (view.section === 'ahead') return kind === 'auction' || kind === 'award' || beat === 'question:cheapest' ? 0 : 1;
  if (kind === 'gate') return 0;
  return kind === 'surprise' || kind === 'debate' ? 1 : 2;
}

/** "ronde 2 · Kouder dan verwacht", or null outside a round. */
export const roundOf = (view: Pick<Moment, 'round' | 'nth'>, t: Texts): string | null => (view.round ? `${t.round(view.nth!)} · ${t.day[view.round]}` : null);
