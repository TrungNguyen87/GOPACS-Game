import { describe, expect, it, vi } from 'vitest';
import { QUESTIONS } from '../../src/core/questions';
import { isHost, Room, SCREEN } from '../../src/core/room';
import { RoomRunner } from '../../src/core/runner';
import type { ControlView } from '../../src/core/view';
import { ALL, goTo, longer, World, type Screen } from './world';

const press = (world: World, host: Screen<ControlView>) => {
  host.send({ t: 'next', at: host.view!.at });
  world.pass(300);
  return host.view!.at;
};

describe('the clock', () => {
  it('ends the time for the players at zero; by hand the game master decides when to go on', () => {
    const world = new World();
    const host = world.host();
    const anna = world.join('Anna');
    goTo(world, host, 'who:winter/open');
    world.pass(24_000);
    expect(host.view!.over).toBe(false);
    world.pass(1_500);
    expect(host.view).toMatchObject({ at: 'who:winter/open', over: true, endsAt: null });
    expect(anna.view).toMatchObject({ at: 'who:winter/open', over: true });
    // Closed is closed, however long the game master waits.
    anna.send({ t: 'answer', at: 'who:winter/open', pick: 0 });
    world.pass(600_000);
    expect(anna.view!.tapped!.last).toBeNull();
    expect(press(world, host)).toBe('who:winter/shown');
  });

  it('goes on by itself in an automatic game', () => {
    const world = new World();
    const host = world.host();
    world.join('Anna');
    goTo(world, host, 'who:winter/open');
    host.send({ t: 'setup', auto: true });
    const { endsAt } = host.view!;
    world.pass(endsAt! - world.now + 200);
    expect(host.view).toMatchObject({ at: 'who:winter/shown', reading: true, over: false });
    world.pass(14_000);
    expect(host.view!.at).toBe('who:winter/shown');
    world.pass(1_500);
    expect(host.view!.at).toBe('auction:winter/request');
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
    expect(host.view!.over).toBe(false);
    longer(host);
    host.send({ t: 'resume' });
    world.pass(200);
    expect(host.view!.endsAt! - world.now).toBeGreaterThan(left + 19_000);
    world.pass(left + 18_000);
    expect(host.view!.over).toBe(false);
    world.pass(3_000);
    expect(host.view!.over).toBe(true);
  });

  it('can be opened again after zero', () => {
    const world = new World();
    const host = world.host();
    const anna = world.join('Anna');
    goTo(world, host, 'auction:winter/open');
    world.pass(80_000);
    expect(host.view!.over).toBe(true);
    longer(host);
    world.pass(200);
    expect(host.view).toMatchObject({ over: false, at: 'auction:winter/open' });
    expect(host.view!.endsAt! - world.now).toBeGreaterThan(19_000);
    anna.send({ t: 'bid', at: 'auction:winter/open', action: 'less', margin: 20, final: true });
    expect(anna.view!.bid!.now.final).toBe(true);
  });

  it('does not make people wait when everybody is done, but the room gets time to read', () => {
    const world = new World();
    const host = world.host();
    const phones = [world.join('Anna'), world.join('Bram')];
    goTo(world, host, 'who:winter/open');
    // Pressing a wrong button is not the end of it: everybody finds the one that helps.
    for (const p of phones) p.send({ t: 'answer', at: 'who:winter/open', pick: 3 });
    world.pass(4_000);
    for (const p of phones) p.send({ t: 'answer', at: 'who:winter/open', pick: 0 });
    world.pass(5_000);
    expect(host.view!.over).toBe(false);
    world.pass(1_200);
    expect(host.view!.over).toBe(true);
    // Later on it only takes a moment, to see your own choice.
    press(world, host);
    goTo(world, host, 'question:cheapest/open');
    world.pass(15_000);
    for (const p of phones) p.send({ t: 'answer', at: 'question:cheapest/open', pick: 1 });
    world.pass(1_500);
    expect(host.view!.over).toBe(false);
    world.pass(500);
    expect(host.view!.over).toBe(true);
  });

  it('never stops early while people trade, because every order changes the standing of the others', () => {
    const world = new World();
    const host = world.host();
    const phones = [world.join('Anna'), world.join('Bram')];
    goTo(world, host, 'order:eagles/open');
    const { endsAt } = host.view!;
    for (const p of phones) p.send({ t: 'bid', at: 'order:eagles/open', action: 'less', margin: 20, final: true });
    world.pass(30_000);
    expect(host.view).toMatchObject({ endsAt, over: false, done: { n: 2, of: 2 } });
    phones[0]!.send({ t: 'bid', at: 'order:eagles/open', action: 'more', margin: 20, final: true });
    expect(phones[0]!.view!.bid!.now.action).toBe('more');
  });

  it('lets a phone ring long enough to be heard, and then goes on by itself, also by hand', () => {
    const world = new World();
    const host = world.host();
    goTo(world, host, 'call:evening/ring');
    world.pass(4_000);
    expect(host.view!.at).toBe('call:evening/ring');
    world.pass(3_000);
    expect(host.view!.at).toBe('call:evening/shown');
  });

  it('does not race to catch up when the server slept: at most one step, and the next one gets its full time', () => {
    const world = new World();
    const host = world.host();
    world.join('Anna');
    host.send({ t: 'setup', auto: true });
    goTo(world, host, 'who:winter/open');
    world.now += 600_000;
    world.runner.onWake();
    world.pass(200);
    expect(host.view!.at).toBe('who:winter/shown');
    expect(host.view!.endsAt! - world.now).toBeGreaterThan(14_000);
  });
});

describe('by hand or automatic', () => {
  it('starts by hand: without the game master nothing moves', () => {
    const world = new World();
    const host = world.host();
    world.join('Anna');
    expect(press(world, host)).toBe('warmup/story');
    expect(host.view).toMatchObject({ auto: false, endsAt: null, itself: false, next: 'warmup/cook' });
    world.pass(3600_000);
    expect(host.view!.at).toBe('warmup/story');
  });

  it('never starts by itself: only the game master knows when everybody is in', () => {
    const world = new World();
    const host = world.host();
    host.send({ t: 'setup', auto: true });
    world.pass(3600_000);
    expect(host.view).toMatchObject({ at: 'lobby/open', endsAt: null, auto: true });
  });

  it('waits when nobody at all is there, for example because the laptop went to sleep', () => {
    const world = new World();
    const host = world.host();
    const anna = world.join('Anna');
    goTo(world, host, 'auction:winter/open');
    host.send({ t: 'setup', auto: true });
    // With only the players there it goes on: the game master may have walked off with a flat battery.
    host.close();
    world.pass(80_000);
    expect(anna.view!.at).toBe('question:cheapest/open');
    anna.close();
    world.pass(6 * 3600_000);
    const back = world.host();
    world.pass(200);
    expect(back.view).toMatchObject({ at: 'question:cheapest/open', endsAt: null, pausedLeft: 10_000, auto: true });
    world.pass(60_000);
    expect(back.view!.at).toBe('question:cheapest/open');
    back.send({ t: 'resume' });
    world.pass(10_200);
    expect(back.view!.at).toBe('question:cheapest/shown');
  });

  it('can be switched at any moment, and nothing jumps when it is', () => {
    const world = new World();
    const host = world.host();
    world.join('Anna');
    goTo(world, host, 'meet/show');
    host.send({ t: 'setup', auto: true });
    world.pass(200);
    expect(host.view).toMatchObject({ at: 'meet/show', reading: true });
    expect(host.view!.endsAt! - world.now).toBeGreaterThan(30_000);
    host.send({ t: 'setup', auto: false });
    world.pass(200);
    expect(host.view).toMatchObject({ at: 'meet/show', endsAt: null, reading: false });
    // The time was up long ago, and people were still talking: a new, visible countdown.
    goTo(world, host, 'question:cheapest/open');
    world.pass(300_000);
    expect(host.view!.over).toBe(true);
    host.send({ t: 'setup', auto: true });
    world.pass(200);
    expect(host.view).toMatchObject({ at: 'question:cheapest/open', over: true, reading: true });
    expect(host.view!.endsAt! - world.now).toBeGreaterThan(9_500);
    world.pass(10_000);
    expect(host.view!.at).toBe('question:cheapest/shown');
  });

  it('leaves a running clock for the players as it is', () => {
    const world = new World();
    const host = world.host();
    world.join('Anna');
    goTo(world, host, 'auction:winter/open');
    const { endsAt } = host.view!;
    for (const auto of [true, false, true]) host.send({ t: 'setup', auto });
    world.pass(200);
    expect(host.view!.endsAt).toBe(endsAt);
  });

  it('waits in a pause, also with time to read', () => {
    const world = new World();
    const host = world.host();
    host.send({ t: 'setup', auto: true });
    goTo(world, host, 'meet/show');
    host.send({ t: 'pause' });
    world.pass(3600_000);
    expect(host.view).toMatchObject({ at: 'meet/show', endsAt: null, reading: true });
    expect(host.view!.pausedLeft).toBeGreaterThan(1000);
    host.send({ t: 'resume' });
    world.pass(40_000);
    expect(host.view!.at).not.toBe('meet/show');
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
    runner.onMessage('host', JSON.stringify({ t: 'setup', auto: true }));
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
    expect(anna.view!.over).toBe(true);
    expect(anna.view!.tapped).toMatchObject({ first: null, last: null });
  });
});

describe('the question of level 1 that comes back in level 2', () => {
  const answered = (picks: number[]) => {
    const world = new World();
    const host = world.host();
    const phones = picks.map((_, i) => world.join(`P${i}`));
    goTo(world, host, 'question:early/open');
    phones.forEach((p, i) => p.send({ t: 'answer', at: 'question:early/open', pick: i % 2 }));
    goTo(world, host, 'debate:late/open');
    phones.forEach((p, i) => p.send({ t: 'answer', at: 'debate:late/open', pick: picks[i] }));
    world.pass(300);
    expect(host.view!.ask).toMatchObject({ right: null, before: null, earlier: null });
    expect(phones[1]!.view!.ask!.earlier).toBeNull();
    world.pass(12_000);
    press(world, host);
    return { host, phones };
  };
  const { right, first } = QUESTIONS.late;
  const wrong = first.find((o) => o !== right)!;

  it('is talked about when the room does not agree, with the earlier answer in view', () => {
    const { host, phones } = answered([right, right, wrong, wrong]);
    expect(host.view).toMatchObject({ at: 'debate:late/talk', ask: { earlier: 0.5, before: null, counts: null } });
    expect(phones.map((p) => p.view!.ask!.earlier)).toEqual([0, 1, 0, 1]);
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
    goTo(world, host, 'debate:late/shown');
    expect(host.view).toMatchObject({ ask: { before: 0.5, counts: [2, 0] } });
    goTo(world, host, 'done:intra/show');
    expect(host.view!.level!.insight).toEqual({ first: 0.5, last: 1 });
  });

  it('goes straight to the answer when nearly everybody has it right', () => {
    const { host } = answered([right, right, right, right, right, right, right, wrong]);
    expect(host.view!.at).toBe('debate:late/shown');
    // One vote was enough, so there is no "first" to compare it with.
    expect(host.view!.ask).toMatchObject({ right, before: null, counts: [7, 1], earlier: 0.5 });
  });

  it('is talked about when nobody has voted, because then nobody has thought about it yet', () => {
    const world = new World();
    const host = world.host();
    const phones = [world.join('Anna'), world.join('Bram')];
    goTo(world, host, 'debate:late/open');
    expect(host.view!.next).toBe('debate:late/talk');
    goTo(world, host, 'debate:late/again');
    for (const p of phones) p.send({ t: 'answer', at: 'debate:late/again', pick: right });
    goTo(world, host, 'done:intra/show');
    // Nobody voted the first time, so there is one number and not a jump from nothing.
    expect(host.view!.level!.insight).toEqual({ first: null, last: 1 });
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
    expect(worked.mock.calls.flat().filter((who) => !isHost(who) && who !== SCREEN)).toEqual(ids);
  });
});

describe('a room that is over', () => {
  it('tells every screen and closes the connections', () => {
    const world = new World();
    const screens = [world.host(), world.join('Anna')];
    const { room } = world.runner;
    const after = (hours: number) => room.expired(world.now + hours * 3600_000);
    // Opened the evening before, and still being played: a game never stops in the middle.
    expect([after(23), after(25), after(35.9), after(36)]).toEqual([false, false, false, true]);
    world.runner.shutDown();
    expect(screens.map((x) => [x.gone, x.closed])).toEqual([[true, true], [true, true]]);
  });
});

describe('a room that everybody has left', () => {
  it('is over a day after it was opened, but not within an hour after the last step', () => {
    const world = new World();
    const host = world.host();
    const anna = world.join('Anna');
    const opened = world.now;
    const at = (hours: number) => opened + hours * 3600_000;
    world.pass(at(23.5) - world.now);
    host.send({ t: 'next', at: 'lobby/open' });
    for (const screen of [host, anna]) screen.close();
    const { room } = world.runner;
    expect([room.expired(at(24)), room.expired(at(24.4)), room.expired(at(24.6))]).toEqual([false, false, true]);
    // The server looks when the day is over, and after that every hour.
    expect(room.nextWakeAt(at(2))).toBe(at(24));
    expect(room.nextWakeAt(at(24))).toBe(at(25));
    expect(room.nextWakeAt(at(25.5))).toBe(at(26));
  });
});

describe('the game master', () => {
  it('can give extra time while the clock runs, and sees it at once', () => {
    const world = new World();
    const host = world.host();
    world.join('Anna');
    goTo(world, host, 'auction:winter/open');
    const { endsAt } = host.view!;
    longer(host);
    world.pass(200);
    expect(host.view!.endsAt).toBe(endsAt! + 20_000);
    // Two control screens that hear the same key ask at the same moment, and that is one request.
    const { at } = host.view!;
    const twice = { t: 'longer', at, left: host.view!.endsAt! - world.now };
    host.send(twice);
    host.send(twice);
    world.pass(200);
    expect(host.view!.endsAt).toBe(endsAt! + 40_000);
    // A press that arrives after the game went on says nothing about the next clock.
    goTo(world, host, 'question:cheapest/open');
    const next = host.view!.endsAt;
    host.send({ t: 'longer', at, left: 0 });
    world.pass(200);
    expect(host.view!.endsAt).toBe(next);
  });

  it('keeps the extra time, also when everybody has answered already', () => {
    const world = new World();
    const host = world.host();
    const phones = [world.join('Anna'), world.join('Bram')];
    goTo(world, host, 'question:cheapest/open');
    for (const p of phones) p.send({ t: 'answer', at: 'question:cheapest/open', pick: 1 });
    world.pass(13_000);
    expect(host.view!.over).toBe(true);
    longer(host);
    world.pass(100);
    // They talk about it, and one of them thinks again.
    phones[0]!.send({ t: 'answer', at: 'question:cheapest/open', pick: 2 });
    world.pass(15_000);
    expect(host.view!.over).toBe(false);
    expect(phones[0]!.view!.ask!.pick).toBe(2);
    world.pass(6_000);
    expect(host.view!.over).toBe(true);
  });

  it('lets the last phone close a step early, also when there was extra time', () => {
    const world = new World();
    const host = world.host();
    const phones = [world.join('Anna'), world.join('Bram')];
    goTo(world, host, 'question:cheapest/open');
    phones[0]!.send({ t: 'answer', at: 'question:cheapest/open', pick: 1 });
    world.pass(12_000);
    longer(host);
    phones[1]!.send({ t: 'answer', at: 'question:cheapest/open', pick: 1 });
    world.pass(2_500);
    expect(host.view!.over).toBe(true);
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
    expect(press(world, host)).toBe('question:cheapest/open');
    goTo(world, host, 'hold:evening/run');
    for (const msg of [{ t: 'next', at: 'hold:evening/run' }, { t: 'jump', at: 'hold:evening/run', over: 'level' }, { t: 'pause' }, { t: 'look', beat: 'meet' }]) host.send(msg);
    world.pass(300);
    expect(host.view).toMatchObject({ at: 'hold:evening/run', past: false });
    expect(host.view!.endsAt).not.toBeNull();
  });

  const jump = (world: World, host: Screen<ControlView>, over: 'round' | 'level') => {
    // The button says where it leads before it is pressed.
    const to = host.view!.jumps[over]?.at ?? null;
    const { at } = host.view!;
    host.send({ t: 'jump', at, over });
    world.pass(300);
    expect(host.view!.at).toBe(to ?? at);
    return host.view!.at;
  };

  it('can cut a round or a level short, and always lands on the result of the level', () => {
    const world = new World(ALL);
    const host = world.host();
    world.join('Anna');
    goTo(world, host, 'award:winter/show');
    // Everything in level 1 builds on the contracts, so the auction is not a round that can be left out.
    expect(host.view!.jumps.round).toBeNull();
    goTo(world, host, 'result:evening/show');
    expect(jump(world, host, 'round')).toBe('call:tennet/tennet');
    expect(jump(world, host, 'round')).toBe('story:summer/show');
    goTo(world, host, 'call:sunday/shown');
    expect(jump(world, host, 'round')).toBe('done:ahead/show');
    expect(host.view!.level!.rounds.map((r) => r.day)).toEqual(['evening']);
    expect(host.view!.jumps).toEqual({ round: null, level: null });
    goTo(world, host, 'debate:late/shown');
    expect(host.view!.jumps.level!.minutes).toBeGreaterThan(7);
    // Nothing was played in this level, so there is no result to show.
    expect(jump(world, host, 'level')).toBe('again:place/open');
    goTo(world, host, 'final/names');
    expect(host.view!.review!.days.map((d) => d.day)).toEqual(['evening']);
  });

  it('can start with level 2 when everybody knows level 1, in the way the guide describes', () => {
    const world = new World();
    const host = world.host();
    const anna = world.join('Anna');
    goTo(world, host, 'warmup/story');
    expect(jump(world, host, 'round')).toBe('meet/show');
    expect(press(world, host)).toBe('level:ahead/show');
    expect(jump(world, host, 'level')).toBe('gate/show');
    goTo(world, host, 'result:eagles/show');
    // Nobody has a contract, so the chart shows only the trade.
    expect(host.view!.chart!.byContract.every((x) => x === 0)).toBe(true);
    expect(anna.view!.contract).toBeNull();
    goTo(world, host, 'done:intra/show');
    expect(host.view!.level!.stars.understood).toBeNull();
  });

  it('does not look back when no round was finished', () => {
    const world = new World({ check: false });
    const host = world.host();
    world.join('Anna');
    goTo(world, host, 'call:evening/shown');
    jump(world, host, 'level');
    expect(jump(world, host, 'level')).toBe('explain/ready');
    goTo(world, host, 'explain/shown');
    expect(press(world, host)).toBe('final/names');
  });

  it.each([
    ['nobody answers at the end', null, 'final/names'],
    ['somebody answers for the first time', 'Bram', 'final/names'],
    ['somebody answers again', 'Anna', 'final/room'],
  ])('looks back after cutting both levels short only when there is something to see: %s', (_, who, at) => {
    const world = new World();
    const host = world.host();
    const phones = { Anna: world.join('Anna'), Bram: world.join('Bram') };
    phones.Anna.send({ t: 'answer', at: 'lobby/open', pick: 1, q: 'place' });
    goTo(world, host, 'call:evening/shown');
    expect(jump(world, host, 'level')).toBe('gate/show');
    expect(jump(world, host, 'level')).toBe('again:place/open');
    if (who) phones[who as 'Anna' | 'Bram'].send({ t: 'answer', at: 'again:place/open', pick: 1 });
    goTo(world, host, 'again:place/shown');
    jump(world, host, 'round');
    expect(jump(world, host, 'round')).toBe(at);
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
    expect(jump(world, host, 'round')).toBe('explain/ready');
    expect(anna.view!.tally).toBeNull();
    expect(jump(world, host, 'round')).toBe('final/room');
    expect(anna.view!.tally!.know).toEqual({ got: 50, of: 50 });
    expect(host.view!.review!.checks.map((c) => c.after)).toEqual([null, null, null]);
    expect(jump(world, host, 'round')).toBe('debrief/clocks');
    expect(jump(world, host, 'round')).toBe('reality/show');
    expect(jump(world, host, 'round')).toBe('reality/show');
  });
});
