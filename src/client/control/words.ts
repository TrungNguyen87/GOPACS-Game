import { createContext } from 'preact';
import { useContext } from 'preact/hooks';
import type { Lang } from '../../core/protocol';
import { wordsEn, type Words } from './words.en';
import { wordsNl } from './words.nl';

export const WORDS: Record<Lang, Words> = { en: wordsEn, nl: wordsNl };
export const WordsContext = createContext<Words>(wordsEn);
export const useWords = (): Words => useContext(WordsContext);
