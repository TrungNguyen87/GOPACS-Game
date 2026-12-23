import { readFileSync } from 'node:fs';
import { Marked, type Tokens } from 'marked';
import type { Plugin } from 'vite';

/**
 * The guides in docs/ are also pages of the game itself, so that players can read them on
 * their phone and nobody needs access to the repository. One source, two places.
 */
export const GUIDE_PAGES = [
  { file: 'PLAYERS.md', path: 'players', lang: 'en' },
  { file: 'SPELERS.md', path: 'spelers', lang: 'nl' },
  { file: 'GAME-MASTER.md', path: 'game-master', lang: 'en' },
  { file: 'SPELLEIDER.md', path: 'spelleider', lang: 'nl' },
] as const;

const DOCS = new URL('../docs/', import.meta.url);
const WORDS = {
  en: { game: 'To the game', print: 'Print or save as PDF', contents: 'In this guide' },
  nl: { game: 'Naar het spel', print: 'Afdrukken of bewaren als pdf', contents: 'In deze handleiding' },
};

const slug = (text: string): string => text.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const plain = (html: string): string => html.replace(/<[^>]+>/g, '');

/** One guide as a page: `template` is guide.html as Vite built it, with the style sheet and the fonts. */
export function guidePage(template: string, markdown: string, lang: 'en' | 'nl'): { html: string; images: string[] } {
  const images: string[] = [];
  const chapters: { id: string; text: string }[] = [];
  let title = '';
  const marked = new Marked({
    gfm: true,
    renderer: {
      heading({ tokens, depth }: Tokens.Heading) {
        const html = this.parser.parseInline(tokens);
        const text = plain(html);
        const id = slug(text);
        if (depth === 1) title = text;
        const level = /^Level ([12])\b/.exec(text)?.[1];
        const look = level ? `level-${level}` : depth === 2 && chapters.at(-1)?.text.startsWith('Level 2') ? 'after-levels' : '';
        if (depth === 2) chapters.push({ id, text });
        return `<h${depth} id="${id}"${look && ` class="${look}"`}>${html}</h${depth}>\n`;
      },
      // A link to another file of the repository only works there, unless that file is a page here too.
      link({ href, tokens }: Tokens.Link) {
        const html = this.parser.parseInline(tokens);
        if (/^https?:/.test(href)) return `<a href="${href}">${html}</a>`;
        const page = GUIDE_PAGES.find((p) => p.file === href);
        return page ? `<a href="/${page.path}">${html}</a>` : html;
      },
      // Only bold words: a small heading, which on paper has to stay with what follows.
      paragraph({ tokens }: Tokens.Paragraph) {
        const small = tokens.length === 1 && tokens[0]!.type === 'strong';
        return `<p${small ? ' class="small-heading"' : ''}>${this.parser.parseInline(tokens)}</p>\n`;
      },
      image({ href, text }: Tokens.Image) {
        images.push(href);
        return `<img src="/${href}" alt="${text}">`;
      },
      // On a phone every row becomes a card, and then the name of the column has to be with the cell.
      table({ header, rows }: Tokens.Table) {
        const heads = header.map((cell) => this.parser.parseInline(cell.tokens));
        const wide = heads.length > 2 ? ' class="wide"' : '';
        const row = (cells: Tokens.TableCell[]) => cells.map((cell, i) => `<td data-h="${plain(heads[i]!)}">${this.parser.parseInline(cell.tokens)}</td>`).join('');
        return `<table${wide}><thead><tr>${heads.map((h) => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${row(r)}</tr>`).join('\n')}</tbody></table>\n`;
      },
    },
  });
  const body = marked.parse(markdown, { async: false });
  const w = WORDS[lang];
  // A short guide needs no list of chapters.
  const contents = chapters.length > 8 ? `<nav class="contents" aria-label="${w.contents}"><b>${w.contents}</b><ol>${chapters.map((c) => `<li><a href="#${c.id}">${c.text}</a></li>`).join('')}</ol></nav>` : '';
  const html = template
    .replace('lang="en"', `lang="${lang}"`)
    .replace('GUIDE_TITLE', () => title)
    .replace('GUIDE_GAME', w.game)
    .replace('GUIDE_PRINT', w.print)
    // The list of chapters comes after the introduction, before the first chapter.
    .replace('GUIDE_BODY', () => (contents ? body.replace('<h2', () => `${contents}<h2`) : body));
  return { html, images };
}

export function guides(): Plugin {
  return {
    name: 'guides',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const template = bundle['guide.html'];
      if (template?.type !== 'asset') throw new Error('guide.html is missing from the build');
      delete bundle['guide.html'];
      const images = new Set<string>();
      for (const { file, path, lang } of GUIDE_PAGES) {
        const page = guidePage(String(template.source), readFileSync(new URL(file, DOCS), 'utf8'), lang);
        for (const image of page.images) images.add(image);
        this.emitFile({ type: 'asset', fileName: `${path}.html`, source: page.html });
      }
      for (const image of images) this.emitFile({ type: 'asset', fileName: image, source: readFileSync(new URL(image, DOCS)) });
    },
  };
}
