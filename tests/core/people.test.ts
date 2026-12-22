import { describe, expect, it } from 'vitest';
import { CAREFUL } from '../../src/core/bots';
import { Random } from '../../src/core/random';
import { MAX_PLAYERS } from '../../src/core/room';
import { MARGIN } from '../../src/core/state';
import type { HostView, PlayerView } from '../../src/core/view';
import { autoplay, goTo, playThrough, World, type Screen } from './world';

const names = (host: Screen<HostView>) => host.view!.people.map((p) => p.name);

describe('joining', () => {
  it('needs a name, and tidies it', () => {
    const world = new World();
    const host = world.host();
    const phone = world.open<PlayerView>();
    phone.send({ t: 'join', token: 'a' });
    expect(phone.refused).toBe('name');
    phone.send({ t: 'join', token: 'a', name: '   \u200b ' });
    expect(phone.view).toBeNull();
    phone.send({ t: 'join', token: 'a', name: '  Anna \n' });
    expect(phone.view!.name).toBe('Anna');
    world.pass(500);
    expect(names(host)).toEqual(['Anna']);
  });

  it('keeps names apart', () => {
    const world = new World();
    const host = world.host();
    world.join('Sam', '1');
    world.join('sam', '2');
    world.join('SAM', '3');
    world.pass(500);
    expect(names(host)).toEqual(['Sam', 'sam 2', 'SAM 3']);
  });

  it('refuses a wrong key for the big screen', () => {
    const world = new World();
    const fake = world.open<HostView>();
    fake.send({ t: 'host', token: 'guess' });
    expect(fake.refused).toBe('token');
    fake.send({ t: 'next', at: 'lobby/open' });
    expect(world.state.beat).toBe(0);
  });

  it('is once per connection, so that one phone cannot fill the room', () => {
    const world = new World();
    const host = world.host();
    const phone = world.join('Anna', 'a');
    phone.send({ t: 'join', token: 'b', name: 'Bert' });
    phone.send({ t: 'host', token: 'host-secret' });
    host.send({ t: 'join', token: 'c', name: 'Carla' });
    world.pass(500);
    expect(names(host)).toEqual(['Anna']);
    expect(phone.view!.name).toBe('Anna');
  });

  it('stops at the maximum', () => {
    const world = new World();
    for (let i = 0; i < MAX_PLAYERS; i++) expect(world.join(`P${i}`).refused).toBeNull();
    expect(world.join('one too many').refused).toBe('full');
    expect(world.runner.room.publicInfo().full).toBe(true);
  });

  it('brings a phone back to its own company after a lost connection', () => {
    const world = new World();
    const host = world.host();
    const phone = world.join('Anna', 'a');
    world.join('Bram', 'b');
    const { pair } = phone.view!;
    phone.close();
    world.pass(500);
    expect(host.view!.people.map((p) => p.online)).toEqual([false, true]);
    const again = world.open<PlayerView>();
    again.send({ t: 'join', token: 'a' });
    expect(again.view).toMatchObject({ name: 'Anna', pair });
    world.pass(500);
    expect(host.view!.people.map((p) => p.online)).toEqual([true, true]);
  });

  it('counts somebody with two tabs once, and offline only when both are closed', () => {
    const world = new World();
    const host = world.host();
    const one = world.join('Anna', 'a');
    const two = world.join('Anna', 'a');
    world.pass(500);
    expect(names(host)).toEqual(['Anna']);
    one.close();
    world.pass(500);
    expect(host.view!.people[0]!.online).toBe(true);
    two.close();
    world.pass(500);
    expect(host.view!.people[0]!.online).toBe(false);
  });
});

describe('latecomers', () => {
  it('take over a computer company with everything it had', () => {
    const world = new World();
    const host = world.host();
    world.join('Anna');
    goTo(world, host, 'call:winter1/shown');
    const before = world.state;
    const late = world.join('Late');
    const after = world.state;
    expect(after.seats).toHaveLength(before.seats.length);
    const { seat } = after.players[1]!;
    expect(before.seats[seat]).toBeNull();
    const bid = before.seasons.winter!.bids[seat]!;
    expect(late.view!.contract).toMatchObject({ price: bid.price });
    // So the phone says where that contract comes from.
    expect(late.view!.tookOver).toBe(true);
    // The bid was not theirs, so it earns no points either.
    goTo(world, host, 'result:winter1/show');
    expect(late.view!.tally!.market.of).toBe(100);
  });

  it('decide about the bid themselves while there is time for it', () => {
    const world = new World();
    const host = world.host();
    world.join('Anna');
    goTo(world, host, 'auction:winter/open');
    const computers = Object.keys(world.state.seasons.winter!.bids);
    const late = world.join('Late');
    const { seat } = world.state.players[1]!;
    expect(computers).toContain(`${seat}`);
    expect(world.state.seasons.winter!.bids[seat]).toBeUndefined();
    expect(late.view!.bid!.now).toMatchObject({ final: false, out: false });
    // Nearly over: too short to think, so this one keeps what the computer did.
    world.pass(host.view!.endsAt! - world.now - 4_000);
    world.join('Later');
    expect(world.state.seasons.winter!.bids[world.state.players[2]!.seat]).toMatchObject({ margin: MARGIN.computer, final: true });
    goTo(world, host, 'award:winter/show');
    expect(late.view!.contract).toMatchObject({ price: null, chosen: false });
  });

  it('order themselves too, and hear which side is short', () => {
    const world = new World();
    const host = world.host();
    const phones = Array.from({ length: 9 }, (_, i) => world.join(`P${i}`));
    goTo(world, host, 'order:winter1/open');
    // The last one is still thinking, otherwise the clock would stop.
    phones.slice(1).forEach((p) => p.send({ t: 'bid', at: 'order:winter1/open', action: 'less', margin: 0, final: true }));
    // One takes the last computer company, the other one gets a new company.
    for (const name of ['Late', 'Later']) {
      const late = world.join(name);
      const { seat } = world.state.players.at(-1)!;
      expect(world.state.days.winter1!.orders[seat]).toBeUndefined();
      expect(late.view!.bid).toMatchObject({ advice: 'more', now: { action: 'more', final: false } });
      late.send({ t: 'bid', at: 'order:winter1/open', action: 'more', margin: 0, final: true });
    }
    goTo(world, host, 'match:winter1/both');
    expect(world.state.days.winter1!.match!.buys).toHaveLength(2);
  });

  it('get a new company when no computer is left', () => {
    const world = new World();
    const host = world.host();
    const others = Array.from({ length: 12 }, (_, i) => world.join(`P${i}`));
    goTo(world, host, 'question:early/open');
    const late = world.join('Late');
    expect(world.state.seats).toHaveLength(13);
    // No bid in the auction, so no contract; ordering later works as for everybody.
    expect(late.view!.contract).toBeNull();
    expect(late.view!.tookOver).toBe(false);
    goTo(world, host, 'order:winter1/open');
    expect(late.view!.bid).not.toBeNull();
    // Help belongs to the first time, whenever that is.
    expect(late.view!.bid!.advice).not.toBeNull();
    others[0]!.send({ t: 'bid', at: 'order:winter1/open', action: 'less', margin: 0, final: true });
    late.send({ t: 'bid', at: 'order:winter1/open', action: 'more', margin: 0, final: true });
    goTo(world, host, 'match:winter1/both');
    expect(late.view!.order).toMatchObject({ action: 'more', chosen: true });
  });

  it('are helped with their first order, also on a later day', () => {
    const world = new World();
    const host = world.host();
    const anna = world.join('Anna');
    goTo(world, host, 'order:winter1/open');
    expect(anna.view!.bid!.advice).not.toBeNull();
    goTo(world, host, 'call:winter2/tennet');
    const late = world.join('Late');
    goTo(world, host, 'order:winter2/open');
    expect(late.view!.bid!.advice).not.toBeNull();
    // Yesterday's prices mean nothing to somebody who was not there.
    expect(late.view!.bid!.yesterday).toBeNull();
    expect(anna.view!.bid!.advice).toBeNull();
    expect(anna.view!.bid!.yesterday).not.toBeNull();
  });

  it('can come in at any moment and still finish', () => {
    const world = new World();
    const host = world.host();
    const random = new Random(1);
    autoplay(world.join('First'), random, CAREFUL);
    let n = 0;
    playThrough(world, host, () => autoplay(world.join(`Late ${++n}`), random, CAREFUL));
    expect(n).toBeGreaterThan(50);
    for (const player of world.state.players) {
      const view = world.runner.room.view(player.id) as PlayerView;
      expect(view.kind).toBe('reality');
      expect(view.tally!.score).toBeGreaterThanOrEqual(0);
    }
  });
});

describe('coming back after a crash of the server', () => {
  /** Three people in the auction; Anna has signed when all connections are lost. */
  function crashed() {
    const world = new World();
    const names = ['Anna', 'Bram', 'Cor'];
    names.forEach((name) => world.join(name));
    goTo(world, world.host(), 'auction:winter/open');
    const sign = (phone: Screen<PlayerView>) => phone.send({ t: 'bid', at: 'auction:winter/open', action: 'less', margin: 30, final: true });
    sign([...world.screens].find((s) => s.view?.name === 'Anna')!);
    world.pass(1000);
    world.crash();
    world.pass(3000);
    return { world, host: world.host(), sign };
  }

  it('the first phone does not end the step for the others', () => {
    const { world, host, sign } = crashed();
    world.join('Anna');
    world.pass(5000);
    expect(host.view).toMatchObject({ at: 'auction:winter/open', done: { n: 1, of: 3 } });
    expect(host.view!.endsAt! - world.now).toBeGreaterThan(50_000);
    sign(world.join('Bram'));
    world.pass(5000);
    expect(host.view!.at).toBe('auction:winter/open');
    sign(world.join('Cor'));
    world.pass(2500);
    expect(host.view!.at).toBe('question:cheapest/open');
  });

  it('a phone that stays away only counts until the next step', () => {
    const { world, host, sign } = crashed();
    const back = [world.join('Anna'), world.join('Bram')];
    sign(back[1]!);
    world.pass(5000);
    expect(host.view!.at).toBe('auction:winter/open');
    goTo(world, host, 'question:cheapest/open');
    for (const phone of back) phone.send({ t: 'answer', at: 'question:cheapest/open', pick: 1 });
    world.pass(2500);
    expect(host.view!.at).toBe('question:cheapest/shown');
  });
});

describe('leaving', () => {
  it('nobody has to wait for a phone that is gone', () => {
    const world = new World();
    const host = world.host();
    const [a, b] = [world.join('Anna'), world.join('Bram')];
    goTo(world, host, 'question:early/open');
    a.send({ t: 'answer', at: 'question:early/open', pick: 1 });
    world.pass(5000);
    expect(host.view!.at).toBe('question:early/open');
    b.close();
    world.pass(2500);
    expect(host.view!.at).toBe('question:early/shown');
  });

  it('phones can come and go all the time without stopping the game', () => {
    const world = new World();
    const host = world.host();
    const random = new Random(2);
    const phones = Array.from({ length: 15 }, (_, i) => world.join(`P${i}`));
    phones.forEach((p) => autoplay(p, random, CAREFUL));
    playThrough(world, host, () => {
      phones.forEach((phone, i) => {
        if (random.next() < 0.15 && !phone.closed) phone.close();
        else if (phone.closed && random.next() < 0.5) {
          phones[i] = world.join(`P${i}`);
          autoplay(phones[i]!, random, CAREFUL);
        }
      });
    });
    expect(world.state.players).toHaveLength(15);
  });

  it('a removed player is told so, cannot return, and leaves a computer company behind', () => {
    const world = new World();
    const host = world.host();
    const random = new Random(3);
    const bad = world.join('%$#!', 'bad');
    autoplay(world.join('Anna'), random, CAREFUL);
    goTo(world, host, 'award:winter/show');
    host.send({ t: 'remove', id: host.view!.people[0]!.id });
    world.pass(500);
    expect(bad.refused).toBe('removed');
    expect(bad.closed).toBe(true);
    expect(names(host)).toEqual(['Anna']);
    expect(world.join('again', 'bad').refused).toBe('removed');
    expect(world.state.seats[0]).toBeNull();
    playThrough(world, host);
  });

  it('a player cannot remove anybody or drive the game', () => {
    const world = new World();
    const host = world.host();
    const phone = world.join('Anna');
    const other = world.join('Bram');
    for (const msg of [{ t: 'remove', id: 'p2' }, { t: 'next', at: 'lobby/open' }, { t: 'skip', at: 'lobby/open' }, { t: 'setup', lang: 'nl', parts: { summer: false } }]) phone.send(msg);
    world.pass(500);
    expect(host.view).toMatchObject({ at: 'lobby/open', lang: 'en', parts: { summer: true } });
    expect(other.closed).toBe(false);
    expect(names(host)).toHaveLength(2);
  });
});
