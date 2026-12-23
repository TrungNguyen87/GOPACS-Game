import { useEffect, useState } from 'preact/hooks';
import { openSocket, type LinkHandlers } from './link';

/** The connection to a room on the server that this page came from. */
export const connectTo = (code: string) => (handlers: LinkHandlers) => openSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws/${code}`, handlers);

/** Where phones go. On a laptop this page may be open on localhost, but a phone needs its address on the Wi-Fi. */
export function useJoinOrigin(): string {
  const [origin, setOrigin] = useState(location.origin);
  useEffect(() => {
    fetch('/api/info').then(async (r) => r.ok && setOrigin(((await r.json()) as { joinOrigin: string }).joinOrigin)).catch(() => undefined);
  }, []);
  return origin;
}

/** For people: without the technical part in front. */
export const plainAddress = (origin: string): string => origin.replace(/^https?:\/\//, '');
