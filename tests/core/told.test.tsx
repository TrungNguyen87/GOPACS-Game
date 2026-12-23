import { renderToString } from 'preact-render-to-string';
import { describe, expect, it } from 'vitest';
import { statusOf } from '../../src/client/control/bar';
import { ControlScreen } from '../../src/client/control/control';
import { losesOf } from '../../src/client/control/drawer';
import { BACK_TO_GAME, timeLeft } from '../../src/client/control/next';
import { cuesEn } from '../../src/client/control/cues.en';
import { liveAt } from '../../src/client/control/summary';
import { wordsEn as w } from '../../src/client/control/words.en';
import { en as t } from '../../src/client/text/en';
import { HOUR_MS } from '../../src/core/engine';
import type { ControlView } from '../../src/core/view';
import { goTo, playThrough, World } from './world';

Object.assign(globalThis, { matchMedia: () => ({ matches: true }) });

/** Everybody signs a bid of 20 above the cost. */
function room(n = 12) {
  const world = new World();
  const host = world.host();
  const phones = Array.from({ length: n }, (_, i) => world.join(`P${i}`));
  goTo(world, host, 'auction:winter/open');
  return { world, host, phones };
}

describe('who is ready, next to the clock', () => {
  it('names the last few, and counts them as long as there are many', () => {
    const { world, host, phones } = room();
    const status = () => statusOf(host.view!, t, w);
    const bid = (i: number) => phones[i]!.send({ t: 'bid', at: 'auction:winter/open', action: 'less', margin: 20, final: true });
    expect(status()).toEqual({ big: '0 of 12 ready', small: '12 still busy' });
    for (let i = 0; i < 10; i++) bid(i);
    world.pass(200);
    expect(status()).toEqual({ big: '10 of 12 ready', small: 'Waiting for P10 and P11' });
    phones[11]!.close();
    world.pass(200);
    expect(status()!.small).toMatch(/^Waiting for P10 · 1 phone has no connection$/);
    // The rest of the time runs out.
    world.pass(80_000);
    expect(host.view!.over).toBe(true);
    expect(status()!.small).toMatch(/^Not finished: P10 · /);
  });

  it('says nothing while nobody has anything to do', () => {
    const { world, host, phones } = room();
    goTo(world, host, 'award:winter/show');
    expect(statusOf(host.view!, t, w)).toBeNull();
    phones[0]!.close();
    world.pass(200);
    expect(statusOf(host.view!, t, w)).toEqual({ small: '1 phone has no connection' });
  });

  it('tells how many have predicted the result', () => {
    const { world, host, phones } = room();
    for (const p of phones) p.send({ t: 'bid', at: 'auction:winter/open', action: 'less', margin: 20, final: true });
    goTo(world, host, 'hold:evening/ready');
    const free = phones.filter((p) => p.view!.tickets.length === 0);
    free[0]!.send({ t: 'guess', at: 'hold:evening/ready', holds: true });
    world.pass(200);
    expect(statusOf(host.view!, t, w)!.big).toBe(`1 of ${free.length} have answered`);
  });
});

describe('a delivery, for somebody who stands with their back to the big screen', () => {
  it('is told from the countdown to the last hour', () => {
    const { world, host, phones } = room();
    for (const p of phones) p.send({ t: 'bid', at: 'auction:winter/open', action: 'less', margin: 20, final: true });
    goTo(world, host, 'hold:evening/run');
    const [quiet, own] = host.view!.hold!;
    const at = (ms: number) => {
      world.pass(ms - world.now);
      return liveAt(host.view!, world.now, t, w);
    };
    expect(at(quiet!.startsAt - 2500)).toEqual({ big: '3', quarter: null, lines: [t.wall.hold.soon] });
    expect(at(quiet!.startsAt + 1100)).toEqual({ big: '19:00', quarter: 2, lines: [w.results.wait] });
    expect(at(own!.startsAt - 500)).toEqual({ big: '20:00', quarter: 0, lines: [t.wall.hold.soon] });
    expect(at(own!.startsAt + 300)).toMatchObject({ quarter: 1, lines: [expect.stringMatching(/^Hold! Still \d+\u00a0MW above the line\.$/)] });
    for (const p of phones) if (p.view!.tickets.length > 0) p.send({ t: 'hold', down: true });
    expect(at(own!.startsAt + 900)).toMatchObject({ quarter: 1, lines: ['Hold! Below the line.'] });
    expect(at(own!.startsAt + HOUR_MS - 100)).toMatchObject({ quarter: 4 });
    // After the last hour nobody has to hold any more.
    const after = at(own!.startsAt + HOUR_MS + 100);
    expect(after.quarter).toBe(5);
    expect(after.lines[0]).not.toMatch(/^Hold!/);
  });

  it('has both sides in level 2', () => {
    const { world, host, phones } = room();
    goTo(world, host, 'order:eagles/open');
    phones.forEach((p, i) => p.send({ t: 'bid', at: 'order:eagles/open', action: i % 2 ? 'less' : 'more', margin: 20, final: true }));
    goTo(world, host, 'hold:eagles/run');
    const hour = host.view!.hold!.find((h) => h.why === 'redispatch')!;
    world.pass(hour.startsAt + 200 - world.now);
    for (const p of phones) if (p.view!.tickets[0]?.action === 'less') p.send({ t: 'hold', down: true });
    world.pass(300);
    expect(liveAt(host.view!, world.now, t, w).lines).toEqual([expect.stringMatching(/^Hold! Kadijk: (\d+) of \1\u00a0MW\.$/), expect.stringMatching(/^Elsewhere: 0 of \d+\u00a0MW\.$/)]);
  });
});

describe('a break on top of an earlier step', () => {
  it('is what the control screen reports, with the card of the game, and one press ends both', () => {
    const { world, host } = room(3);
    const wall = world.wall();
    goTo(world, host, 'award:winter/show');
    const screen = () => {
      world.pass(200);
      return renderToString(<ControlScreen session={{ view: host.view!, status: 'open', refused: null, send: () => undefined, serverNow: () => world.now }} joinOrigin="https://example.org" online lang="en" onLang={() => undefined} />).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
    };
    const { name } = cuesEn['award:winter/show']!;
    host.send({ t: 'look', beat: 'question:cheapest' });
    expect(screen()).toContain('The room looks back at: ');
    expect(screen()).toContain(w.again);
    for (const what of ['break', 'join'] as const) {
      host.send({ t: 'cover', what, on: true });
      expect(wall.view).toMatchObject({ cover: what, past: true });
      const text = screen();
      expect(text).toContain(w.wall.cover[what]);
      expect(text).toContain(`${w.covered} ${name}`);
      for (const old of ['looks back', w.again]) expect(text).not.toContain(old);
    }
    host.send(BACK_TO_GAME);
    world.pass(200);
    expect(wall.view).toMatchObject({ at: 'award:winter/show', cover: null, past: false });
    expect(screen()).not.toContain(w.covered);
  });
});

describe('a shortcut says what is lost with it', () => {
  const { host, world } = room(3);
  const views = playThrough(world, host);
  const lost = (at: string, over: 'round' | 'level') => losesOf(views.findLast((v: ControlView) => v.at === at)!, over, w.sheet);
  const { early, example } = w.sheet.loses;

  it('only as long as the question or the example is still to come', () => {
    expect([lost('auction:winter/open', 'level'), lost('call:evening/shown', 'round'), lost('question:early/open', 'round')]).toEqual([early, early, early]);
    expect([lost('hold:evening/ready', 'round'), lost('call:sunday/shown', 'level')]).toEqual([null, null]);
    expect([lost('surprise:eagles/show', 'round'), lost('debate:late/open', 'round')]).toEqual([example, example]);
    // Whoever ends the whole level has no next round that builds on it.
    expect([lost('surprise:eagles/show', 'level'), lost('order:eagles/open', 'round'), lost('order:clouds/open', 'round')]).toEqual([null, null, null]);
  });
});

it('the time that is left is never less than nothing, and stands still during a pause', () => {
  expect(timeLeft({ endsAt: null, pausedLeft: null }, 5000)).toBe(0);
  expect(timeLeft({ endsAt: 9000, pausedLeft: null }, 5000)).toBe(4000);
  expect(timeLeft({ endsAt: 4000, pausedLeft: null }, 5000)).toBe(0);
  expect(timeLeft({ endsAt: null, pausedLeft: 1234.6 }, 5000)).toBe(1235);
});
