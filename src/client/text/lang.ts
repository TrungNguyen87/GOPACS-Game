import { createContext } from 'preact';
import { useContext, useEffect } from 'preact/hooks';
import type { Lang } from '../../core/protocol';
import { recall, remember } from '../storage';
import { en, type Texts } from './en';
import { nl } from './nl';

export type { Lang, Texts };
export const TEXTS: Record<Lang, Texts> = { en, nl };

/** The texts of this screen. Every phone has its own language. */
export const TextContext = createContext<Texts>(en);
export const useT = (): Texts => useContext(TextContext);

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

/** The page itself speaks the language too: its tab, screen readers and hyphenation. */
export function usePageLang(lang: Lang): void {
  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = TEXTS[lang].title;
  }, [lang]);
}
