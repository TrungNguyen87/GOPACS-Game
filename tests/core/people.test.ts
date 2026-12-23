import { describe, expect, it } from 'vitest';
import { CAREFUL } from '../../src/core/bots';
import { Random } from '../../src/core/random';
import { QUESTIONS } from '../../src/core/questions';
import { MAX_PLAYERS } from '../../src/core/room';
import { buildScript } from '../../src/core/script';
import { MARGIN } from '../../src/core/state';
import type { ControlView, PlayerView } from '../../src/core/view';
import { ALL, autoplay, goTo, longer, playThrough, World, type Screen } from './world';

const names = (host: Screen<ControlView>) => host.view!.people.map((p) => p.name);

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

  it('refuses a wrong key for the control screen', () => {
    const world = new World();
    const fake = world.open<ControlView>();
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
    goTo(world, host, 'call:evening/shown');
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
    goTo(world, host, 'result:evening/show');
    expect(late.view!.tally!.market.of).toBe(0);
    goTo(world, host, 'done:ahead/show');
    expect(late.view!.deeds!.of).toBe(1);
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
    // There was time, but not a whole auction. So it costs nothing that there was no bid.
    expect(late.view!.contract).toMatchObject({ price: null, chosen: false, points: null });
  });

  it('decide for themselves too when the person before them stayed out', () => {
    for (const at of ['auction:winter/open', 'order:eagles/open']) {
      const world = new World();
      const host = world.host();
      const anna = world.join('Anna');
      goTo(world, host, at);
      anna.send({ t: 'out', at });
      expect(anna.view!.bid!.now.out).toBe(true);
      host.send({ t: 'remove', id: host.view!.people[0]!.id });
      expect(world.join('Ben').view!.bid!.now).toMatchObject({ out: false, final: false, counts: false });
      world.pass(300);
      expect(host.view!.done).toEqual({ n: 0, of: 1 });
    }
  });

  it('take part in all of an auction that is still being explained', () => {
    const world = new World();
    const host = world.host();
    world.join('Anna');
    goTo(world, host, 'auction:winter/request');
    const [quiet, quick] = ['Quiet', 'Quick'].map((name) => world.join(name));
    goTo(world, host, 'auction:winter/open');
    quick!.send({ t: 'bid', at: 'auction:winter/open', action: 'less', margin: 0, final: true });
    goTo(world, host, 'award:winter/show');
    // No computer bids for them, and what they do themselves counts.
    expect(quiet!.view!).toMatchObject({ late: false, helped: false, contract: { price: null, points: null } });
    expect(quick!.view!).toMatchObject({ late: false, contract: { price: quick!.view!.contract!.own, points: expect.any(Number) } });
    // At the end of the level the auction for the summer has been added, for both of them.
    goTo(world, host, 'done:ahead/show');
    expect([quiet, quick].map((p) => p!.view!.tally!.market.of)).toEqual([100, 200]);
  });

  it('get nothing from a step that was over, unless they took over a company with a bid', () => {
    for (const [people, tookOver] of [[20, false], [3, true]] as const) {
      for (const [at, after, own] of [['auction:winter/open', 'award:winter/show', 'contract'], ['order:eagles/open', 'match:eagles/both', 'order']] as const) {
        const world = new World(ALL);
        const host = world.host();
        for (let i = 0; i < people; i++) autoplay(world.join(`P${i}`), new Random(i), CAREFUL);
        goTo(world, host, at);
        world.pass(host.view!.endsAt! - world.now + 500);
        const late = Array.from({ length: 4 }, (_, i) => world.join(`Late ${i}`));
        // Even a phone that is gone again: the computer had not begun anything for a new company.
        late[3]!.close();
        expect(world.state.players.at(-1)!.tookOver).toBe(tookOver);
        for (const p of late.slice(0, 3)) expect(p.view!).toMatchObject({ over: true, late: true, bid: { now: { counts: tookOver } } });
        goTo(world, host, after);
        for (const p of [...late.slice(0, 3), world.join('Late 3')]) {
          expect(p.view!).toMatchObject({ late: true, helped: false });
          expect(p.view![own]!.price !== null).toBe(tookOver);
          expect(p.view![own]!.points).toBeNull();
          if (!tookOver) expect([p.view![own]!.chosen, p.view!.tickets, p.view!.partner]).toEqual([false, [], null]);
        }
      }
    }
  });

  it('get what somebody who was removed had signed, and nothing else of that person', () => {
    for (const [at, after, own] of [['auction:winter/open', 'award:winter/show', 'contract'], ['order:eagles/open', 'match:eagles/both', 'order']] as const) {
      for (const did of ['nothing', 'moved the price', 'stayed out', 'signed']) {
        const world = new World();
        const host = world.host();
        const anna = world.join('Anna');
        goTo(world, host, at);
        if (did === 'stayed out') anna.send({ t: 'out', at });
        else if (did !== 'nothing') anna.send({ t: 'bid', at, action: 'less', margin: 10, final: did === 'signed' });
        world.pass(host.view!.endsAt! - world.now + 500);
        host.send({ t: 'remove', id: host.view!.people[0]!.id });
        const ben = world.join('Ben');
        const counts = did === 'signed';
        expect(ben.view!, did).toMatchObject({ late: true, tookOver: true, bid: { now: { counts, final: counts, out: false } } });
        goTo(world, host, after);
        expect(ben.view![own]!.price !== null, did).toBe(counts);
        expect(ben.view![own]!.points).toBeNull();
      }
    }
  });

  it('take part after all when they get more time', () => {
    for (const people of [20, 3]) {
      for (const [at, after, own] of [['auction:winter/open', 'award:winter/show', 'contract'], ['order:eagles/open', 'match:eagles/both', 'order']] as const) {
        const world = new World(ALL);
        const host = world.host();
        for (let i = 0; i < people; i++) autoplay(world.join(`P${i}`), new Random(i), CAREFUL);
        goTo(world, host, at);
        world.pass(host.view!.endsAt! - world.now + 500);
        const [signs, waits] = ['Signs', 'Waits'].map((name) => world.join(name));
        host.send({ t: 'longer', at, left: 0 });
        world.pass(300);
        // From here on nobody has decided for them.
        for (const p of [signs, waits]) expect(p!.view!).toMatchObject({ over: false, late: false, bid: { now: { counts: false, final: false } } });
        signs!.send({ t: 'bid', at, action: 'less', margin: 0, final: true });
        goTo(world, host, after);
        expect(signs!.view!).toMatchObject({ late: false, helped: false });
        expect(signs!.view![own]!.price).toBe(signs!.view![own]!.own);
        expect(signs!.view![own]!.points).not.toBeNull();
        expect(waits!.view!).toMatchObject({ late: false, helped: false });
        expect(waits!.view![own]).toMatchObject({ price: null, points: null });
      }
    }
  });

  it('take part in the last seconds when they do something', () => {
    const world = new World();
    const host = world.host();
    for (let i = 0; i < 12; i++) world.join(`P${i}`);
    goTo(world, host, 'question:cheapest/open');
    world.pass(host.view!.endsAt! - world.now - 3_000);
    const [quick, quiet] = ['Quick', 'Quiet'].map((name) => world.join(name));
    quick!.send({ t: 'answer', at: 'question:cheapest/open', pick: QUESTIONS.cheapest.right });
    goTo(world, host, 'question:cheapest/shown');
    expect([quick, quiet].map((p) => p!.view!.ask!.points)).toEqual([50, null]);
  });

  it('take part as soon as they do something in the last seconds, whatever it is', () => {
    for (const [at, after, own, action] of [['auction:winter/open', 'award:winter/show', 'contract', 'less'], ['order:eagles/open', 'match:eagles/both', 'order', 'more']] as const) {
      for (const signs of [true, false]) {
        const world = new World();
        const host = world.host();
        world.join('Anna');
        goTo(world, host, at);
        world.pass(host.view!.endsAt! - world.now - 3_000);
        const [does, waits] = ['Does', 'Waits'].map((name) => world.join(name));
        does!.send(signs ? { t: 'bid', at, action, margin: 0, final: true } : { t: 'out', at });
        goTo(world, host, after);
        expect([does, waits].map((p) => p!.view!.late), at).toEqual([false, true]);
        expect([does, waits].map((p) => p!.view![own]!.price !== null), at).toEqual([signs, true]);
        expect(does!.view![own]!.chosen, at).toBe(signs);
        expect(waits!.view![own]!.points, at).toBeNull();
      }
    }
  });

  it('lose nothing by a message that cannot be carried out', () => {
    // The game's own phone never sends these, but the server decides.
    for (const at of ['auction:winter/open', 'order:eagles/open'] as const) {
      const [after, own] = at === 'auction:winter/open' ? ['award:winter/show', 'contract'] as const : ['match:eagles/both', 'order'] as const;
      const results = [false, true].map((valid) => {
        const world = new World();
        const host = world.host();
        world.join('Anna');
        goTo(world, host, at);
        world.pass(host.view!.endsAt! - world.now - 3_000);
        const late = world.join('Late');
        const { action } = late.view!.bid!.now;
        for (const wrong of [{ t: 'bid', margin: 990 }, { t: 'bid', margin: 15 }, { t: 'accept' }, { t: 'answer', pick: 9 }, { t: 'guess', holds: true }]) late.send({ action, final: true, ...wrong, at });
        if (valid) late.send({ t: 'bid', at, action, margin: 10, final: true });
        goTo(world, host, after);
        return { late: late.view!.late, ...late.view![own]! };
      });
      expect(results.map((r) => r.late), at).toEqual([true, false]);
      expect(results[0]!.price, at).not.toBeNull();
      expect(results[0]!.price, at).not.toBe(results[1]!.price);
    }
  });

  it('deliver themselves when they come in just before, and it counts', () => {
    const world = new World();
    const host = world.host();
    world.join('Anna');
    goTo(world, host, 'hold:evening/ready');
    const all = Array.from({ length: 9 }, (_, i) => world.join(`Late ${i}`));
    const [holds, forgets] = all.filter((p) => p.view!.tickets.length > 0);
    const idle = all.find((p) => p.view!.tickets.length === 0)!;
    // Nobody with something to deliver is asked how the others will do, and the other way round.
    expect([holds!.view!.guess, idle.view!.guess]).toEqual([null, { holds: null, held: null }]);
    idle.send({ t: 'guess', at: 'hold:evening/ready', holds: false });
    goTo(world, host, 'hold:evening/run');
    world.pass(holds!.view!.hold!.hours.find((h) => h.mine)!.startsAt - world.now);
    holds!.send({ t: 'hold', down: true });
    goTo(world, host, 'result:evening/show');
    expect(holds!.view!).toMatchObject({ late: false, helped: false, delivered: 50 });
    // Whoever did nothing in the step in which they came in, does not lose by it.
    expect(forgets!.view!).toMatchObject({ late: false, helped: false, delivered: null });
    expect(forgets!.view!.earnings!.flatMap((e) => e.quarters)).toEqual([false, false, false, false]);
    expect(idle.view!.guess).toMatchObject({ holds: false });
    expect(idle.view!.tally!.know.of).toBe(10);
    // The card at the end of the level tells the same as the score.
    goTo(world, host, 'done:ahead/show');
    expect(holds!.view!.deeds!.quarters - forgets!.view!.deeds!.quarters).toBeGreaterThanOrEqual(4);
  });

  it('lose nothing by a question that had already been asked, unless they answer it', () => {
    const world = new World();
    const host = world.host();
    const at = 'question:early/open';
    const anna = world.join('Anna');
    goTo(world, host, at);
    anna.send({ t: 'answer', at, pick: 0 });
    const [quiet, quick] = ['Quiet', 'Quick'].map((name) => world.join(name));
    quick!.send({ t: 'answer', at, pick: QUESTIONS.early.right });
    goTo(world, host, 'question:early/shown');
    expect([anna, quiet, quick].map((p) => p!.view!.ask!.points)).toEqual([10, null, 50]);
    goTo(world, host, 'done:ahead/show');
    expect([anna, quiet, quick].map((p) => p!.view!.tally!.know.of)).toEqual([50, 0, 50]);
  });

  it('order themselves too, and see which side is short', () => {
    const world = new World();
    const host = world.host();
    const at = 'order:eagles/open';
    const phones = Array.from({ length: 9 }, (_, i) => world.join(`P${i}`));
    goTo(world, host, at);
    phones.forEach((p) => p.send({ t: 'bid', at, action: 'less', margin: 0, final: true }));
    // One takes the last computer company, the other one gets a new company.
    for (const name of ['Late', 'Later']) {
      const late = world.join(name);
      const { seat } = world.state.players.at(-1)!;
      expect(world.state.days.eagles!.orders[seat]).toBeUndefined();
      const { book, now } = late.view!.bid!;
      expect(now).toMatchObject({ action: null, final: false, counts: false });
      expect(book!.less.mw).toBeGreaterThan(book!.more.mw);
      late.send({ t: 'bid', at, action: 'more', margin: 0, final: true });
    }
    goTo(world, host, 'match:eagles/both');
    expect(world.state.days.eagles!.match!.buys).toHaveLength(2);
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
    goTo(world, host, 'order:eagles/open');
    others[0]!.send({ t: 'bid', at: 'order:eagles/open', action: 'less', margin: 0, final: true });
    late.send({ t: 'bid', at: 'order:eagles/open', action: 'more', margin: 0, final: true });
    goTo(world, host, 'match:eagles/both');
    expect(late.view!.order).toMatchObject({ action: 'more', chosen: true });
  });

  it('hear one story until the end of the level, whatever the moment they come in', () => {
    const faults: string[] = [];
    let games = 0;
    const play = (people: number, at: string, moment: string, wait: number | null, more: boolean) => {
      const world = new World(ALL);
      const host = world.host();
      for (let i = 0; i < people; i++) autoplay(world.join(`P${i}`), new Random(i), CAREFUL);
      goTo(world, host, at);
      if (wait !== null) world.pass(host.view!.endsAt! - world.now + wait);
      const idle = world.join('Idle');
      if (more) longer(host);
      const { section } = host.view!;
      games++;
      /** What the phone said when the time was up: does a price count for this company? */
      let said: boolean | null = null;
      for (let i = 0; i < 60 && host.view!.section === section; i++) {
        const { kind, stage } = host.view!;
        const view = idle.view!;
        const fault = (what: string) => faults.push(`${people} people, joined ${at} ${moment}, at ${view.at}: ${what}`);
        const outcome = kind === 'award' ? view.contract : kind === 'match' ? view.order : null;
        if (outcome) {
          if (said !== null && said !== (outcome.price !== null)) fault(`first said ${said ? 'a price' : 'no price'}, and then the opposite`);
          if (outcome.price !== null && !view.late) fault('a price that nobody asked');
          if (stage !== 'relief') said = null;
        }
        if (view.helped) fault('says that the phone had no connection');
        // A new company of somebody who does nothing stays out of everything.
        if (people === 10 && (outcome?.chosen || view.ringing || view.partner || view.tickets.length > 0)) fault('has something to do without having decided anything');
        world.pass(host.view!.endsAt === null ? 100 : host.view!.endsAt - world.now + 130);
        if (host.view!.over && idle.view!.bid) said = idle.view!.bid.now.counts;
        host.send({ t: 'next', at: view.at });
        world.pass(130);
      }
    };
    for (const { id, stages } of buildScript(ALL)) {
      if (!/^(auction|call|hold|order):/.test(id)) continue;
      for (const { id: stage, seconds } of stages) {
        const at = `${id}/${stage}`;
        // Ten people leave no company for the computer, so whoever comes in gets a new one.
        for (const people of [3, 10]) {
          play(people, at, 'at the start', null, false);
          if (seconds === undefined || id.startsWith('hold')) continue;
          for (const more of [false, true]) {
            play(people, at, `in the last seconds${more ? ', 20 s more' : ''}`, -3_000, more);
            play(people, at, `after the end${more ? ', 20 s more' : ''}`, 500, more);
          }
        }
      }
    }
    expect(faults).toEqual([]);
    expect(games).toBeGreaterThan(100);
  });

  it('can come in at any moment and still finish', () => {
    const world = new World(ALL);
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
    expect(host.view!.over).toBe(false);
    sign(world.join('Cor'));
    world.pass(2500);
    expect(host.view!.over).toBe(true);
  });

  it('a phone that stays away only counts until the next step', () => {
    const { world, host, sign } = crashed();
    const back = [world.join('Anna'), world.join('Bram')];
    sign(back[1]!);
    world.pass(5000);
    expect(host.view!.at).toBe('auction:winter/open');
    goTo(world, host, 'question:cheapest/open');
    for (const phone of back) phone.send({ t: 'answer', at: 'question:cheapest/open', pick: 1 });
    world.pass(11_000);
    expect(host.view!.over).toBe(true);
  });
});

describe('a phone that comes back in the middle of a delivery', () => {
  /** One hour of delivery, in which Anna has to hold the button. */
  const start = () => {
    const world = new World();
    const host = world.host();
    const wall = world.wall();
    const anna = world.join('Anna');
    world.join('Bram');
    goTo(world, host, 'auction:winter/open');
    anna.send({ t: 'bid', at: 'auction:winter/open', action: 'less', margin: 0, final: true });
    goTo(world, host, 'hold:evening/ready');
    expect(anna.view!.tickets.length).toBe(1);
    const run = () => {
      host.send({ t: 'next', at: 'hold:evening/ready' });
      world.pass(200);
      const { startsAt } = host.view!.hold!.at(-1)!;
      /** Milliseconds after the beginning of the hour. */
      return (ms: number) => world.pass(startsAt + ms - world.now);
    };
    const reading = () => wall.view!.hold!.at(-1)!.read.relief;
    return { world, host, anna, run, reading };
  };

  it('keeps for the room what the computer held until then', () => {
    for (const comesBack of [500, 2100, 3990]) {
      const { world, host, anna, run, reading } = start();
      anna.close();
      const until = run();
      until(comesBack);
      const before = reading();
      const again = world.join('Anna');
      again.send({ t: 'hold', down: true });
      world.pass(150);
      expect(reading()).toBe(before);
      until(4_000);
      again.send({ t: 'hold', down: false });
      world.pass(5_000);
      expect(host.view).toMatchObject({ kind: 'result', outcome: { ok: true } });
      expect(host.view!.outcome!.metered).toBe(host.view!.outcome!.promised);
      // Only the quarter-hours that Anna held count for Anna.
      expect(again.view).toMatchObject(comesBack > 3000 ? { helped: true, delivered: null } : { helped: false, delivered: 50 });
    }
  });

  it('counts what the player did before and after, and leaves out the part without a connection', () => {
    const { world, host, anna, run } = start();
    const until = run();
    until(-300);
    anna.send({ t: 'hold', down: true });
    until(1_000);
    anna.close();
    until(2_000);
    // Back, but the finger does nothing any more: one quarter-hour by Anna, one by the computer, two by nobody.
    const again = world.join('Anna');
    world.pass(8_000);
    expect(host.view!.kind).toBe('result');
    expect(again.view!.earnings![0]!.quarters).toEqual([true, true, false, false]);
    expect(again.view).toMatchObject({ helped: false, delivered: Math.round(50 / 3) });
    goTo(world, host, 'done:ahead/show');
    expect(again.view!.deeds).toMatchObject({ quarters: 3, held: 1 });
  });

  it('leaves nothing for whoever gets the company of somebody who was removed meanwhile', () => {
    const world = new World(ALL);
    const host = world.host();
    const anna = world.join('Anna');
    goTo(world, host, 'auction:winter/open');
    anna.send({ t: 'bid', at: 'auction:winter/open', action: 'less', margin: 0, final: true });
    goTo(world, host, 'hold:tennet/run');
    const [first] = anna.view!.hold!.hours.filter((h) => h.mine);
    world.pass(first!.startsAt - 300 - world.now);
    anna.send({ t: 'hold', down: true });
    // Still in the first of two hours, so there is time enough to take over.
    world.pass(3_800);
    anna.send({ t: 'hold', down: false });
    host.send({ t: 'remove', id: host.view!.people[0]!.id });
    const cor = world.join('Cor');
    expect(cor.view!.tickets).toHaveLength(2);
    world.pass(12_000);
    expect(host.view!.at).toBe('result:tennet/show');
    // The room keeps what was held until then. Cor held nothing, so there are no points and no praise.
    expect(cor.view!.earnings!.map((e) => e.quarters)).toEqual([[true, true, true, true], [false, false, false, false]]);
    expect(cor.view!).toMatchObject({ delivered: null, helped: false, late: false });
  });

  it('lets the computer finish for whoever comes in during the delivery', () => {
    const { world, host, run } = start();
    run()(1_500);
    // Everybody who comes in now gets a computer company, with its contract and all.
    const late = Array.from({ length: 6 }, (_, i) => world.join(`Late ${i}`));
    world.pass(200);
    for (const { view } of late) expect([view!.tickets, view!.hold!.hours.some((h) => h.mine)]).toEqual([[], false]);
    world.pass(8_000);
    const { seats, days } = world.state;
    const called = days.evening!.called.map((c) => seats[c.seat]);
    expect(late.filter((p) => called.includes(p.actor as string)).length).toBeGreaterThan(0);
    // Anna did not hold the button, all the others did: computers, and people who had only just come in.
    const { promised, metered } = host.view!.outcome!;
    expect(promised - metered).toBe(days.evening!.called.find((c) => seats[c.seat] === 'p1')!.mw);
    for (const { view } of late) expect(view).toMatchObject({ helped: false, delivered: null, tally: { score: 0, items: 0 } });
  });
});

describe('a phone that falls asleep without saying goodbye', () => {
  it('is given up after a minute and a half, so that nobody waits for it', () => {
    const world = new World();
    const host = world.host();
    const [anna, bram] = [world.join('Anna'), world.join('Bram')];
    goTo(world, host, 'auction:winter/open');
    bram.asleepSince = world.now;
    anna.send({ t: 'bid', at: 'auction:winter/open', action: 'less', margin: 10, final: true });
    world.pass(60_000);
    expect(host.view).toMatchObject({ at: 'auction:winter/open', waiting: ['Bram'] });
    world.pass(20_000);
    goTo(world, host, 'question:cheapest/open');
    world.pass(12_000);
    anna.send({ t: 'answer', at: 'question:cheapest/open', pick: 1 });
    world.pass(2_500);
    // Every message of somebody else is a reason to look who is still there.
    expect(bram.closed).toBe(true);
    expect(host.view).toMatchObject({ over: true, waiting: [] });
    expect(host.view!.people.map((p) => p.online)).toEqual([true, false]);
    // Whoever wakes up simply comes back, with the same company.
    const again = world.open<PlayerView>();
    again.send({ t: 'join', token: 'token-Bram' });
    expect(again.view).toMatchObject({ name: 'Bram', pair: bram.view!.pair });
  });

  // In an automatic game, and during a delivery, nobody has to send anything. Then the end of the clock is the first to wake the server.
  it('is still helped with a bid when only the end of the clock makes the server look', () => {
    const world = new World();
    const host = world.host();
    const [anna] = [world.join('Anna'), world.join('Bram')];
    goTo(world, host, 'auction:winter/open');
    host.send({ t: 'setup', auto: true });
    anna!.asleepSince = world.now - 60_000;
    world.pass(host.view!.endsAt! - world.now + 300);
    expect([anna!.closed, host.view!.at]).toEqual([true, 'question:cheapest/open']);
    expect(world.state.seasons.winter!.bids[world.state.players[0]!.seat]).toMatchObject({ helped: true });
  });

  it('is still helped with a delivery when only the end of the clock makes the server look', () => {
    const world = new World();
    const host = world.host();
    const [anna] = [world.join('Anna'), world.join('Bram')];
    goTo(world, host, 'auction:winter/open');
    anna!.send({ t: 'bid', at: 'auction:winter/open', action: 'less', margin: 0, final: true });
    goTo(world, host, 'hold:evening/ready');
    expect(anna!.view!.tickets.length).toBeGreaterThan(0);
    anna!.asleepSince = world.now - 80_000;
    host.send({ t: 'next', at: 'hold:evening/ready' });
    world.pass(40_000);
    expect([anna!.closed, host.view!.kind, host.view!.outcome!.ok]).toEqual([true, 'result', true]);
    expect(world.join('Anna').view).toMatchObject({ helped: true, delivered: null });
  });

  it('is not given up when it only has nothing to say', () => {
    const world = new World();
    const host = world.host();
    const phones = [world.join('Anna'), world.join('Bram')];
    goTo(world, host, 'auction:winter/request');
    world.pass(3600_000);
    host.send({ t: 'next', at: 'auction:winter/request' });
    world.pass(300);
    expect(phones.map((p) => [p.closed, p.view!.at])).toEqual([[false, 'auction:winter/open'], [false, 'auction:winter/open']]);
  });

  it('gets its finger lifted when it comes back, until it says that it still holds', () => {
    const world = new World();
    const host = world.host();
    const old = world.join('Anna', 'a');
    goTo(world, host, 'warmup/cook');
    const lit = () => {
      world.pass(200);
      return host.view!.people[0]!.lit;
    };
    old.send({ t: 'hold', down: true });
    expect(lit()).toBe(true);
    // The new connection is there before the server knows that the old one is gone.
    const again = world.open<PlayerView>();
    again.send({ t: 'join', token: 'a' });
    expect(lit()).toBe(false);
    again.send({ t: 'hold', down: true });
    expect(lit()).toBe(true);
  });
});

describe('leaving', () => {
  it('nobody has to wait for a phone that is gone', () => {
    const world = new World();
    const host = world.host();
    const [a, b] = [world.join('Anna'), world.join('Bram')];
    goTo(world, host, 'question:early/open');
    a.send({ t: 'answer', at: 'question:early/open', pick: 1 });
    world.pass(12_000);
    expect(host.view!.over).toBe(false);
    b.close();
    world.pass(2500);
    expect(host.view!.over).toBe(true);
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
    for (const msg of [{ t: 'remove', id: 'p2' }, { t: 'next', at: 'lobby/open' }, { t: 'jump', at: 'lobby/open', over: 'level' }, { t: 'reclaim' }, { t: 'lend', key: 'k'.repeat(20) }, { t: 'cover', what: 'break', on: true }, { t: 'setup', lang: 'nl', auto: true, parts: { sunday: false } }]) phone.send(msg);
    world.pass(500);
    expect(host.view).toMatchObject({ at: 'lobby/open', lang: 'en', auto: false, cover: null, lentUntil: null, parts: { sunday: true } });
    expect(other.closed).toBe(false);
    expect(names(host)).toHaveLength(2);
  });
});
