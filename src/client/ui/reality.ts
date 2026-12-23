import { useEffect, useState } from 'preact/hooks';
import { SNAPSHOT, type Reality } from '../../core/reality';

/** Live figures of GOPACS, or the dated copy that comes with the game. */
export function useReality(live: boolean): Reality {
  const [data, setData] = useState<Reality>(SNAPSHOT);
  useEffect(() => {
    if (!live) return;
    const stop = new AbortController();
    fetch('/api/reality', { signal: stop.signal }).then((r) => (r.ok ? r.json() : null)).then((d) => d && setData(d as Reality), () => undefined);
    return () => stop.abort();
  }, [live]);
  return data;
}
