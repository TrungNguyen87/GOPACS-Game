import { describe, expect, it } from 'vitest';
import { parseClientMsg } from '../../src/core/protocol';
import { Random } from '../../src/core/random';

const parse = (value: unknown) => parseClientMsg(JSON.stringify(value));

describe('messages from phones', () => {
  it('pass through when they are well-formed', () => {
    for (const msg of [
      { t: 'host', token: 'abc' },
      { t: 'join', token: 'abc' },
      { t: 'join', token: 'abc', name: 'Anna' },
      { t: 'next', at: 'lobby/open' },
      { t: 'pause' },
      { t: 'longer', at: 'x/open', left: 12_000 },
      { t: 'due' },
      { t: 'answer', at: 'x/open', pick: 2 },
      { t: 'bid', at: 'x/open', action: 'more', margin: 30, final: true },
      { t: 'hold', down: true },
      { t: 'heard', at: 'explain/swap', items: [0, 3] },
      { t: 'guess', at: 'x/ready', holds: false },
      { t: 'watch' },
      { t: 'seen', at: 'x/open', visible: true, full: false, sound: true },
      { t: 'host', token: 'abc', key: 'def' },
      { t: 'setup', lang: 'nl', auto: true, sound: false, parts: { clouds: true, talk: false } },
      { t: 'jump', at: 'x/open', over: 'level' },
      { t: 'look', beat: 'award:winter' },
      { t: 'look', beat: null },
      { t: 'cover', what: 'join', on: true },
      { t: 'cover', what: 'break', on: false },
      { t: 'signal', what: 'bell' },
      { t: 'lend', key: '0123456789abcdef' },
      { t: 'reclaim' },
    ]) expect(parse(msg)).toEqual(msg);
  });

  it('lose everything that does not belong there', () => {
    expect(parse({ t: 'answer', at: 'x', pick: 1, admin: true, __proto__: { x: 1 } })).toEqual({ t: 'answer', at: 'x', pick: 1 });
    expect(parse({ t: 'setup', lang: 'fr', parts: { sunday: false, evil: true, check: 'yes' }, auto: 1 })).toEqual({ t: 'setup', parts: { sunday: false } });
    expect(parse({ t: 'heard', at: 'explain/last', items: [1, 1, 1] })).toEqual({ t: 'heard', at: 'explain/last', items: [1] });
  });

  it('are dropped when anything is wrong', () => {
    for (const bad of [
      null, 5, 'next', [], {}, { t: 'nonsense' }, { t: 'next' }, { t: 'next', at: 7 }, { t: 'answer', at: 'x', pick: -1 },
      { t: 'answer', at: 'x', pick: 1.5 }, { t: 'answer', at: 'x', pick: '1' }, { t: 'bid', at: 'x', action: 'steal', margin: 1, final: true },
      { t: 'bid', at: 'x', action: 'less', margin: 1e9, final: true }, { t: 'bid', at: 'x', action: 'less', margin: 10 }, { t: 'hold' },
      { t: 'heard', items: [1] }, { t: 'heard', at: 'explain/swap', items: [9] }, { t: 'heard', at: 'explain/swap', items: [0, 1, 2, 3, 0] }, { t: 'host', token: '' }, { t: 'join', token: 'x'.repeat(65) }, { t: 'jump', at: 'x', over: 'everything' }, { t: 'jump', over: 'level' },
      { t: 'longer' }, { t: 'longer', at: 'x' }, { t: 'longer', left: 5 }, { t: 'longer', at: 'x', left: -1 }, { t: 'longer', at: 'x', left: 0.5 }, { t: 'longer', at: 'x', left: 1e9 },
      { t: 'seen', at: 'x', visible: true }, { t: 'cover', what: 'x', on: true }, { t: 'cover', what: 'join' }, { t: 'cover', what: null, on: false }, { t: 'signal' }, { t: 'lend', key: 'short' }, { t: 'look' }, { t: 'guess', at: 'x' },
    ]) expect(parse(bad)).toBeNull();
    for (const raw of ['', '{', 'ping', undefined, new ArrayBuffer(4), 'x'.repeat(5000), `{"t":"join","token":"a","name":"${'n'.repeat(5000)}"}`]) expect(parseClientMsg(raw)).toBeNull();
  });

  it('never make the parser throw, whatever they are', () => {
    const r = new Random(1);
    const keys = ['t', 'at', 'pick', 'token', 'name', 'action', 'margin', 'final', 'down', 'items', 'parts', 'lang', 'id', 'over', 'what', 'beat', 'key', 'holds', 'left'];
    const values = [null, true, 0, -1, 1e99, '', 'host', 'join', 'setup', 'bid', 'answer', 'heard', 'look', 'cover', 'signal', 'lend', 'seen', 'guess', 'longer', 'less', [], [[]], {}, { sunday: 1 }];
    for (let i = 0; i < 5000; i++) {
      const msg = Object.fromEntries(Array.from({ length: r.int(0, 6) }, () => [r.pick(keys), r.pick(values)]));
      expect(() => parse(msg)).not.toThrow();
    }
  });
});
