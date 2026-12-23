import type { ComponentChild } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { describe, expect, it } from 'vitest';
import { ControlScreen } from '../../src/client/control/control';
import { nameOf } from '../../src/client/control/cues';
import { inWords } from '../../src/client/control/summary';
import { WORDS } from '../../src/client/control/words';
import { wordsEn } from '../../src/client/control/words.en';
import { wordsNl } from '../../src/client/control/words.nl';
import { PhoneScreen } from '../../src/client/phone/phone';
import type { Session } from '../../src/client/session';
import { en } from '../../src/client/text/en';
import { nl } from '../../src/client/text/nl';
import { WallPicture } from '../../src/client/wall/wall';
import { CAREFUL, RANDOM, SILENT } from '../../src/core/bots';
import type { Lang } from '../../src/core/protocol';
import { Random } from '../../src/core/random';
import type { ControlView, PlayerView, ScreenView } from '../../src/core/view';
import { ALL, autoplay, World, type Screen } from './world';

/**
 * Plays a complete game and draws every moment of it, on all three screens and in both
 * languages. This says nothing about how it looks. It finds a step that breaks a screen, a
 * sentence with a hole in it, the wrong language, and a secret that slips out.
 */

// The little that a page needs before it is on a screen. A laptop, so that everything is drawn.
Object.assign(globalThis, { matchMedia: () => ({ matches: true }) });

interface Moment<View> {
  view: View;
  now: number;
}
type Any = ControlView | ScreenView | PlayerView;

/** Every view that says something new. */
function record<View extends Any>(screen: Screen<View>, into: Moment<View>[]): void {
  const before = screen.onView;
  screen.onView = (view) => {
    before?.(view);
    into.push({ view, now: screen.world.now });
  };
  if (screen.view) into.push({ view: screen.view, now: screen.world.now });
}

/** The first and the last view of every step: what happens in between are numbers that go up. */
const ends = <View extends Any>(all: Moment<View>[]): Moment<View>[] => all.filter(({ view }, i) => all[i - 1]?.view.at !== view.at || all[i + 1]?.view.at !== view.at);

type Play = { name: string; seed: number; style: typeof CAREFUL };
const LIVELY: readonly Play[] = [
  { name: 'Ann', seed: 1, style: CAREFUL }, { name: 'Bo', seed: 2, style: CAREFUL }, { name: 'Cem', seed: 3, style: RANDOM },
  { name: 'Dee', seed: 4, style: RANDOM }, { name: 'Eef', seed: 5, style: SILENT },
];

/** Without people who play, there are twelve who only join: enough to need no companies of the computer. */
function playGame(players: readonly Play[]) {
  const world = new World(ALL);
  const control: Moment<ControlView>[] = [];
  const wall: Moment<ScreenView>[] = [];
  const phones: Moment<PlayerView>[] = [];
  const host = world.host();
  record(host, control);
  record(world.wall(), wall);
  const join = ({ name, seed, style }: Play) => {
    const phone = world.join(name);
    autoplay(phone, new Random(seed), style);
    const own: Moment<PlayerView>[] = [];
    record(phone, own);
    return own;
  };
  const people = players.map(join);
  if (players.length === 0) {
    const [first] = Array.from({ length: 12 }, (_, i) => world.join(`P${i}`));
    record(first!, people[0] = []);
  }
  world.pass(9000);
  for (let i = 0; i < 400 && host.view!.kind !== 'reality'; i++) {
    const { at, endsAt } = host.view!;
    if (players.length > 0 && at === 'question:early/open') people.push(join({ name: 'Late', seed: 6, style: CAREFUL }));
    world.pass(endsAt === null ? 1500 : Math.max(1, endsAt - world.now));
    world.pass(130);
    if (host.view!.at === at) host.send({ t: 'next', at });
    world.pass(130);
  }
  for (const own of people) phones.push(...ends(own));
  return { control: ends(control), wall: ends(wall), phones };
}
const GAME = playGame(LIVELY);

const nothing = () => undefined;
const sessionOf = <View,>({ view, now }: Moment<View>, status: Session<View>['status'] = 'open'): Session<View> & { view: View } => ({ view, status, refused: null, send: nothing, serverNow: () => now });
const drawWall = ({ view, now }: Moment<ScreenView>, lang: Lang) => <WallPicture view={{ ...view, lang }} joinOrigin="https://example.org" serverNow={() => now} online />;
const drawControl = (m: Moment<ControlView>, lang: Lang, status?: Session<ControlView>['status']) => <ControlScreen session={sessionOf({ ...m, view: { ...m.view, lang } }, status)} joinOrigin="https://example.org" online lang={lang} onLang={nothing} />;
const drawPhone = (m: Moment<PlayerView>, lang: Lang, status?: Session<PlayerView>['status']) => <PhoneScreen session={sessionOf(m, status)} lang={lang} onLang={nothing} />;

const HOLES = /undefined|NaN|Infinity|\[object |>null<|>true<|>false</;
const LANGS: readonly Lang[] = ['en', 'nl'];

/** What a person reads: no tags, and the signs as they are. */
const read = (html: string): string => html.replace(/<[^>]*>/g, '\n').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&amp;/g, '&');

/** All fixed sentences of a language that are different in the other one. */
function sentences(own: unknown, other: unknown): string[] {
  if (typeof own === 'string') return own !== other && own.length > 14 ? [own] : [];
  if (typeof own !== 'object' || own === null) return [];
  return Object.entries(own).flatMap(([key, value]) => sentences(value, (other as Record<string, unknown> | undefined)?.[key]));
}
const FOREIGN: Record<Lang, string[]> = {
  en: [...sentences(nl, en), ...sentences(wordsNl, wordsEn)],
  nl: [...sentences(en, nl), ...sentences(wordsEn, wordsNl)],
};

/** Draws it in both languages, and returns what is wrong with it. */
function faults(name: string, draw: (lang: Lang) => ComponentChild, look: (text: string, lang: Lang) => string | null = () => null): string[] {
  return LANGS.flatMap((lang) => {
    const html = renderToString(<>{draw(lang)}</>);
    const text = read(html);
    const hole = HOLES.exec(html);
    const foreign = FOREIGN[lang].find((sentence) => text.includes(sentence));
    const more = look(text, lang);
    return [
      ...(hole ? [`${name} ${lang}: ${html.slice(Math.max(0, hole.index - 60), hole.index + 30)}`] : []),
      ...(foreign ? [`${name} ${lang}: in the wrong language: ${foreign}`] : []),
      ...(more ? [`${name} ${lang}: ${more}`] : []),
    ];
  });
}

/** Until the room has voted, no player may read that the country has to stay in balance. */
const steps = GAME.control.map((m) => m.view.at);
const tellsAt = steps.indexOf('debate:late/shown');
const isEarly = (at: string) => steps.indexOf(at) < tellsAt;
const SECRET = /balan[cs]|as it makes|als het opwekt|why must|waarom moet/i;
const secret = (at: string) => (text: string) => (isEarly(at) && SECRET.test(text) ? 'gives away the second goal of level 2' : null);

describe('every moment of a complete game', () => {
  it('was played', () => {
    expect(new Set(steps).size).toBe(95);
    expect(tellsAt).toBeGreaterThan(40);
    expect(GAME.phones.length).toBeGreaterThan(500);
  });

  it('can be drawn on the big screen', () => {
    expect(GAME.wall.flatMap((m) => faults(m.view.at, (lang) => drawWall(m, lang), secret(m.view.at)))).toEqual([]);
  });

  it('can be drawn on a phone', () => {
    expect(GAME.phones.flatMap((m) => faults(`${m.view.name} ${m.view.at}`, (lang) => drawPhone(m, lang), secret(m.view.at)))).toEqual([]);
  });

  it('can be drawn on the control screen, with the name of the step', () => {
    // In the lobby there is a list of things to do instead of a step.
    const named = (at: string) => (text: string, lang: Lang) => (at === 'lobby/open' || text.includes(nameOf(lang, at)) ? null : 'the name of the step is missing');
    expect(GAME.control.flatMap((m) => faults(m.view.at, (lang) => drawControl(m, lang), named(m.view.at)))).toEqual([]);
  });
});

describe('what the control screen tells about the big screen', () => {
  const amounts = (text: string) => text.replace(/\u00a0/g, ' ').match(/[−-]?€[\d.,]*\d|\d+%/g) ?? [];

  it.each(LANGS)('%s: has the same amounts and percentages', (lang) => {
    const wrong: string[] = [];
    for (const m of GAME.control) {
      const shown = GAME.wall.findLast((x) => x.view.at === m.view.at);
      // With a question the big screen shows how many people chose each answer. The part that was right follows from that.
      if (!shown || m.view.kind === 'question') continue;
      const wall = new Set(amounts(read(renderToString(<>{drawWall(shown, lang)}</>))));
      const last = GAME.control.findLast((x) => x.view.at === m.view.at)!;
      for (const line of inWords(last.view, { en, nl }[lang], WORDS[lang])) for (const x of amounts(line)) if (!wall.has(x)) wrong.push(`${m.view.at}: ${x} in “${line}”`);
    }
    expect([...new Set(wrong)]).toEqual([]);
  });
});

describe('the moments that not every game has', () => {
  it('a break, the code, a pause, and an earlier step once more', () => {
    const changes: Partial<Pick<ScreenView, 'cover' | 'endsAt' | 'pausedLeft' | 'over'>>[] = [{ cover: 'join' }, { cover: 'break' }, { endsAt: null, pausedLeft: 21_000 }, { endsAt: null, over: true }];
    for (const change of changes) {
      const name = JSON.stringify(change);
      expect(GAME.wall.flatMap((m) => faults(`${m.view.at} ${name}`, (lang) => drawWall({ ...m, view: { ...m.view, ...change } }, lang)))).toEqual([]);
      expect(GAME.control.flatMap((m) => faults(`${m.view.at} ${name}`, (lang) => drawControl({ ...m, view: { ...m.view, ...change } }, lang)))).toEqual([]);
    }
  });

  it('no big screen, and no connection', () => {
    const screens = { n: 0, at: null, visible: false, full: false, sound: false };
    expect(GAME.control.flatMap((m) => faults(`${m.view.at} alone`, (lang) => drawControl({ ...m, view: { ...m.view, screens } }, lang)))).toEqual([]);
    expect(GAME.control.flatMap((m) => faults(`${m.view.at} lost`, (lang) => drawControl(m, lang, 'lost')))).toEqual([]);
    expect(GAME.phones.slice(0, 200).flatMap((m) => faults(`${m.view.at} lost`, (lang) => drawPhone(m, lang, 'lost')))).toEqual([]);
  });
});

describe('a room where nobody does anything', () => {
  const { control, wall, phones } = playGame([]);

  it('sees screens without holes, and no question about nothing', () => {
    // A question about 0 MW or EUR 0 has no answer, so then it is about a day that could have been.
    const empty = (text: string) => /(?<![\d.,])0\u00a0MW (less|more|minder|meer)\b|€0, (for|voor|the|het|both|samen)/.exec(text)?.[0] ?? null;
    expect(wall.flatMap((m) => faults(m.view.at, (lang) => drawWall(m, lang), (text) => secret(m.view.at)(text) ?? empty(text)))).toEqual([]);
    expect(phones.flatMap((m) => faults(m.view.at, (lang) => drawPhone(m, lang), (text) => secret(m.view.at)(text) ?? empty(text)))).toEqual([]);
    expect(control.flatMap((m) => faults(m.view.at, (lang) => drawControl(m, lang), empty))).toEqual([]);
  });

  it('is not thanked for what did not happen', () => {
    const at = (step: string) => control.find((m) => m.view.at === step)!;
    const says = (step: string, lang: Lang) => read(renderToString(<>{drawControl(at(step), lang)}</>));
    const N = { en: wordsEn.nobody, nl: wordsNl.nobody };
    for (const lang of LANGS) {
      for (const [step, text] of [
        ['award:winter/show', N[lang].award], ['award:summer/show', N[lang].award],
        ['call:evening/shown', N[lang].call], ['call:tennet/shown', N[lang].call], ['call:sunday/shown', N[lang].call],
        ['hold:evening/ready', N[lang].ready], ['hold:eagles/ready', N[lang].ready],
        ['match:eagles/inside', N[lang].inside], ['match:eagles/both', N[lang].both], ['match:clouds/both', N[lang].both],
        ['explain/shown', N[lang].explain], ['final/names', N[lang].names],
      ] as const) expect(says(step, lang), step).toContain(text);
      expect(says('done:ahead/show', lang)).toContain({ en, nl }[lang].wall.done.delivered.none);
      expect(says('hold:evening/ready', lang)).not.toContain({ en: wordsEn, nl: wordsNl }[lang].results.crewNone);
    }
    // And in a room that does play, none of this is said.
    const usual = GAME.control.map((m) => read(renderToString(<>{drawControl(m, 'en')}</>))).join('\n');
    for (const text of Object.values(N.en)) expect(usual).not.toContain(text);
  });
});
