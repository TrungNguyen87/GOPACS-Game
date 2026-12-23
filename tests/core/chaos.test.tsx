import { renderToString } from 'preact-render-to-string';
import { describe, expect, it } from 'vitest';
import { ControlScreen } from '../../src/client/control/control';
import { canLengthen, clockDoes } from '../../src/client/control/next';
import { PhoneScreen } from '../../src/client/phone/phone';
import type { Session } from '../../src/client/session';
import { WallPicture } from '../../src/client/wall/wall';
import { CAREFUL, RANDOM, SILENT } from '../../src/core/bots';
import type { ClientMsg, Lang } from '../../src/core/protocol';
import { Random } from '../../src/core/random';
import { PART_KEYS, type Parts } from '../../src/core/script';
import type { ControlView, PlayerView, ScreenView } from '../../src/core/view';
import { autoplay, longer, World, type Screen } from './world';

/**
 * A game master who presses everything at any moment, a server that restarts, and phones that
 * come and go. No game may get stuck, and no screen may break. More games: GAMES=400, and a
 * game that went wrong once more: FROM=<seed> GAMES=1.
 */
const GAMES = Number(process.env.GAMES ?? 24);
const FROM = Number(process.env.FROM ?? 1);
/** Enough to get to the end of most games. */
const ACTIONS = 220;

Object.assign(globalThis, { matchMedia: () => ({ matches: true }) });

const HOLES = /undefined|NaN|Infinity|\[object |>null<|>true<|>false</;
const nothing = () => undefined;
const isBad = (x: unknown): boolean => (typeof x === 'number' ? !Number.isFinite(x) : Array.isArray(x) ? x.some(isBad) : x !== null && typeof x === 'object' && Object.values(x).some(isBad));

function play(seed: number): string[] {
  const r = new Random(seed * 101 + 7);
  const world = new World(Object.fromEntries(PART_KEYS.map((key) => [key, r.next() < 0.6])) as unknown as Parts);
  let host = world.host();
  world.wall();
  const phones: Screen<PlayerView>[] = [];
  const join = (name: string) => {
    const phone = world.join(name);
    if (phone.view) autoplay(phone, new Random(r.int(1, 1e6)), r.pick([CAREFUL, RANDOM, SILENT]));
    return phone;
  };
  const people = r.pick([0, 1, 2, 3, 6, 11, 14]);
  for (let i = 0; i < people; i++) phones.push(join(`P${i}`));
  world.pass(1000);

  /** What can be pressed at this moment, and how often somebody does. */
  const actions = (view: ControlView): [name: string, weight: number, act: () => void][] => {
    const say = (msg: ClientMsg) => () => host.send(msg);
    const { at, jumps, played, parts, auto } = view;
    const clock = clockDoes(view);
    return [
      ['next', 42, say({ t: 'next', at })],
      ['wait', 8, () => world.pass(r.pick([300, 3000, 15_000, 40_000, 90_000]))],
      ...(jumps.round ? [['finish round', 3, say({ t: 'jump', at, over: 'round' })] as const] : []),
      ...(jumps.level ? [['finish level', 1.5, say({ t: 'jump', at, over: 'level' })] as const] : []),
      ...(clock ? [[clock, 5, say({ t: clock })] as const] : []),
      ...(canLengthen(view) ? [['longer', 3, () => longer(host)] as const] : []),
      ...(played.length > 0 ? [['look', 5, say({ t: 'look', beat: r.pick(played) })] as const] : []),
      ['back', 2, say({ t: 'look', beat: null })],
      ['cover', 4, say({ t: 'cover', what: r.pick(['join', 'break', null]) })],
      ['automatic', 4, say({ t: 'setup', auto: !auto })],
      ['rounds', 3, () => { const key = r.pick(PART_KEYS); host.send({ t: 'setup', parts: { [key]: !parts[key] } }); }],
      ['restart', 3, () => { world.restart(); host.send({ t: 'signal', what: 'bell' }); }],
      ['crash', 1, () => {
        world.crash();
        host = world.host();
        world.wall();
        phones.forEach((phone, i) => { if (phone.view && r.next() < 0.8) phones[i] = join(phone.view.name); });
      }],
      ...(phones.length > 0 ? [['phone', 5, () => {
        const i = r.int(0, phones.length - 1);
        const phone = phones[i]!;
        if (!phone.closed) phone.close();
        else if (phone.view) phones[i] = join(phone.view.name);
      }] as const] : []),
      ['latecomer', 2, () => void phones.push(join(`L${phones.length}`))],
      ...(view.people.length > 0 ? [['remove', 0.5, say({ t: 'remove', id: r.pick(view.people).id })] as const] : []),
      ['moment', 7, () => world.pass(700)],
    ] as [string, number, () => void][];
  };

  const faults: string[] = [];
  const trail: string[] = [];
  let same = 0;
  for (let n = 0; n < ACTIONS && host.view!.next !== null; n++) {
    const before = host.view!;
    const all = actions(before);
    let x = r.next() * all.reduce((sum, [, weight]) => sum + weight, 0);
    const [name, , act] = all.find(([, weight]) => (x -= weight) < 0) ?? all[0]!;
    trail.push(`${name}@${before.at}`);
    const fault = (what: string) => faults.push(`seed ${seed}, at ${host.view!.at}: ${what} | ${trail.slice(-6).join(' > ')}`);
    try {
      act();
      world.pass(260);
      const lang: Lang = n % 2 === 0 ? 'en' : 'nl';
      const session = <View,>(view: View): Session<View> & { view: View } => ({ view, status: 'open', refused: null, send: nothing, serverNow: () => world.now });
      const { room } = world.runner;
      const wall = room.view('screen') as ScreenView;
      const control = room.view('host:1') as ControlView;
      const some = world.state.players.slice(0, 4).map((p) => room.view(p.id) as PlayerView);
      for (const view of [wall, control, ...some]) if (isBad(view)) fault(`a number that is none, for ${view.role}`);
      const drawn = [
        <WallPicture view={{ ...wall, lang }} joinOrigin="https://example.org" serverNow={() => world.now} online />,
        <ControlScreen session={session({ ...control, lang })} joinOrigin="https://example.org" online lang={lang} onLang={nothing} />,
        ...some.map((view) => <PhoneScreen session={session(view)} lang={lang} onLang={nothing} />),
      ].map((x) => renderToString(x));
      drawn.forEach((html, i) => {
        const hole = HOLES.exec(html);
        if (hole) fault(`a hole on screen ${i}: ${html.slice(Math.max(0, hole.index - 60), hole.index + 20)}`);
      });
    } catch (e) {
      fault(`breaks: ${(e as Error).stack?.split('\n').slice(0, 4).join(' ')}`);
      return faults;
    }
    // Whatever happened before: whoever goes back to the game, waits for the longest clock and presses Next, gets on.
    same = host.view!.at === before.at ? same + 1 : 0;
    if (same > 40) {
      host.send({ t: 'look', beat: null });
      host.send({ t: 'cover', what: null });
      host.send({ t: 'resume' });
      world.pass(120_000);
      host.send({ t: 'next', at: host.view!.at });
      world.pass(300);
      if (host.view!.at === before.at) fault('stuck');
      same = 0;
    }
  }
  return faults;
}

describe('somebody who presses everything', () => {
  // In small groups, so that a slow one can be found.
  const seeds = Array.from({ length: GAMES }, (_, i) => FROM + i);
  const groups = Array.from({ length: Math.ceil(GAMES / 6) }, (_, i) => seeds.slice(i * 6, i * 6 + 6));
  it.each(groups.map((group) => [`${group[0]} to ${group.at(-1)}`, group] as const))('never breaks a game or a screen: games %s', (_, group) => {
    expect(group.flatMap(play)).toEqual([]);
  });
});
