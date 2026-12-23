import type { Action } from './scenario';
import { PART_KEYS, type Jump, type Parts } from './script';
import type { Cover } from './state';

/** A sound that the game master makes on the big screen. */
export type Signal = 'bell' | 'test';

export type Lang = 'en' | 'nl';

/** The key for another control screen stands on a screen that others may see, so it works for one device and not for long. */
export const LENT_MS = 120_000;

/** Everything a screen can send. `at` names the moment the sender was looking at, so a late tap never hits the next step. */
export type ClientMsg =
  // who am I
  /** The control screen. A second device brings its own token and the key it was lent. */
  | { t: 'host'; token: string; key?: string }
  /** A big screen: may look, not touch. */
  | { t: 'watch' }
  | { t: 'join'; token: string; name?: string }
  // a big screen tells what the room really sees and hears, after every step
  | { t: 'seen'; at: string; visible: boolean; full: boolean; sound: boolean }
  // the game master
  | { t: 'setup'; lang?: Lang; parts?: Partial<Parts>; auto?: boolean; sound?: boolean }
  | { t: 'next'; at: string }
  | { t: 'pause' }
  | { t: 'resume' }
  /** 20 seconds more. `left`: what the sender saw on the clock, in milliseconds. */
  | { t: 'longer'; at: string; left: number }
  | { t: 'jump'; at: string; over: Jump }
  /** Show an earlier step once more on the big screen; null: back to the game. */
  | { t: 'look'; beat: string | null }
  /** Says which of the two, because another control screen may just have pressed the other one. */
  | { t: 'cover'; what: Cover; on: boolean }
  /** A sound on the big screen: a bell to get silence, or the test before the start. */
  | { t: 'signal'; what: Signal }
  /** This key opens one other control screen, for a short time. */
  | { t: 'lend'; key: string }
  /** From now on this is the only control screen. */
  | { t: 'reclaim' }
  | { t: 'remove'; id: string }
  // a player
  /** In the lobby several questions are open at once; `q` says which one. */
  | { t: 'answer'; at: string; pick: number; q?: string }
  | { t: 'bid'; at: string; action: Action; margin: number; final: boolean }
  /** No bid or order from me this time. */
  | { t: 'out'; at: string }
  | { t: 'accept'; at: string }
  /** Will the line hold? Asked of who has nothing to deliver. */
  | { t: 'guess'; at: string; holds: boolean }
  | { t: 'hold'; down: boolean }
  | { t: 'heard'; at: string; items: number[] }
  // the countdown on this screen ran out
  | { t: 'due' };

export type Refusal =
  /** No room with this code (any more). */
  | 'no-room'
  /** Wrong key for the control screen. */
  | 'token'
  /** Unknown phone: ask for a name. */
  | 'name'
  | 'full'
  | 'removed';

export type ServerMsg =
  | { t: 'view'; now: number; view: unknown }
  | { t: 'refused'; why: Refusal }
  | { t: 'gone' };

/** Longest message a client ever needs is far below this. */
const MAX_LENGTH = 600;

type Fields = Record<string, unknown>;

const text = (value: unknown, max: number): value is string => typeof value === 'string' && value.length > 0 && value.length <= max;
const whole = (value: unknown, lo: number, hi: number): value is number => Number.isInteger(value) && (value as number) >= lo && (value as number) <= hi;

/** Reads one message. Anything unexpected is dropped here, so the game only sees well-formed input. */
export function parseClientMsg(raw: unknown): ClientMsg | null {
  if (typeof raw !== 'string' || raw.length > MAX_LENGTH) return null;
  let m: Fields;
  try {
    m = JSON.parse(raw) as Fields;
  } catch {
    return null;
  }
  if (typeof m !== 'object' || m === null) return null;
  const { t, at } = m;
  const here = text(at, 60);
  const flag = (value: unknown): value is boolean => typeof value === 'boolean';
  switch (t) {
    case 'host':
      return text(m.token, 64) ? { t, token: m.token, ...(text(m.key, 64) ? { key: m.key } : {}) } : null;
    case 'watch':
    case 'pause':
    case 'resume':
    case 'reclaim':
    case 'due':
      return { t };
    case 'join':
      if (!text(m.token, 64)) return null;
      return typeof m.name === 'string' ? { t, token: m.token, name: m.name } : { t, token: m.token };
    case 'seen':
      return here && flag(m.visible) && flag(m.full) && flag(m.sound) ? { t, at, visible: m.visible, full: m.full, sound: m.sound } : null;
    case 'setup': {
      const parts: Partial<Parts> = {};
      const given = (typeof m.parts === 'object' && m.parts !== null ? m.parts : {}) as Fields;
      for (const key of PART_KEYS) if (flag(given[key])) parts[key] = given[key];
      return {
        t, parts,
        ...(m.lang === 'en' || m.lang === 'nl' ? { lang: m.lang } : {}),
        ...(flag(m.auto) ? { auto: m.auto } : {}),
        ...(flag(m.sound) ? { sound: m.sound } : {}),
      };
    }
    case 'longer':
      return here && whole(m.left, 0, 3_600_000) ? { t, at, left: m.left } : null;
    case 'jump':
      return here && (m.over === 'round' || m.over === 'level') ? { t, at, over: m.over } : null;
    case 'next':
    case 'accept':
    case 'out':
      return here ? { t, at } : null;
    case 'look':
      return m.beat === null || text(m.beat, 60) ? { t, beat: m.beat } : null;
    case 'cover':
      return (m.what === 'join' || m.what === 'break') && flag(m.on) ? { t, what: m.what, on: m.on } : null;
    case 'signal':
      return m.what === 'bell' || m.what === 'test' ? { t, what: m.what } : null;
    case 'lend':
      return text(m.key, 64) && m.key.length >= 16 ? { t, key: m.key } : null;
    case 'remove':
      return text(m.id, 16) ? { t, id: m.id } : null;
    case 'answer':
      return here && whole(m.pick, 0, 9) ? { t, at, pick: m.pick, ...(text(m.q, 20) ? { q: m.q } : {}) } : null;
    case 'bid':
      return here && (m.action === 'less' || m.action === 'more') && whole(m.margin, 0, 1000) && flag(m.final)
        ? { t, at, action: m.action, margin: m.margin, final: m.final }
        : null;
    case 'guess':
      return here && flag(m.holds) ? { t, at, holds: m.holds } : null;
    case 'hold':
      return flag(m.down) ? { t, down: m.down } : null;
    case 'heard':
      return here && Array.isArray(m.items) && m.items.length <= 4 && m.items.every((i) => whole(i, 0, 3)) ? { t, at, items: [...new Set(m.items as number[])] } : null;
    default:
      return null;
  }
}
