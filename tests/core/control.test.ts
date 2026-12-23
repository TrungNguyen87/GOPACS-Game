import { describe, expect, it } from 'vitest';
import { LENT_MS } from '../../src/core/protocol';
import type { PlayerView } from '../../src/core/view';
import { goTo, World } from './world';

describe('the big screen', () => {
  it('needs no key, shows the game, and cannot touch it', () => {
    const world = new World();
    const host = world.host();
    const wall = world.wall();
    world.pass(300);
    expect(wall.view).toMatchObject({ role: 'screen', at: 'lobby/open' });
    for (const msg of [{ t: 'next', at: 'lobby/open' }, { t: 'setup', lang: 'nl' }, { t: 'pause' }, { t: 'reclaim' }, { t: 'host', token: 'host-secret' }]) wall.send(msg);
    world.pass(300);
    expect(host.view).toMatchObject({ at: 'lobby/open', lang: 'en', controls: 1 });
    expect(wall.view!.role).toBe('screen');
  });

  it('follows every step, without the answers', () => {
    const world = new World();
    const host = world.host();
    const wall = world.wall();
    const anna = world.join('Anna');
    goTo(world, host, 'question:cheapest/open');
    anna.send({ t: 'answer', at: 'question:cheapest/open', pick: 2 });
    world.pass(300);
    expect(host.view!.peek).toEqual({ right: 2, counts: [0, 0, 1] });
    expect(wall.view!.at).toBe('question:cheapest/open');
    expect(JSON.stringify(wall.view)).not.toMatch(/"peek"|"waiting"|"right":2/);
  });

  it('tells the game master what the room really sees', () => {
    const world = new World();
    const host = world.host();
    world.pass(300);
    expect(host.view!.screens).toEqual({ n: 0, at: null, visible: false, full: false, sound: false });
    // Somebody in the room opens the same page on a laptop; that is not the big screen.
    world.wall({ visible: true, full: false, sound: false });
    world.pass(300);
    expect(host.view!.screens).toMatchObject({ n: 1, full: false });
    const wall = world.wall();
    world.pass(300);
    expect(host.view!.screens).toEqual({ n: 2, at: 'lobby/open', visible: true, full: true, sound: true });
    goTo(world, host, 'warmup/story');
    // The step has changed, but the big screen has not said yet that it has.
    world.now += 1;
    expect(host.view!.shows).toBe('warmup/story');
    world.pass(300);
    expect(host.view!.screens.at).toBe('warmup/story');
    wall.close();
    world.pass(300);
    expect(host.view!.screens).toMatchObject({ n: 1, full: false, sound: false });
  });

  it('is still known after the server slept', () => {
    const world = new World();
    const host = world.host();
    world.wall();
    world.pass(300);
    const { screens } = host.view!;
    world.restart();
    host.send({ t: 'signal', what: 'bell' });
    world.pass(300);
    expect(host.view!.screens).toEqual(screens);
  });

  it('can be opened twenty times, not more', () => {
    const world = new World();
    const walls = Array.from({ length: 21 }, () => world.wall());
    expect(walls.map((w) => w.refused).filter((x) => x)).toEqual(['full']);
  });
});

describe('what the control screen can do with the big screen', () => {
  it('put the code or a break over it, until the next step', () => {
    const world = new World();
    const host = world.host();
    const wall = world.wall();
    const anna = world.join('Anna');
    goTo(world, host, 'question:cheapest/open');
    host.send({ t: 'cover', what: 'join' });
    world.pass(300);
    expect([wall.view!.cover, host.view!.cover]).toEqual(['join', 'join']);
    // The players just go on.
    expect(host.view!.endsAt).not.toBeNull();
    host.send({ t: 'cover', what: null });
    host.send({ t: 'cover', what: 'break' });
    world.pass(600_000);
    expect(wall.view!.cover).toBe('break');
    expect(anna.view).toMatchObject({ endsAt: null, over: false });
    expect(anna.view!.pausedLeft).toBeGreaterThan(0);
    host.send({ t: 'next', at: 'question:cheapest/open' });
    world.pass(300);
    expect(wall.view).toMatchObject({ at: 'question:cheapest/shown', cover: null });
  });

  it('show an earlier step once more, while the game itself stays where it is', () => {
    const world = new World();
    const host = world.host();
    const wall = world.wall();
    const anna = world.join('Anna');
    goTo(world, host, 'award:winter/show');
    const then = wall.view!;
    goTo(world, host, 'question:early/open');
    world.pass(5_000);
    host.send({ t: 'look', beat: 'award:winter' });
    world.pass(300);
    expect(wall.view).toEqual({ ...then, past: true, step: then.step, minutes: wall.view!.minutes, done: wall.view!.done });
    expect(host.view).toMatchObject({ at: 'question:early/open', past: true, shows: 'award:winter/show', endsAt: null });
    expect(host.view!.screens.at).toBe('award:winter/show');
    // The clock waits, but whoever had not answered yet still can.
    anna.send({ t: 'answer', at: 'question:early/open', pick: 1 });
    expect(anna.view!.ask!.pick).toBe(1);
    host.send({ t: 'look', beat: null });
    world.pass(300);
    expect(wall.view).toMatchObject({ at: 'question:early/open', past: false });
    // Not something that is still to come.
    host.send({ t: 'look', beat: 'debate:late' });
    world.pass(300);
    expect(host.view!.past).toBe(false);
  });

  it('gives away nothing of the present when it shows the past', () => {
    const world = new World();
    const host = world.host();
    const wall = world.wall();
    const anna = world.join('Anna');
    goTo(world, host, 'auction:winter/open');
    anna.send({ t: 'bid', at: 'auction:winter/open', action: 'less', margin: 20, final: true });
    host.send({ t: 'look', beat: 'who:winter' });
    world.pass(300);
    expect(wall.view).toMatchObject({ at: 'who:winter/shown', bids: null });
  });

  it('make a sound on it', () => {
    const world = new World();
    const host = world.host();
    const wall = world.wall();
    world.pass(300);
    const before = wall.view!.signal.n;
    host.send({ t: 'signal', what: 'test' });
    world.pass(300);
    expect(wall.view!.signal).toEqual({ what: 'test', n: before + 1 });
    host.send({ t: 'setup', sound: false });
    world.pass(300);
    expect(wall.view!.sound).toBe(false);
  });
});

describe('a second control screen', () => {
  const KEY = 'a-key-that-was-lent';

  it('gets in with the key it was lent, once, and then has its own', () => {
    const world = new World();
    const host = world.host();
    expect(world.host('phone', KEY).refused).toBe('token');
    host.send({ t: 'lend', key: KEY });
    world.pass(300);
    expect(host.view!.lentUntil).toBe(world.now - 300 + LENT_MS);
    const phone = world.host('phone', KEY);
    world.pass(300);
    expect(phone.view).toMatchObject({ role: 'control', me: 'host:2', controls: 2, lentUntil: null });
    // Somebody else scanned the same code a moment later.
    expect(world.host('pupil', KEY).refused).toBe('token');
    phone.send({ t: 'next', at: 'lobby/open' });
    world.pass(300);
    expect(host.view!.at).toBe('warmup/story');
    // After a lost connection its own token is enough.
    phone.close();
    world.pass(300);
    expect(host.view!.controls).toBe(1);
    expect(world.host('phone').view).toMatchObject({ me: 'host:2' });
    expect(JSON.stringify([host.view, phone.view])).not.toMatch(/a-key|host-secret|"phone"/);
  });

  it('has to be quick', () => {
    const world = new World();
    const host = world.host();
    host.send({ t: 'lend', key: KEY });
    world.pass(LENT_MS + 1000);
    expect(world.host('phone', KEY).refused).toBe('token');
  });

  it('can be sent away, and cannot come back', () => {
    const world = new World();
    const host = world.host();
    host.send({ t: 'lend', key: KEY });
    const phone = world.host('phone', KEY);
    host.send({ t: 'lend', key: 'another-key-that-was-lent' });
    host.send({ t: 'reclaim' });
    world.pass(300);
    expect([phone.refused, phone.closed]).toEqual(['token', true]);
    expect(host.view).toMatchObject({ controls: 1, me: 'host:1' });
    expect(world.host('phone').refused).toBe('token');
    expect(world.host('x', 'another-key-that-was-lent').refused).toBe('token');
  });

  it('can take over completely, for example from the computer in the classroom', () => {
    const world = new World();
    const host = world.host();
    host.send({ t: 'lend', key: KEY });
    const phone = world.host('phone', KEY);
    phone.send({ t: 'reclaim' });
    world.pass(300);
    expect(host.refused).toBe('token');
    expect(phone.view).toMatchObject({ me: 'host:2', controls: 1 });
    // Also after the server was restarted.
    world.restart();
    expect(world.host().refused).toBe('token');
    phone.send({ t: 'next', at: 'lobby/open' });
    world.pass(300);
    expect(phone.view!.at).toBe('warmup/story');
  });

  it('is not for players', () => {
    const world = new World();
    world.host();
    const anna = world.join('Anna');
    anna.send({ t: 'lend', key: KEY });
    expect(world.host('phone', KEY).refused).toBe('token');
    expect((anna.view as PlayerView).role).toBe('player');
  });
});
