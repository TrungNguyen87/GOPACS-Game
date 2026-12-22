import { describe, expect, it } from 'vitest';
import { goTo, World } from './world';

describe('the clock', () => {
  it('ends a step by itself', () => {
    const world = new World();
    const host = world.host();
    world.join('Anna');
    goTo(world, host, 'who:winter/open');
    world.pass(24_000);
    expect(host.view!.at).toBe('who:winter/open');
    world.pass(1_500);
    expect(host.view!.at).toBe('who:winter/shown');
  });

  it('stops for a pause and gives extra time', () => {
    const world = new World();
    const host = world.host();
    world.join('Anna');
    goTo(world, host, 'auction:winter/open');
    world.pass(10_000);
    host.send({ t: 'pause' });
    world.pass(200);
    const left = host.view!.pausedLeft!;
    expect(host.view!.endsAt).toBeNull();
    expect(left).toBeGreaterThan(60_000);
    world.pass(600_000);
    expect(host.view!.at).toBe('auction:winter/open');
    host.send({ t: 'longer' });
    host.send({ t: 'resume' });
    world.pass(200);
    expect(host.view!.endsAt! - world.now).toBeGreaterThan(left + 19_000);
    world.pass(left + 21_000);
    expect(host.view!.at).toBe('question:cheapest/open');
  });

  it('does not make people wait when everybody is done', () => {
    const world = new World();
    const host = world.host();
    const phones = [world.join('Anna'), world.join('Bram')];
    goTo(world, host, 'who:winter/open');
    // Pressing a wrong button is not the end of it: everybody finds the one that helps.
    for (const p of phones) p.send({ t: 'answer', at: 'who:winter/open', pick: 3 });
    world.pass(5_000);
    expect(host.view!.at).toBe('who:winter/open');
    for (const p of phones) p.send({ t: 'answer', at: 'who:winter/open', pick: 0 });
    world.pass(2_500);
    expect(host.view!.at).toBe('who:winter/shown');
  });

  it('lets a phone ring long enough to be heard, also when a computer picks up', () => {
    const world = new World(3);
    const host = world.host();
    goTo(world, host, 'call:winter1/ring');
    world.pass(4_000);
    expect(host.view!.at).toBe('call:winter1/ring');
    world.pass(3_000);
    expect(host.view!.at).toBe('call:winter1/shown');
  });

  it('catches up after the server slept through several steps', () => {
    const world = new World();
    const host = world.host();
    world.join('Anna');
    goTo(world, host, 'warmup/cook');
    world.now += 23_000;
    world.runner.onWake();
    world.pass(200);
    // 20 seconds of cooking, and 3 of the next 7 are gone.
    expect(host.view!.at).toBe('warmup/letgo');
    expect(host.view!.endsAt! - world.now).toBeLessThan(4_000);
    world.now += 600_000;
    world.runner.onWake();
    world.pass(200);
    expect(host.view!.at).toBe('warmup/dark');
  });
});

describe('the facilitator', () => {
  it('cannot skip two steps with a double click', () => {
    const world = new World();
    const host = world.host();
    goTo(world, host, 'warmup/story');
    host.send({ t: 'next', at: 'warmup/story' });
    host.send({ t: 'next', at: 'warmup/story' });
    world.pass(300);
    expect(host.view!.at).toBe('warmup/cook');
  });

  it('can cut a step short, but not the delivery', () => {
    const world = new World();
    const host = world.host();
    goTo(world, host, 'auction:winter/open');
    host.send({ t: 'next', at: 'auction:winter/open' });
    world.pass(300);
    expect(host.view!.at).toBe('question:cheapest/open');
    goTo(world, host, 'hold:winter1/run');
    host.send({ t: 'next', at: 'hold:winter1/run' });
    host.send({ t: 'pause' });
    world.pass(300);
    expect(host.view!.at).toBe('hold:winter1/run');
    expect(host.view!.endsAt).not.toBeNull();
  });

  it('can skip a chapter, but not the first day', () => {
    const world = new World();
    const host = world.host();
    world.join('Anna');
    goTo(world, host, 'award:winter/show');
    host.send({ t: 'skip', at: 'award:winter/show' });
    world.pass(300);
    expect(host.view!.at).toBe('award:winter/show');
    goTo(world, host, 'result:winter1/show');
    host.send({ t: 'skip', at: 'result:winter1/show' });
    world.pass(300);
    expect(host.view!.chapter).toBe('winter2');
    host.send({ t: 'skip', at: host.view!.at });
    world.pass(300);
    expect(host.view!.chapter).toBe('summer');
    goTo(world, host, 'call:summer/shown');
    host.send({ t: 'skip', at: 'call:summer/shown' });
    world.pass(300);
    expect(host.view!.at).toBe('again:place/open');
    goTo(world, host, 'final/names');
    expect(host.view!.review!.days.map((d) => d.day)).toEqual(['winter1']);
  });
});
