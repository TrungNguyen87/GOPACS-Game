import { describe, expect, it } from 'vitest';
import { Random } from '../../src/core/random';
import { CAREFUL, RANDOM, SILENT, type Style } from '../../src/core/bots';
import { pairOfSeat } from '../../src/core/customers';
import { DAYS, helpingMove, MOVES, placeFor, SEASONS, type DayId } from '../../src/core/scenario';
import { buildScript, ALL_PARTS } from '../../src/core/script';
import type { HostView, PlayerView } from '../../src/core/view';
import { autoplay, goTo, playThrough, World, type Screen } from './world';

function game(players: number, seed: number, style: (i: number) => Style = () => RANDOM) {
  const world = new World();
  const host = world.host();
  const random = new Random(seed * 7919);
  const phones: Screen<PlayerView>[] = [];
  for (let i = 0; i < players; i++) {
    const phone = world.join(`Player ${i + 1}`);
    autoplay(phone, random, style(i));
    phones.push(phone);
  }
  world.pass(1000);
  return { world, host, phones, random };
}

/** All tokens in these tests look like this. */
const SECRET = /token-|host-secret/;

/** Everything that must hold at every moment of every game. */
function checkEverything(world: World, host: HostView, phones: Screen<PlayerView>[]) {
  const s = world.state;
  expect(noBadNumbers(world.runner.room.view('host'))).toBe(true);
  expect(JSON.stringify(host)).not.toMatch(SECRET);

  for (const phone of phones) {
    if (phone.closed || !phone.view) continue;
    const view = world.runner.room.view(phone.actor!) as PlayerView;
    expect(noBadNumbers(view)).toBe(true);
    // The phone has the latest version, except for the clock-free fields checked here.
    expect(phone.view.at).toBe(host.at);
    expect(JSON.stringify(phone.view)).not.toMatch(SECRET);
    if (phone.view.ask && !['shown', 'show'].includes(phone.view.stage)) expect(phone.view.ask.right).toBeNull();
    // Points are for the pauses, not for while people decide.
    expect(view.tally !== null).toBe(['result', 'final', 'debrief', 'reality'].includes(view.kind));
  }
  expect(host.tanks !== null).toBe(host.kind === 'order');
  if (host.chart && host.facts) {
    // What the texts say about the cable is what the chart shows.
    expect(host.chart.limit).toBe(host.facts.cable);
    expect(host.facts.cable).toBe(40 * Math.round(host.facts.companies / 10));
    if (!host.day) expect(Math.max(...host.chart.hours)).toBe(host.facts.cable + host.facts.call);
  }

  for (const [id, day] of Object.entries(s.days)) {
    if (!day?.match) continue;
    const { match } = day;
    const sum = (fills: { mw: number }[]) => fills.reduce((t, f) => t + f.mw, 0);
    expect(sum(match.sells)).toBe(match.mw);
    expect(sum(match.buys)).toBe(match.mw);
    expect(match.spread).toBe(match.sellValue - match.buyValue);
    expect(match.mw + match.unsolvedMw).toBe(day.needMw);
    expect(day.called.reduce((t, c) => t + c.mw, 0)).toBe(day.callMw);
    // Nobody delivers twice in one hour, and a called customer is not sold again.
    for (const c of day.called) expect(day.orders[c.seat]?.action).not.toBe(SEASONS[DAYS[id as DayId].season].action);
    expect(match.buys.concat(match.sells).some((f) => f.offerId === 'blocked')).toBe(false);
  }
}

function noBadNumbers(value: unknown): boolean {
  if (typeof value === 'number') return Number.isFinite(value);
  if (Array.isArray(value)) return value.every(noBadNumbers);
  if (value && typeof value === 'object') return Object.values(value).every(noBadNumbers);
  return true;
}

describe('a complete game', () => {
  it.each([1, 2, 3, 5, 9, 10, 11, 17, 24, 30, 47, 60, 100])('works from start to finish with %i players', (n) => {
    const { world, host, phones } = game(n, n + 100);
    const seen = playThrough(world, host, (view) => checkEverything(world, view, phones));
    // Every beat of the script was shown, in order.
    const beats = [...new Set(seen.map((v) => v.beat))];
    expect(beats).toEqual(buildScript(ALL_PARTS).map((b) => b.id));
    const { review } = host.view!.kind === 'reality' ? seen.find((v) => v.kind === 'final')! : host.view!;
    expect(review!.days.map((d) => d.day)).toEqual(['winter1', 'winter2', 'summer']);
    // The closing review is the sum of the days as the room saw them.
    const days = seen.filter((v) => v.kind === 'result').map((v) => v.outcome!);
    expect(review!.contractBill).toBeCloseTo(days.reduce((sum, d) => sum + d.contractBill, 0));
    expect(review!.redispatchBill).toBeCloseTo(days.reduce((sum, d) => sum + d.redispatchBill, 0));
    for (const phone of phones) {
      const { market, know, deliver, score } = phone.view!.tally!;
      expect(score).toBe(Math.round((100 * (market.got + know.got + deliver.got)) / (market.of + know.of + deliver.of)));
      expect(score).toBeGreaterThanOrEqual(0);
      expect(score).toBeLessThanOrEqual(100);
    }
  });

  it('can be finished without any phone at all', () => {
    const { world, host } = game(0, 5);
    const seen = playThrough(world, host, (view) => checkEverything(world, view, []));
    expect(seen.at(-1)!.kind).toBe('reality');
  });

  it('can be finished when nobody touches the phone', () => {
    const { world, host, phones } = game(12, 6, () => SILENT);
    playThrough(world, host, (view) => checkEverything(world, view, phones));
    for (const phone of phones) expect(phone.view!.tally!.know.got).toBe(0);
  });

  it('survives a server restart at any moment', () => {
    const { world, host, phones } = game(14, 7, () => CAREFUL);
    let n = 0;
    playThrough(world, host, (view) => {
      checkEverything(world, view, phones);
      if (n++ % 2 === 0) {
        const before = world.runner.room.view('host') as HostView;
        world.restart();
        const after = world.runner.room.view('host') as HostView;
        expect({ ...after, people: [] }).toEqual({ ...before, people: [] });
        // The next message of anybody brings all screens up to date again.
        host.send({ t: 'due' });
      }
    });
  });

  it('gives the same result for the same seed', () => {
    const [a, b] = [1, 2].map(() => {
      const { world, host } = game(13, 42);
      return JSON.stringify(playThrough(world, host).at(-1)) + world.saved;
    });
    expect(a).toBe(b);
  });
});

describe('parts of the game', () => {
  it('are in this order', () => {
    expect(buildScript(ALL_PARTS).map((b) => `${b.id}/${b.stages.map((x) => x.id).join('-')}`)).toEqual([
      'lobby/open', 'warmup/story-cook-letgo-dark', 'meet/show',
      'who:winter/open-shown', 'auction:winter/open', 'question:cheapest/open-shown', 'award:winter/show',
      'call:winter1/ring-shown', 'question:early/open-shown', 'gate:winter1/gate-surprise', 'debate:late/open-talk-again-shown',
      'order:winter1/example-open', 'match:winter1/inside-both', 'question:spread/open-shown', 'hold:winter1/partners-run', 'result:winter1/show',
      'call:winter2/tennet-ring', 'question:latest/open-shown', 'gate:winter2/surprise', 'order:winter2/open',
      'question:noord/open-shown', 'match:winter2/both', 'hold:winter2/partners-run', 'result:winter2/show',
      'story:summer/show', 'auction:summer/open', 'award:summer/show', 'call:summer/ring-shown', 'gate:summer/surprise',
      'order:summer/open', 'match:summer/both', 'hold:summer/partners-run', 'result:summer/show',
      'again:place/open-shown', 'again:contract/open-shown', 'again:opposite/open-shown',
      'explain/ready-first-swap-second-last-shown', 'final/room-names', 'debrief/clocks-money-auction-choice-bill-left', 'reality/show',
    ]);
  });

  it.each([
    { winter2: false, summer: false, check: false },
    { winter2: true, summer: false, check: true },
    { winter2: false, summer: true, check: false },
  ])('can be left out: %o', (parts) => {
    const { world, host, phones } = game(8, 9);
    host.send({ t: 'setup', parts });
    world.pass(200);
    expect(host.view!.parts).toEqual(parts);
    const seen = playThrough(world, host, (view) => checkEverything(world, view, phones));
    expect([...new Set(seen.map((v) => v.beat))]).toEqual(buildScript(parts).map((b) => b.id));
  });

  it('shows a shorter estimate for a shorter game', () => {
    const { world, host } = game(3, 1);
    const long = host.view!.minutes;
    host.send({ t: 'setup', parts: { winter2: false, summer: false } });
    world.pass(200);
    expect(host.view!.minutes).toBeLessThan(long);
    expect(host.view!.minutes).toBeGreaterThan(15);
  });
});

describe('winter and summer', () => {
  it('need the opposite from the same two customers', () => {
    expect(placeFor('winter', 'less')).toBe('kadijk');
    expect(placeFor('summer', 'less')).toBe('hemweg');
    expect(MOVES[helpingMove('winter')]).toEqual({ place: 'kadijk', action: 'less' });
    expect(MOVES[helpingMove('summer')]).toEqual({ place: 'kadijk', action: 'more' });
  });

  it('have the same cable, also when more people have come in since', () => {
    const { world, host } = game(10, 1);
    goTo(world, host, 'result:winter1/show');
    const { cable } = host.view!.facts!;
    for (let i = 0; i < 15; i++) world.join(`Late ${i}`);
    goTo(world, host, 'auction:summer/open');
    expect(host.view!.facts).toMatchObject({ cable, companies: 25, request: 25 });
  });

  it('give the cheap customer in Kadijk to somebody else', () => {
    for (let seat = 0; seat < 12; seat++) {
      const [winter, summer] = [pairOfSeat(seat, 'winter'), pairOfSeat(seat, 'summer')];
      expect(summer.kadijk).toMatchObject({ kind: winter.kadijk.kind, mw: winter.kadijk.mw });
      expect(winter.kadijk.cost + summer.kadijk.cost).toBe(110);
      expect(winter.kadijk.cost + winter.hemweg.cost).toBe(110);
    }
  });
});
