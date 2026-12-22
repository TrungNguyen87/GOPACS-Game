import { describe, expect, it, vi } from 'vitest';
import { QUESTIONS } from '../../src/core/questions';
import { Room } from '../../src/core/room';
import { HOST, RoomRunner } from '../../src/core/runner';
import { goTo, World } from './world';

describe('the clock', () => {
  it('ends a step by itself', () => {
    const world = new World();
    const host = world.host();
    world.join('Anna');
    goTo(world, host, 'who:winter/open');
    world.pass(24_000);
    expect(host.view!.at).toBe('who:winter/open');
    world.pass(1_500);
    expect(host.view!.at).toBe('who:winter/shown');
  });

  it('stops for a pause and gives extra time', () => {
    const world = new World();
    const host = world.host();
    world.join('Anna');
    goTo(world, host, 'auction:winter/open');
    world.pass(10_000);
    host.send({ t: 'pause' });
    world.pass(200);
    const left = host.view!.pausedLeft!;
    expect(host.view!.endsAt).toBeNull();
    expect(left).toBeGreaterThan(60_000);
    world.pass(600_000);
    expect(host.view!.at).toBe('auction:winter/open');
    host.send({ t: 'longer' });
    host.send({ t: 'resume' });
    world.pass(200);
    expect(host.view!.endsAt! - world.now).toBeGreaterThan(left + 19_000);
    world.pass(left + 21_000);
    expect(host.view!.at).toBe('question:cheapest/open');
  });

  it('does not make people wait when everybody is done', () => {
    const world = new World();
    const host = world.host();
    const phones = [world.join('Anna'), world.join('Bram')];
    goTo(world, host, 'who:winter/open');
    // Pressing a wrong button is not the end of it: everybody finds the one that helps.
    for (const p of phones) p.send({ t: 'answer', at: 'who:winter/open', pick: 3 });
    world.pass(5_000);
    expect(host.view!.at).toBe('who:winter/open');
    for (const p of phones) p.send({ t: 'answer', at: 'who:winter/open', pick: 0 });
    world.pass(2_500);
    expect(host.view!.at).toBe('who:winter/shown');
  });

  it('lets a phone ring long enough to be heard, also when a computer picks up', () => {
    const world = new World();
    const host = world.host();
    goTo(world, host, 'call:winter1/ring');
    world.pass(4_000);
    expect(host.view!.at).toBe('call:winter1/ring');
    world.pass(3_000);
    expect(host.view!.at).toBe('call:winter1/shown');
  });

  it('catches up after the server slept through several steps', () => {
    const world = new World();
    const host = world.host();
    world.join('Anna');
    goTo(world, host, 'warmup/cook');
    world.now += 23_000;
    world.runner.onWake();
    world.pass(200);
    // 20 seconds of cooking, and 3 of the next 7 are gone.
    expect(host.view!.at).toBe('warmup/letgo');
    expect(host.view!.endsAt! - world.now).toBeLessThan(4_000);
    world.now += 600_000;
    world.runner.onWake();
    world.pass(200);
    expect(host.view!.at).toBe('warmup/dark');
  });
});

describe('an alarm', () => {
  it('that comes too early is set again', () => {
    const wakes: number[] = [];
    let now = 0;
    const room = Room.create({ code: 'KVTM', hostToken: 'x', lang: 'en', now });
    const runner = new RoomRunner<string>(room, {
      now: () => now, send: () => undefined, close: () => undefined, identify: () => undefined, save: () => undefined, later: () => undefined,
      wakeAt: (at) => void wakes.push(at),
    });
    runner.attach('host', null);
    runner.onMessage('host', JSON.stringify({ t: 'host', token: 'x' }));
    for (const at of ['lobby/open', 'warmup/story']) runner.onMessage('host', JSON.stringify({ t: 'next', at }));
    const end = wakes.at(-1)!;
    now = end - 10;
    runner.onWake();
    expect(wakes.slice(-2)).toEqual([end, end]);
  });
});

describe('a late alarm', () => {
  it('does not let anybody answer after the time, because every message looks at the clock', () => {
    const world = new World();
    const host = world.host();
    const anna = world.join('Anna');
    goTo(world, host, 'who:winter/open');
    // Time passes, but the server is not woken up.
    world.now += 26_000;
    anna.send({ t: 'answer', at: 'who:winter/open', pick: 3 });
    expect(anna.view!.at).toBe('who:winter/shown');
    expect(anna.view!.tapped).toMatchObject({ first: null, last: null });
  });
});

describe('the question that was asked in the morning as well', () => {
  const answered = (picks: number[]) => {
    const world = new World();
    const host = world.host();
    const phones = picks.map((_, i) => world.join(`P${i}`));
    goTo(world, host, 'debate:late/open');
    phones.forEach((p, i) => p.send({ t: 'answer', at: 'debate:late/open', pick: picks[i] }));
    world.pass(300);
    expect(host.view!.ask).toMatchObject({ right: null, before: null });
    world.pass(2_000);
    return host.view!;
  };
  const { right, first } = QUESTIONS.late;
  const wrong = first.find((o) => o !== right)!;

  it('is talked about when the room does not agree', () => {
    expect(answered([right, right, wrong, wrong]).at).toBe('debate:late/talk');
  });

  it('gets a second vote, in which staying with your answer is a vote too', () => {
    const world = new World();
    const host = world.host();
    const phones = [world.join('Anna'), world.join('Bram')];
    goTo(world, host, 'debate:late/open');
    phones.forEach((p, i) => p.send({ t: 'answer', at: 'debate:late/open', pick: i === 0 ? right : wrong }));
    goTo(world, host, 'debate:late/again');
    expect(host.view!.done).toEqual({ n: 0, of: 2 });
    expect(phones.map((p) => [p.view!.ask!.pick, p.view!.ask!.given])).toEqual([[right, false], [wrong, false]]);
    for (const p of phones) p.send({ t: 'answer', at: 'debate:late/again', pick: right });
    expect(phones.map((p) => [p.view!.ask!.pick, p.view!.ask!.given])).toEqual([[right, true], [right, true]]);
    world.pass(2_500);
    expect(host.view).toMatchObject({ at: 'debate:late/shown', ask: { before: 0.5, counts: [2, 0] } });
  });

  it('goes straight to the answer when nearly everybody has it right', () => {
    const view = answered([right, right, right, right, right, right, right, wrong]);
    expect(view.at).toBe('debate:late/shown');
    expect(view.ask).toMatchObject({ right, before: 7 / 8 });
  });
});

describe('a finger on the button', () => {
  it('belongs to one step, except from cooking to letting go', () => {
    const world = new World();
    const host = world.host();
    const anna = world.join('Anna');
    const lit = () => host.view!.people[0]!.lit;
    anna.send({ t: 'hold', down: true });
    world.pass(300);
    expect(lit()).toBe(true);
    goTo(world, host, 'warmup/story');
    expect(lit()).toBe(false);
    goTo(world, host, 'warmup/cook');
    anna.send({ t: 'hold', down: true });
    goTo(world, host, 'warmup/letgo');
    expect(lit()).toBe(true);
    goTo(world, host, 'warmup/dark');
    expect(lit()).toBe(false);
  });

  it('is shown to the room, but costs no write to storage', () => {
    const world = new World();
    const host = world.host();
    const anna = world.join('Anna');
    world.pass(300);
    const { saves } = world;
    const views = host.views;
    for (let i = 0; i < 6; i++) {
      anna.send({ t: 'hold', down: i % 2 === 0 });
      world.pass(300);
    }
    expect(host.views).toBe(views + 6);
    expect(world.saves).toBe(saves);
  });
});

describe('a tap', () => {
  it('makes the server work out one phone again, not all of them', () => {
    const world = new World();
    const host = world.host();
    const phones = ['Anna', 'Bram', 'Cato', 'Daan'].map((name) => world.join(name));
    goTo(world, host, 'who:winter/open');
    const worked = vi.spyOn(world.runner.room, 'view');
    for (const p of phones) p.send({ t: 'answer', at: 'who:winter/open', pick: 3 });
    const ids = world.state.players.map((p) => p.id);
    expect(worked.mock.calls.flat().filter((who) => who !== HOST)).toEqual(ids);
  });
});

describe('a room that is over', () => {
  it('tells every screen and closes the connections', () => {
    const world = new World();
    const screens = [world.host(), world.join('Anna')];
    expect(world.runner.room.expired(world.now + 23 * 3600_000)).toBe(false);
    expect(world.runner.room.expired(world.now + 24 * 3600_000)).toBe(true);
    world.runner.shutDown();
    expect(screens.map((x) => [x.gone, x.closed])).toEqual([[true, true], [true, true]]);
  });
});

describe('the facilitator', () => {
  it('can give extra time while the clock runs, and sees it at once', () => {
    const world = new World();
    const host = world.host();
    world.join('Anna');
    goTo(world, host, 'auction:winter/open');
    const { endsAt } = host.view!;
    host.send({ t: 'longer' });
    world.pass(200);
    expect(host.view!.endsAt).toBe(endsAt! + 20_000);
  });

  it('cannot skip two steps with a double click', () => {
    const world = new World();
    const host = world.host();
    goTo(world, host, 'warmup/story');
    host.send({ t: 'next', at: 'warmup/story' });
    host.send({ t: 'next', at: 'warmup/story' });
    world.pass(300);
    expect(host.view!.at).toBe('warmup/cook');
  });

  it('can cut a step short, but not the delivery', () => {
    const world = new World();
    const host = world.host();
    goTo(world, host, 'auction:winter/open');
    host.send({ t: 'next', at: 'auction:winter/open' });
    world.pass(300);
    expect(host.view!.at).toBe('question:cheapest/open');
    goTo(world, host, 'hold:winter1/run');
    host.send({ t: 'next', at: 'hold:winter1/run' });
    host.send({ t: 'pause' });
    world.pass(300);
    expect(host.view!.at).toBe('hold:winter1/run');
    expect(host.view!.endsAt).not.toBeNull();
  });

  it('can skip a chapter, but not the first day', () => {
    const world = new World();
    const host = world.host();
    world.join('Anna');
    goTo(world, host, 'award:winter/show');
    host.send({ t: 'skip', at: 'award:winter/show' });
    world.pass(300);
    expect(host.view!.at).toBe('award:winter/show');
    goTo(world, host, 'result:winter1/show');
    host.send({ t: 'skip', at: 'result:winter1/show' });
    world.pass(300);
    expect(host.view!.chapter).toBe('winter2');
    host.send({ t: 'skip', at: host.view!.at });
    world.pass(300);
    expect(host.view!.chapter).toBe('summer');
    goTo(world, host, 'call:summer/shown');
    host.send({ t: 'skip', at: 'call:summer/shown' });
    world.pass(300);
    expect(host.view!.at).toBe('again:place/open');
    goTo(world, host, 'final/names');
    expect(host.view!.review!.days.map((d) => d.day)).toEqual(['winter1']);
  });

  it('does not look back when no day was finished', () => {
    const world = new World();
    const host = world.host();
    world.join('Anna');
    host.send({ t: 'setup', parts: { check: false, winter2: false, summer: false } });
    goTo(world, host, 'call:winter1/shown');
    host.send({ t: 'skip', at: 'call:winter1/shown' });
    world.pass(300);
    expect(host.view!.at).toBe('explain/ready');
    goTo(world, host, 'explain/shown');
    host.send({ t: 'next', at: 'explain/shown' });
    world.pass(300);
    expect(host.view!.at).toBe('final/names');
  });

  it.each([
    ['nobody answers at the end', null, 'final/names'],
    ['somebody answers for the first time', 'Bram', 'final/names'],
    ['somebody answers again', 'Anna', 'final/room'],
  ])('looks back after skipping all days only when there is something to see: %s', (_, who, at) => {
    const world = new World();
    const host = world.host();
    const phones = { Anna: world.join('Anna'), Bram: world.join('Bram') };
    phones.Anna.send({ t: 'answer', at: 'lobby/open', pick: 1, q: 'place' });
    goTo(world, host, 'call:winter1/shown');
    for (const chapter of ['winter2', 'summer', 'end']) {
      host.send({ t: 'skip', at: host.view!.at });
      world.pass(300);
      expect(host.view!.chapter).toBe(chapter);
    }
    if (who) phones[who as 'Anna' | 'Bram'].send({ t: 'answer', at: 'again:place/open', pick: 1 });
    goTo(world, host, 'again:place/shown');
    for (let i = 0; i < 2; i++) {
      host.send({ t: 'skip', at: host.view!.at });
      world.pass(300);
    }
    expect(host.view!.at).toBe(at);
  });

  it('can skip in the last part one kind of step at a time, when time runs out', () => {
    const world = new World();
    const host = world.host();
    const anna = world.join('Anna');
    goTo(world, host, 'again:place/open');
    anna.send({ t: 'answer', at: 'again:place/open', pick: 1 });
    goTo(world, host, 'again:contract/open');
    // Answered, but never discussed, so it does not count; nor does the question after it.
    anna.send({ t: 'answer', at: 'again:contract/open', pick: 0 });
    const skip = () => {
      host.send({ t: 'skip', at: host.view!.at });
      world.pass(300);
      return host.view!.at;
    };
    expect(skip()).toBe('explain/ready');
    expect(skip()).toBe('final/room');
    expect(anna.view!.tally!.know).toEqual({ got: 50, of: 50 });
    expect(host.view!.review!.checks.map((c) => c.after)).toEqual([null, null, null]);
    expect(skip()).toBe('debrief/clocks');
    expect(skip()).toBe('reality/show');
    expect(skip()).toBe('reality/show');
  });
});
