import { abortAllDurableObjects, evictDurableObject, runDurableObjectAlarm, runInDurableObject } from 'cloudflare:test';
import { env, exports } from 'cloudflare:workers';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ServerMsg } from '../../src/core/protocol';
import type { ControlView, PlayerView } from '../../src/core/view';

const ORIGIN = 'https://game.test';
const call = (path: string, init?: RequestInit) => exports.default.fetch(new Request(ORIGIN + path, init));

async function openRoom(lang = 'en'): Promise<{ code: string; hostToken: string }> {
  const answer = await call('/api/rooms', { method: 'POST', body: JSON.stringify({ lang }) });
  expect(answer.status).toBe(200);
  return answer.json();
}

/** A browser tab: a socket and the last thing it was told. */
class Tab<View> {
  view: View | null = null;
  messages: ServerMsg[] = [];
  closed: { code: number } | null = null;
  pongs = 0;

  private constructor(readonly socket: WebSocket) {
    socket.accept();
    socket.addEventListener('message', (e) => {
      if (e.data === 'pong') {
        this.pongs++;
        return;
      }
      const msg = JSON.parse(e.data as string) as ServerMsg;
      this.messages.push(msg);
      if (msg.t === 'view') this.view = msg.view as View;
    });
    socket.addEventListener('close', (e) => {
      this.closed = { code: e.code };
    });
  }

  static async open<View>(code: string): Promise<Tab<View>> {
    const answer = await call(`/ws/${code}`, { headers: { Upgrade: 'websocket' } });
    expect(answer.status).toBe(101);
    return new Tab<View>(answer.webSocket!);
  }

  send(msg: object | string): void {
    this.socket.send(typeof msg === 'string' ? msg : JSON.stringify(msg));
  }
}

const until = (check: () => unknown) => vi.waitFor(() => { if (!check()) throw new Error('not yet'); }, { timeout: 3000, interval: 10 });
const stubOf = (code: string) => {
  try {
    return env.ROOMS.jurisdiction('eu').getByName(code);
  } catch {
    return env.ROOMS.getByName(code);
  }
};

async function room() {
  const { code, hostToken } = await openRoom();
  const host = await Tab.open<ControlView>(code);
  host.send({ t: 'host', token: hostToken });
  const anna = await Tab.open<PlayerView>(code);
  anna.send({ t: 'join', token: 'anna-token', name: 'Anna' });
  await until(() => anna.view && host.view?.people.length === 1);
  return { code, hostToken, host, anna, stub: stubOf(code) };
}

/** To the first step that has a clock. */
/** The game master presses Next until the game is there. */
async function goTo(host: Tab<ControlView>, goal: string) {
  while (host.view!.at !== goal) {
    const { at } = host.view!;
    host.send({ t: 'next', at });
    await until(() => host.view!.at !== at);
  }
}

afterEach(() => vi.restoreAllMocks());

describe('the web address', () => {
  it('opens a room and tells phones about it', async () => {
    const { code, hostToken } = await openRoom('nl');
    expect(code).toMatch(/^[A-Z]{4}$/);
    expect(hostToken).toMatch(/^[0-9a-f]{32}$/);
    const info = await call(`/api/rooms/${code.toLowerCase()}`);
    expect(await info.json()).toEqual({ lang: 'nl', full: false });
  });

  it('answers "not found" for everything that does not exist', async () => {
    for (const path of ['/api/rooms/KVTM', '/api/rooms/x', '/api/nothing', '/api/rooms/KVTM/more', '/ws', '/ws/123']) {
      expect((await call(path)).status, path).toBe(404);
    }
    expect((await call('/api/rooms')).status).toBe(404);
  });

  it('tells a phone with a wrong code that there is no such room', async () => {
    const tab = await Tab.open('KVTM');
    await until(() => tab.closed);
    expect(tab.messages).toEqual([{ t: 'refused', why: 'no-room' }]);
  });

  it('is not a web page when there is no socket', async () => {
    const { code } = await openRoom();
    expect((await call(`/ws/${code}`)).status).toBe(426);
  });

  it('gives the address for the QR code', async () => {
    expect(await (await call('/api/info')).json()).toEqual({ joinOrigin: ORIGIN, needsKey: false });
  });
});

describe('the live figures', () => {
  it('come from the public list, once an hour', async () => {
    const fetched = vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
      Response.json([{ municipality: 'Utrecht', requestedControllableCapacityW: 5e6, systemOperatorName: 'Stedin', congestionDirection: 'offtake', contractStartDate: '2027-01-01' }]));
    const first = await (await call('/api/reality')).json();
    expect(first).toMatchObject({ requests: 1, mw: 5 });
    expect(await (await call('/api/reality')).json()).toEqual(first);
    expect(fetched).toHaveBeenCalledTimes(1);
  });
});

describe('a room', () => {
  it('connects the big screen and a phone', async () => {
    const { host, anna, code } = await room();
    expect(host.view).toMatchObject({ role: 'control', code, at: 'lobby/open' });
    expect(anna.view).toMatchObject({ role: 'player', name: 'Anna', at: 'lobby/open' });
    host.send({ t: 'next', at: 'lobby/open' });
    await until(() => anna.view!.at === 'warmup/story' && host.view!.at === 'warmup/story');
  });

  it('answers heartbeats without waking up', async () => {
    const { anna } = await room();
    anna.send('ping');
    await until(() => anna.pongs === 1);
  });

  it('goes on when the alarm goes off, exactly one step', async () => {
    const { host, stub } = await room();
    host.send({ t: 'setup', auto: true });
    await goTo(host, 'warmup/cook');
    // Too early: nothing happens.
    expect(await runDurableObjectAlarm(stub)).toBe(true);
    expect(host.view!.at).toBe('warmup/cook');
    const now = Date.now();
    vi.spyOn(Date, 'now').mockReturnValue(now + 21_000);
    await runDurableObjectAlarm(stub);
    await runDurableObjectAlarm(stub);
    await until(() => host.view!.at === 'warmup/letgo');
  });

  it('goes on after it was put to sleep, with the same people on the same sockets', async () => {
    const { host, anna, stub } = await room();
    // The runtime only does this when no clock is running, so in the lobby or during a talk.
    await evictDurableObject(stub);
    anna.send({ t: 'hold', down: true });
    await until(() => host.view!.people[0]!.lit);
    expect(host.view!.people).toMatchObject([{ name: 'Anna', online: true }]);
    await evictDurableObject(stub);
    anna.send({ t: 'answer', at: 'lobby/open', q: 'place', pick: 1 });
    await until(() => anna.view!.checks![0]!.pick === 1);
    host.send({ t: 'next', at: 'lobby/open' });
    await until(() => anna.view!.at === 'warmup/story');
    expect(host.closed).toBeNull();
  });

  it('only closes the phones when the time is up and the game is led by hand', async () => {
    const { host, anna, stub } = await room();
    await goTo(host, 'who:winter/open');
    const now = Date.now();
    vi.spyOn(Date, 'now').mockReturnValue(now + 60_000);
    await runDurableObjectAlarm(stub);
    await until(() => anna.view!.over && host.view!.over);
    expect(host.view).toMatchObject({ at: 'who:winter/open', endsAt: null });
    // From here on it asks for one alarm only: the one that deletes the room.
    await runInDurableObject(stub, async (_, state) => {
      expect(await state.storage.getAlarm()).toBeGreaterThan(now + 20 * 3600_000);
    });
  });

  it('has lost nothing after a crash in the middle of a step', async () => {
    const { code, hostToken, host, anna, stub } = await room();
    anna.send({ t: 'answer', at: 'lobby/open', q: 'place', pick: 1 });
    await until(() => anna.view!.checks![0]!.pick === 1);
    await goTo(host, 'who:winter/open');
    await abortAllDurableObjects();
    // Nobody has reconnected yet, but the clock of the room goes on: by hand it stops at zero.
    const now = Date.now();
    vi.spyOn(Date, 'now').mockReturnValue(now + 60_000);
    expect(await runDurableObjectAlarm(stub)).toBe(true);
    const back = await Tab.open<ControlView>(code);
    back.send({ t: 'host', token: hostToken });
    await until(() => back.view);
    expect(back.view).toMatchObject({ at: 'who:winter/open', over: true });
    await runInDurableObject(stub, (_, state) => {
      expect(JSON.parse(state.storage.kv.get<string>('room')!)).toMatchObject({ answers: { place: { p1: 1 } } });
    });
  });

  it('waits after a crash for those who are not back yet, but not after a sleep', async () => {
    const { code, hostToken, host, anna, stub } = await room();
    const bo = await Tab.open<PlayerView>(code);
    bo.send({ t: 'join', token: 'bo-token', name: 'Bo' });
    await until(() => host.view!.people.length === 2);
    bo.socket.close(1000, 'bye');
    await until(() => !host.view!.people[1]!.online);
    anna.send({ t: 'answer', at: 'lobby/open', q: 'place', pick: 1 });
    anna.send({ t: 'answer', at: 'lobby/open', q: 'contract', pick: 1 });
    anna.send({ t: 'answer', at: 'lobby/open', q: 'opposite', pick: 1 });
    await until(() => host.view!.done?.n === 1);
    expect(host.view!.done).toEqual({ n: 1, of: 1 });
    await evictDurableObject(stub);
    anna.send({ t: 'hold', down: true });
    await until(() => host.view!.people[0]!.lit);
    expect(host.view!.done).toEqual({ n: 1, of: 1 });
    await abortAllDurableObjects();
    const back = await Tab.open<ControlView>(code);
    back.send({ t: 'host', token: hostToken });
    await until(() => back.view);
    expect(back.view!.done).toEqual({ n: 1, of: 2 });
  });

  it('knows when a phone is gone and takes it back', async () => {
    const { code, host, anna } = await room();
    anna.socket.close(1000, 'bye');
    await until(() => host.view!.people[0]!.online === false);
    const again = await Tab.open<PlayerView>(code);
    again.send({ t: 'join', token: 'anna-token' });
    await until(() => again.view?.name === 'Anna' && host.view!.people[0]!.online);
  });

  it('gives up a phone that has fallen asleep, and keeps one that only has nothing to say', async () => {
    const now = Date.now();
    const clock = vi.spyOn(Date, 'now').mockReturnValue(now - 100_000);
    const { host, anna, code } = await room();
    const bo = await Tab.open<PlayerView>(code);
    bo.send({ t: 'join', token: 'bo-token', name: 'Bo' });
    await until(() => host.view!.people.length === 2);
    clock.mockRestore();
    // The heartbeat is answered by the runtime. The room itself never hears of it, but it can look when it was.
    anna.send('ping');
    await until(() => anna.pongs === 1);
    host.send({ t: 'setup', sound: false });
    await until(() => bo.closed);
    // Not the code for "gone for good": when the phone wakes up it simply comes back.
    expect(bo.closed!.code).toBe(4001);
    await until(() => host.view!.people.map((p) => p.online).join() === 'true,false');
    expect(anna.closed).toBeNull();
  });

  it('is deleted a day after it was opened, but not while people are playing; and everybody is told', async () => {
    const { host, anna, stub, code } = await room();
    const now = Date.now();
    const clock = vi.spyOn(Date, 'now').mockReturnValue(now + 25 * 3600_000);
    // The phone is still in use. The control screen has not said anything for a day, so it is given up.
    anna.send({ t: 'hold', down: false });
    await until(() => host.closed);
    await runDurableObjectAlarm(stub);
    expect((await call(`/api/rooms/${code}`)).status).toBe(200);
    expect(anna.closed).toBeNull();
    clock.mockReturnValue(now + 37 * 3600_000);
    await runDurableObjectAlarm(stub);
    await until(() => anna.closed);
    expect(anna.messages.at(-1)).toEqual({ t: 'gone' });
    vi.restoreAllMocks();
    expect((await call(`/api/rooms/${code}`)).status).toBe(404);
    await runInDurableObject(stub, (_, state) => {
      expect(state.storage.kv.get('room')).toBeUndefined();
    });
  });

  it('is deleted after a day when nobody is there any more', async () => {
    const { host, anna, stub, code } = await room();
    anna.socket.close(1000, 'bye');
    await until(() => !host.view!.people[0]!.online);
    host.socket.close(1000, 'bye');
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 24.1 * 3600_000);
    // The room may still be busy with the goodbye; it looks again with every alarm.
    await vi.waitFor(async () => {
      await runDurableObjectAlarm(stub);
      expect((await call(`/api/rooms/${code}`)).status).toBe(404);
    }, { timeout: 3000, interval: 20 });
    vi.restoreAllMocks();
  });

  it('is deleted at once when it was made by an older version of the game', async () => {
    const { code, stub } = await room();
    await runInDurableObject(stub, (_, state) => {
      state.storage.kv.put('room', JSON.stringify({ v: 1, players: [{ name: 'Anna' }] }));
    });
    await evictDurableObject(stub);
    expect((await call(`/api/rooms/${code}`)).status).toBe(404);
    await runInDurableObject(stub, (_, state) => {
      expect(state.storage.kv.get('room')).toBeUndefined();
    });
  });

  it('never opens twice under one code', async () => {
    const { code, stub } = await room();
    expect(await stub.open({ code, hostToken: 'thief', lang: 'en' })).toBe(false);
  });

  it('is not upset by nonsense', async () => {
    const { host, anna } = await room();
    for (const junk of ['', '{', 'null', '[]', '{"t":"next","at":"lobby/open"}', '{"t":"bid"}', 'x'.repeat(3000)]) anna.send(junk);
    anna.socket.send(new Uint8Array([1, 2, 3]));
    host.send({ t: 'setup', lang: 'nl' });
    await until(() => host.view!.lang === 'nl');
    expect(host.view!.at).toBe('lobby/open');
  });
});
