import { actsFor, CAREFUL, perform, RANDOM } from '../../src/core/bots';
import type { Lang } from '../../src/core/protocol';
import { Random } from '../../src/core/random';
import { LENGTHS } from '../../src/core/script';
import type { ControlView, PlayerView, ScreenView } from '../../src/core/view';
import { ALL, World, type Screen } from '../../tests/core/world';

/**
 * Plays one complete game in the page, with a clock that it turns itself, and keeps what every
 * screen got to see. The address says which game:
 *
 *   n=12         people                      seed=1       another game with the same people
 *   idle=1       nobody does anything        style=random they press anything
 *   parts=35     the rounds of 35, 45 or 60 minutes; without it all rounds
 *   auto=1       automatic                   only=regex   only the moments with such a name
 *   late=1       people come in at other steps than usual
 *   after=1      people come in when the time is up; after=2: and then get 20 seconds more
 */
export const query = new URLSearchParams(location.search);
const number = (name: string, standard: number) => Number(query.get(name) ?? standard);
/** This many people are there from the start. */
export const count = number('n', 12);
export const only = new RegExp(query.get('only') ?? '.');
const seed = number('seed', 1);
const idle = query.get('idle') === '1';
const style = query.get('style') === 'random' ? RANDOM : CAREFUL;
const after = query.get('after');
const COME_IN = query.get('late') === '1'
  ? ['auction:winter/request', 'question:cheapest/open', 'hold:evening/ready', 'order:eagles/example', 'match:eagles/inside', 'hold:eagles/ready', 'order:frost/open']
  : ['question:early/open', 'match:eagles/both'];
// The first is as long as a name may be.
const NAMES = [
  'Wilhelmina-Josephi', 'Bo', 'Mohammed Amin', 'Aisha', 'Bram', 'Chloe', 'Daan', 'Emre', 'Fenna', 'Guus', 'Hanna', 'Ilias', 'Jet', 'Koen', 'Lotte',
  'Mees', 'Noor', 'Omar', 'Puck', 'Quinn', 'Roos', 'Sem', 'Tess', 'Umut', 'Vera', 'Wout', 'Xena', 'Yara', 'Zoë',
];

export interface Shot<View> {
  at: string;
  now: number;
  view: View;
  who: string;
}
export const walls: Shot<ScreenView>[] = [];
export const controls: Shot<ControlView>[] = [];
export const phones: Shot<PlayerView>[] = [];

const world = new World(LENGTHS[number('parts', 0) as 35] ?? ALL);
const random = new Random(seed * 7 + 1);

function keep<View extends { at: string }>(list: Shot<View>[], who: string, screen: Screen<View>): void {
  const before = screen.onView;
  const add = (view: View) => void list.push({ at: view.at, now: world.now, view, who });
  screen.onView = (view) => {
    before?.(view);
    add(view);
  };
  if (screen.view) add(screen.view);
}

function join(i: number): void {
  const name = NAMES[i % NAMES.length]! + (i >= NAMES.length ? ` ${Math.floor(i / NAMES.length) + 1}` : '');
  const phone = world.join(name);
  let done = '';
  phone.onView = (view) => {
    if (idle || done === view.at) return;
    done = view.at;
    for (const act of actsFor(view, random, style, world.now)) world.at(act.after, () => perform(act, phone.view, view.at, (msg) => phone.send(msg)));
  };
  if (phone.view) phone.onView(phone.view);
  keep(phones, name, phone);
}

/** Until the clock of this step stands at zero, or the step is over. */
function wait(host: Screen<ControlView>, at: string): void {
  for (let i = 0; i < 400 && host.view!.at === at && host.view!.endsAt !== null; i++) world.pass(500);
}

(function play() {
  const host = world.host();
  keep(controls, 'control', host);
  keep(walls, 'wall', world.wall());
  if (query.get('auto') === '1') host.send({ t: 'setup', auto: true });
  for (let i = 0; i < count; i++) {
    join(i);
    world.pass(120);
  }
  world.pass(9000);
  let late = 0;
  for (let steps = 0; steps < 600 && host.view!.kind !== 'reality'; steps++) {
    const { at, endsAt } = host.view!;
    if (!idle && COME_IN[late] === at) {
      join(count + late++);
      world.pass(100);
    }
    if (endsAt === null) world.pass(3000);
    else {
      wait(host, at);
      world.pass(400);
    }
    if (host.view!.at !== at) continue;
    if (after && /^(auction|order):.*\/open$/.test(at) && host.view!.over) {
      join(count + late++);
      world.pass(1500);
      if (after === '2') {
        host.send({ t: 'longer', at, left: 0 });
        wait(host, at);
        world.pass(1000);
      }
    }
    host.send({ t: 'next', at });
    world.pass(200);
    if (host.view!.at === at) throw new Error(`stuck at ${at}`);
  }
  world.pass(1000);
})();

export type Moment<View> = Shot<View> & { name: string };

/** A few moments of every step: just after it began, halfway, and just before the end. A delivery gets nine. */
export function moments<View extends { at: string }>(list: Shot<View>[]): Moment<View>[] {
  const steps: Shot<View>[][] = [];
  for (const shot of list) {
    if (steps.at(-1)?.[0]!.at === shot.at) steps.at(-1)!.push(shot);
    else steps.push([shot]);
  }
  return steps.flatMap((step, i) => {
    const { at, now: from } = step[0]!;
    const until = steps[i + 1]?.[0]!.now ?? step.at(-1)!.now + 1000;
    const moment = (now: number, tag: string): Moment<View> => ({ ...step.filter((shot) => shot.now <= now).at(-1)!, now, name: `${String(i + 1).padStart(2, '0')} ${at} ${tag}` });
    if (/^hold:.*\/run/.test(at)) return Array.from({ length: 9 }, (_, k) => moment(from + ((until - from - 60) * k) / 8, `run${k}`));
    return [
      moment(from + 60, 'start'),
      ...(step.length > 2 ? [moment(step[Math.floor(step.length / 2)]!.now, 'half')] : []),
      ...(step.length > 1 ? [moment(until - 60, 'end')] : []),
    ];
  });
}

/** A step in a state that a normal game does not always reach. */
export function special<View extends { at: string }>(list: Shot<View>[], at: string, name: string, change: Partial<View>): Moment<View>[] {
  const shot = list.filter((x) => x.at === at).at(-1);
  return shot ? [{ ...shot, name: `90 ${at} ${name}`, view: { ...shot.view, ...change } }] : [];
}

export const nothing = (): void => undefined;
const frames = (n: number) => new Promise<void>((done) => {
  const next = () => void (n-- > 0 ? requestAnimationFrame(next) : done());
  next();
});

// Which sentences were on a screen at all? What never was, was never checked either.
const all = new Set<string>();
const read = new Set<string>();
export function watchTexts(texts: object, path: string): void {
  const own = texts as Record<string, unknown>;
  for (const key of Object.keys(own)) {
    const value = own[key];
    const name = `${path}.${key}`;
    if (value && typeof value === 'object') {
      watchTexts(value, name);
      continue;
    }
    all.add(name);
    if (typeof value === 'function') own[key] = (...args: unknown[]) => (read.add(name), value(...args));
    else Object.defineProperty(own, key, { get: () => (read.add(name), value), enumerable: true, configurable: true });
  }
}

/** What screens.cjs talks to. `draw` puts one moment on the page. */
export function gallery(names: string[], box: string, draw: (i: number, lang: Lang) => void): void {
  const seen = new Set<string>();
  const show = async (i: number, lang: Lang) => {
    draw(i, lang);
    await frames(2);
  };
  Object.assign(window, {
    gallery: {
      names, show,
      unread: () => [...all].filter((name) => !read.has(name)),
      /** Every screen that differs in more than its numbers. */
      async check(lang: Lang, from: number, to: number) {
        const found: string[] = [];
        let checked = 0;
        // The very first screen needs a moment to find its size.
        if (from === 0) {
          draw(0, lang);
          await frames(20);
        }
        for (let i = from; i < Math.min(to, names.length); i++) {
          await show(i, lang);
          const text = lang + names[i]!.split(' ').at(-2) + document.querySelector(box)?.className + document.body.innerText.replace(/\d+/g, '0');
          if (seen.has(text)) continue;
          seen.add(text);
          checked++;
          for (const fault of (window as unknown as { fit: (box: string) => string[] }).fit(box)) found.push(`${fault} @ ${names[i]}`);
        }
        return { checked, found };
      },
    },
  });
}
