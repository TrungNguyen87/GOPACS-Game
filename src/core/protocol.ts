import type { Action } from './scenario';
import type { Parts } from './script';

export type Lang = 'en' | 'nl';

/** Everything a screen can send. `at` names the moment the sender was looking at, so a late tap never hits the next step. */
export type ClientMsg =
  // who am I
  | { t: 'host'; token: string }
  | { t: 'join'; token: string; name?: string }
  // the facilitator
  | { t: 'setup'; lang?: Lang; parts?: Partial<Parts> }
  | { t: 'next'; at: string }
  | { t: 'pause' }
  | { t: 'resume' }
  | { t: 'longer' }
  | { t: 'skip'; at: string }
  | { t: 'remove'; id: string }
  // a player
  /** In the lobby several questions are open at once; `q` says which one. */
  | { t: 'answer'; at: string; pick: number; q?: string }
  | { t: 'bid'; at: string; action: Action; margin: number; final: boolean }
  /** No bid or order from me this time. */
  | { t: 'out'; at: string }
  | { t: 'accept'; at: string }
  | { t: 'hold'; down: boolean }
  | { t: 'heard'; items: number[] }
  // the countdown on this screen ran out
  | { t: 'due' };

export type Refusal =
  /** No room with this code (any more). */
  | 'no-room'
  /** Wrong key for the big screen. */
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
  switch (t) {
    case 'host':
      return text(m.token, 64) ? { t, token: m.token } : null;
    case 'join':
      if (!text(m.token, 64)) return null;
      return typeof m.name === 'string' ? { t, token: m.token, name: m.name } : { t, token: m.token };
    case 'setup': {
      const parts: Partial<Parts> = {};
      const given = (typeof m.parts === 'object' && m.parts !== null ? m.parts : {}) as Fields;
      for (const key of ['winter2', 'summer', 'check'] as const) if (typeof given[key] === 'boolean') parts[key] = given[key];
      return { t, parts, ...(m.lang === 'en' || m.lang === 'nl' ? { lang: m.lang } : {}) };
    }
    case 'next':
    case 'skip':
    case 'accept':
    case 'out':
      return here ? { t, at } : null;
    case 'pause':
    case 'resume':
    case 'longer':
    case 'due':
      return { t };
    case 'remove':
      return text(m.id, 16) ? { t, id: m.id } : null;
    case 'answer':
      return here && whole(m.pick, 0, 9) ? { t, at, pick: m.pick, ...(text(m.q, 20) ? { q: m.q } : {}) } : null;
    case 'bid':
      return here && (m.action === 'less' || m.action === 'more') && whole(m.margin, 0, 1000) && typeof m.final === 'boolean'
        ? { t, at, action: m.action, margin: m.margin, final: m.final }
        : null;
    case 'hold':
      return typeof m.down === 'boolean' ? { t, down: m.down } : null;
    case 'heard':
      return Array.isArray(m.items) && m.items.length <= 4 && m.items.every((i) => whole(i, 0, 3)) ? { t, items: [...new Set(m.items as number[])] } : null;
    default:
      return null;
  }
}
