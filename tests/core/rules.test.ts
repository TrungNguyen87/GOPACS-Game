import { describe, expect, it } from 'vitest';
import { CAREFUL } from '../../src/core/bots';
import { GOOD_ENOUGH, HOUR_MS, hourStart, pressCounts } from '../../src/core/engine';
import { Random } from '../../src/core/random';
import { DAYS, placeFor } from '../../src/core/scenario';
import { bidPoints } from '../../src/core/score';
import { MARGIN } from '../../src/core/state';
import type { ControlView, PlayerView } from '../../src/core/view';
import { ALL, autoplay, goTo, playThrough, World, type Screen } from './world';

/** A game with one person. The seat decides which two customers they have; there are twelve pairs. */
function single(seat = 0): { world: World; host: Screen<ControlView>; anna: Screen<PlayerView> } {
  const world = new World(ALL);
  const host = world.host();
  for (let i = 0; i < seat; i++) world.join(`Before ${i}`);
  const anna = world.join('Anna');
  for (const { id, name } of world.state.players) if (name !== 'Anna') host.send({ t: 'remove', id });
  expect(world.state.players).toMatchObject([{ name: 'Anna', seat }]);
  return { world, host, anna };
}

const contractBid = (margin: number, final: boolean) => ({ t: 'bid', at: 'auction:winter/open', action: 'less', margin, final });

describe('the questions before the game', () => {
  it('are answered on the phones while others still come in', () => {
    const { world, host, anna } = single();
    const bram = world.join('Bram');
    expect(anna.view!.checks!.map((c) => c.q)).toEqual(['place', 'contract', 'opposite']);
    expect(anna.view!.checks!.map((c) => c.given)).toEqual([false, false, false]);
    for (const q of ['place', 'contract', 'opposite']) anna.send({ t: 'answer', at: 'lobby/open', q, pick: 2 });
    bram.send({ t: 'answer', at: 'lobby/open', q: 'place', pick: 1 });
    bram.send({ t: 'answer', at: 'lobby/open', q: 'spread', pick: 1 });
    bram.send({ t: 'answer', at: 'lobby/open', pick: 1 });
    world.pass(300);
    expect(anna.view!.checks!.map((c) => c.pick)).toEqual([2, 2, 2]);
    expect(bram.view!.checks!.map((c) => c.given)).toEqual([true, false, false]);
    expect(host.view!.done).toEqual({ n: 1, of: 2 });
    expect(host.view!.people.map((p) => p.ready)).toEqual([true, false]);
    expect(Object.keys(world.state.answers).sort()).toEqual(['contract', 'opposite', 'place']);
  });

  it('come back at the end, and only people who answered twice are compared', () => {
    const { world, host, anna } = single();
    const bram = world.join('Bram');
    anna.send({ t: 'answer', at: 'lobby/open', q: 'place', pick: 0 });
    goTo(world, host, 'again:place/open');
    expect(host.view!.ask).toMatchObject({ right: null, before: null, counts: null });
    anna.send({ t: 'answer', at: 'again:place/open', pick: 1 });
    bram.send({ t: 'answer', at: 'again:place/open', pick: 0 });
    goTo(world, host, 'again:place/shown');
    expect(host.view!.ask).toMatchObject({ q: 'place', right: 1, before: 0, counts: [1, 1, 0, 0] });
    goTo(world, host, 'final/room');
    expect(host.view!.review!.checks[0]).toEqual({ q: 'place', before: 0, after: 1 });
  });
});

describe('the four buttons', () => {
  it('remember the first tap, because that shows what somebody understood', () => {
    const { world, host, anna } = single();
    goTo(world, host, 'who:winter/open');
    anna.send({ t: 'answer', at: 'who:winter/open', pick: 3 });
    anna.send({ t: 'answer', at: 'who:winter/open', pick: 0 });
    expect(anna.view!.tapped).toEqual({ first: 3, last: 0, right: 0 });
    expect(host.view!.taps).toBeNull();
    goTo(world, host, 'who:winter/shown');
    expect(host.view!.taps).toEqual([0, 0, 0, 1]);
  });

  it('count for nothing once the answer is on the wall', () => {
    const { world, host, anna } = single();
    goTo(world, host, 'who:winter/shown');
    anna.send({ t: 'answer', at: 'who:winter/shown', pick: 0 });
    world.pass(300);
    expect(anna.view!.tapped).toMatchObject({ first: null, last: null });
    expect(host.view!.taps).toEqual([0, 0, 0, 0]);
  });

  it('are the other way round in summer, on the same cable', () => {
    const { world, host, anna } = single();
    goTo(world, host, 'auction:summer/open');
    expect(host.view!.chart).toMatchObject({ area: 'kadijk', season: 'summer' });
    anna.send({ t: 'answer', at: 'auction:summer/open', pick: 0 });
    anna.send({ t: 'bid', at: 'auction:summer/open', action: 'less', margin: 0, final: true });
    expect(world.state.seasons.summer!.bids[0]).toBeUndefined();
    anna.send({ t: 'bid', at: 'auction:summer/open', action: 'more', margin: 0, final: true });
    goTo(world, host, 'award:summer/show');
    expect(host.view!.taps).toEqual([1, 0, 0, 0]);
    goTo(world, host, 'call:sunday/shown');
    expect(anna.view!.tickets).toMatchObject([{ why: 'contract', hour: 13, action: 'more' }]);
  });
});

describe('the auction', () => {
  it('has the bids of the computer companies from the start, so that the clock has something to close', () => {
    const { world, host, anna } = single();
    goTo(world, host, 'auction:winter/open');
    const { bids } = world.state.seasons.winter!;
    expect(Object.keys(bids)).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9']);
    expect(Object.values(bids).every((b) => b.final)).toBe(true);
    // A preset is not a bid.
    expect(anna.view!.bid!.now).toMatchObject({ final: false, out: false, counts: false });
  });

  it('takes what the slider shows when time is up', () => {
    const { world, host, anna } = single();
    goTo(world, host, 'auction:winter/open');
    anna.send(contractBid(70, false));
    // Not signed, but the phone can say that this price counts.
    expect(anna.view!.bid!.now).toMatchObject({ final: false, counts: true });
    goTo(world, host, 'question:cheapest/open');
    expect(world.state.seasons.winter!.bids[0]).toMatchObject({ margin: 70, price: anna.view!.pair.kadijk.cost + 70 });
  });

  it('makes no bid for somebody who did nothing, but helps a phone that is gone', () => {
    const { world, host } = single();
    const bram = world.join('Bram');
    goTo(world, host, 'auction:winter/open');
    bram.close();
    goTo(world, host, 'question:cheapest/open');
    expect(world.state.seasons.winter!.bids[0]).toBeUndefined();
    expect(world.state.seasons.winter!.bids[1]).toMatchObject({ margin: MARGIN.start, final: true });
  });

  it('is voluntary, until you sign', () => {
    const { world, host, anna } = single();
    goTo(world, host, 'auction:winter/open');
    anna.send(contractBid(20, false));
    anna.send({ t: 'out', at: 'auction:winter/open' });
    expect(anna.view!.bid!.now).toMatchObject({ out: true, final: false });
    expect(world.state.seasons.winter!.bids[0]).toBeUndefined();
    anna.send(contractBid(20, true));
    anna.send({ t: 'out', at: 'auction:winter/open' });
    expect(anna.view!.bid!.now).toMatchObject({ out: false, final: true });
    expect(world.state.seasons.winter!.bids[0]).toMatchObject({ margin: 20 });
  });

  it('is final: no change after the button', () => {
    const { world, host, anna } = single();
    goTo(world, host, 'auction:winter/open');
    anna.send(contractBid(20, true));
    anna.send(contractBid(90, false));
    anna.send(contractBid(90, true));
    expect(world.state.seasons.winter!.bids[0]).toMatchObject({ margin: 20, final: true });
  });

  it('ignores prices the slider cannot show, the wrong customer and late taps', () => {
    const { world, host, anna } = single();
    goTo(world, host, 'auction:winter/open');
    anna.send(contractBid(MARGIN.max + 10, true));
    anna.send(contractBid(15, true));
    anna.send({ ...contractBid(20, true), action: 'more' });
    anna.send({ ...contractBid(20, true), at: 'who:winter/open' });
    expect(world.state.seasons.winter!.bids[0]).toBeUndefined();
  });

  it('never picks the cheap bid that cannot last long enough', () => {
    const { world, host } = single();
    goTo(world, host, 'award:winter/show');
    const decoy = host.view!.bids!.find((b) => b.id === 'decoy')!;
    expect(decoy).toMatchObject({ taken: 0, misfit: 'hours' });
    // The wall marks exactly the companies that got a contract.
    const { won, bids } = world.state.seasons.winter!;
    expect(host.view!.bids!.filter((b) => b.taken > 0).map((b) => b.price)).toEqual(won.map((seat) => bids[seat]!.price));
    expect(host.view!.bids!.every((b) => b.price >= decoy.price)).toBe(true);
    // Nobody who asked more than the first one out has a contract.
    const firstOut = host.view!.bids!.find((b) => !b.taken && !b.misfit)!;
    expect(host.view!.bids!.filter((b) => b.taken).every((b) => b.price <= firstOut.price)).toBe(true);
  });

  it('tells a winner how much higher the price could have been', () => {
    const world = new World();
    const host = world.host();
    const phones = Array.from({ length: 12 }, (_, i) => world.join(`P${i}`));
    goTo(world, host, 'auction:winter/open');
    let asked = 0;
    for (const p of phones) {
      const { mw, cost } = p.view!.pair.kadijk;
      // Enough people ask 120, everybody else asks 160.
      p.send(contractBid((asked < 12 ? 120 : 160) - cost, true));
      asked += mw;
    }
    goTo(world, host, 'award:winter/show');
    const results = phones.map((p) => p.view!.contract!);
    expect(new Set(results.map((r) => `${r.price} ${r.chosen}`))).toEqual(new Set(['120 true', '160 false']));
    const won = results.reduce((sum, r) => sum + (r.chosen ? r.mw : 0), 0);
    for (const r of results) {
      // With the same price the first bid wins, and the winners were first here. But when the
      // others at 120 are enough without this one, 120 was the most.
      const most = r.chosen && won - r.mw < 12 ? 160 : 120;
      expect(r).toMatchObject({ limit: most });
      expect(r.best?.next ?? null).toBe(r.chosen ? most : null);
    }
    expect(results.some((r) => r.limit === 160)).toBe(true);
  });

  it('keeps bids secret until the clock stops', () => {
    const { world, host, anna } = single();
    goTo(world, host, 'auction:winter/open');
    anna.send(contractBid(20, true));
    world.pass(300);
    expect(host.view!.bids).toBeNull();
    expect(host.view!.done).toEqual({ n: 1, of: 1 });
    // During the question the bids are on the wall, but not yet who wins and why.
    goTo(world, host, 'question:cheapest/open');
    expect(host.view!.bids!.length).toBeGreaterThan(5);
    expect(host.view!.bids!.every((b) => b.taken === 0 && b.misfit === null)).toBe(true);
    expect(anna.view!.contract).toBeNull();
  });
});

describe('a call', () => {
  it('reaches a person in the first round, whatever their customer costs, and can only be accepted', () => {
    for (let seat = 0; seat < 12; seat++) {
      const { world, host, anna } = single(seat);
      goTo(world, host, 'auction:winter/open');
      anna.send(contractBid(0, true));
      goTo(world, host, 'award:winter/show');
      const { won } = world.state.seasons.winter!;
      expect(anna.view!.contract!.rank).toEqual({ n: won.indexOf(seat) + 1, of: won.length });
      goTo(world, host, 'call:evening/ring');
      expect(anna.view!.ringing).toBe('operator');
      goTo(world, host, 'call:evening/shown');
      // Silence is acceptance as well.
      expect(anna.view!.ringing).toBeNull();
      expect(world.state.days.evening!.accepted).toContain(seat);
      expect(anna.view!.tickets).toMatchObject([{ why: 'contract', hour: 20, action: 'less' }]);
    }
  });

  it('counts also when nobody picked up, and the phone says that it was missed', () => {
    const world = new World();
    const host = world.host();
    const phones = Array.from({ length: 12 }, (_, i) => world.join(`P${i}`));
    goTo(world, host, 'auction:winter/open');
    for (const p of phones) p.send(contractBid(20, true));
    goTo(world, host, 'call:evening/ring');
    const called = phones.filter((p) => p.view!.ringing !== null);
    expect(called.length).toBeGreaterThan(1);
    called[0]!.send({ t: 'accept', at: 'call:evening/ring' });
    goTo(world, host, 'call:evening/shown');
    for (const p of phones) expect(p.view!.missed).toBe(called.indexOf(p) > 0);
    for (const p of called) expect(p.view!.tickets.length).toBeGreaterThan(0);
  });

  it('can come twice: first TenneT, then the own operator with the complete list', () => {
    const { world, host, anna } = single();
    const bram = world.join('Bram');
    goTo(world, host, 'auction:winter/open');
    anna.send(contractBid(0, true));
    bram.send({ t: 'out', at: 'auction:winter/open' });
    goTo(world, host, 'call:tennet/tennet');
    // Who has no call has nothing to accept.
    bram.send({ t: 'accept', at: 'call:tennet/tennet' });
    expect(bram.view).toMatchObject({ ringing: null, tickets: [] });
    expect(world.state.days.tennet!.accepted).not.toContain(1);
    expect(anna.view!.ringing).toBe('tennet');
    expect(anna.view!.tickets.map((t) => t.hour)).toEqual([18]);
    anna.send({ t: 'accept', at: 'call:tennet/tennet' });
    expect(anna.view!.ringing).toBeNull();
    goTo(world, host, 'call:tennet/ring');
    expect(anna.view!.ringing).toBe('operator');
    expect(anna.view!.tickets.map((t) => t.hour)).toEqual([18, 20]);
    anna.send({ t: 'accept', at: 'call:tennet/ring' });
    expect(anna.view!.ringing).toBeNull();
  });
});

describe('what the computer does for a phone that is gone', () => {
  it('is no merit and no fault of the player: no points, and no praise', () => {
    const world = new World({ sunday: false, clouds: false });
    const host = world.host();
    const phones = Array.from({ length: 12 }, (_, i) => world.join(`P${i}`));
    let anna = phones[0]!;
    const back = (at: string) => {
      goTo(world, host, at);
      anna = world.join('P0');
      world.pass(100);
      return anna.view!;
    };
    goTo(world, host, 'auction:winter/open');
    anna.close();
    for (const p of phones.slice(1)) p.send(contractBid(40, true));
    let view = back('award:winter/show');
    expect(view.contract!.price).not.toBeNull();
    expect(view.contract!.points).toBeNull();
    expect(view.helped).toBe(true);
    expect(phones[1]!.view!.helped).toBe(false);
    // The card at the end of the level leaves the same auction out.
    goTo(world, host, 'done:ahead/show');
    expect(anna.view!.deeds!.of).toBe(phones[1]!.view!.deeds!.of - 1);

    goTo(world, host, 'order:eagles/open');
    phones.slice(1).forEach((p, i) => p.send({ t: 'bid', at: 'order:eagles/open', action: i % 2 ? 'less' : 'more', margin: 20, final: true }));
    anna.send({ t: 'bid', at: 'order:eagles/open', action: 'more', margin: 0, final: true });
    goTo(world, host, 'hold:eagles/run');
    expect(anna.view!.tickets.length).toBeGreaterThan(0);
    anna.close();
    view = back('result:eagles/show');
    expect(view.helped).toBe(true);
    expect(view.earnings!.every((e) => e.quarters.every(Boolean))).toBe(true);
    expect(view.delivered).toBeNull();
    // The others were there and did nothing. Still the one that was gone is not the most reliable.
    goTo(world, host, 'final/names');
    expect(host.view!.review!.best.deliver).toBeNull();
  });
});

describe('nobody has to join in', () => {
  it('and staying out of redispatch leaves the MW to others', () => {
    const { world, host, anna } = single();
    goTo(world, host, 'order:frost/open');
    const at = 'order:frost/open';
    anna.send({ t: 'bid', at, action: 'more', margin: 0, final: true });
    anna.send({ t: 'out', at });
    world.pass(300);
    expect(host.view!.done).toEqual({ n: 1, of: 1 });
    goTo(world, host, 'match:frost/both');
    expect(world.state.days.frost!.orders[0]).toBeUndefined();
    // The phone shows what would have been possible; that chance was there, so it counts.
    expect(anna.view!.order).toMatchObject({ price: null, chosen: false, used: 0 });
    expect(anna.view!.tickets.some((t) => t.why === 'redispatch')).toBe(false);
  });

  it('and who stays out stays out, also when the phone is switched off after that', () => {
    const { world, host, anna } = single();
    goTo(world, host, 'auction:winter/open');
    anna.send({ t: 'out', at: 'auction:winter/open' });
    goTo(world, host, 'order:eagles/open');
    anna.send({ t: 'out', at: 'order:eagles/open' });
    anna.close();
    goTo(world, host, 'match:eagles/both');
    expect(world.state.seasons.winter!.bids[0]).toBeUndefined();
    expect(world.state.days.eagles!.orders[0]).toBeUndefined();
  });
});

describe('a room that does not want contracts', () => {
  it('leaves the cable too full, and everybody sees how much is missing', () => {
    const world = new World();
    const host = world.host();
    const phones = Array.from({ length: 12 }, (_, i) => world.join(`P${i}`));
    goTo(world, host, 'auction:winter/open');
    for (const phone of phones.slice(1)) phone.send({ t: 'out', at: 'auction:winter/open' });
    phones[0]!.send({ t: 'bid', at: 'auction:winter/open', action: 'less', margin: 30, final: true });
    goTo(world, host, 'call:evening/shown');
    const { mw } = phones[0]!.view!.tickets[0]!;
    const need = Math.round(0.8 * host.view!.facts!.request);
    expect(need).toBeGreaterThan(mw);
    expect(host.view!.facts).toMatchObject({ call: mw, need });
    const i = 20 - host.view!.chart!.from;
    expect(host.view!.chart!.hours[i]).toBe(host.view!.chart!.limit + need);
    expect(host.view!.chart!.byContract[i]).toBe(mw);
    goTo(world, host, 'hold:evening/run');
    const hour = host.view!.hold!.at(-1)!;
    expect(hour).toMatchObject({ hour: 20, need });
    world.pass(hour.startsAt - world.now);
    phones[0]!.send({ t: 'hold', down: true });
    goTo(world, host, 'result:evening/show');
    // The one with a contract did what was promised, and still the line was not held.
    expect(phones[0]!.view!.earnings![0]!.quarters).toEqual([true, true, true, true]);
    expect(host.view!.outcome).toMatchObject({ ok: false, unsolved: need - mw, promised: mw, metered: mw });
    goTo(world, host, 'done:ahead/show');
    expect(host.view!.level!.stars).toMatchObject({ offers: false, delivered: true });
  });
});

describe('what the operator pays', () => {
  it('adds up when everybody holds: per hour, per company, per level and in the closing review', () => {
    const world = new World();
    const host = world.host();
    const random = new Random(3);
    const phones = Array.from({ length: 12 }, (_, i) => world.join(`P${i}`));
    for (const p of phones) autoplay(p, random, CAREFUL);
    const calls = { bill: 0, mwh: 0 };
    const trades = { bill: 0, mwh: 0 };
    const levels: ControlView['level'][] = [];
    let review: ControlView['review'] = null;
    playThrough(world, host, (view) => {
      if (view.kind === 'final') ({ review } = view);
      if (view.kind === 'done') levels.push(view.level);
      if (view.kind !== 'result') return;
      const { needMw, callMw, match, called } = world.state.days[view.day!]!;
      const { outcome, section } = view;
      const busy = DAYS[view.day!].hours.filter((h) => h.why !== 'quiet');
      expect(outcome).toMatchObject({ ok: true, unsolved: 0 });
      expect(outcome!.metered).toBe(outcome!.promised);
      // When everybody holds, the bill is what was agreed.
      expect(outcome!.agreed.bill).toBeCloseTo(outcome!.bill);
      if (section === 'ahead') {
        const { bids } = world.state.seasons[view.season!]!;
        expect(outcome!.hours.map((h) => [h.hour, h.need, h.relief, h.counter])).toEqual(busy.map((h) => [h.hour, callMw, callMw, null]));
        expect(outcome!.agreed.mwh).toBe(busy.length * callMw);
        expect(outcome!.bill).toBeCloseTo(busy.length * called.reduce((sum, c) => sum + c.mw * bids[c.seat]!.price, 0));
      } else {
        expect(outcome!.hours).toMatchObject([{ need: needMw, relief: needMw, counter: { need: needMw, done: needMw } }]);
        expect(outcome).toMatchObject({ bill: match!.spread, agreed: { mwh: needMw, bill: match!.spread } });
      }
      const total = section === 'ahead' ? calls : trades;
      total.bill += outcome!.agreed.bill;
      total.mwh += outcome!.agreed.mwh;
      for (const p of phones) {
        for (const e of p.view!.earnings!) {
          // Sold power was bought the day before for 150; a call is only about the customer's own cost.
          const customer = p.view!.pair[placeFor(view.season!, e.action)].cost;
          const own = e.why !== 'redispatch' ? customer : e.action === 'less' ? 150 + customer : 150 - customer;
          expect(e).toMatchObject({ own, profit: e.mw * (e.action === 'more' && e.why === 'redispatch' ? own - e.price : e.price - own) });
        }
      }
    });
    const [ahead, intra] = levels;
    for (const [level, total] of [[ahead, calls], [intra, trades]] as const) {
      expect(level!.bill!.mwh).toBe(total.mwh);
      expect(level!.bill!.paid).toBeCloseTo(total.bill);
      expect(level!.bill!.atCost).toBeLessThan(total.bill);
      expect(level!.stars).toMatchObject({ offers: true, delivered: true });
    }
    expect(review!.bills).toEqual({ ahead: ahead!.bill, intra: intra!.bill });
    // Level 2 can show what level 1 cost; level 1 has nothing to compare with yet.
    expect([ahead!.earlier, intra!.earlier]).toEqual([null, ahead!.bill]);
    // Bought on the day itself, the same MWh would have been dearer.
    expect(review!.waited).toBeGreaterThan(review!.bills.ahead!.paid);
  });

  it('is the agreed difference for redispatch, and for a contract only what the meter saw', () => {
    const world = new World({ clouds: false });
    const host = world.host();
    const phones = Array.from({ length: 12 }, (_, i) => world.join(`P${i}`));
    goTo(world, host, 'auction:winter/open');
    for (const p of phones) p.send(contractBid(20, true));
    // Nobody touches the button.
    goTo(world, host, 'result:evening/show');
    const { outcome } = host.view!;
    expect(outcome).toMatchObject({ ok: false, metered: 0, bill: 0 });
    expect(outcome!.agreed.bill).toBeGreaterThan(0);
    goTo(world, host, 'order:eagles/open');
    phones.forEach((p, i) => p.send({ t: 'bid', at: 'order:eagles/open', action: i % 2 === 0 ? 'less' : 'more', margin: 20, final: true }));
    goTo(world, host, 'result:eagles/show');
    const { match } = world.state.days.eagles!;
    expect(match!.spread).toBeGreaterThan(0);
    expect(host.view!.outcome).toMatchObject({ ok: false, metered: 0, bill: match!.spread });
    goTo(world, host, 'done:intra/show');
    expect(host.view!.level!.stars).toMatchObject({ offers: true, delivered: false });
  });

  it('is known for a level only when a round of it was played', () => {
    const { world, host } = single();
    goTo(world, host, 'result:evening/show');
    for (const at of ['result:evening/show', 'done:ahead/show']) {
      host.send({ t: at.startsWith('done') ? 'next' : 'jump', at, over: 'level' });
      world.pass(300);
    }
    expect(host.view!.at).toBe('gate/show');
    host.send({ t: 'jump', at: 'gate/show', over: 'level' });
    goTo(world, host, 'final/room');
    expect(host.view!.review!.bills.ahead!.paid).toBeGreaterThan(0);
    expect(host.view!.review!.bills.intra).toBeNull();
  });
});

describe('a room where nobody offers the other side', () => {
  it('solves nothing, and says so to the people who did offer', () => {
    const world = new World();
    const host = world.host();
    const phones = Array.from({ length: 12 }, (_, i) => world.join(`P${i}`));
    goTo(world, host, 'order:eagles/open');
    for (const p of phones) p.send({ t: 'bid', at: 'order:eagles/open', action: 'more', margin: 10, final: true });
    goTo(world, host, 'match:eagles/both');
    expect(phones[0]!.view!.order).toMatchObject({ action: 'more', chosen: false, tied: false, limit: null, points: null });
    goTo(world, host, 'result:eagles/show');
    expect(host.view!.outcome).toMatchObject({ ok: false, unsolved: 6, bill: 0 });
  });

  it('blames the empty side and not the price, and that costs no points', () => {
    const world = new World();
    const host = world.host();
    const phones = Array.from({ length: 12 }, (_, i) => world.join(`P${i}`));
    goTo(world, host, 'order:eagles/open');
    // One buyer with 1 or 2 MW, for a need of 6: most sellers with a good price are not used.
    phones.forEach((p, i) => p.send({ t: 'bid', at: 'order:eagles/open', action: i === 0 ? 'more' : 'less', margin: 10, final: true }));
    world.pass(2000);
    const standing = phones.slice(1).map((p) => p.view!.bid!.book!.mine);
    expect(new Set(standing)).toEqual(new Set(['in', 'other', 'price']));
    goTo(world, host, 'match:eagles/both');
    const { mw } = world.state.days.eagles!.match!;
    phones.slice(1).forEach((p, i) => {
      const { chosen, short, points } = p.view!.order!;
      if (standing[i] === 'in') expect({ chosen, short }).toEqual({ chosen: true, short: null });
      if (standing[i] === 'other') expect({ chosen, short, points }).toEqual({ chosen: false, short: mw, points: null });
      if (standing[i] === 'price') expect({ chosen, short }).toEqual({ chosen: false, short: null });
    });
  });
});

describe('a phone tells afterwards', () => {
  const at = 'order:eagles/open';
  function twelve(act: (phone: Screen<PlayerView>, seat: number) => void) {
    const world = new World();
    const host = world.host();
    const phones = Array.from({ length: 12 }, (_, i) => world.join(`P${i}`));
    goTo(world, host, at);
    phones.forEach(act);
    goTo(world, host, 'match:eagles/both');
    return { phones, match: world.state.days.eagles!.match! };
  }

  it('that any price would have won, when there was too little without this one', () => {
    const { phones } = twelve((p, seat) => p.send({ t: 'bid', at, action: seat === 0 ? 'less' : 'more', margin: 30, final: true }));
    const alone = phones[0]!.view!.order!;
    expect(alone).toMatchObject({ chosen: true, best: { next: null } });
    // The slider went on, so there was more to earn.
    expect(alone.limit).toBe(alone.own + 150);
    expect(alone.points).toBe(20);
    for (const p of phones.slice(1)) expect(p.view!.order!.best?.next).not.toBeNull();
  });

  it('who stayed out the better of two chances', () => {
    const chances = Array.from({ length: 12 }, (_, out) => {
      const { phones, match } = twelve((p, seat) => p.send(seat === out ? { t: 'out', at } : { t: 'bid', at, action: seat % 2 ? 'less' : 'more', margin: 20, final: true }));
      const { order, pair } = phones[out]!.view!;
      const less = Math.max(...match.sells.map((f) => f.price)) - (150 + pair.kadijk.cost);
      const more = 150 - pair.hemweg.cost - Math.min(...match.buys.map((f) => f.price));
      if (Math.max(less, more) > 0) expect(order).toMatchObject({ price: null, points: 0, action: less >= more ? 'less' : 'more' });
      else expect(order!.points).toBeNull();
      return less > 0 && more > 0 ? 'both' : less > 0 ? 'less' : more > 0 ? 'more' : 'none';
    });
    expect(new Set(chances).size).toBeGreaterThan(1);
  });
});

describe('the last one in and the first one out', () => {
  it('with the same price differ only by luck, so both are judged as well', () => {
    const world = new World();
    const host = world.host();
    // Two companies that deal in the same goods: seats 0 and 12 hold the same pair.
    const phones = Array.from({ length: 13 }, (_, i) => world.join(`P${i}`));
    goTo(world, host, 'auction:winter/open');
    const bid = (seat: number, price: number) =>
      phones[seat]!.send({ t: 'bid', at: 'auction:winter/open', action: 'less', margin: price - phones[seat]!.view!.pair.kadijk.cost, final: true });
    for (let seat = 0; seat < 13; seat++) bid(seat, 120);
    goTo(world, host, 'award:winter/show');
    const results = phones.map((p) => p.view!.contract!);
    expect(results.some((r) => r.chosen)).toBe(true);
    for (const r of results.filter((x) => !x.chosen)) expect(r).toMatchObject({ tied: true, limit: 120, points: 100 });
  });
});

describe('points for a price', () => {
  const sell = (price: number, own: number, chosen: boolean) => bidPoints(price, 120, own, chosen, true);
  it('grow with the part of the possible profit that was asked', () => {
    expect([sell(40, 40, true), sell(80, 40, true), sell(120, 40, true)]).toEqual([0, 50, 100]);
    expect(bidPoints(90, 60, 110, true, false)).toBe(40);
  });
  it('are zero for asking too much, and do not count when nothing could be won', () => {
    expect(sell(130, 40, false)).toBe(0);
    expect(sell(150, 130, false)).toBeNull();
    expect(sell(120, 120, true)).toBe(100);
  });
});

describe('orders for redispatch', () => {
  it('can be changed until the clock stops, unlike a bid in the auction', () => {
    const { world, host, anna } = single();
    goTo(world, host, 'order:frost/open');
    const { choices } = anna.view!.bid!;
    const order = (action: string, margin: number, final: boolean) => anna.send({ t: 'bid', at: 'order:frost/open', action, margin, final });
    expect(choices.map((c) => c.action)).toEqual(['less', 'more']);
    order('less', 20, true);
    order('less', 50, true);
    expect(world.state.days.frost!.orders[0]).toMatchObject({ action: 'less', margin: 50, price: choices[0]!.own + 50 });
    order('more', 30, true);
    expect(world.state.days.frost!.orders[0]).toMatchObject({ action: 'more', margin: 30, price: choices[1]!.own - 30 });
  });

  it('show everybody where the last price stands, within two seconds', () => {
    const world = new World();
    const host = world.host();
    const phones = Array.from({ length: 12 }, (_, i) => world.join(`P${i}`));
    goTo(world, host, 'order:eagles/open');
    const book = (i: number) => phones[i]!.view!.bid!.book!;
    expect(book(0)).toEqual({ need: 6, less: { mw: 0, last: null }, more: { mw: 0, last: null }, mine: null });
    const order = (i: number, action: string, margin: number) => phones[i]!.send({ t: 'bid', at: 'order:eagles/open', action, margin, final: true });
    for (let i = 0; i < 6; i++) order(i, 'less', 10 * i);
    world.pass(2000);
    // Seen by somebody who has done nothing yet.
    const { price } = Object.values(world.state.days.eagles!.orders).sort((a, b) => a.price - b.price).at(-1)!;
    expect(book(11).less.mw).toBeGreaterThanOrEqual(6);
    expect(book(11).less.last).toBeLessThanOrEqual(price);
    expect(book(11).more).toEqual({ mw: 0, last: null });
    // Too dear: the phone says so while there is still time to do something about it.
    order(11, 'less', 150);
    expect(book(11).mine).toBe('price');
    order(11, 'more', 0);
    expect(book(11).mine).toBe('in');
    const views = phones[0]!.views;
    for (let margin = 0; margin <= 100; margin += 10) {
      order(11, 'more', margin);
      world.pass(100);
    }
    expect(phones[0]!.views - views).toBeLessThanOrEqual(1);
  });

  it('go to the back of the queue when the price changes, and keep their place when it does not', () => {
    const { world, host, anna } = single();
    goTo(world, host, 'order:eagles/open');
    const order = (margin: number, final: boolean) => {
      anna.send({ t: 'bid', at: 'order:eagles/open', action: 'less', margin, final });
      return world.state.days.eagles!.orders[0]!.seq;
    };
    const first = order(20, false);
    expect(order(20, true)).toBe(first);
    expect(order(10, true)).toBeGreaterThan(first);
  });

  it('are open to everybody, also to a customer with a contract that was called the day before', () => {
    const { world, host, anna } = single();
    goTo(world, host, 'auction:winter/open');
    anna.send(contractBid(0, true));
    goTo(world, host, 'result:evening/show');
    expect(world.state.days.evening!.called.map((c) => c.seat)).toContain(0);
    goTo(world, host, 'order:eagles/open');
    for (const action of ['more', 'less']) {
      anna.send({ t: 'bid', at: 'order:eagles/open', action, margin: 0, final: true });
      expect(world.state.days.eagles!.orders[0]).toMatchObject({ action });
    }
  });

  it('cost the operator the difference between both sides, and the best bid from a full district is refused', () => {
    const { world, host } = single();
    goTo(world, host, 'question:noord/open');
    expect(host.view!.buys![0]).toMatchObject({ id: 'blocked', blocked: null, taken: 0 });
    expect(host.view!.buys!.every((b) => b.taken === 0)).toBe(true);
    goTo(world, host, 'match:frost/both');
    const { sells, buys, facts } = host.view!;
    const value = (list: typeof sells) => list!.reduce((sum, b) => sum + b.taken * b.price, 0);
    expect(facts).toMatchObject({ sells: value(sells), buys: value(buys) });
    expect(buys![0]).toMatchObject({ id: 'blocked', blocked: 'noord', taken: 0 });
  });

  it('show no result on any screen before the match', () => {
    const { world, host, anna } = single();
    goTo(world, host, 'order:eagles/open');
    anna.send({ t: 'bid', at: 'order:eagles/open', action: 'more', margin: 10, final: true });
    world.pass(300);
    expect(host.view).toMatchObject({ sells: null, buys: null, facts: { sells: 0, buys: 0 } });
    goTo(world, host, 'match:eagles/inside');
    expect(anna.view!.order).toBeNull();
    goTo(world, host, 'match:eagles/both');
    expect(anna.view!.order).not.toBeNull();
  });
});

describe('holding the line', () => {
  function atRun() {
    const game = single();
    goTo(game.world, game.host, 'auction:winter/open');
    game.anna.send(contractBid(0, true));
    goTo(game.world, game.host, 'hold:evening/run');
    const start = game.world.state.days.evening!.startsAt!;
    const until = (t: number) => game.world.pass(t - game.world.now);
    /** What the meter saw at 20:00, for example "1100". The hour before is a quiet one. */
    const read = () => {
      goTo(game.world, game.host, 'result:evening/show');
      return game.world.state.days.evening!.meter![0]!.slice(4).map(Number).join('');
    };
    return { ...game, start, until, read, evening: hourStart(start, 1) };
  }

  it('lasts until every hour on the wall is over', () => {
    const { world, host } = atRun();
    expect(world.state.endsAt!).toBeGreaterThanOrEqual(host.view!.hold!.at(-1)!.startsAt + HOUR_MS);
  });

  it('names the partner of a person, and calls a computer a computer', () => {
    const world = new World();
    const host = world.host();
    const random = new Random(5);
    const phones = ['Anna', 'Bram', 'Cato', 'Daan'].map((name) => world.join(name));
    for (const p of phones) autoplay(p, random, CAREFUL);
    goTo(world, host, 'hold:eagles/ready');
    const { links } = world.state.days.eagles!;
    const names = Object.fromEntries(world.state.players.map((p) => [`s${p.seat}`, p.name]));
    const pairs = links.map((l) => ({ less: names[l.sellId] ?? null, more: names[l.buyId] ?? null, mw: l.mw }));
    expect(host.view!.pairs).toEqual(pairs);
    const all = pairs.flatMap((p) => [p.less, p.more]);
    expect(all.some((x) => x !== null)).toBe(true);
    expect(all.some((x) => x === null)).toBe(true);
    for (const p of phones) {
      const { name, partner } = p.view!;
      const mine = pairs.filter((x) => x.less === name || x.more === name);
      if (mine.length === 0) expect(partner).toBeNull();
      else expect(mine.map((x) => (x.less === name ? x.more : x.less))).toContain(partner!.name);
    }
  });

  it('names everybody who was called, and counts the computers', () => {
    const world = new World();
    const host = world.host();
    const phones = ['Anna', 'Bram', 'Cato'].map((name) => world.join(name));
    goTo(world, host, 'auction:winter/open');
    phones.slice(0, 2).forEach((p) => p.send(contractBid(0, true)));
    phones[2]!.send({ t: 'out', at: 'auction:winter/open' });
    goTo(world, host, 'hold:evening/ready');
    const { called } = world.state.days.evening!;
    const { names, computers } = host.view!.crew!;
    expect(host.view!.pairs).toBeNull();
    expect(names.length).toBeGreaterThan(0);
    expect(names).not.toContain('Cato');
    expect(names.length + computers).toBe(called.length);
    expect(phones.map((p) => p.view!.tickets.length > 0)).toEqual(phones.map((p) => names.includes(p.view!.name)));
  });

  it('delivers everything when the button is down during the own hour, give or take a slow thumb', () => {
    const { anna, until, evening, read } = atRun();
    until(evening + 400);
    anna.send({ t: 'hold', down: true });
    until(evening + HOUR_MS - 400);
    anna.send({ t: 'hold', down: false });
    expect(read()).toBe('1111');
  });

  it('counts whole quarter-hours only, like the real meter', () => {
    expect(atRun().read()).toBe('0000');
    const { anna, until, evening, read } = atRun();
    until(evening);
    anna.send({ t: 'hold', down: true });
    until(evening + 1300);
    anna.send({ t: 'hold', down: false });
    until(evening + 2700);
    anna.send({ t: 'hold', down: true });
    until(evening + 3900);
    anna.send({ t: 'hold', down: false });
    expect(read()).toBe('1001');
  });

  it('forgives half a quarter-hour, and not more', () => {
    const { anna, until, evening, read } = atRun();
    until(evening + 500);
    anna.send({ t: 'hold', down: true });
    until(evening + 2499);
    anna.send({ t: 'hold', down: false });
    expect(read()).toBe('1100');
  });

  it('shows the big screen what the meter will say, before and after people let go', () => {
    const { world, host, anna, until, evening } = atRun();
    // Only this one company, so that the numbers are easy to follow.
    const mw = anna.view!.tickets![0]!.mw;
    const evenings = () => host.view!.hold![1]!;
    const others = evenings().read.relief;
    until(evening + 200);
    anna.send({ t: 'hold', down: true });
    world.pass(300);
    expect(evenings().read.relief).toBeCloseTo(others + mw);
    until(evening + 2300);
    anna.send({ t: 'hold', down: false });
    world.pass(300);
    // Two whole quarter-hours, and the third not long enough.
    expect(evenings().relief).toBeCloseTo(others);
    expect(evenings().read.relief).toBeCloseTo(others + mw / 2);
    const { read } = evenings();
    goTo(world, host, 'result:evening/show');
    expect(host.view!.outcome!.hours[0]!.relief).toBeCloseTo(read.relief);
  });

  it('has a quiet hour first in level 1, in which holding does not help', () => {
    const { host, anna, until, start, evening, read } = atRun();
    expect(host.view!.hold!.map((h) => [h.hour, h.why, h.need > 0])).toEqual([[19, 'quiet', false], [20, 'contract', true]]);
    expect(anna.view!.hold!.hours.map((h) => [h.hour, h.mine])).toEqual([[19, false], [20, true]]);
    until(start - 1000);
    anna.send({ t: 'hold', down: true });
    until(evening + HOUR_MS);
    expect(read()).toBe('0000');
  });

  it('does not count when it came too early, until the player lets go and presses again', () => {
    const early = (after: 'keeps holding' | 'presses again') => {
      const { world, host, anna, until, start, evening } = atRun();
      until(start + 500);
      anna.send({ t: 'hold', down: true });
      if (after === 'presses again') {
        until(evening + 900);
        anna.send({ t: 'hold', down: false });
        until(evening + 1200);
        anna.send({ t: 'hold', down: true });
      }
      until(evening + HOUR_MS);
      goTo(world, host, 'result:evening/show');
      return anna.view!.earnings!.map((e) => [e.quarters.map(Number).join(''), e.early]);
    };
    expect(early('keeps holding')).toEqual([['0000', true]]);
    expect(early('presses again')).toEqual([['0111', false]]);
  });

  it('is enough with nine tenths of what was agreed, because nobody has perfect thumbs', () => {
    const seen = new Set<string>();
    for (const quarters of [4, 3, 2, 1, 0]) {
      for (const others of ['hold', 'hold not']) {
        const world = new World();
        const host = world.host();
        const phones = Array.from({ length: 20 }, (_, i) => world.join(`P${i}`));
        goTo(world, host, 'auction:winter/open');
        for (const p of phones) p.send(contractBid(20, true));
        goTo(world, host, 'hold:evening/run');
        const called = phones.filter((p) => p.view!.tickets.length > 0);
        const evening = hourStart(world.state.days.evening!.startsAt!, 1);
        world.pass(evening - world.now);
        called.forEach((p, i) => (i === 0 ? quarters > 0 : others === 'hold') && p.send({ t: 'hold', down: true }));
        world.pass(quarters * 1000);
        called[0]!.send({ t: 'hold', down: false });
        goTo(world, host, 'result:evening/show');
        const { ok, hours: [hour] } = host.view!.outcome!;
        const part = hour!.relief / hour!.need;
        expect(ok, `${part}`).toBe(part >= GOOD_ENOUGH);
        seen.add(part === 1 ? 'all' : ok ? 'nearly all' : part > 0.5 ? 'a bit too little' : 'far too little');
      }
    }
    expect([...seen].sort()).toEqual(['a bit too little', 'all', 'far too little', 'nearly all']);
  });

  it('may start in the pause before the own hour, and in level 2 during the countdown', () => {
    const { anna, until, evening, read } = atRun();
    until(evening - 1000);
    anna.send({ t: 'hold', down: true });
    expect(read()).toBe('1111');
    // Whoever has only the second of two hours has to wait for it.
    const start = 100_000;
    const since = start - 1000;
    expect(pressCounts(start, 0, since, [0])).toBe(true);
    expect(pressCounts(start, 1, since, [0, 1])).toBe(true);
    expect(pressCounts(start, 1, since, [1])).toBe(false);
    expect(pressCounts(start, 1, hourStart(start, 1) - 1000, [1])).toBe(true);
    expect(pressCounts(start, 0, since, [1])).toBe(false);
  });

  it('forgives a phone that lost its connection', () => {
    const { anna, read } = atRun();
    anna.close();
    expect(read()).toBe('1111');
  });

  it('survives a server restart in the middle of an hour', () => {
    const { anna, until, evening, read, world } = atRun();
    until(evening + 200);
    anna.send({ t: 'hold', down: true });
    until(evening + 1000);
    world.restart();
    // The phone keeps reporting while the finger is down. Up to here the computer has held the button.
    anna.send({ t: 'hold', down: true });
    until(evening + HOUR_MS);
    anna.send({ t: 'hold', down: false });
    expect(read()).toBe('1111');
  });
});

describe('who has nothing to deliver', () => {
  it('says beforehand whether the line will hold, and hears afterwards', () => {
    const world = new World();
    const host = world.host();
    const phones = Array.from({ length: 12 }, (_, i) => world.join(`P${i}`));
    goTo(world, host, 'auction:winter/open');
    for (const p of phones) p.send(contractBid(20, true));
    goTo(world, host, 'hold:evening/ready');
    const free = phones.filter((p) => p.view!.tickets.length === 0);
    const busy = phones.filter((p) => p.view!.tickets.length > 0);
    expect(free.length).toBeGreaterThan(2);
    expect(free.every((p) => p.view!.guess?.holds === null)).toBe(true);
    expect(busy.every((p) => p.view!.guess === null)).toBe(true);
    for (const p of [...busy, ...free.slice(1)]) p.send({ t: 'guess', at: 'hold:evening/ready', holds: p === free[1] });
    expect(free.slice(1).map((p) => p.view!.guess!.holds)).toEqual(free.slice(1).map((p) => p === free[1]));
    // Nobody touches the button, so the line does not hold.
    goTo(world, host, 'result:evening/show');
    expect(free[0]!.view!.guess).toBeNull();
    expect(free[1]!.view!.guess).toEqual({ holds: true, held: false });
    expect(busy[0]!.view!.guess).toBeNull();
    const know = (p: Screen<PlayerView>) => p.view!.tally!.know;
    expect([know(free[1]!).got - know(free[0]!).got, know(free[2]!).got - know(free[0]!).got]).toEqual([0, 10]);
    expect(know(free[1]!).of).toBe(know(free[0]!).of + 10);
  });
});

describe('the end of a level', () => {
  it('has three stars, and each can be missed on its own', () => {
    const world = new World();
    const host = world.host();
    const phones = Array.from({ length: 12 }, (_, i) => world.join(`P${i}`));
    goTo(world, host, 'auction:winter/open');
    for (const p of phones) p.send(contractBid(20, true));
    goTo(world, host, 'question:early/open');
    phones.forEach((p, i) => p.send({ t: 'answer', at: 'question:early/open', pick: i < 7 ? 1 : 0 }));
    goTo(world, host, 'result:evening/show');
    host.send({ t: 'jump', at: 'result:evening/show', over: 'level' });
    world.pass(300);
    expect(host.view!.at).toBe('done:ahead/show');
    expect(host.view!.level).toMatchObject({ level: 'ahead', stars: { offers: true, delivered: false, understood: true }, insight: { first: null, last: 7 / 12 } });
    const { called } = world.state.days.evening!;
    const { won } = world.state.seasons.winter!;
    phones.forEach((p, seat) => {
      expect(p.view!.deeds).toEqual({ deals: Number(won.includes(seat)), of: 1, quarters: called.some((c) => c.seat === seat) ? 4 : 0, held: 0, profit: 0, game: p.view!.tally!.score });
    });
  });

  it('with only one half of the work done is no success: the country has to stay in balance as well', () => {
    const world = new World({ clouds: false });
    const host = world.host();
    const phones = Array.from({ length: 12 }, (_, i) => world.join(`P${i}`));
    goTo(world, host, 'order:eagles/open');
    phones.forEach((p, i) => p.send({ t: 'bid', at: 'order:eagles/open', action: i % 2 ? 'less' : 'more', margin: 20, final: true }));
    goTo(world, host, 'hold:eagles/run');
    for (const p of phones) if (p.view!.tickets[0]?.action === 'less') p.send({ t: 'hold', down: true });
    goTo(world, host, 'result:eagles/show');
    const [hour] = host.view!.outcome!.hours;
    expect(hour).toMatchObject({ relief: hour!.need, counter: { done: 0 } });
    expect(host.view!.outcome!.ok).toBe(false);
    goTo(world, host, 'done:intra/show');
    expect(host.view!.level!.stars.delivered).toBe(false);
  });
});
