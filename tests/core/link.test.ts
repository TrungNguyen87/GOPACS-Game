import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CLOSE_FOR_GOOD, openSocket, type Link, type LinkStatus } from '../../src/client/link';
import { forget, remember } from '../../src/client/storage';

/** A socket whose other side we play ourselves. */
class FakeSocket {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSING = 2;
  static readonly CLOSED = 3;
  static all: FakeSocket[] = [];
  /** How long a socket takes to open by itself; 0 for never. */
  static takes = 0;
  readyState = FakeSocket.CONNECTING;
  sent: string[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: string }) => void) | null = null;
  onclose: ((e: { code: number }) => void) | null = null;

  constructor(readonly url: string) {
    FakeSocket.all.push(this);
    if (FakeSocket.takes) setTimeout(() => this.readyState === FakeSocket.CONNECTING && this.opens(), FakeSocket.takes);
  }
  send(data: string): void {
    this.sent.push(data);
  }
  close(): void {
    this.readyState = FakeSocket.CLOSED;
  }
  opens(): void {
    this.readyState = FakeSocket.OPEN;
    this.onopen?.();
  }
  drops(code = 1006): void {
    this.readyState = FakeSocket.CLOSED;
    this.onclose?.({ code });
  }
  says(data: string): void {
    this.onmessage?.({ data });
  }
  /** What a player did, so without the greeting and the pings. */
  get taps(): string[] {
    return this.sent.filter((x) => x !== 'ping').slice(1).map((x) => (JSON.parse(x) as { at?: string; t: string }).at ?? (JSON.parse(x) as { t: string }).t);
  }
}

const page = { visibilityState: 'visible', wake: () => undefined as void, leaves: () => undefined as void, offline: () => undefined as void };
const newest = () => FakeSocket.all.at(-1)!;
let link: Link;
let seen: LinkStatus[];

beforeEach(() => {
  vi.useFakeTimers();
  FakeSocket.all = [];
  FakeSocket.takes = 0;
  seen = [];
  const listeners = {
    addEventListener: (type: string, run: () => void) => {
      if (type === 'visibilitychange') page.wake = run;
      if (type === 'pagehide') page.leaves = run;
      if (type === 'offline') page.offline = run;
    },
    removeEventListener: () => undefined,
  };
  vi.stubGlobal('WebSocket', FakeSocket);
  vi.stubGlobal('document', { ...listeners, get visibilityState() { return page.visibilityState; } });
  vi.stubGlobal('window', listeners);
  page.visibilityState = 'visible';
  link = openSocket('ws://game/ws/KVTM', { hello: () => ({ t: 'join', token: 'a' }), onMessage: () => undefined, onStatus: (s) => seen.push(s) });
  newest().opens();
});
afterEach(() => {
  link.close();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const answer = (at: string) => ({ t: 'answer', at, pick: 1 }) as const;

describe('the connection of a phone', () => {
  it('gives a sign of life at once, so that the server knows from then on when it falls silent', () => {
    expect(newest().sent).toEqual([expect.stringContaining('"t":"join"'), 'ping']);
  });

  it('sends a tap again when nothing proves that it arrived', () => {
    link.send(answer('one'));
    link.send(answer('two'));
    expect(newest().taps).toEqual(['one', 'two']);
    // The phone was asleep, and the socket is dead without having noticed.
    vi.advanceTimersByTime(6_100);
    expect(seen.at(-1)).toBe('lost');
    link.send(answer('three'));
    expect(FakeSocket.all).toHaveLength(2);
    newest().opens();
    expect(newest().sent[0]).toContain('"t":"join"');
    expect(newest().taps).toEqual(['one', 'two', 'three']);
    expect(seen.at(-1)).toBe('open');
  });

  it('forgets what has arrived', () => {
    link.send(answer('one'));
    // Sent after the ping, so its answer says nothing about this one.
    link.send(answer('two'));
    newest().says('pong');
    newest().drops();
    vi.advanceTimersByTime(1_000);
    newest().opens();
    expect(newest().taps).toEqual(['two']);
    newest().says('pong');
    newest().drops();
    vi.advanceTimersByTime(1_000);
    newest().opens();
    expect(newest().taps).toEqual([]);
  });

  it('stays open while the other side is talking, and closes when it is silent', () => {
    link.send(answer('one'));
    for (let i = 0; i < 5; i++) {
      vi.advanceTimersByTime(4_000);
      newest().says('{"t":"view","now":1,"view":{}}');
    }
    expect(FakeSocket.all).toHaveLength(1);
    vi.advanceTimersByTime(8_000);
    expect(FakeSocket.all.length).toBeGreaterThan(1);
  });

  it('asks at once whether anybody is there when the browser has no network any more', () => {
    page.offline();
    expect(newest().sent.at(-1)).toBe('ping');
    // A game on this computer just goes on.
    newest().says('pong');
    vi.advanceTimersByTime(7_000);
    expect([FakeSocket.all.length, seen.at(-1)]).toEqual([1, 'open']);
    page.offline();
    vi.advanceTimersByTime(6_100);
    expect(seen.at(-1)).toBe('lost');
  });

  it('does not repeat the big button, or a mountain of old taps', () => {
    link.send({ t: 'hold', down: true });
    for (let i = 0; i < 50; i++) link.send(answer(`${i}`));
    newest().drops();
    vi.advanceTimersByTime(1_000);
    newest().opens();
    expect(newest().taps).toHaveLength(30);
    expect(newest().taps.at(-1)).toBe('49');
    expect(newest().taps).not.toContain('hold');
  });

  it('comes back at once when somebody looks at the phone again, with one socket', () => {
    const old = newest();
    page.visibilityState = 'hidden';
    old.readyState = FakeSocket.CLOSED;
    page.visibilityState = 'visible';
    page.wake();
    expect(FakeSocket.all).toHaveLength(2);
    newest().opens();
    // The old one reports its end only now.
    old.onclose?.({ code: 1006 });
    vi.advanceTimersByTime(3_000);
    expect(FakeSocket.all).toHaveLength(2);
    expect(seen.at(-1)).toBe('open');
  });

  it('starts anew when somebody looks again, instead of waiting for an attempt from before that', () => {
    newest().drops();
    vi.advanceTimersByTime(400);
    const [, old] = FakeSocket.all;
    // This one has only just begun.
    page.wake();
    expect(FakeSocket.all).toHaveLength(2);
    vi.advanceTimersByTime(5_000);
    page.visibilityState = 'hidden';
    page.wake();
    expect(old!.readyState).toBe(FakeSocket.CONNECTING);
    page.visibilityState = 'visible';
    page.wake();
    expect(FakeSocket.all).toHaveLength(3);
    expect(old!.readyState).toBe(FakeSocket.CLOSED);
    newest().opens();
    vi.advanceTimersByTime(5_000);
    expect(FakeSocket.all).toHaveLength(3);
    expect(seen.at(-1)).toBe('open');
  });

  it('does not wait for an attempt that hangs', () => {
    newest().drops();
    vi.advanceTimersByTime(400);
    const hanging = newest();
    // A slow network gets its time, but not for ever.
    vi.advanceTimersByTime(7_500);
    expect(FakeSocket.all).toHaveLength(2);
    vi.advanceTimersByTime(2_000);
    expect(FakeSocket.all).toHaveLength(3);
    expect(hanging.readyState).toBe(FakeSocket.CLOSED);
    // It opens after all, but nobody listens to it any more.
    hanging.onopen?.();
    expect(hanging.sent).toEqual([]);
    // The next one may take twice as long: the network can also be just slow.
    vi.advanceTimersByTime(14_500);
    expect(FakeSocket.all).toHaveLength(3);
    vi.advanceTimersByTime(2_500);
    expect(FakeSocket.all).toHaveLength(4);
    newest().opens();
    expect(newest().sent[0]).toContain('"t":"join"');
    vi.advanceTimersByTime(14_000);
    expect(FakeSocket.all).toHaveLength(4);
    expect(seen.at(-1)).toBe('open');
  });

  it('stays away after being closed for good', () => {
    newest().drops(CLOSE_FOR_GOOD);
    link.send(answer('one'));
    vi.advanceTimersByTime(60_000);
    expect(FakeSocket.all).toHaveLength(1);
  });
});

describe('the connection of an iPhone', () => {
  const LAPTOP = 'ws://192.168.1.20:8787/ws/KVTM';
  const requests: string[] = [];
  const reload = vi.fn();
  let answers = true;
  let answersAfter = 0;
  let vendor = 'Apple Computer, Inc.';
  let stored = new Map<string, string>();
  const open = (url: string) => {
    link.close();
    FakeSocket.all = [];
    link = openSocket(url, { hello: () => ({ t: 'join', token: 'a' }), onMessage: () => undefined, onStatus: (s) => seen.push(s) });
  };
  /** The connection drops, and every new socket hangs for this long. */
  const hang = async (ms: number) => {
    FakeSocket.all.find((x) => x.readyState === FakeSocket.OPEN)!.drops();
    await vi.advanceTimersByTimeAsync(400 + ms);
  };
  const waiting = () => FakeSocket.all.find((x) => x.readyState === FakeSocket.CONNECTING)!;

  beforeEach(() => {
    requests.length = 0;
    reload.mockClear();
    answers = true;
    answersAfter = 0;
    vendor = 'Apple Computer, Inc.';
    stored = new Map();
    vi.stubGlobal('navigator', { get vendor() { return vendor; } });
    vi.stubGlobal('location', { reload });
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => stored.get(key) ?? null,
      setItem: (key: string, value: string) => stored.set(key, value),
      removeItem: (key: string) => stored.delete(key),
    });
    vi.stubGlobal('fetch', async (url: string) => {
      requests.push(url);
      if (answersAfter) await new Promise((done) => setTimeout(done, answersAfter));
      if (!answers) throw new TypeError('Load failed');
      return { ok: true };
    });
    remember('token', 'a');
  });
  afterEach(() => forget('token'));

  it('gives a socket that waits a push, until it opens', async () => {
    open(LAPTOP);
    const [first, second] = FakeSocket.all;
    expect(FakeSocket.all).toHaveLength(2);
    expect([first!.readyState, second!.readyState]).toEqual([FakeSocket.CONNECTING, FakeSocket.CLOSED]);
    await vi.advanceTimersByTimeAsync(3_100);
    expect(requests).toEqual(['http://192.168.1.20:8787/api/info', 'http://192.168.1.20:8787/api/info']);
    first!.opens();
    expect(first!.sent[0]).toContain('"t":"join"');
    await vi.advanceTimersByTimeAsync(5_000);
    expect(requests).toHaveLength(2);
    expect(FakeSocket.all).toHaveLength(2);
  });

  it('needs no push to an address with a name, and neither do other browsers', async () => {
    open('wss://game.example/ws/KVTM');
    await vi.advanceTimersByTimeAsync(5_000);
    expect(FakeSocket.all).toHaveLength(1);
    vendor = 'Google Inc.';
    open(LAPTOP);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(FakeSocket.all).toHaveLength(1);
    expect(requests).toEqual([]);
  });

  it('loads the page again when only that can help, and keeps what was tapped', async () => {
    open(LAPTOP);
    waiting().opens();
    const old = FakeSocket.all[0]!;
    old.drops();
    link.send({ t: 'join', token: 'a', name: 'Anna' });
    link.send(answer('one'));
    await vi.advanceTimersByTimeAsync(4_000);
    link.send(answer('two'));
    expect(reload).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1_500);
    expect(reload).toHaveBeenCalledTimes(1);
    // The new page is on its way, and the old one still listens.
    link.send(answer('three'));
    page.leaves();
    open(LAPTOP);
    waiting().opens();
    expect(FakeSocket.all[0]!.taps).toEqual(['join', 'one', 'two', 'three']);
    // And the one after that knows nothing of it.
    open(LAPTOP);
    waiting().opens();
    expect(FakeSocket.all[0]!.taps).toEqual([]);
  });

  it.each([
    ['the server does not answer either', LAPTOP, () => { answers = false; }],
    ['the page would forget who is playing', LAPTOP, () => { stored.clear(); }],
    ['nobody is looking', LAPTOP, () => { page.visibilityState = 'hidden'; }],
    ['the address has a name', 'wss://game.example/ws/KVTM', () => undefined],
  ])('stays on the page when %s', async (_, url, change) => {
    open(url);
    waiting().opens();
    change();
    await hang(30_000);
    expect(reload).not.toHaveBeenCalled();
    expect(seen.at(-1)).toBe('lost');
  });

  it('stays on the page in another browser', async () => {
    vendor = 'Google Inc.';
    open(LAPTOP);
    waiting().opens();
    await hang(30_000);
    expect(reload).not.toHaveBeenCalled();
  });

  it('stays on the page when the network was away, and starts anew as soon as it is back', async () => {
    open(LAPTOP);
    waiting().opens();
    answers = false;
    await hang(5_000);
    const old = waiting();
    answers = true;
    await vi.advanceTimersByTimeAsync(1_500);
    expect(old.readyState).toBe(FakeSocket.CLOSED);
    expect(waiting()).not.toBe(old);
    waiting().opens();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(reload).not.toHaveBeenCalled();
    expect(seen.at(-1)).toBe('open');
  });

  it('takes a late answer as a sign that the network was away', async () => {
    open(LAPTOP);
    waiting().opens();
    answersAfter = 3_000;
    await hang(4_300);
    const old = waiting();
    await vi.advanceTimersByTimeAsync(500);
    expect(old.readyState).toBe(FakeSocket.CLOSED);
    expect(waiting()).toBeDefined();
    expect(reload).not.toHaveBeenCalled();
  });

  it.each([1_500, 2_300, 4_000])('gets in over a network that needs %i ms for an answer', async (ms) => {
    answersAfter = ms;
    // A socket has to go there and back twice, and a request over an open line only once.
    FakeSocket.takes = 2 * ms;
    seen = [];
    open(LAPTOP);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(seen).toContain('open');
    expect(reload).not.toHaveBeenCalled();
  });

  it('stays on the page when the socket opens after all', async () => {
    open(LAPTOP);
    waiting().opens();
    answersAfter = 500;
    // Two answers, and the third is on its way.
    await hang(5_600);
    expect(requests).toHaveLength(3);
    waiting().opens();
    await vi.advanceTimersByTimeAsync(5_000);
    expect(reload).not.toHaveBeenCalled();
    expect(seen.at(-1)).toBe('open');
  });

  it('stays on a page that never had a connection, or it would go on for ever', async () => {
    open(LAPTOP);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(requests.length).toBeGreaterThan(20);
    expect(reload).not.toHaveBeenCalled();
  });
});
