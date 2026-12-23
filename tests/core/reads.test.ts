import { beforeAll, describe, expect, it } from 'vitest';
import { clockOf, EXAMPLE, headOf, levelOf, roundOf, stationOf } from '../../src/client/reads';
import { TEXTS } from '../../src/client/text/lang';
import { CUES } from '../../src/client/control/cues';
import { CAREFUL } from '../../src/core/bots';
import type { Lang } from '../../src/core/protocol';
import { Random } from '../../src/core/random';
import { buildScript } from '../../src/core/script';
import type { ControlView } from '../../src/core/view';
import { ALL, autoplay, playThrough, World } from './world';

const LANGS: readonly Lang[] = ['en', 'nl'];
const STEPS = buildScript(ALL).flatMap((b) => b.stages.map((s) => `${b.id}/${s.id}`));

let views: ControlView[];
let shown: Record<string, ControlView>;
beforeAll(() => {
  const world = new World(ALL);
  const host = world.host();
  const random = new Random(4);
  for (let i = 0; i < 20; i++) autoplay(world.join(`P${i}`), random, CAREFUL);
  views = [host.view!, ...playThrough(world, host)];
  shown = Object.fromEntries(views.map((v) => [v.at, v]));
});

describe('what the room reads', () => {
  it('is complete at every step, in both languages', () => {
    expect(Object.keys(shown).sort()).toEqual([...STEPS].sort());
    for (const lang of LANGS) {
      for (const view of views) {
        const { h, s = '' } = headOf(view, TEXTS[lang]);
        expect(h.length, view.at).toBeGreaterThan(3);
        expect(`${h} ${s}`, view.at).not.toMatch(/undefined|NaN|null|\[object/);
      }
    }
  });

  it('has the numbers of this room in it', () => {
    const t = TEXTS.en;
    expect(headOf(shown['who:winter/open']!, t).h).toContain('96\u00a0MW');
    expect(headOf(shown['warmup/story']!, t).s).toContain('80\u00a0MW');
    expect(headOf(shown['order:eagles/open']!, t).h).toBe('Wanted for 19:00: 10\u00a0MW less in Kadijk, 10\u00a0MW more elsewhere');
    expect(headOf(shown['order:clouds/open']!, t).h).toBe('Wanted for 14:00: 10\u00a0MW more in Kadijk, 10\u00a0MW less elsewhere');
    expect(headOf(shown['call:tennet/ring']!, t).h).toBe(t.wall.call.again.h);
  });
});

describe('the clock of the story', () => {
  const at = (step: string) => clockOf(shown[step]!, TEXTS.en);
  it('says when it is, before and after the market closes', () => {
    expect(at('auction:winter/open')).toEqual({ time: null, when: 'months before' });
    expect(at('auction:summer/request')).toEqual({ time: null, when: 'in spring' });
    expect(at('call:tennet/tennet')).toEqual({ time: '23:41', when: 'two days before' });
    expect(at('question:early/open')).toEqual({ time: '06:52', when: 'the day before' });
    expect(at('gate/show')).toEqual({ time: '12:00', when: 'the day before' });
    expect(at('debate:late/open')).toEqual({ time: '16:00', when: 'the day itself' });
    expect(at('level:intra/show')).toEqual({ time: '16:00', when: 'the day itself' });
    expect(at('match:frost/both')).toEqual({ time: '21:00', when: 'the evening before' });
    expect(at('result:clouds/show')).toEqual({ time: null, when: 'the day itself' });
    for (const outside of ['lobby/open', 'warmup/cook', 'level:ahead/show', 'who:winter/open', 'story:summer/show', 'done:ahead/show', 'done:intra/show', 'explain/first', 'reality/show']) expect(at(outside), outside).toBeNull();
  });

  it('never goes back on the line of time within a round', () => {
    const last: Record<string, number> = {};
    for (const view of views) {
      const station = stationOf(view);
      if (!levelOf(view) || station === null) continue;
      expect(station).toBeLessThanOrEqual(TEXTS.en.strip.rail.ahead.length);
      // The auction comes once for the first two rounds, so the first call of a round starts it.
      const key = `${view.section} ${view.round ?? view.kind}`;
      expect(station, view.at).toBeGreaterThanOrEqual(last[key] ?? 0);
      last[key] = station;
    }
  });

  it('counts only the rounds that are played', () => {
    expect(roundOf(shown['call:sunday/ring']!, TEXTS.en)).toBe('round 3 · A sunny Sunday');
    expect(roundOf(shown['order:clouds/open']!, TEXTS.nl)).toBe('ronde 3 · De wolken blijven weg');
    expect(roundOf(shown['done:ahead/show']!, TEXTS.en)).toBeNull();
    const world = new World({ tennet: false, sunday: true });
    const host = world.host();
    autoplay(world.join('Ann'), new Random(1), CAREFUL);
    const sunday = playThrough(world, host).find((v) => v.at === 'call:sunday/ring')!;
    expect(roundOf(sunday, TEXTS.en)).toBe('round 2 · A sunny Sunday');
  });
});

describe('the cue cards', () => {
  it('exist for every step and for nothing else, in the order of the game', () => {
    for (const lang of LANGS) expect(Object.keys(CUES[lang])).toEqual(STEPS);
  });

  it('are short enough to read at a glance, with the numbers of this room', () => {
    for (const lang of LANGS) {
      for (const view of views) {
        const cue = CUES[lang][view.at]!;
        const say = typeof cue.say === 'string' ? cue.say : cue.say(view.facts!);
        expect(say, view.at).not.toMatch(/undefined|NaN/);
        expect(say.length, view.at).toBeLessThanOrEqual(240);
        expect(cue.name.length, cue.name).toBeLessThanOrEqual(44);
        for (const line of [cue.watch, cue.agreed, cue.dont, ...(cue.asks ?? []).flatMap((x) => [x.q, x.a])]) if (line) expect(line.length, view.at).toBeLessThanOrEqual(150);
      }
    }
  });

  it('mention the prices of the example that is on the big screen', () => {
    for (const lang of LANGS) {
      const say = CUES[lang]['order:eagles/example']!.say as string;
      for (const amount of [EXAMPLE.sell, EXAMPLE.buy, EXAMPLE.sell - EXAMPLE.buy]) expect(say).toContain(TEXTS[lang].f.eur(amount));
    }
  });

  it('do not give the answer away to people who read along', () => {
    // The rule that level 2 is about must not be in anything that is said before the vote is over.
    for (const at of ['gate/show', 'surprise:eagles/show', 'debate:late/open', 'debate:late/talk', 'debate:late/again']) {
      for (const lang of LANGS) {
        const cue = CUES[lang][at]!;
        const say = typeof cue.say === 'string' ? cue.say : cue.say(shown[at]!.facts!);
        expect(say, at).not.toMatch(/balance|balans|redispatch/i);
      }
    }
  });
});
