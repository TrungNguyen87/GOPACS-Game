import { describe, expect, it } from 'vitest';
import { blockAt, planOf, stepIn } from '../../src/client/control/plan';
import { inWords } from '../../src/client/control/summary';
import { WORDS } from '../../src/client/control/words';
import { TEXTS } from '../../src/client/text/lang';
import { CAREFUL } from '../../src/core/bots';
import { Random } from '../../src/core/random';
import { buildScript, LENGTHS, minutesOf } from '../../src/core/script';
import type { ControlView } from '../../src/core/view';
import { ALL, autoplay, playThrough, World } from './world';

describe('the plan of the game', () => {
  it('holds every step exactly once, whatever is left out', () => {
    for (const parts of [ALL, ...Object.values(LENGTHS)]) {
      const plan = planOf(parts);
      expect(plan.filter((b) => !b.out).flatMap((b) => b.beats.map((x) => x.id))).toEqual(buildScript(parts).map((b) => b.id));
      expect(plan.map((b) => b.id)).toEqual(planOf(ALL).map((b) => b.id));
    }
  });

  it('numbers only the rounds that are played', () => {
    const numbers = (parts: typeof ALL) => planOf(parts).filter((b) => b.day).map((b) => [b.day, b.nth]);
    expect(numbers(ALL)).toEqual([['evening', 1], ['tennet', 2], ['sunday', 3], ['eagles', 1], ['frost', 2], ['clouds', 3]]);
    expect(numbers(LENGTHS[45])).toEqual([['evening', 1], ['tennet', null], ['sunday', 2], ['eagles', 1], ['frost', null], ['clouds', 2]]);
  });

  it('knows where the game is', () => {
    const plan = planOf(ALL);
    const eagles = plan[blockAt(plan, 'debate:late')]!;
    expect(eagles.id).toBe('round:eagles');
    expect(stepIn(eagles, 'surprise:eagles/show')).toEqual({ n: 1, of: 15 });
    expect(plan[blockAt(plan, 'question:cheapest')]!.id).toBe('opening');
    expect(plan[blockAt(plan, 'done:intra')]!.id).toBe('done:intra');
  });

  it('takes as long as all its blocks together', () => {
    const sum = planOf(ALL).reduce((x, b) => x + b.minutes, 0);
    expect(Math.abs(sum - minutesOf(buildScript(ALL)))).toBeLessThanOrEqual(4);
  });
});

describe('the results in words', () => {
  const world = new World(ALL);
  const host = world.host();
  const random = new Random(4);
  for (let i = 0; i < 20; i++) autoplay(world.join(`P${i}`), random, CAREFUL);
  const views = [host.view!, ...playThrough(world, host)];
  const say = (at: string) => inWords(views.findLast((v) => v.at === at)!, TEXTS.en, WORDS.en);

  it('are complete sentences at every step, in both languages', () => {
    for (const lang of ['en', 'nl'] as const) {
      for (const view of views) for (const line of inWords(view, TEXTS[lang], WORDS[lang])) expect(line, view.at).toMatch(/^[^a-z].{4,190}\.$/);
    }
    expect(views.every((v) => inWords(v, TEXTS.en, WORDS.en).every((x) => !/undefined|NaN|Infinity|null/.test(x)))).toBe(true);
  });

  it('say what is in the picture', () => {
    expect(say('award:winter/show')[0]).toMatch(/^\d+ contracts: 20 of 20\u00a0MW\.$/);
    expect(say('call:evening/shown')).toEqual([expect.stringMatching(/^\d+ companies called, 16\u00a0MW\.$/)]);
    // On the first day the money is the question that follows, so it is not told yet.
    expect(say('match:eagles/both')).toEqual(['Matched: 10 of 10\u00a0MW.', expect.stringMatching(/^Highest price that won for sellers: €/), expect.stringMatching(/^Lowest price that won for buyers: −?€/)]);
    expect(say('match:frost/both').at(-1)).toMatch(/^The grid operator pays the difference: €[\d,]+\.$/);
    expect(say('hold:evening/ready')[0]).toMatch(/^Called: P\d+/);
    expect(say('hold:eagles/ready')).toEqual([expect.stringMatching(/^Partners: .+ with .+\.$/)]);
    expect(say('result:evening/show')).toEqual(['The line held.', '20:00, for Kadijk: 16 of 16\u00a0MW.', expect.stringMatching(/^The contracts cost €[\d,]+: €\d+ per MWh\.$/)]);
    expect(say('result:tennet/show').slice(1, 3)).toEqual(['18:00, for TenneT: 20 of 20\u00a0MW.', '20:00, for Kadijk: 20 of 20\u00a0MW.']);
    expect(say('result:eagles/show').slice(1, 3)).toEqual(['Kadijk: LESS, 10 of 10\u00a0MW.', 'Elsewhere: MORE, 10 of 10\u00a0MW.']);
    expect(say('done:ahead/show')).toEqual([/^Star: /, /^Star: /, /^Star: /, /^\d+% knew /, /^The grid operator paid €[\d,]+: €\d+ per MWh\.$/].map((x) => expect.stringMatching(x)));
    expect(say('final/names').length).toBeGreaterThan(0);
  });

  it('say why a round was lost', () => {
    const empty = new World();
    const master = empty.host();
    empty.join('Ann');
    const lost = playThrough(empty, master).filter((v: ControlView) => v.kind === 'result' && !v.outcome!.ok);
    for (const view of lost) expect(inWords(view, TEXTS.en, WORDS.en)[1]!.length).toBeGreaterThan(20);
  });
});
