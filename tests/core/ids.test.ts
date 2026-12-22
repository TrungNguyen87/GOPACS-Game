import { describe, expect, it } from 'vitest';
import { cleanName, makeRoomCode, makeToken, normaliseRoomCode } from '../../src/core/ids';
import { Random } from '../../src/core/random';

describe('room codes', () => {
  it('survive a round trip through sloppy typing', () => {
    const r = new Random(1);
    for (let i = 0; i < 500; i++) {
      const code = makeRoomCode(() => r.next());
      expect(normaliseRoomCode(` ${code.toLowerCase().split('').join('-')} `)).toBe(code);
    }
  });
  it('rejects what cannot be a code', () => {
    for (const bad of ['', 'ABC', 'ABCDE', 'O0I1', '1234', '<b>x']) expect(normaliseRoomCode(bad)).toBeNull();
  });
});

describe('names', () => {
  it('removes control and invisible characters, collapses spaces, limits length', () => {
    expect(cleanName('  Anna\u0000\u200b   de  Vries ')).toBe('Anna de Vries');
    expect([...cleanName('x'.repeat(99))!].length).toBe(18);
    expect(cleanName('👷‍♀️ Trung')).toContain('Trung');
  });
  it('rejects empty and non-text input', () => {
    for (const bad of ['', '   ', '\u200b\u200e', 5, null, undefined, {}]) expect(cleanName(bad)).toBeNull();
  });
});

it('tokens are long and do not repeat', () => {
  const seen = new Set(Array.from({ length: 1000 }, makeToken));
  expect(seen.size).toBe(1000);
  for (const t of seen) expect(t).toMatch(/^[0-9a-f]{32}$/);
});

it('the random generator is reproducible and roughly uniform', () => {
  const a = new Random(42);
  const b = new Random(42);
  const counts = [0, 0, 0, 0, 0];
  for (let i = 0; i < 10000; i++) {
    const x = a.int(0, 4);
    expect(x).toBe(b.int(0, 4));
    counts[x]!++;
  }
  for (const c of counts) expect(Math.abs(c - 2000)).toBeLessThan(200);
});
