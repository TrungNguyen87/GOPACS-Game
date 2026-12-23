import type { Lang } from '../../core/protocol';
import type { Facts } from '../../core/view';
import { cuesEn } from './cues.en';
import { cuesNl } from './cues.nl';

/**
 * What the game master needs at one step, so that nobody has to turn round to the big
 * screen or remember the guide. The names are the same in the timeline, on the Next button,
 * in the run sheet and in the printed guide.
 */
export interface Cue {
  name: string;
  /** To say out loud, in one or two sentences, with the numbers of this room. */
  say: string | ((f: Facts) => string);
  /** What to look at, in the room or on this screen. */
  watch?: string;
  /** Instead of `watch`, when the first vote was so clear that there was no second one. */
  agreed?: string;
  /** What would give something away, or teach something wrong. */
  dont?: string;
  /** Questions that people ask at this step. */
  asks?: readonly { q: string; a: string }[];
}

/** By step, as `at` in the views. */
export type Cues = Readonly<Record<string, Cue>>;

export const CUES: Record<Lang, Cues> = { en: cuesEn, nl: cuesNl };

export const nameOf = (lang: Lang, at: string): string => CUES[lang][at]?.name ?? at;
