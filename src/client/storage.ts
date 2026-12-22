/**
 * localStorage that never throws: private windows and strict settings may refuse it. This
 * page then remembers by itself, which is enough for one game; only a reload forgets.
 */
const here = new Map<string, string>();

export function remember(key: string, value: string): void {
  here.set(key, value);
  try {
    localStorage.setItem(`gopacs:${key}`, value);
  } catch {
    // This page still knows.
  }
}

export function recall(key: string): string | null {
  try {
    return localStorage.getItem(`gopacs:${key}`) ?? here.get(key) ?? null;
  } catch {
    return here.get(key) ?? null;
  }
}

/** Will the page still know all this after a reload? */
export function lasting(): boolean {
  try {
    return [...here.keys()].every((key) => localStorage.getItem(`gopacs:${key}`) !== null);
  } catch {
    return false;
  }
}

export function forget(key: string): void {
  here.delete(key);
  try {
    localStorage.removeItem(`gopacs:${key}`);
  } catch {
    // Nothing was stored then.
  }
}
