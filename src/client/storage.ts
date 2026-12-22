/** localStorage that never throws: private windows and strict settings may refuse it. */
export function remember(key: string, value: string): void {
  try {
    localStorage.setItem(`gopacs:${key}`, value);
  } catch {
    // The game works without; only a reload would then ask for the name again.
  }
}

export function recall(key: string): string | null {
  try {
    return localStorage.getItem(`gopacs:${key}`);
  } catch {
    return null;
  }
}

export function forget(key: string): void {
  try {
    localStorage.removeItem(`gopacs:${key}`);
  } catch {
    // Nothing was stored then.
  }
}
