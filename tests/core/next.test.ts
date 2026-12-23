import { describe, expect, it } from 'vitest';
import { nameOf } from '../../src/client/control/cues';
import { canLengthen, clockDoes, clockFace, faceOf, minSec, type Face } from '../../src/client/control/next';
import { expected } from '../../src/client/control/plan';
import { wordsEn as w } from '../../src/client/control/words.en';
import type { ControlView } from '../../src/core/view';
import { goTo, World } from './world';

const REST = { armed: false, sent: null } as const;
const face = (view: ControlView, pressing: Parameters<typeof faceOf>[1] = REST, online = true, seconds: number | null = 12): Face => faceOf(view, pressing, online, seconds, w, (at) => nameOf('en', at));

/** A room with one player who does nothing. */
function room(auto = false) {
  const world = new World();
  const host = world.host();
  if (auto) host.send({ t: 'setup', auto: true });
  const ann = world.join('Ann');
  world.pass(200);
  return { world, host, ann };
}

describe('the Next button', () => {
  it('says how many players there are, and asks twice before the start', () => {
    const { host } = room();
    expect(face(host.view!)).toEqual({ tone: 'go', big: 'Start with 1 player', small: 'then: 18:00, everybody cooks', fills: false });
    expect(face(host.view!, { armed: true, sent: null })).toMatchObject({ tone: 'sure', big: 'Start now? Press once more' });
  });

  it('says what it closes, and asks twice while people are busy', () => {
    const { world, host, ann } = room();
    goTo(world, host, 'auction:winter/open');
    expect(face(host.view!)).toMatchObject({ tone: 'line', big: 'Close the auction', fills: false });
    expect(face(host.view!, { armed: true, sent: null })).toMatchObject({ tone: 'sure', big: '1 still busy. Close anyway?' });
    ann.send({ t: 'out', at: 'auction:winter/open' });
    world.pass(100);
    expect(face(host.view!)).toMatchObject({ tone: 'go', big: 'Close the auction' });
  });

  it('simply says Next once the time is up', () => {
    const { world, host } = room();
    goTo(world, host, 'who:winter/open');
    world.pass(26_000);
    expect(host.view!.over).toBe(true);
    expect(face(host.view!)).toMatchObject({ tone: 'go', big: 'Next', small: 'then: Answer: LESS, in Kadijk' });
    expect(canLengthen(host.view!)).toBe(true);
    expect(clockFace(host.view!, null, 30, w)).toEqual({ does: null, seconds: 0, label: 'time is up' });
  });

  it('counts down when the game goes on by itself', () => {
    const { world, host } = room(true);
    goTo(world, host, 'award:winter/show');
    expect(face(host.view!, REST, true, 14)).toMatchObject({ tone: 'go', big: 'On in 0:14', fills: true });
    expect(clockFace(host.view!, 14, 3, w)).toEqual({ does: 'pause', seconds: 14, label: 'time to read' });
    expect(canLengthen(host.view!)).toBe(false);
    host.send({ t: 'pause' });
    expect(face(host.view!)).toMatchObject({ tone: 'go', big: 'Next', fills: false });
    expect(clockFace(host.view!, null, 3, w).does).toBe('resume');
  });

  it('pauses and goes on with one key, but never stops a delivery', () => {
    const { world, host } = room();
    expect(clockDoes(host.view!)).toBeNull();
    goTo(world, host, 'auction:winter/open');
    expect(clockDoes(host.view!)).toBe('pause');
    host.send({ t: 'pause' });
    world.pass(100);
    expect(clockDoes(host.view!)).toBe('resume');
    host.send({ t: 'resume' });
    world.pass(100);
    expect(clockDoes(host.view!)).toBe('pause');
    // By hand there is no clock where people read.
    goTo(world, host, 'award:winter/show');
    expect(clockDoes(host.view!)).toBeNull();
    goTo(world, host, 'hold:evening/run');
    expect(clockDoes(host.view!)).toBeNull();
  });

  it('waits during delivery, without a connection, and at the end', () => {
    const { world, host } = room();
    goTo(world, host, 'hold:evening/run');
    expect(face(host.view!)).toMatchObject({ tone: 'off', big: 'Delivering', fills: true });
    expect(canLengthen(host.view!)).toBe(false);
    goTo(world, host, 'result:evening/show');
    expect(face(host.view!, REST, false).tone).toBe('off');
    expect(face(host.view!, { armed: false, sent: 'now' })).toMatchObject({ tone: 'off', big: 'Sent…' });
    expect(face(host.view!, { armed: false, sent: 'lost' })).toMatchObject({ tone: 'sure', big: 'Not arrived. Press again' });
    goTo(world, host, 'reality/show');
    expect(face(host.view!)).toMatchObject({ tone: 'off', big: 'This was the last step' });
  });
});

describe('the time that is left', () => {
  it('fits the three lengths that can be chosen, and gets shorter during the game', () => {
    const { world, host } = room();
    expect(expected(host.view!)).toBeGreaterThanOrEqual(40);
    expect(expected(host.view!)).toBeLessThanOrEqual(50);
    host.send({ t: 'setup', parts: { sunday: false, clouds: false, check: false } });
    world.pass(200);
    expect(expected(host.view!)).toBeGreaterThanOrEqual(28);
    expect(expected(host.view!)).toBeLessThanOrEqual(38);
    host.send({ t: 'setup', parts: { tennet: true, sunday: true, frost: true, clouds: true, check: true, talk: true } });
    world.pass(200);
    expect(expected(host.view!)).toBeGreaterThanOrEqual(52);
    expect(expected(host.view!)).toBeLessThanOrEqual(70);
    goTo(world, host, 'debrief/choice');
    const late = expected(host.view!);
    expect(late).toBeLessThan(14);
    goTo(world, host, 'reality/show');
    expect(expected(host.view!)).toBeLessThanOrEqual(1);
  });

  it('is written as minutes and seconds', () => {
    expect([0, 9, 60, 75, 600].map(minSec)).toEqual(['0:00', '0:09', '1:00', '1:15', '10:00']);
  });
});
