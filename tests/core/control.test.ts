import { describe, expect, it } from 'vitest';
import { CAREFUL } from '../../src/core/bots';
import { LENT_MS } from '../../src/core/protocol';
import { Random } from '../../src/core/random';
import type { Cover } from '../../src/core/state';
import type { ControlView, PlayerView } from '../../src/core/view';
import { coverFor } from '../../src/client/control/next';
import { ALL, autoplay, goTo, longer, World, type Screen } from './world';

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
    host.send({ t: 'cover', what: 'join', on: true });
    world.pass(300);
    expect([wall.view!.cover, host.view!.cover]).toEqual(['join', 'join']);
    // The players just go on.
    expect(host.view!.endsAt).not.toBeNull();
    host.send({ t: 'cover', what: 'join', on: false });
    host.send({ t: 'cover', what: 'break', on: true });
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
    world.join('Bram');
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
    const left = host.view!.pausedLeft!;
    world.pass(600_000);
    host.send({ t: 'look', beat: null });
    world.pass(300);
    expect(wall.view).toMatchObject({ at: 'question:early/open', past: false });
    // And the clock goes on where it was: nobody has to think of that.
    expect(host.view).toMatchObject({ pausedLeft: null, again: null });
    expect(host.view!.endsAt! - world.now).toBe(left - 300);
    // Not something that is still to come.
    host.send({ t: 'look', beat: 'debate:late' });
    world.pass(300);
    expect(host.view!.past).toBe(false);
  });

  it('tells the control screen what the room is looking at again, with the answers', () => {
    const world = new World();
    const host = world.host();
    const wall = world.wall();
    const anna = world.join('Anna');
    goTo(world, host, 'question:cheapest/open');
    anna.send({ t: 'answer', at: 'question:cheapest/open', pick: 1 });
    goTo(world, host, 'call:evening/shown');
    expect(host.view!.again).toBeNull();
    host.send({ t: 'look', beat: 'question:cheapest' });
    world.pass(300);
    const { again } = host.view!;
    expect(again).toMatchObject({ at: 'question:cheapest/shown', past: true, peek: { right: 2, counts: [0, 1, 0] } });
    const { peek, ...picture } = again!;
    expect({ ...wall.view!, minutes: 0, done: null, people: [] }).toEqual({ ...picture, minutes: 0, done: null, people: [] });
  });

  it('never shows a step again that the room has not seen to the end', () => {
    const world = new World();
    const host = world.host();
    world.join('Anna');
    goTo(world, host, 'award:winter/show');
    expect(host.view!.played).toEqual(['warmup', 'meet', 'level:ahead', 'who:winter', 'auction:winter', 'question:cheapest', 'award:winter']);
    host.send({ t: 'jump', at: 'award:winter/show', over: 'level' });
    world.pass(300);
    expect(host.view!.at).toBe('gate/show');
    // These steps are behind us, but there is nothing to see on them.
    for (const beat of ['call:evening', 'question:early', 'result:evening', 'done:ahead']) {
      host.send({ t: 'look', beat });
      world.pass(300);
      expect(host.view, beat).toMatchObject({ past: false, shows: 'gate/show' });
    }
    host.send({ t: 'look', beat: 'award:winter' });
    world.pass(300);
    expect(host.view!.shows).toBe('award:winter/show');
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

describe('a break or a look back', () => {
  const start = (at: string, auto = false) => {
    const world = new World();
    const host = world.host();
    const wall = world.wall();
    world.join('Anna');
    if (auto) host.send({ t: 'setup', auto: true });
    goTo(world, host, at);
    return { world, host, wall };
  };
  const press = (world: World, host: Screen<ControlView>, msg: object) => {
    host.send(msg as Record<string, unknown>);
    world.pass(200);
  };

  it('holds up an automatic game, however long it takes, and lets it go on afterwards', () => {
    for (const [away, back] of [[{ t: 'cover', what: 'break', on: true }, { t: 'cover', what: 'break', on: false }], [{ t: 'look', beat: 'result:evening' }, { t: 'look', beat: null }]]) {
      const { world, host, wall } = start('done:ahead/show', true);
      world.pass(5_000);
      press(world, host, away!);
      const left = host.view!.pausedLeft!;
      expect(left).toBeGreaterThan(10_000);
      world.pass(900_000);
      expect(host.view).toMatchObject({ at: 'done:ahead/show', pausedLeft: left });
      press(world, host, back!);
      expect(wall.view).toMatchObject({ at: 'done:ahead/show', cover: null, past: false });
      expect(host.view!.endsAt! - world.now).toBe(left - 200);
      world.pass(left);
      expect(host.view!.at).toBe('gate/show');
    }
  });

  it('also ends with the key that starts the clock again', () => {
    for (const away of [{ t: 'cover', what: 'break', on: true }, { t: 'look', beat: 'result:evening' }]) {
      const { world, host, wall } = start('done:ahead/show', true);
      press(world, host, away);
      press(world, host, { t: 'resume' });
      expect(wall.view).toMatchObject({ at: 'done:ahead/show', cover: null, past: false });
      expect(host.view!.endsAt).not.toBeNull();
    }
  });

  /** The button (or the key) for the code or the break, as the control screen understands it at this moment. */
  const button = (world: World, host: Screen<ControlView>, key: Cover) => press(world, host, coverFor(host.view!, key));

  it('goes on behind the join code, for people who come back from a break', () => {
    const { world, host, wall } = start('done:ahead/show', true);
    button(world, host, 'break');
    button(world, host, 'join');
    world.pass(600_000);
    expect(host.view).toMatchObject({ at: 'done:ahead/show', cover: 'join', rest: true, endsAt: null });
    // Taking the code away brings the break back, as often as you like.
    button(world, host, 'join');
    expect(wall.view!.cover).toBe('break');
    button(world, host, 'join');
    world.pass(600_000);
    button(world, host, 'break');
    expect(host.view).toMatchObject({ at: 'done:ahead/show', cover: null, rest: false });
    expect(host.view!.endsAt).not.toBeNull();
    // Without a break the code is only something extra on the screen.
    button(world, host, 'join');
    expect(host.view!.endsAt).not.toBeNull();
    button(world, host, 'join');
    expect(host.view).toMatchObject({ cover: null, rest: false });
    expect(host.view!.endsAt).not.toBeNull();
  });

  it('starts the clock again whatever the room looked at in between', () => {
    const ways: object[][] = [
      [{ t: 'cover', what: 'break', on: true }, { t: 'cover', what: 'join', on: true }, { t: 'cover', what: 'break', on: true }, { t: 'cover', what: 'break', on: false }],
      [{ t: 'cover', what: 'break', on: true }, { t: 'cover', what: 'join', on: true }, { t: 'look', beat: 'result:evening' }, { t: 'look', beat: null }],
      [{ t: 'cover', what: 'break', on: true }, { t: 'look', beat: 'result:evening' }, { t: 'cover', what: 'break', on: true }, { t: 'cover', what: 'join', on: true }, { t: 'look', beat: null }, { t: 'cover', what: 'break', on: false }],
      [{ t: 'look', beat: 'result:evening' }, { t: 'cover', what: 'join', on: true }, { t: 'cover', what: 'join', on: false }, { t: 'look', beat: null }],
      [{ t: 'cover', what: 'break', on: true }, { t: 'cover', what: 'join', on: true }, { t: 'resume' }, { t: 'cover', what: 'break', on: false }],
    ];
    for (const auto of [false, true]) {
      for (const way of ways) {
        const { world, host, wall } = start('debate:late/talk', auto);
        const left = host.view!.endsAt! - world.now;
        for (const msg of way.slice(0, -1)) press(world, host, msg);
        press(world, host, way.at(-1)!);
        expect([wall.view!.cover, wall.view!.past, host.view!.rest, host.view!.pausedLeft]).toEqual([null, false, false, null]);
        expect(host.view!.endsAt! - world.now).toBeGreaterThan(left - 1500);
      }
    }
  });

  it('shows the game when the clock starts again, also when the join code lay on top of the break', () => {
    const { world, host, wall } = start('debate:late/talk');
    button(world, host, 'break');
    button(world, host, 'join');
    press(world, host, { t: 'resume' });
    expect(host.view!.endsAt).not.toBeNull();
    expect([wall.view!.cover, host.view!.rest]).toEqual([null, false]);
    // The same while the room looks back.
    press(world, host, { t: 'look', beat: 'result:evening' });
    button(world, host, 'join');
    press(world, host, { t: 'resume' });
    expect(wall.view!).toMatchObject({ at: 'debate:late/talk', cover: null, past: false });
    // Otherwise the code may stay: the clock never stopped for it.
    button(world, host, 'join');
    press(world, host, { t: 'pause' });
    press(world, host, { t: 'resume' });
    expect(wall.view!.cover).toBe('join');
  });

  it('only ends or begins when somebody asks for that, also with two control screens at once', () => {
    const { world, host, wall } = start('debate:late/talk');
    const show = () => [wall.view!.cover, host.view!.rest, host.view!.endsAt === null];
    // Both see the join code. One of them begins a break, the other one takes the code away a moment later.
    button(world, host, 'join');
    const old = host.view!;
    button(world, host, 'break');
    press(world, host, coverFor(old, 'join'));
    expect(show()).toEqual(['break', true, true]);
    // And the other way round: the break is over, but the other one still sees it.
    button(world, host, 'join');
    const during = host.view!;
    button(world, host, 'break');
    expect(show()).toEqual([null, false, false]);
    press(world, host, coverFor(during, 'join'));
    expect(show()).toEqual([null, false, false]);
    // Twice the same press is one press.
    button(world, host, 'join');
    for (const _ of [1, 2]) press(world, host, coverFor(during, 'break'));
    expect(show()).toEqual(['join', false, false]);
  });

  it('is not possible in the middle of a delivery, because nothing stops that; nor can the join code cover it', () => {
    const { world, host, wall } = start('hold:evening/run', true);
    for (const what of ['break', 'join'] as const) press(world, host, { t: 'cover', what, on: true });
    expect([wall.view!.cover, host.view!.rest]).toEqual([null, false]);
    world.pass(30_000);
    expect(wall.view).toMatchObject({ kind: 'result', cover: null });
  });

  it('does not start a clock that the game master had stopped', () => {
    const { world, host } = start('question:cheapest/open');
    press(world, host, { t: 'pause' });
    const left = host.view!.pausedLeft;
    press(world, host, { t: 'cover', what: 'break', on: true });
    press(world, host, { t: 'cover', what: 'break', on: false });
    expect(host.view).toMatchObject({ endsAt: null, pausedLeft: left });
  });

  it('can be when the game becomes automatic: the time to read begins when the room is back', () => {
    const { world, host } = start('done:ahead/show');
    press(world, host, { t: 'cover', what: 'break', on: true });
    press(world, host, { t: 'setup', auto: true });
    world.pass(600_000);
    expect(host.view).toMatchObject({ at: 'done:ahead/show', cover: 'break', endsAt: null });
    press(world, host, { t: 'cover', what: 'break', on: false });
    expect(host.view!.endsAt! - world.now).toBeGreaterThan(10_000);
    // By hand again in the middle of a break: then nothing goes on by itself.
    press(world, host, { t: 'cover', what: 'break', on: true });
    press(world, host, { t: 'setup', auto: false });
    press(world, host, { t: 'cover', what: 'break', on: false });
    expect(host.view).toMatchObject({ endsAt: null, pausedLeft: null });
  });

  it('gives extra time that only begins when the room is back', () => {
    const { world, host } = start('question:cheapest/open');
    world.pass(60_000);
    expect(host.view!.over).toBe(true);
    press(world, host, { t: 'cover', what: 'break', on: true });
    longer(host);
    world.pass(300_000);
    expect(host.view).toMatchObject({ over: false, pausedLeft: 20_000 });
    press(world, host, { t: 'cover', what: 'break', on: false });
    expect(host.view!.endsAt! - world.now).toBe(19_800);
  });
});

describe('what only the control screen knows', () => {
  it('how many of the others have said whether the line will hold', () => {
    const world = new World();
    const host = world.host();
    const phones = Array.from({ length: 12 }, (_, i) => world.join(`P${i}`));
    goTo(world, host, 'auction:winter/open');
    phones.forEach((p, i) => p.send(i < 6 ? { t: 'bid', at: 'auction:winter/open', action: 'less', margin: 0, final: true } : { t: 'out', at: 'auction:winter/open' }));
    goTo(world, host, 'hold:evening/ready');
    const free = phones.filter((p) => p.view!.tickets.length === 0);
    expect(host.view!.guessed).toEqual({ n: 0, of: free.length });
    free[0]!.send({ t: 'guess', at: 'hold:evening/ready', holds: true });
    world.pass(300);
    expect(host.view!.guessed).toEqual({ n: 1, of: free.length });
    goTo(world, host, 'hold:evening/run');
    expect(host.view!.guessed).toBeNull();
  });

  it('is not sent to the big screen or to a phone', () => {
    const world = new World(ALL);
    const host = world.host();
    const wall = world.wall();
    const anna = world.join('Anna');
    autoplay(anna, new Random(1), CAREFUL);
    goTo(world, host, 'result:evening/show');
    host.send({ t: 'look', beat: 'question:early' });
    world.pass(300);
    for (const screen of [wall, anna]) {
      const keys = Object.keys(screen.view!);
      for (const own of ['again', 'played', 'guessed', 'peek', 'screens', 'lentUntil']) expect(keys).not.toContain(own);
    }
    expect(Object.keys(wall.view!)).not.toContain('waiting');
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
