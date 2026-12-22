import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { useT } from '../text/lang';

/** After this long, waiting quietly is not enough any more. */
const LONG_MS = 10_000;

/** On the Wi-Fi of a laptop the address is a number; online it is a name. */
const LOCAL = /^([\d.]+|localhost)$/;

/**
 * What a screen shows before the server has said anything. When that takes long, it says what
 * may help. Safari 26.0 to 26.2 often never opens a WebSocket to an address with numbers, see
 * https://github.com/jetkvm/kvm/issues/1098.
 */
export function Connecting({ lost, phone = false, children }: { lost: boolean; phone?: boolean; children?: ComponentChildren }) {
  const t = useT();
  const [long, setLong] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setLong(true), LONG_MS);
    return () => clearTimeout(id);
  }, []);
  if (!long) return <div class="join-form"><p>{lost ? t.lost : '…'}</p></div>;
  const local = LOCAL.test(location.hostname);
  return (
    <div class="join-form">
      {children}
      <div class="stuck" role="alert">
        <h1>{t.stuck.h}</h1>
        <p>{t.stuck.s}</p>
        {!local && <p>{t.stuck.online}</p>}
        {local && phone && <p>{t.stuck.local}</p>}
        {local && navigator.vendor.startsWith('Apple') && <p>{t.stuck.apple}</p>}
      </div>
    </div>
  );
}
