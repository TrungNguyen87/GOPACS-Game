import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CLOSE_FOR_GOOD, openSocket, type Link, type LinkStatus } from '../../src/client/link';
import { remember } from '../../src/client/storage';

/** A socket whose other side we play ourselves. */
class FakeSocket {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSING = 2;
  static readonly CLOSED = 3;
  static all: FakeSocket[] = [];
  readyState = FakeSocket.CONNECTING;
  sent: string[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: string }) => void) | null = null;
  onclose: ((e: { code: number }) => void) | null = null;

  constructor(readonly url: string) {
    FakeSocket.all.push(this);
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

const page = { visibilityState: 'visible', wake: () => undefined as void };
const newest = () => FakeSocket.all.at(-1)!;
let link: Link;
let seen: LinkStatus[];

beforeEach(() => {
  vi.useFakeTimers();
  FakeSocket.all = [];
  seen = [];
  const listeners = { addEventListener: (type: string, run: () => void) => { if (type === 'visibilitychange') page.wake = run; }, removeEventListener: () => undefined };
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
  let kept: string | null = 'something';
  const open = (url: string) => {
    link.close();
    FakeSocket.all = [];
    link = openSocket(url, { hello: () => ({ t: 'join', token: 'a' }), onMessage: () => undefined, onStatus: (s) => seen.push(s) });
  };
  /** The connection drops, and from now on every new socket hangs. */
  const hang = async () => {
    FakeSocket.all.find((x) => x.readyState === FakeSocket.OPEN)!.drops();
    await vi.advanceTimersByTimeAsync(400 + 8_000);
  };

  beforeEach(() => {
    requests.length = 0;
    reload.mockClear();
    answers = true;
    answersAfter = 0;
    vendor = 'Apple Computer, Inc.';
    kept = 'something';
    vi.stubGlobal('navigator', { get vendor() { return vendor; } });
    vi.stubGlobal('location', { reload });
    vi.stubGlobal('localStorage', { getItem: () => kept, setItem: () => undefined });
    vi.stubGlobal('fetch', async (url: string) => {
      requests.push(url);
      if (answersAfter) await new Promise((resolve) => setTimeout(resolve, answersAfter));
      if (!answers) throw new TypeError('Load failed');
      return { ok: true };
    });
    remember('token', 'a');
  });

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

  it('loads the page again when only that can help', async () => {
    open('wss://game.example/ws/KVTM');
    newest().opens();
    await hang();
    expect(requests).toEqual(['https://game.example/api/info']);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['the server does not answer either', () => { answers = false; }],
    ['it is another browser', () => { vendor = 'Google Inc.'; }],
    ['the page would forget who is playing', () => { kept = null; }],
  ])('stays on the page when %s', async (_, change) => {
    open(LAPTOP);
    FakeSocket.all[0]!.opens();
    change();
    await hang();
    expect(reload).not.toHaveBeenCalled();
    expect(seen.at(-1)).toBe('lost');
  });

  it('stays on the page when a socket opens after all', async () => {
    open('wss://game.example/ws/KVTM');
    newest().opens();
    answersAfter = 2_000;
    await hang();
    await vi.advanceTimersByTimeAsync(700);
    newest().opens();
    await vi.advanceTimersByTimeAsync(5_000);
    expect(requests).toHaveLength(1);
    expect(reload).not.toHaveBeenCalled();
    expect(seen.at(-1)).toBe('open');
  });

  it('stays on a page that never had a connection, or it would go on for ever', async () => {
    open(LAPTOP);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(reload).not.toHaveBeenCalled();
  });
});
