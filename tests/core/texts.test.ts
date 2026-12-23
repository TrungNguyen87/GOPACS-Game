import { describe, expect, it } from 'vitest';
import { cuesEn } from '../../src/client/control/cues.en';
import { cuesNl } from '../../src/client/control/cues.nl';
import { wordsEn } from '../../src/client/control/words.en';
import { wordsNl } from '../../src/client/control/words.nl';
import { en } from '../../src/client/text/en';
import { nl } from '../../src/client/text/nl';
import type { Facts } from '../../src/core/view';

/**
 * The compiler makes sure that every text exists in both languages. These tests make sure
 * that both languages also say it with the same numbers, names and lists.
 */

type Fn = (...args: unknown[]) => unknown;

/** Every text of both languages next to each other. */
function* pairs(a: unknown, b: unknown, path: string): Generator<{ path: string; a: unknown; b: unknown }> {
  if (typeof a !== 'object' || a === null) yield { path, a, b };
  else for (const key of new Set([...Object.keys(a), ...Object.keys(b as object)])) yield* pairs((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key], path ? `${path}.${key}` : key);
}
const ALL = [
  ...[...pairs(en, nl, '')].filter(({ path }) => !path.startsWith('f.')),
  ...pairs(wordsEn, wordsNl, 'control'),
  ...pairs(cuesEn, cuesNl, 'cue'),
];
const FIXED = ALL.filter((p): p is { path: string; a: string; b: string } => typeof p.a === 'string');
const MADE = ALL.filter((p): p is { path: string; a: Fn; b: Fn } => typeof p.a === 'function');

/** Something that is a name in a sentence and a number in a calculation. */
const value = (name: string, number: number) => ({ toString: () => name, valueOf: () => number });
const NUMBERS = [41, 52, 63, 74];
const FACTS: Facts = { companies: 20, cable: 81, power: 152, request: 23, minHours: 1, call: 14, need: 9, sells: 2110, buys: 730, blockedPrice: 185, decoyPrice: 45, decoyHours: 0.25, supposed: false, contractPrice: 96 };

const say = (f: Fn, args: unknown[]): string => {
  const said = f(...args);
  return Array.isArray(said) ? said.join(' | ') : String(said);
};
/** Finds arguments that this text can work with. */
function argumentsFor(f: Fn): unknown[] {
  const plain = Array.from({ length: f.length }, (_, i) => value(`Name${'ABCD'[i]}`, NUMBERS[i]!));
  for (const args of [plain, [FACTS], [['NameA', 'NameB']], [[{ key: 'NameA', before: 'NameB', after: 'NameC' }]]]) {
    try {
      if (!/undefined|NaN|\[object/.test(say(f, args))) return args;
    } catch { /* another kind of argument, then */ }
  }
  throw new Error('no arguments found');
}
/** Does the text change when this argument changes? */
const OTHERS = [value('NameX', 97), 'less', 'more', 'winter', 'summer', 1, 0, -20];
function matters(f: Fn, args: unknown[], i: number): boolean {
  const base = say(f, args);
  return OTHERS.some((other) => say(f, args.with(i, other)) !== base);
}

/** All numbers that are written in a text itself, so not those that are filled in. */
const digits = (text: string) => (text.match(/\d+([.,:]\d+)*/g) ?? []).filter((n) => !NUMBERS.includes(Number(n))).map((n) => n.replace(/[.,]/g, '')).sort();

describe('both languages', () => {
  it('has texts to compare', () => {
    expect(FIXED.length).toBeGreaterThan(300);
    expect(MADE.length).toBeGreaterThan(60);
  });

  it('have the same texts, and lists of the same length', () => {
    for (const { path, a, b } of ALL) expect(typeof b, path).toBe(typeof a);
  });

  it('leave nothing empty in only one language', () => {
    for (const { path, a, b } of FIXED) expect(b === '', path).toBe(a === '');
  });

  it('mention the same numbers', () => {
    for (const { path, a, b } of FIXED) expect(digits(b), path).toEqual(digits(a));
    for (const { path, a, b } of MADE) expect(digits(say(b, argumentsFor(b))), path).toEqual(digits(say(a, argumentsFor(a))));
  });

  it('use the same information in every sentence that is put together', () => {
    for (const { path, a, b } of MADE) {
      const args = argumentsFor(a);
      if (args[0] === FACTS) {
        const uses = (f: Fn) => Object.keys(FACTS).filter((key) => say(f, [{ ...FACTS, [key]: 5 }]) !== say(f, [FACTS]) || say(f, [{ ...FACTS, [key]: -5 }]) !== say(f, [FACTS]));
        expect(uses(b), path).toEqual(uses(a));
      } else if (!Array.isArray(args[0])) {
        args.forEach((_, i) => expect(matters(b, args.slice(0, b.length), i) && i < b.length, `${path}, argument ${i + 1}`).toBe(matters(a, args, i)));
      }
    }
  });

  it('keep a number and its unit on one line, and use real quotation marks', () => {
    const texts = [...FIXED.flatMap((p) => [p.a, p.b]), ...MADE.flatMap((p) => [say(p.a, argumentsFor(p.a)), say(p.b, argumentsFor(p.b))])];
    for (const text of texts) {
      expect(text).not.toMatch(/\d MW/);
      expect(text).not.toMatch(/["']| {2}|^ | $/);
    }
  });
});
