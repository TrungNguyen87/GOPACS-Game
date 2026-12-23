import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { guidePage, GUIDE_PAGES } from '../../scripts/guides';
import { nameOf } from '../../src/client/control/cues';
import { wordsEn } from '../../src/client/control/words.en';
import { wordsNl } from '../../src/client/control/words.nl';
import { GUIDES } from '../../src/client/landing';
import { TEXTS } from '../../src/client/text/lang';
import { PAIRS, type CustomerKind } from '../../src/core/customers';
import type { Lang } from '../../src/core/protocol';
import { buildScript } from '../../src/core/script';
import { ALL } from './world';

const DOCS = new URL('../../docs/', import.meta.url);
const read = (file: string): string => readFileSync(new URL(file, DOCS), 'utf8').replace(/\s+/g, ' ');
const lines = (file: string): string[] => readFileSync(new URL(file, DOCS), 'utf8').split('\n');
const MASTER = { en: 'GAME-MASTER.md', nl: 'SPELLEIDER.md' } as const;
const PLAYERS = { en: 'PLAYERS.md', nl: 'SPELERS.md' } as const;
const WORDS = { en: wordsEn, nl: wordsNl };
const LANGS: Lang[] = ['en', 'nl'];

describe('the guides', () => {
  it.each(LANGS)('%s: the guide for players lists every customer, what it can do and what that costs', (lang) => {
    const or = lang === 'en' ? 'or' : 'of';
    // The winter cards. A kind of customer can come with more than one cost, or in two sizes.
    const cards = new Map<CustomerKind, Map<number, number[]>>();
    for (const { kind, mw, cost } of PAIRS.flatMap((p) => [p.kadijk, p.hemweg])) {
      const sizes = cards.get(kind) ?? new Map<number, number[]>();
      cards.set(kind, sizes.set(mw, [...(sizes.get(mw) ?? []), cost]));
    }
    const text = read(PLAYERS[lang]);
    for (const [kind, sizes] of cards) {
      // A long word on a phone has soft hyphens; in a guide it does not.
      const [name, less, more] = (['name', 'less', 'more'] as const).map((k) => TEXTS[lang].customer[kind][k].replaceAll('\u00ad', ''));
      const price = [...sizes].map(([mw, costs]) => `${mw} MW, ${costs.map((x) => `€${x}`).join(` ${or} `)}`).join(`, ${or} `);
      expect(text).toContain(`| **${name}** | ${less} | ${more} | ${price} |`);
    }
  });

  it.each(LANGS)('%s: the guide for the game master has every step, in the order and with the name of the control screen', (lang) => {
    const text = read(MASTER[lang]);
    let from = 0;
    for (const beat of buildScript(ALL)) {
      for (const stage of beat.stages) {
        const at = `${beat.id}/${stage.id}`;
        const found = text.indexOf(`**${nameOf(lang, at)}`, from);
        expect(found, `${at}: “${nameOf(lang, at)}”`).toBeGreaterThan(-1);
        from = found + 2;
      }
    }
  });

  it.each(LANGS)('%s: names buttons and warnings as they are on the screens', (lang) => {
    const w = WORDS[lang];
    const L = TEXTS[lang].landing;
    const master = read(MASTER[lang]);
    for (const word of [L.start, L.screen, L.demo, w.lend.h, w.lend.show, w.wall.open, w.mode.hand, w.mode.auto, w.next.next, w.pause, w.longer, w.more, w.sheet.finish, w.sheet.round, w.part.tennet]) {
      expect(master).toContain(`*${word}*`);
    }
    for (const word of Object.values(TEXTS[lang].wall.done.stars)) expect(master).toContain(`| ${word} |`);
    for (const lesson of TEXTS[lang].lessons) expect(master).toContain(lesson.text.replace(/\u00a0/g, ' '));
    expect(read(PLAYERS[lang])).toContain(TEXTS[lang].phone.hold.tap);
  });

  it.each(LANGS)('%s: the guide for players keeps the answers for the last page', (lang) => {
    const [before, after] = read(PLAYERS[lang]).split(' --- ');
    // Hemweg is on the other side of the city, and that is no secret.
    const secret = lang === 'en' ? /balance|redispatch|elsewhere|other side/i : /balans|redispatch|ergens anders|aan de andere kant(?! van de stad)/i;
    expect(before).not.toMatch(secret);
    expect(after).toMatch(secret);
  });

  it.each([[PLAYERS.en, PLAYERS.nl], [MASTER.en, MASTER.nl]])('%s and %s have the same parts and the same numbers', (en, nl) => {
    const shape = (file: string) => lines(file).filter((l) => /^(#|\||\d\. |- |>|!)/.test(l)).map((l) => (l.startsWith('|') ? `|${l.split('|').length}` : /^(#+|\d\.|.)/.exec(l)![0]));
    // A quotation is as long as its lines, and those are not the same in two languages.
    const joined = (file: string) => shape(file).filter((x, i, all) => !(x === '>' && all[i - 1] === '>'));
    expect(joined(nl)).toEqual(joined(en));
    const numbers = (file: string) => read(file).replace(/\]\([^)]*\)/g, ']').split(' ## ').map((part) => (part.match(/\d+(:\d\d)?/g) ?? []).sort());
    expect(numbers(nl)).toEqual(numbers(en));
  });

  it('are pages of the game, with working links and pictures', () => {
    const paths = GUIDE_PAGES.map((p) => `/${p.path}`);
    for (const lang of LANGS) expect(paths).toEqual(expect.arrayContaining(Object.values(GUIDES[lang])));
    for (const { file, lang } of GUIDE_PAGES) {
      const { html, images } = guidePage('<html lang="en"><title>GUIDE_TITLE</title>GUIDE_GAME GUIDE_PRINT GUIDE_BODY', readFileSync(new URL(file, DOCS), 'utf8'), lang);
      expect(html).toContain(`<html lang="${lang}"><title>`);
      expect(html).not.toMatch(/GUIDE_|\.md"/);
      expect(images.length).toBeGreaterThan(0);
      for (const image of images) expect(existsSync(new URL(image, DOCS)), image).toBe(true);
      for (const [, id] of html.matchAll(/href="#([^"]+)"/g)) expect(html).toContain(`id="${id}"`);
    }
  });

  it('keep a small heading with what follows, and no other paragraph', () => {
    const { html } = guidePage('GUIDE_BODY', '**What you do**\n\nPress **Start** twice.', 'en');
    expect(html).toBe('<p class="small-heading"><strong>What you do</strong></p>\n<p>Press <strong>Start</strong> twice.</p>\n');
  });
});
