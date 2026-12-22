import type { ClientMsg, ServerMsg } from '../core/protocol';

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

const PING_EVERY_MS = 15_000;
const PONG_WITHIN_MS = 6_000;
const MAX_WAIT_MS = 5_000;
/** The server uses this close code when coming back is pointless (removed, room gone). */
export const CLOSE_FOR_GOOD = 4000;

/**
 * WebSocket that repairs itself. Phones drop the connection every time the screen locks
 * or the Wi-Fi hiccups, so losing it is normal and must cost the player nothing: we
 * reconnect with growing pauses, and at once when the page becomes visible again.
 */
export function openSocket(url: string, handlers: LinkHandlers): Link {
  let socket: WebSocket | null = null;
  let closed = false;
  let attempt = 0;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let ping: ReturnType<typeof setInterval> | undefined;
  let pongDue: ReturnType<typeof setTimeout> | undefined;

  const stopTimers = () => {
    clearTimeout(retry);
    clearInterval(ping);
    clearTimeout(pongDue);
    pongDue = undefined;
  };

  const lost = () => {
    stopTimers();
    socket = null;
    if (closed) return;
    handlers.onStatus('lost');
    const wait = Math.min(MAX_WAIT_MS, 300 * 2 ** attempt) * (0.7 + Math.random() * 0.6);
    attempt++;
    retry = setTimeout(connect, wait);
  };

  const checkAlive = () => {
    if (socket?.readyState !== WebSocket.OPEN || pongDue) return;
    socket.send('ping');
    // A phone can hold a dead socket for minutes without noticing.
    pongDue = setTimeout(() => {
      const dead = socket;
      if (dead) dead.onclose = dead.onmessage = dead.onerror = null;
      dead?.close();
      lost();
    }, PONG_WITHIN_MS);
  };

  function connect(): void {
    stopTimers();
    if (closed) return;
    const ws = new WebSocket(url);
    socket = ws;
    ws.onopen = () => {
      const hello = handlers.hello();
      if (hello) ws.send(JSON.stringify(hello));
      ping = setInterval(checkAlive, PING_EVERY_MS);
      handlers.onStatus('open');
    };
    ws.onmessage = (event) => {
      clearTimeout(pongDue);
      pongDue = undefined;
      attempt = 0;
      if (event.data === 'pong') return;
      handlers.onMessage(JSON.parse(event.data as string) as ServerMsg);
    };
    ws.onclose = (event) => {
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
      if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(msg));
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
