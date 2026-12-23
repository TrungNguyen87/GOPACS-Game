import { renderToString } from 'preact-render-to-string';
import { describe, expect, it } from 'vitest';
import { PhoneScreen } from '../../src/client/phone/phone';
import type { Session } from '../../src/client/session';
import { CAREFUL } from '../../src/core/bots';
import type { Lang } from '../../src/core/protocol';
import { Random } from '../../src/core/random';
import type { PlayerView } from '../../src/core/view';
import { ALL, autoplay, goTo, World, type Screen } from './world';

/** What people read on their phone after they have done something. */

Object.assign(globalThis, { matchMedia: () => ({ matches: true }) });

function read(phone: Screen<PlayerView>, lang: Lang = 'en'): string {
  const session: Session<PlayerView> = { view: phone.view, status: 'open', refused: null, send: () => undefined, serverNow: () => phone.world.now };
  const html = renderToString(<PhoneScreen session={session} lang={lang} onLang={() => undefined} />);
  return html.replace(/<[^>]*>/g, ' ').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ');
}

function room(n: number) {
  const world = new World(ALL);
  const host = world.host();
  return { world, host, phones: Array.from({ length: n }, (_, i) => world.join(`P${i}`)) };
}

describe('the answer to a question', () => {
  it('is never right under a cross without a word: first what you said, then the right answer', () => {
    const { world, host, phones: [anna, bram, cato] } = room(3);
    goTo(world, host, 'question:early/open');
    anna!.send({ t: 'answer', at: 'question:early/open', pick: 1 });
    bram!.send({ t: 'answer', at: 'question:early/open', pick: 0 });
    goTo(world, host, 'debate:late/open');
    anna!.send({ t: 'answer', at: 'debate:late/open', pick: 1 });
    bram!.send({ t: 'answer', at: 'debate:late/open', pick: 0 });
    goTo(world, host, 'debate:late/shown');
    expect(read(anna!)).toMatch(/Not right You said: B\. No A Right answer: Yes, MW for MW Everybody .* you said: No\. That was right then\. \+10 points for taking part/);
    expect(read(anna!, 'nl')).toMatch(/Helaas Jij zei: B\. Nee A Het goede antwoord: Ja, MW voor MW .* zei je: Nee\. Dat was toen goed\. \+10 punten/);
    expect(read(bram!)).toMatch(/Right! A Yes, MW for MW Everybody .* you said: Yes\. The right answer then was No\. \+50 points/);
    expect(read(bram!)).not.toContain('You said');
    expect(read(cato!)).toMatch(/No answer this time A Right answer: Yes, MW for MW .* 0 points/);
  });

  it('that came before somebody walked in does not count, and the phone says so', () => {
    const { world, host, phones: [anna] } = room(2);
    goTo(world, host, 'question:early/open');
    anna!.send({ t: 'answer', at: 'question:early/open', pick: 1 });
    goTo(world, host, 'question:early/shown');
    const late = world.join('Late');
    world.pass(200);
    // The first thing they see are their customers, and what this level is about.
    expect(late.view!.ask!.points).toBeNull();
    expect(late.view!.tally).toBeNull();
    goTo(world, host, 'result:evening/show');
    expect(late.view!.tally).toMatchObject({ items: late.view!.earnings!.length > 0 ? 1 : 0 });
  });
});

describe('a second vote', () => {
  it('is not needed: when time is up, the phone says that the first one counts', () => {
    const { world, host, phones: [anna, bram, cato] } = room(3);
    goTo(world, host, 'debate:late/open');
    anna!.send({ t: 'answer', at: 'debate:late/open', pick: 1 });
    bram!.send({ t: 'answer', at: 'debate:late/open', pick: 1 });
    goTo(world, host, 'debate:late/again');
    bram!.send({ t: 'answer', at: 'debate:late/again', pick: 0 });
    expect(read(anna!)).not.toContain('counts');
    world.pass(60_000);
    expect(host.view).toMatchObject({ at: 'debate:late/again', over: true });
    expect(read(anna!)).toContain('Your first vote counts.');
    expect(read(anna!, 'nl')).toContain('Je eerste stem telt.');
    expect(read(bram!)).not.toMatch(/counts|No answer/);
    expect(read(cato!)).toContain('No answer this time');
    goTo(world, host, 'debate:late/shown');
    expect(read(anna!)).toMatch(/Not right You said: B\. No/);
  });
});

describe('a price', () => {
  it('is only a bid once it is signed, or when time is up', () => {
    const { world, host, phones: [anna, bram] } = room(2);
    const at = 'auction:winter/open';
    goTo(world, host, at);
    const bid = (p: Screen<PlayerView>, final: boolean) => p.send({ t: 'bid', at, action: 'less', margin: 20, final });
    bid(anna!, false);
    bid(bram!, true);
    expect(read(anna!)).toContain('Not signed yet.');
    expect(read(anna!)).not.toContain('bid made');
    expect(read(bram!)).toContain('Signed');
    expect([anna!.view!.waiting, bram!.view!.waiting]).toEqual([null, 'less']);
    world.pass(80_000);
    expect(host.view!.over).toBe(true);
    expect(anna!.view!.waiting).toBe('less');
    // And it stays one until the room hears who has a contract.
    goTo(world, host, 'question:cheapest/open');
    expect([anna!.view!.waiting, bram!.view!.waiting]).toEqual(['less', 'less']);
    expect(read(anna!)).toContain('bid made');
  });

  it('below zero is money for whoever uses more, also when too few others joined in', () => {
    // Without companies of the computer, or those would place orders too.
    const { world, host, phones: [anna, bram, cato] } = room(12);
    const at = 'order:eagles/open';
    goTo(world, host, at);
    anna!.send({ t: 'bid', at, action: 'more', margin: 0, final: true });
    bram!.send({ t: 'bid', at, action: 'less', margin: 0, final: true });
    goTo(world, host, 'match:eagles/both');
    expect(anna!.view!.order!.chosen).toBe(true);
    expect(anna!.view!.order!.limit).toBeLessThan(0);
    for (const p of [anna!, bram!, cato!]) expect(read(p)).not.toMatch(/−€/);
    expect(read(anna!)).toMatch(/you could even have been paid €\d+ for using more/);
    expect(read(anna!, 'nl')).toMatch(/je had zelfs €\s?\d+ kunnen krijgen om meer te verbruiken/);
  });
});

describe('the moment before the match', () => {
  it('only speaks of an order to whoever has one', () => {
    const { world, host, phones: [anna, bram, cato] } = room(12);
    const at = 'order:eagles/open';
    goTo(world, host, at);
    anna!.send({ t: 'bid', at, action: 'more', margin: 0, final: true });
    bram!.send({ t: 'out', at });
    goTo(world, host, 'match:eagles/inside');
    expect(read(anna!)).toContain('In a moment you see whether your order is used.');
    expect(read(anna!, 'nl')).toContain('Zo meteen zie je of je order wordt gebruikt.');
    for (const p of [bram!, cato!]) expect(read(p) + read(p, 'nl')).not.toMatch(/your order|je order/);
  });
});

describe('whoever comes in later', () => {
  /** The first `n` people all take part; twelve of them leave no company to the computer. */
  function game(n: number) {
    const { world, host, phones } = room(n);
    const all = (at: string, action: 'less' | 'more') => {
      goTo(world, host, at);
      phones.forEach((p, i) => p.send({ t: 'bid', at, action: at.startsWith('order') && i % 2 ? 'more' : action, margin: 20, final: true }));
    };
    return { world, host, all };
  }

  it('reads that it was over, or what the computer had done, and nothing about a price that was not theirs', () => {
    for (const [n, winter, eagles] of [
      [12, /No contract You came in too late for this auction\. Later in the game you can take part\./, /You placed no order You came in too late for that\./],
      [1, /(You have a contract!|No contract) .*The computer did this before you came in\. It does not count for your score\./, /Your order is (not )?used.*The computer did this before you came in\./],
    ] as const) {
      const { world, host, all } = game(n);
      all('auction:winter/open', 'less');
      goTo(world, host, 'question:cheapest/open');
      const first = world.join('First');
      goTo(world, host, 'award:winter/show');
      const texts = [read(first)];
      expect(texts[0]).toMatch(winter);
      all('order:eagles/open', 'less');
      goTo(world, host, 'match:eagles/inside');
      const second = world.join('Second');
      goTo(world, host, 'match:eagles/both');
      texts.push(read(second));
      expect(texts[1]).toMatch(eagles);
      for (const text of texts) expect(text).not.toMatch(/You (did not bid|asked|offered|could)|would have been accepted|nothing to earn|only an example/);
      expect(read(second, 'nl')).toContain(n === 1 ? 'De computer deed dit voordat je binnenkwam.' : 'Daarvoor kwam je te laat binnen.');
    }
  });

  it('during the auction reads what was possible, and that it does not count', () => {
    const { world, host, all } = game(12);
    all('auction:winter/open', 'less');
    const late = Array.from({ length: 6 }, (_, i) => world.join(`Late ${i}`));
    goTo(world, host, 'award:winter/show');
    const seen = new Set<boolean>();
    for (const phone of late) {
      const { limit, own } = phone.view!.contract!;
      const text = read(phone);
      expect(text).toContain(limit! > own ? `You did not bid The price on your screen was only an example. A price of €${limit} would have been accepted.` : 'With your customers there was nothing to earn.');
      expect(text).toContain('This one does not count for your score.');
      seen.add(limit! > own);
    }
    expect(seen.size).toBe(2);
  });
});

describe('the listeners', () => {
  it('answer once per turn, also when somebody tapped too early', () => {
    const { world, host, phones: [anna, bram] } = room(2);
    goTo(world, host, 'explain/swap');
    expect(read(anna!)).toContain('Only for listeners, on the right.');
    // Not their turn yet, but nothing stops them.
    for (const p of [anna!, bram!]) p.send({ t: 'heard', at: 'explain/swap', items: [0, 1, 2, 3] });
    expect(read(anna!)).toContain('Thank you');
    anna!.send({ t: 'heard', at: 'explain/last', items: [] });
    expect(world.state.heard.last).toEqual({});
    goTo(world, host, 'explain/last');
    expect(read(anna!)).toContain('Only for listeners, on the left.');
    anna!.send({ t: 'heard', at: 'explain/last', items: [2] });
    // Marked, but the clock stopped before it was sent.
    bram!.send({ t: 'heard', at: 'explain/swap', items: [0] });
    goTo(world, host, 'explain/shown');
    expect(host.view!.heard).toEqual({ part: [2 / 3, 1 / 3, 2 / 3, 1 / 3], listeners: 3 });
  });
});

describe('the meter on a phone', () => {
  const amount = (x: string) => Number(x.replace('−', '-').replace(/[€,]/g, ''));

  it('says what delivering brought, and where the profit comes from', () => {
    const world = new World(ALL);
    const host = world.host();
    const phones = Array.from({ length: 12 }, (_, i) => {
      const phone = world.join(`P${i}`);
      autoplay(phone, new Random(i + 1), i % 3 === 0 ? { ...CAREFUL, holds: 0.6 } : CAREFUL);
      return phone;
    });
    const seen = { contract: 0, sell: 0, buy: 0, part: 0, idle: 0 };
    for (const day of ['evening', 'tennet', 'sunday', 'eagles', 'frost', 'clouds']) {
      goTo(world, host, `result:${day}/show`);
      for (const phone of phones) {
        const text = read(phone);
        const { earnings, delivered } = phone.view!;
        if (earnings!.length === 0) {
          expect(delivered).toBeNull();
          expect(text).toMatch(/You predicted it! .* \+10 points|You had predicted something else\. .* 0 points|You had nothing to deliver/);
          seen.idle++;
          continue;
        }
        const quarters = earnings!.flatMap((e) => e.quarters);
        const share = quarters.filter(Boolean).length / quarters.length;
        expect(delivered).toBe(Math.round(50 * share));
        expect(text).toContain(share > 0 ? `+${delivered} points for delivering` : ' 0 points ');
        // Do the sum that is on the screen, the way a player would.
        const sum = /Profit for your customers: (−?€[\d,]+) ([\d.]+) MWh × \((.*?)\)/.exec(text)!;
        const total = [...sum[3]!.matchAll(/([−+] )?€([\d,]+)/g)].reduce((x, [, sign, n]) => x + (sign === '− ' ? -1 : 1) * amount(n!), 0);
        expect(Math.round(Number(sum[2]) * total), text).toBe(amount(sum[1]!));
        seen[earnings![0]!.why !== 'redispatch' ? 'contract' : earnings![0]!.action === 'less' ? 'sell' : 'buy']++;
        if (share < 1) seen.part++;
      }
    }
    for (const [kind, times] of Object.entries(seen)) expect(times, kind).toBeGreaterThan(0);
  });
});
