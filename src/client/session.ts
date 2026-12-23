import { useEffect, useRef, useState } from 'preact/hooks';
import type { ClientMsg, Refusal, ServerMsg } from '../core/protocol';
import type { Link, LinkHandlers, LinkStatus } from './link';

export type Connect = (handlers: LinkHandlers) => Link;

export interface Session<View> {
  /** Latest complete view, or null before the first one. */
  view: View | null;
  status: LinkStatus;
  /** Why the room turned us away, if it did. */
  refused: Refusal | null;
  send(msg: ClientMsg): void;
  /** Time on the server's clock, so that every countdown in the room agrees. */
  serverNow(): number;
}

/** Keeps one screen connected to its room. `connect` and `hello` are read once per mount. */
export function useSession<View>(connect: Connect, hello: () => ClientMsg | null): Session<View> {
  const [view, setView] = useState<View | null>(null);
  const [status, setStatus] = useState<LinkStatus>('connecting');
  const [refused, setRefused] = useState<Refusal | null>(null);
  const link = useRef<Link | null>(null);
  const offset = useRef<number | null>(null);

  useEffect(() => {
    const opened = connect({
      hello,
      onStatus(next) {
        setStatus(next);
        // The clock of a phone may have jumped while it was asleep.
        if (next === 'open') offset.current = null;
      },
      onMessage(msg: ServerMsg) {
        if (msg.t === 'view') {
          // Travel time only makes the server look slower, so the largest value is the best one.
          const seen = msg.now - Date.now();
          if (offset.current === null || seen > offset.current) offset.current = seen;
          setRefused(null);
          setView(msg.view as View);
        } else {
          // `gone`: the room was deleted. Without a word the last picture would just stay there.
          setRefused(msg.t === 'refused' ? msg.why : 'no-room');
        }
      },
    });
    link.current = opened;
    return () => opened.close();
  }, []);

  return {
    view,
    status,
    refused,
    send: (msg) => link.current?.send(msg),
    serverNow: () => Date.now() + (offset.current ?? 0),
  };
}

/**
 * Keeps the screen on while the game runs. Browsers only allow this on https (and on
 * the computer itself), so on a plain Wi-Fi address it quietly does nothing.
 */
export function useAwake(): void {
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    let gone = false;
    const ask = async () => {
      if (document.visibilityState !== 'visible' || !('wakeLock' in navigator)) return;
      try {
        lock = await navigator.wakeLock.request('screen');
        if (gone) void lock.release();
      } catch {
        // Low battery or not allowed.
      }
    };
    void ask();
    document.addEventListener('visibilitychange', ask);
    return () => {
      gone = true;
      document.removeEventListener('visibilitychange', ask);
      void lock?.release();
    };
  }, []);
}
