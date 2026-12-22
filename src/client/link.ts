import type { ClientMsg, ServerMsg } from '../core/protocol';
import { lasting } from './storage';

/**
 * What a screen needs from its connection. Two implementations exist: a WebSocket to
 * the server (below) and an in-page room for the demo (demo.tsx).
 */
export interface Link {
  send(msg: ClientMsg): void;
  close(): void;
}

export type LinkStatus = 'connecting' | 'open' | 'lost';

export interface LinkHandlers {
  /** First message after every (re)connect; tells the server who we are. */
  hello(): ClientMsg | null;
  onMessage(msg: ServerMsg): void;
  onStatus(status: LinkStatus): void;
}

/** On bad Wi-Fi an attempt can hang for minutes, and some versions of Safari never finish one. */
const OPEN_WITHIN_MS = 8_000;
/** But a network can also be just slow, so each next attempt gets more time, up to this. */
const OPEN_AT_LAST_MS = 24_000;
const PING_EVERY_MS = 15_000;
const PONG_WITHIN_MS = 6_000;
const MAX_WAIT_MS = 5_000;
/** These name the step they belong to, or simply set something, so hearing them twice does no harm. The big button repeats itself. */
const REPEATABLE: ReadonlySet<ClientMsg['t']> = new Set(['answer', 'bid', 'out', 'accept', 'heard', 'next', 'skip', 'setup', 'remove']);
/** Below what the server accepts in one go. */
const MAX_KEPT = 30;
/** The server uses this close code when coming back is pointless (removed, room gone). */
export const CLOSE_FOR_GOOD = 4000;
const NUDGE_EVERY_MS = 1_500;

/** Safari, and every other browser on an iPhone or iPad. */
export const isApple = (): boolean => navigator.vendor?.startsWith('Apple') ?? false;

/**
 * WebSocket that repairs itself. Phones drop the connection every time the screen locks
 * or the Wi-Fi hiccups, so losing it is normal and must cost the player nothing: we
 * reconnect with growing pauses, and at once when the page becomes visible again. What
 * was tapped on a connection that turns out to be dead is sent again over the next one.
 *
 * Safari 26 needs more help (https://bugs.webkit.org/show_bug.cgi?id=308073). To an address
 * with numbers, so in a game on a laptop, it can keep a new socket waiting for ever: at the
 * first try, and above all after the phone was locked. See `nudge` and `startAfresh`.
 */
export function openSocket(url: string, handlers: LinkHandlers): Link {
  const server = new URL('/api/info', url.replace(/^ws/, 'http')).href;
  const stubborn = isApple() && /^wss?:\/\/[\d.]+[:/]/.test(url);
  let socket: WebSocket | null = null;
  let closed = false;
  let attempt = 0;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let opening: ReturnType<typeof setTimeout> | undefined;
  let nudging: ReturnType<typeof setInterval> | undefined;
  let patience = OPEN_WITHIN_MS;
  let wasOpen = false;
  let ping: ReturnType<typeof setInterval> | undefined;
  let pongDue: ReturnType<typeof setTimeout> | undefined;
  /** Sent, but without any proof that it arrived. */
  const unsure: string[] = [];
  /** How many of those went before the ping that is under way: its answer is their proof. */
  let proving = 0;

  const stopTimers = () => {
    clearTimeout(retry);
    clearTimeout(opening);
    clearInterval(nudging);
    clearInterval(ping);
    clearTimeout(pongDue);
    pongDue = undefined;
  };

  const lost = () => {
    stopTimers();
    socket = null;
    proving = 0;
    if (closed) return;
    handlers.onStatus('lost');
    const wait = Math.min(MAX_WAIT_MS, 300 * 2 ** attempt) * (0.7 + Math.random() * 0.6);
    attempt++;
    retry = setTimeout(connect, wait);
  };

  const giveUp = () => {
    const dead = socket;
    if (dead) dead.onopen = dead.onclose = dead.onmessage = null;
    dead?.close();
    lost();
  };

  // A phone can hold a dead socket for minutes without noticing.
  const waitForPong = () => {
    clearTimeout(pongDue);
    pongDue = setTimeout(giveUp, PONG_WITHIN_MS);
  };

  const checkAlive = () => {
    if (socket?.readyState !== WebSocket.OPEN || pongDue) return;
    socket.send('ping');
    proving = unsure.length;
    waitForPong();
  };

  /**
   * The waiting socket gets going as soon as something else calls the same address. Others
   * have seen this work: a second socket that is closed at once
   * (https://github.com/MonkyOrg/Monky/pull/886), and a plain request
   * (https://github.com/Genymobile/genymotion-device-web-player/pull/188).
   */
  const nudge = () => {
    new WebSocket(url).close();
    nudging = setInterval(() => void fetch(server, { cache: 'no-store' }).catch(() => undefined), NUDGE_EVERY_MS);
  };

  /**
   * The last resort. When plain requests are answered and sockets still hang, only a new page
   * can open one. The player returns to the same seat, so this must not happen to a page that
   * would forget who it is; and only to one that worked before, or it could go on for ever.
   */
  const startAfresh = async () => {
    if (!wasOpen || !isApple() || !lasting()) return;
    const answers = await fetch(server, { cache: 'no-store', signal: AbortSignal.timeout(PONG_WITHIN_MS) }).then((r) => r.ok, () => false);
    if (answers && !closed && socket?.readyState !== WebSocket.OPEN) location.reload();
  };

  function connect(): void {
    stopTimers();
    if (closed) return;
    const ws = new WebSocket(url);
    socket = ws;
    if (stubborn) nudge();
    opening = setTimeout(() => {
      patience = Math.min(OPEN_AT_LAST_MS, patience + OPEN_WITHIN_MS);
      giveUp();
      void startAfresh();
    }, patience);
    ws.onopen = () => {
      clearTimeout(opening);
      clearInterval(nudging);
      patience = OPEN_WITHIN_MS;
      wasOpen = true;
      const hello = handlers.hello();
      if (hello) ws.send(JSON.stringify(hello));
      for (const data of unsure) ws.send(data);
      ping = setInterval(checkAlive, PING_EVERY_MS);
      handlers.onStatus('open');
      if (unsure.length > 0) checkAlive();
    };
    ws.onmessage = (event) => {
      attempt = 0;
      if (event.data === 'pong') {
        clearTimeout(pongDue);
        pongDue = undefined;
        unsure.splice(0, proving);
        proving = 0;
        if (unsure.length > 0) checkAlive();
        return;
      }
      // The other side is alive, but only a pong proves that it has heard us.
      if (pongDue) waitForPong();
      handlers.onMessage(JSON.parse(event.data as string) as ServerMsg);
    };
    ws.onclose = (event) => {
      // An old one that was replaced has nothing to say any more.
      if (socket !== ws) return;
      if (event.code === CLOSE_FOR_GOOD) closed = true;
      lost();
    };
  }

  const wake = () => {
    if (document.visibilityState !== 'visible' || closed) return;
    if (socket?.readyState === WebSocket.OPEN) checkAlive();
    else if (socket?.readyState !== WebSocket.CONNECTING) {
      attempt = 0;
      connect();
    }
  };
  document.addEventListener('visibilitychange', wake);
  window.addEventListener('online', wake);
  window.addEventListener('pageshow', wake);

  handlers.onStatus('connecting');
  connect();

  return {
    send(msg) {
      const data = JSON.stringify(msg);
      if (REPEATABLE.has(msg.t)) {
        unsure.push(data);
        if (unsure.length > MAX_KEPT) {
          unsure.shift();
          proving = Math.max(0, proving - 1);
        }
      }
      if (socket?.readyState === WebSocket.OPEN) {
        socket.send(data);
        checkAlive();
      } else wake();
    },
    close() {
      closed = true;
      stopTimers();
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('online', wake);
      window.removeEventListener('pageshow', wake);
      socket?.close();
    },
  };
}
