import type { ComponentType } from 'preact';
import { useEffect, useState } from 'preact/hooks';

/**
 * A part of the program that is fetched when it is needed: a phone never downloads the
 * screens of the game master, and the other way round. A failed attempt is repeated.
 */
export function later<Props extends object>(load: () => Promise<ComponentType<Props>>): ComponentType<Props> {
  let Ready: ComponentType<Props> | null = null;
  return function Later(props: Props) {
    const [, again] = useState(0);
    useEffect(() => {
      if (Ready) return;
      let gone = false;
      let retry: ReturnType<typeof setTimeout> | undefined;
      const fetchIt = () => load().then((part) => {
        Ready = part;
        if (!gone) again((n) => n + 1);
      }, () => {
        if (!gone) retry = setTimeout(fetchIt, 2000);
      });
      void fetchIt();
      return () => {
        gone = true;
        clearTimeout(retry);
      };
    }, []);
    return Ready ? <Ready {...props} /> : <div class="join-form"><p>…</p></div>;
  };
}
