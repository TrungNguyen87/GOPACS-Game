import { beforeAll, describe, expect, it } from 'vitest';
import { CAREFUL } from '../../src/core/bots';
import type { Chart } from '../../src/core/engine';
import { QUESTIONS } from '../../src/core/questions';
import { Random } from '../../src/core/random';
import type { ControlView } from '../../src/core/view';
import { ALL, autoplay, goTo, playThrough, World } from './world';

/** One complete game with twenty careful players, so with a cable of 80 MW. */
let shown: Record<string, ControlView>;
beforeAll(() => {
  const world = new World(ALL);
  const host = world.host();
  const random = new Random(4);
  for (let i = 0; i < 20; i++) autoplay(world.join(`P${i}`), random, CAREFUL);
  shown = Object.fromEntries(playThrough(world, host).map((v) => [v.at, v]));
});

describe('the load on the cable', () => {
  const chart = (at: string): Chart => shown[at]!.chart!;
  /** Only the hours in which something happens. */
  const evening = (at: string, what: 'hours' | 'byContract' | 'byRedispatch') => chart(at)[what].slice(4, 7);

  it('grows with the room', () => {
    expect(chart('auction:winter/open')).toEqual({
      area: 'kadijk', season: 'winter', from: 14, limit: 80, tennet: null,
      hours: [48, 50, 54, 66, 74, 80, 96, 78, 72, 54], byContract: Array(10).fill(0), byRedispatch: Array(10).fill(0),
    });
  });

  it('shows each solution only once it has been found', () => {
    expect(evening('call:evening/ring', 'byContract')).toEqual([0, 0, 0]);
    expect(evening('call:evening/shown', 'byContract')).toEqual([0, 0, 16]);
    expect(evening('call:evening/shown', 'hours')).toEqual([74, 80, 96]);
    expect(evening('surprise:eagles/show', 'hours')).toEqual([74, 90, 96]);
    expect(evening('order:eagles/open', 'byRedispatch')).toEqual([0, 0, 0]);
    expect(evening('match:eagles/inside', 'byRedispatch')).toEqual([0, 10, 0]);
    expect(evening('hold:eagles/run', 'byRedispatch')).toEqual([0, 10, 0]);
  });

  it('shows in level 2 that the contracts simply go on, on the same day and the same cable', () => {
    for (const at of ['surprise:eagles/show', 'order:eagles/open', 'result:eagles/show']) expect(evening(at, 'byContract')).toEqual([0, 0, 16]);
    expect(chart('surprise:clouds/show').byContract.indexOf(16)).toBe(13 - 9);
  });

  it('marks the hour that TenneT asked for, because that is not about this cable', () => {
    expect(chart('call:tennet/ring').tennet).toBeNull();
    expect(chart('question:latest/open').tennet).toBe(18 - 14);
    expect(evening('question:latest/open', 'hours')).toEqual([74, 80, 100]);
    expect(evening('question:latest/open', 'byContract')).toEqual([20, 0, 20]);
  });
});

describe('what the room understood', () => {
  it('is counted by first taps, and not where the game had just given the answer', () => {
    const taps = Object.fromEntries(Object.values(shown).flatMap((v) => (v.taps ? [[v.at, v.taps.reduce((a, b) => a + b, 0)]] : [])));
    expect(taps).toEqual({ 'who:winter/shown': 20, 'award:summer/show': 20, 'match:frost/both': 20, 'match:clouds/both': 20 });
  });

  it('is asked in another order at the end, so that nobody can repeat a letter', () => {
    const world = new World();
    const host = world.host();
    const anna = world.join('Anna');
    expect(anna.view!.checks!.map((c) => c.options)).toEqual([QUESTIONS.place.first, QUESTIONS.contract.first, QUESTIONS.opposite.first]);
    goTo(world, host, 'again:place/open');
    expect(anna.view!.ask!.options).toEqual(QUESTIONS.place.again);
    expect(shown['question:spread/open']!.ask!.options).toEqual(QUESTIONS.spread.first);
  });

  it('is compared for the same people', () => {
    const { ask } = shown['again:place/shown']!;
    const { review } = shown['final/room']!;
    expect(ask!.before).not.toBeNull();
    expect(review!.checks[0]).toEqual({ q: 'place', before: ask!.before, after: ask!.after });
    // The question about the day itself has no answer from before the game.
    expect(shown['debate:late/shown']!.ask!.after).toBeNull();
  });
});

describe('the numbers in the sentences', () => {
  it('are those of this room, on this day', () => {
    // Twenty companies: 80% of the 20 MW contracts, and half of 20 MW on the day itself.
    expect(shown['question:cheapest/shown']!.facts).toMatchObject({ companies: 20, cable: 80, decoyPrice: 30, decoyHours: 0.5, minHours: 1 });
    expect(shown['call:evening/shown']!.facts).toMatchObject({ call: 16, need: 16 });
    expect(shown['match:eagles/inside']!.facts).toMatchObject({ need: 10 });
    expect(shown['hold:evening/run']!.hold!.map((h) => [h.hour, h.why, h.need])).toEqual([[19, 'quiet', 0], [20, 'contract', 16]]);
    expect(shown['hold:eagles/run']!.hold!.map((h) => [h.hour, h.why, h.need])).toEqual([[19, 'redispatch', 10]]);
  });

  it('say how many companies the computer plays', () => {
    const world = new World();
    const host = world.host();
    for (const name of ['Anna', 'Bram', 'Cato']) world.join(name);
    goTo(world, host, 'warmup/story');
    expect(host.view!.computers).toBe(7);
    expect(shown['warmup/story']!.computers).toBe(0);
  });
});

describe('explaining to a neighbour', () => {
  it('shows only at the end how many people heard each of the four ideas', () => {
    const world = new World();
    const host = world.host();
    const [anna, bram] = [world.join('Anna'), world.join('Bram')];
    goTo(world, host, 'explain/swap');
    anna.send({ t: 'heard', at: 'explain/swap', items: [0, 2] });
    goTo(world, host, 'explain/last');
    expect(host.view!.heard).toBeNull();
    bram.send({ t: 'heard', at: 'explain/last', items: [2] });
    goTo(world, host, 'explain/shown');
    expect(host.view!.heard).toEqual({ part: [0.5, 0, 1, 0], listeners: 2 });
  });
});

describe('both halves of redispatch', () => {
  it('are on the meter: as many MW less inside as more outside', () => {
    for (const [at, view] of Object.entries(shown).filter(([, v]) => v.kind === 'result')) {
      const traded = shown[at.replace('result', 'match').replace('show', 'both')]?.chart!.byRedispatch.reduce((a, b) => a + b, 0);
      for (const h of view.outcome!.hours) {
        if (h.why === 'redispatch') expect(h.counter).toEqual({ need: traded, done: h.relief });
        else expect(h.counter).toBeNull();
      }
    }
  });
});

describe('the players who stood out', () => {
  it('have earned it: nobody is praised for nothing', () => {
    const world = new World();
    const host = world.host();
    for (const name of ['Anna', 'Bram']) world.join(name);
    const { review } = playThrough(world, host).find((v) => v.at === 'final/names')!;
    expect(review!.best).toEqual({ market: null, know: null, deliver: null });
    for (const list of Object.values(shown['final/names']!.review!.best)) expect(list!.value).toBeGreaterThan(50);
  });
});

describe('partners before delivering', () => {
  it('know of each other: whoever is told to wave is on the phone of the other as well', () => {
    let waves = 0;
    for (const size of [3, 10, 32]) {
      const world = new World();
      const host = world.host();
      const random = new Random(size);
      const phones = Array.from({ length: size }, (_, i) => world.join(`P${i}`));
      for (const phone of phones) autoplay(phone, random, CAREFUL);
      playThrough(world, host, (view) => {
        if (view.kind !== 'hold' || view.stage !== 'ready') return;
        const names = new Map(phones.map((p) => [p.view!.name, p.view!.partner ? [p.view!.partner.name, ...p.view!.partner.also] : []]));
        for (const [name, partners] of names) {
          for (const partner of partners) {
            if (partner === null) continue;
            waves++;
            expect(names.get(partner)).toContain(name);
          }
        }
      });
    }
    expect(waves).toBeGreaterThan(50);
  });
});
