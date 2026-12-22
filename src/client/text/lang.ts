import { recall, remember } from '../storage';

export type Lang = 'en' | 'nl';
export const LANGS: readonly Lang[] = ['en', 'nl'];

export function isLang(value: unknown): value is Lang {
  return value === 'en' || value === 'nl';
}

/** What this person chose earlier, otherwise `fallback`, otherwise the browser's language. */
export function startLang(fallback?: unknown): Lang {
  const chosen = recall('lang');
  if (isLang(chosen)) return chosen;
  if (isLang(fallback)) return fallback;
  return navigator.language.toLowerCase().startsWith('nl') ? 'nl' : 'en';
}

export function chooseLang(lang: Lang): void {
  remember('lang', lang);
}
