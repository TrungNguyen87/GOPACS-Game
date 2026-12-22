/**
 * Letters that are easy to read from a projector and to say out loud. No vowels, so a
 * code never spells a word, and no digits, so nobody mixes up O and 0.
 */
const CODE_LETTERS = 'CFGHJKMNPRTVWXY';

/** Abbreviations nobody wants on a big screen (English and Dutch). */
const UNWANTED = /NGGR|KNKR|FCK|KKK|HTLR|CNT|TRNS|MGGT/;

export const CODE_LENGTH = 4;

/** Four-letter room code, for example "KVTM". `random` returns a number in [0, 1). */
export function makeRoomCode(random: () => number): string {
  let code: string;
  do {
    code = '';
    for (let i = 0; i < CODE_LENGTH; i++) code += CODE_LETTERS[Math.floor(random() * CODE_LETTERS.length)];
  } while (UNWANTED.test(code));
  return code;
}

/** Upper-cases and strips anything a player may type by accident. Returns null when it cannot be a room code. */
export function normaliseRoomCode(input: string): string | null {
  const code = input.toUpperCase().replace(/[^A-Z]/g, '');
  return code.length === CODE_LENGTH && [...code].every((c) => CODE_LETTERS.includes(c)) ? code : null;
}

/**
 * Secret token (128 bits, hex). Uses getRandomValues rather than randomUUID because
 * randomUUID does not exist on plain-HTTP pages, which is how phones reach a laptop on the same Wi-Fi.
 */
export function makeToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export const MAX_NAME_LENGTH = 18;

/** Makes a display name safe and tidy. Returns null when nothing printable is left. */
export function cleanName(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const name = input
    .normalize('NFC')
    .replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
  const short = [...name].slice(0, MAX_NAME_LENGTH).join('').trim();
  return short.length > 0 ? short : null;
}
