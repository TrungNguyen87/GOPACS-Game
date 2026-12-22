import { afterEach, describe, expect, it, vi } from 'vitest';
import { forget, recall, remember } from '../../src/client/storage';

afterEach(() => vi.unstubAllGlobals());

describe('what a phone remembers', () => {
  it('is kept in the browser', () => {
    const kept = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v), removeItem: (k: string) => kept.delete(k) });
    remember('name', 'Anna');
    expect(kept.get('gopacs:name')).toBe('Anna');
    expect(recall('name')).toBe('Anna');
    forget('name');
    expect(recall('name')).toBeNull();
    expect(kept.size).toBe(0);
  });

  it('is kept by the page itself when the browser refuses', () => {
    const refuse = () => { throw new Error('denied'); };
    vi.stubGlobal('localStorage', { getItem: refuse, setItem: refuse, removeItem: refuse });
    // Otherwise the phone of a private window would ring again after every tap.
    remember('called:KVTM', '1');
    expect(recall('called:KVTM')).toBe('1');
    forget('called:KVTM');
    expect(recall('called:KVTM')).toBeNull();
  });
});
