import { describe, expect, it } from 'vitest';
import { Random } from '../../src/core/random';
import { CAREFUL, RANDOM, SILENT, type Style } from '../../src/core/bots';
import { pairOfSeat } from '../../src/core/customers';
import { DAY_IDS, DAYS, helpingMove, MOVES, placeFor, type DayId } from '../../src/core/scenario';
import { buildScript, LENGTHS, minutesOf, PART_KEYS, SECTIONS, type Parts } from '../../src/core/script';
import type { ControlView, PlayerView, ScreenView } from '../../src/core/view';
import { ALL, autoplay, goTo, playThrough, watchThrough, World, type Screen } from './world';

function game(players: number, seed: number, style: (i: number) => Style = () => RANDOM, parts: Partial<Parts> = ALL) {
  const world = new World(parts);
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
function checkEverything(world: World, host: ControlView, phones: Screen<PlayerView>[]) {
  const s = world.state;
  expect(noBadNumbers(world.runner.room.view('host:1'))).toBe(true);
  expect(JSON.stringify(host)).not.toMatch(SECRET);

  for (const phone of phones) {
    if (phone.closed || !phone.view) continue;
    const view = world.runner.room.view(phone.actor!) as PlayerView;
    expect(noBadNumbers(view)).toBe(true);
    // The phone has the latest version, except for the clock-free fields checked here.
    expect(phone.view.at).toBe(host.at);
    expect(JSON.stringify(phone.view)).not.toMatch(SECRET);
    if (phone.view.ask && phone.view.stage !== 'shown') expect(phone.view.ask.right).toBeNull();
    // Points are for the pauses, not for while people decide.
    expect(view.tally !== null).toBe(['result', 'done', 'final', 'debrief', 'reality'].includes(view.kind));
  }
  checkWall(world.runner.room.view('screen') as ScreenView, world.runner.room.view('host:1') as ControlView);
  expect(host.tanks !== null).toBe(host.kind === 'order');
  if (host.chart && host.facts) {
    // What the texts say about the cable is what the chart shows.
    expect(host.chart.limit).toBe(host.facts.cable);
    expect(host.facts.cable).toBe(40 * Math.round(host.facts.companies / 10));
    if (!host.day) expect(Math.max(...host.chart.hours)).toBe(host.facts.cable + host.facts.call);
  }

  const sum = (fills: { mw: number }[]) => fills.reduce((t, f) => t + f.mw, 0);
  for (const [id, day] of Object.entries(s.days)) {
    expect(sum(day.called)).toBe(day.callMw);
    // Before 12:00 a contract, after it an order: never both on one day.
    if (DAYS[id as DayId].level === 'ahead') {
      expect(day).toMatchObject({ orders: {}, match: null, links: [] });
      expect(day.callMw).toBeLessThanOrEqual(day.needMw);
    }
    else expect(day).toMatchObject({ callMw: 0, called: [] });
    if (!day.match) continue;
    const { match } = day;
    expect(sum(match.sells)).toBe(match.mw);
    expect(sum(match.buys)).toBe(match.mw);
    expect(match.spread).toBe(match.sellValue - match.buyValue);
    expect(match.mw + match.unsolvedMw).toBe(day.needMw);
    expect(match.buys.concat(match.sells).some((f) => f.offerId === 'blocked')).toBe(false);
  }
}

/** Everybody who knows the code can open a big screen, so it may not know more than the room. */
function checkWall(wall: ScreenView, control: ControlView) {
  const { me, auto, rest, waiting, peek, next, jumps, screens, played, shows, again, guessed, controls, lentUntil, ...same } = JSON.parse(JSON.stringify(control)) as ControlView;
  // Names only while the room waits for them, and nothing that leads from a price to a person.
  const people = ['lobby', 'warmup'].includes(wall.kind) ? same.people : [];
  expect(JSON.parse(JSON.stringify(wall))).toEqual({ ...same, people, role: 'screen' });
  expect(JSON.stringify(wall)).not.toMatch(/"s\d+"/);
  if (wall.ask && wall.stage !== 'shown') expect(wall.ask).toMatchObject({ right: null, counts: null, before: null, after: null });
  if (wall.kind === 'debate' && wall.stage === 'open') expect(wall.ask!.earlier).toBeNull();
  if (wall.kind === 'who' && wall.stage === 'open') expect(wall.taps).toBeNull();
  if (wall.kind === 'auction' || wall.kind === 'order') expect([wall.bids, wall.sells, wall.buys]).toEqual([null, null, null]);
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
    expect(beats).toEqual(buildScript(ALL).map((b) => b.id));
    const { review } = seen.find((v) => v.kind === 'final')!;
    expect(review!.days.map((d) => d.day)).toEqual(DAY_IDS);
    // The closing review is the sum of the days as the room saw them, and each level is half of that.
    const days = seen.filter((v) => v.kind === 'result');
    for (const level of ['ahead', 'intra'] as const) {
      const outcomes = days.filter((v) => v.section === level).map((v) => v.outcome!);
      const bill = review!.bills[level];
      // A contract is paid for what the meter saw; redispatch as it was agreed.
      const mwh = outcomes.map((o) => (level === 'ahead' ? o.metered : o.agreed.mwh));
      expect(bill?.mwh ?? 0).toBeCloseTo(mwh.reduce((sum, x) => sum + x, 0));
      expect(bill?.paid ?? 0).toBeCloseTo(outcomes.reduce((sum, o) => sum + o.bill, 0));
    }
    const [ahead, intra] = seen.filter((v) => v.kind === 'done').map((v) => v.level!);
    expect([...ahead!.rounds, ...intra!.rounds]).toEqual(review!.days);
    expect([ahead!.level, ahead!.bill, intra!.level, intra!.bill]).toEqual(['ahead', review!.bills.ahead, 'intra', review!.bills.intra]);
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

  it.each([0, 1, 3, 12, 40])('goes on by itself with %i players, from the start to the closing talk', (n) => {
    const { world, host, phones } = game(n, n + 300);
    const seen = watchThrough(world, host, (view) => checkEverything(world, view, phones));
    const beats = buildScript(ALL).map((b) => b.id);
    expect([...new Set(seen.map((v) => v.beat))]).toEqual(beats.slice(1, beats.indexOf('debrief') + 1));
    expect(seen.every((v) => v.itself && !v.over)).toBe(true);
    // Nobody can say how long people want to talk, so there it waits.
    world.pass(3600_000);
    expect(host.view).toMatchObject({ at: 'debrief/clocks', endsAt: null });
    while (host.view!.next) {
      host.send({ t: 'next', at: host.view!.at });
      world.pass(200);
    }
    expect(host.view).toMatchObject({ kind: 'reality', endsAt: null, next: null });
  });

  it('survives a server restart at any moment', () => {
    const { world, host, phones } = game(14, 7, () => CAREFUL);
    let n = 0;
    playThrough(world, host, (view) => {
      checkEverything(world, view, phones);
      if (n++ % 2 === 0) {
        const before = world.runner.room.view('host:1') as ControlView;
        world.restart();
        const after = world.runner.room.view('host:1') as ControlView;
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

describe('the timeline', () => {
  it('is in this order', () => {
    const lines = SECTIONS.map((section) => buildScript(ALL).filter((b) => b.section === section).map((b) => `${b.id}/${b.stages.map((x) => x.id).join('+')}`));
    expect(lines).toEqual([
      ['lobby/open', 'warmup/story+cook+letgo+dark', 'meet/show'],
      [
        'level:ahead/show', 'who:winter/open+shown', 'auction:winter/request+open', 'question:cheapest/open+shown', 'award:winter/show',
        'call:evening/ring+shown', 'question:early/open+shown', 'hold:evening/ready+run', 'result:evening/show',
        'call:tennet/tennet+ring+shown', 'question:latest/open+shown', 'hold:tennet/ready+run', 'result:tennet/show',
        'story:summer/show', 'auction:summer/request+open', 'award:summer/show', 'call:sunday/ring+shown', 'hold:sunday/ready+run', 'result:sunday/show',
        'done:ahead/show',
      ],
      [
        // The room has to find out by itself what is different now, so the goal of this level comes after the debate.
        'gate/show', 'surprise:eagles/show', 'debate:late/open+talk+again+shown', 'level:intra/show',
        'order:eagles/example+open', 'match:eagles/inside+both', 'question:spread/open+shown', 'hold:eagles/ready+run', 'result:eagles/show',
        'surprise:frost/show', 'order:frost/open', 'question:noord/open+shown', 'match:frost/both', 'hold:frost/ready+run', 'result:frost/show',
        'surprise:clouds/show', 'order:clouds/open', 'match:clouds/both', 'hold:clouds/ready+run', 'result:clouds/show',
        'done:intra/show',
      ],
      [
        'again:place/open+shown', 'again:contract/open+shown', 'again:opposite/open+shown', 'explain/ready+first+swap+second+last+shown', 'final/room+names',
        'debrief/clocks+clocks-answer+choice+money+money-answer+auction+auction-answer+bill+bill-answer+left', 'reality/show',
      ],
    ]);
  });

  it('tells for every step how long it takes, except where the game has to wait for people', () => {
    const endless = buildScript(ALL).filter((b) => b.stages.some((x) => x.seconds === undefined && x.read === undefined)).map((b) => b.id);
    expect(endless).toEqual(['lobby', 'debrief', 'reality']);
  });

  it.each([
    { tennet: false, sunday: false, frost: false, clouds: false, check: false, talk: false },
    { tennet: true, sunday: false, frost: false, clouds: true, check: true, talk: false },
    { tennet: false, sunday: true, frost: true, clouds: false, check: false, talk: true },
  ])('can be made shorter: %o', (parts) => {
    const { world, host, phones } = game(8, 9, undefined, parts);
    world.pass(200);
    expect(host.view!.parts).toEqual(parts);
    const seen = playThrough(world, host, (view) => checkEverything(world, view, phones));
    expect([...new Set(seen.map((v) => v.beat))]).toEqual(buildScript(parts).map((b) => b.id));
  });

  it('works in every combination of parts', () => {
    const every = Array.from({ length: 64 }, (_, n) => Object.fromEntries(PART_KEYS.map((key, i) => [key, (n & (1 << i)) > 0])) as unknown as Parts);
    for (const parts of every) {
      const { world, host, phones } = game(3, 11, () => CAREFUL, parts);
      const seen = playThrough(world, host, (view) => {
        for (const phone of phones) expect(phone.view!.at).toBe(view.at);
      });
      expect([...new Set(seen.map((v) => v.beat))], JSON.stringify(parts)).toEqual(buildScript(parts).map((b) => b.id));
      expect(noBadNumbers(seen.at(-1))).toBe(true);
    }
  });

  it('starts with a game of three quarters of an hour', () => {
    const world = new World();
    const host = world.host();
    world.pass(200);
    expect(host.view!.parts).toEqual(LENGTHS[45]);
    // Without coming in and without the closing talk.
    expect([35, 45, 60].map((n) => minutesOf(buildScript(LENGTHS[n as 35 | 45 | 60])))).toEqual([17, 24, 27]);
  });

  it('can still be changed while playing, but only what is still to come', () => {
    const { world, host } = game(3, 1, undefined, LENGTHS[45]);
    goTo(world, host, 'question:early/open');
    host.send({ t: 'setup', parts: { sunday: false, tennet: true, frost: true } });
    world.pass(200);
    expect(host.view).toMatchObject({ at: 'question:early/open', parts: { sunday: false, tennet: true, frost: true } });
    goTo(world, host, 'result:tennet/show');
    // This round has been played, so the switch does nothing any more.
    host.send({ t: 'setup', parts: { tennet: false } });
    host.send({ t: 'setup', parts: { frost: false } });
    world.pass(200);
    expect(host.view).toMatchObject({ at: 'result:tennet/show', parts: { tennet: true, frost: false }, next: 'done:ahead/show' });
    playThrough(world, host);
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
    goTo(world, host, 'result:evening/show');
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
