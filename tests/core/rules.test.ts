import { describe, expect, it } from 'vitest';
import { CAREFUL } from '../../src/core/bots';
import { HOUR_MS, hourStart } from '../../src/core/engine';
import { Random } from '../../src/core/random';
import { DAYS, placeFor } from '../../src/core/scenario';
import { bidPoints } from '../../src/core/score';
import { MARGIN } from '../../src/core/state';
import type { HostView, PlayerView } from '../../src/core/view';
import { autoplay, goTo, playThrough, World, type Screen } from './world';

/** A game with one person. The seat decides which two customers they have; there are twelve pairs. */
function single(seat = 0): { world: World; host: Screen<HostView>; anna: Screen<PlayerView> } {
  const world = new World();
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
    goTo(world, host, 'call:summer/shown');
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
    expect(anna.view!.bid!.now).toMatchObject({ final: false, out: false });
  });

  it('takes what the slider shows when time is up', () => {
    const { world, host, anna } = single();
    goTo(world, host, 'auction:winter/open');
    anna.send(contractBid(70, false));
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
    expect(host.view!.bids!.filter((b) => b.taken > 0).map((b) => b.id)).toEqual(world.state.seasons.winter!.won.map((seat) => `s${seat}`));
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
      expect(r).toMatchObject({ limit: most, free: false });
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
  it('reaches a person on the first day, whatever their customer costs, and can only be accepted', () => {
    for (let seat = 0; seat < 12; seat++) {
      const { world, host, anna } = single(seat);
      goTo(world, host, 'auction:winter/open');
      anna.send(contractBid(0, true));
      goTo(world, host, 'call:winter1/ring');
      expect(anna.view!.ringing).toBe('operator');
      goTo(world, host, 'call:winter1/shown');
      // Silence is acceptance as well.
      expect(anna.view!.ringing).toBeNull();
      expect(world.state.days.winter1!.accepted).toContain(seat);
      expect(anna.view!.tickets).toMatchObject([{ why: 'contract', hour: 20, action: 'less' }]);
    }
  });

  it('can come twice: first TenneT, then the own operator with the complete list', () => {
    const { world, host, anna } = single();
    const bram = world.join('Bram');
    goTo(world, host, 'auction:winter/open');
    anna.send(contractBid(0, true));
    bram.send({ t: 'out', at: 'auction:winter/open' });
    goTo(world, host, 'call:winter2/tennet');
    // Who has no call has nothing to accept.
    bram.send({ t: 'accept', at: 'call:winter2/tennet' });
    expect(bram.view).toMatchObject({ ringing: null, tickets: [] });
    expect(world.state.days.winter2!.accepted).not.toContain(1);
    expect(anna.view!.ringing).toBe('tennet');
    expect(anna.view!.tickets.map((t) => t.hour)).toEqual([18]);
    anna.send({ t: 'accept', at: 'call:winter2/tennet' });
    expect(anna.view!.ringing).toBeNull();
    goTo(world, host, 'call:winter2/ring');
    expect(anna.view!.ringing).toBe('operator');
    expect(anna.view!.tickets.map((t) => t.hour)).toEqual([18, 20]);
    anna.send({ t: 'accept', at: 'call:winter2/ring' });
    expect(anna.view!.ringing).toBeNull();
  });
});

describe('nobody has to join in', () => {
  it('and staying out of redispatch leaves the MW to others', () => {
    const { world, host, anna } = single();
    goTo(world, host, 'order:winter2/open');
    const at = 'order:winter2/open';
    anna.send({ t: 'bid', at, action: 'more', margin: 0, final: true });
    anna.send({ t: 'out', at });
    world.pass(300);
    expect(host.view!.done).toEqual({ n: 1, of: 1 });
    goTo(world, host, 'match:winter2/both');
    expect(world.state.days.winter2!.orders[0]).toBeUndefined();
    // The phone shows what would have been possible; that chance was there, so it counts.
    expect(anna.view!.order).toMatchObject({ price: null, chosen: false, filled: 0 });
    expect(anna.view!.tickets.some((t) => t.why === 'redispatch')).toBe(false);
  });

  it('and who stays out stays out, also when the phone is switched off after that', () => {
    const { world, host, anna } = single();
    goTo(world, host, 'auction:winter/open');
    anna.send({ t: 'out', at: 'auction:winter/open' });
    goTo(world, host, 'order:winter1/open');
    anna.send({ t: 'out', at: 'order:winter1/open' });
    anna.close();
    goTo(world, host, 'match:winter1/both');
    expect(world.state.seasons.winter!.bids[0]).toBeUndefined();
    expect(world.state.days.winter1!.orders[0]).toBeUndefined();
  });
});

describe('what the operator pays', () => {
  it('adds up when everybody holds: per hour, per company and in the closing review', () => {
    const world = new World();
    const host = world.host();
    const random = new Random(3);
    const phones = Array.from({ length: 12 }, (_, i) => world.join(`P${i}`));
    for (const p of phones) autoplay(p, random, CAREFUL);
    const calls: number[] = [];
    let review: HostView['review'] = null;
    playThrough(world, host, (view) => {
      if (view.kind === 'final') ({ review } = view);
      if (view.kind !== 'result') return;
      const { needMw, callMw, match, called } = world.state.days[view.day!]!;
      const { outcome } = view;
      expect(outcome).toMatchObject({ ok: true, unsolved: 0, redispatchBill: match!.spread });
      expect(outcome!.metered).toBe(outcome!.promised);
      // Two different numbers, so that they cannot be swapped without anybody noticing.
      expect(needMw).not.toBe(callMw);
      expect(outcome!.hours.map((h) => [h.need, h.relief])).toEqual(DAYS[view.day!].hours.map(({ why }) => (why === 'redispatch' ? [needMw, needMw] : [callMw, callMw])));
      const hours = DAYS[view.day!].hours.filter(({ why }) => why !== 'redispatch').length;
      const { bids } = world.state.seasons[view.season!]!;
      expect(outcome!.contractMwh).toBe(hours * callMw);
      expect(outcome!.contractBill).toBe(hours * called.reduce((sum, c) => sum + c.mw * bids[c.seat]!.price, 0));
      calls.push(outcome!.contractBill);
      for (const p of phones) {
        for (const e of p.view!.earnings!) {
          // Sold power was bought the day before for 150; a call is only about the customer's own cost.
          const customer = p.view!.pair[placeFor(view.season!, e.action)].cost;
          const own = e.why !== 'redispatch' ? customer : e.action === 'less' ? 150 + customer : 150 - customer;
          expect(e).toMatchObject({ own, profit: e.mw * (e.action === 'more' && e.why === 'redispatch' ? own - e.price : e.price - own) });
        }
      }
    });
    expect(calls).toHaveLength(3);
    expect(review!.contractBill).toBe(calls.reduce((a, b) => a + b));
    // Bought on the day itself, the same MWh would have been dearer.
    expect(review!.withoutContracts).toBeGreaterThan(review!.contractBill);
  });

  it('is the agreed difference for redispatch, and for a contract only what the meter saw', () => {
    const world = new World();
    const host = world.host();
    const phones = Array.from({ length: 12 }, (_, i) => world.join(`P${i}`));
    goTo(world, host, 'auction:winter/open');
    for (const p of phones) p.send(contractBid(20, true));
    goTo(world, host, 'order:winter1/open');
    phones.forEach((p, i) => p.send({ t: 'bid', at: 'order:winter1/open', action: i % 2 === 0 ? 'less' : 'more', margin: 20, final: true }));
    // Nobody touches the button.
    goTo(world, host, 'result:winter1/show');
    const { match } = world.state.days.winter1!;
    expect(match!.spread).toBeGreaterThan(0);
    expect(host.view!.outcome).toMatchObject({ ok: false, metered: 0, contractBill: 0, redispatchBill: match!.spread });
  });
});

describe('a room where nobody offers the other side', () => {
  it('solves nothing, and says so to the people who did offer', () => {
    const world = new World();
    const host = world.host();
    const phones = Array.from({ length: 12 }, (_, i) => world.join(`P${i}`));
    goTo(world, host, 'order:winter1/open');
    for (const p of phones) p.send({ t: 'bid', at: 'order:winter1/open', action: 'more', margin: 10, final: true });
    goTo(world, host, 'match:winter1/both');
    expect(phones[0]!.view!.order).toMatchObject({ action: 'more', chosen: false, tied: false, limit: null, points: null });
    goTo(world, host, 'result:winter1/show');
    expect(host.view!.outcome).toMatchObject({ ok: false, unsolved: 5, redispatchBill: 0 });
  });
});

describe('a phone tells afterwards', () => {
  const at = 'order:winter1/open';
  function twelve(act: (phone: Screen<PlayerView>, seat: number) => void) {
    const world = new World();
    const host = world.host();
    const phones = Array.from({ length: 12 }, (_, i) => world.join(`P${i}`));
    goTo(world, host, at);
    phones.forEach(act);
    goTo(world, host, 'match:winter1/both');
    return { phones, match: world.state.days.winter1!.match! };
  }

  it('that any price would have won, when there was too little without this one', () => {
    const { phones } = twelve((p, seat) => p.send({ t: 'bid', at, action: seat === 0 ? 'less' : 'more', margin: 30, final: true }));
    const { price, limit, chosen, free, points } = phones[0]!.view!.order!;
    expect({ chosen, free, points }).toEqual({ chosen: true, free: true, points: 100 });
    expect(limit).toBe(price);
    expect(phones.slice(1).some((p) => p.view!.order!.free)).toBe(false);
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
    goTo(world, host, 'order:winter2/open');
    const { choices } = anna.view!.bid!;
    const free = choices.find((c) => !c.busy)!;
    const order = (margin: number, final: boolean) => ({ t: 'bid', at: 'order:winter2/open', action: free.action, margin, final });
    anna.send(order(20, true));
    anna.send(order(50, true));
    expect(world.state.days.winter2!.orders[0]).toMatchObject({ margin: 50, price: free.action === 'less' ? free.own + 50 : free.own - 50 });
  });

  it('start on the second day with the prices that just won on the first', () => {
    const { world, host, anna } = single();
    // Somebody whose first order this is gets advice instead.
    goTo(world, host, 'order:winter1/open');
    expect(anna.view!.bid).toMatchObject({ yesterday: null, advice: expect.any(String) });
    anna.send({ t: 'bid', at: 'order:winter1/open', action: anna.view!.bid!.advice, margin: 90, final: true });
    goTo(world, host, 'match:winter1/both');
    const { sells, buys } = world.state.days.winter1!.match!;
    const [sold, bought] = [sells, buys].map((side) => side.map((f) => f.price));
    expect(new Set([...sold!, ...bought!]).size).toBeGreaterThan(2);
    goTo(world, host, 'order:winter2/open');
    expect(anna.view!.bid!.yesterday).toEqual({ less: Math.max(...sold!), more: Math.min(...bought!) });
  });

  it('are not possible for a customer that is already called', () => {
    const { world, host, anna } = single();
    goTo(world, host, 'auction:winter/open');
    anna.send(contractBid(0, true));
    goTo(world, host, 'order:winter1/open');
    expect(anna.view!.bid!.choices).toMatchObject([{ action: 'less', busy: true }, { action: 'more', busy: false }]);
    expect(anna.view!.bid!.advice).toBe('more');
    anna.send({ t: 'bid', at: 'order:winter1/open', action: 'less', margin: 0, final: true });
    expect(world.state.days.winter1!.orders[0]).toBeUndefined();
    anna.send({ t: 'bid', at: 'order:winter1/open', action: 'more', margin: 0, final: true });
    expect(world.state.days.winter1!.orders[0]).toMatchObject({ action: 'more' });
  });

  it('cost the operator the difference between both sides, and the best bid from a full district is refused', () => {
    const { world, host } = single();
    goTo(world, host, 'question:noord/open');
    expect(host.view!.buys![0]).toMatchObject({ id: 'blocked', blocked: null, taken: 0 });
    expect(host.view!.buys!.every((b) => b.taken === 0)).toBe(true);
    goTo(world, host, 'match:winter2/both');
    const { sells, buys, facts } = host.view!;
    const value = (list: typeof sells) => list!.reduce((sum, b) => sum + b.taken * b.price, 0);
    expect(facts).toMatchObject({ sells: value(sells), buys: value(buys) });
    expect(buys![0]).toMatchObject({ id: 'blocked', blocked: 'noord', taken: 0 });
  });

  it('show no result on any screen before the match', () => {
    const { world, host, anna } = single();
    goTo(world, host, 'order:winter1/open');
    anna.send({ t: 'bid', at: 'order:winter1/open', action: 'more', margin: 10, final: true });
    world.pass(300);
    expect(host.view).toMatchObject({ sells: null, buys: null, facts: { sells: 0, buys: 0 } });
    goTo(world, host, 'match:winter1/inside');
    expect(anna.view!.order).toBeNull();
    goTo(world, host, 'match:winter1/both');
    expect(anna.view!.order).not.toBeNull();
  });
});

describe('holding the line', () => {
  function atRun() {
    const game = single();
    goTo(game.world, game.host, 'auction:winter/open');
    game.anna.send(contractBid(0, true));
    goTo(game.world, game.host, 'hold:winter1/run');
    const start = game.world.state.days.winter1!.startsAt!;
    const until = (t: number) => game.world.pass(t - game.world.now);
    /** What the meter saw in the evening hour, for example "1100". */
    const read = () => {
      goTo(game.world, game.host, 'result:winter1/show');
      return game.world.state.days.winter1!.meter![0]!.slice(4).map(Number).join('');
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
    const phones = ['Anna', 'Bram', 'Cato', 'Daan', 'Emma', 'Finn'].map((name) => world.join(name));
    for (const p of phones) autoplay(p, random, CAREFUL);
    goTo(world, host, 'hold:winter1/partners');
    const { links } = world.state.days.winter1!;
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
    goTo(world, host, 'result:winter1/show');
    expect(host.view!.outcome!.hours[1]!.relief).toBeCloseTo(read.relief);
  });

  it('does not reward pressing from the very beginning without looking', () => {
    const { world, host, anna } = single();
    goTo(world, host, 'auction:winter/open');
    anna.send(contractBid(0, true));
    goTo(world, host, 'order:winter1/open');
    // Far too greedy: not chosen, so only the evening hour of the contract is left.
    anna.send({ t: 'bid', at: 'order:winter1/open', action: 'more', margin: MARGIN.max, final: true });
    goTo(world, host, 'hold:winter1/run');
    expect(anna.view!.hold!.hours.map((h) => h.mine)).toEqual([false, true]);
    anna.send({ t: 'hold', down: true });
    goTo(world, host, 'result:winter1/show');
    expect(world.state.days.winter1!.meter![0]).not.toContain(true);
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
    // The phone keeps reporting while the finger is down.
    anna.send({ t: 'hold', down: true });
    until(evening + HOUR_MS);
    anna.send({ t: 'hold', down: false });
    expect(read()).toBe('0111');
  });
});
