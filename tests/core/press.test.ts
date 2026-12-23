import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { countLongPresses } from '../../src/client/ui/press';

let listeners: Record<string, (e: object) => void>;
/** What is under the finger when it lets go. */
let under: object | null;
let clicks: number;
const button = {
  isConnected: true,
  closest: () => button,
  contains: (x: unknown) => x === button,
  click: () => click(false),
};
/** From us, or from the browser itself. Counts only when nobody stops it. */
const click = (isTrusted: boolean) => {
  let stopped = false;
  listeners.click!({ isTrusted, preventDefault: () => undefined, stopImmediatePropagation: () => (stopped = true) });
  if (!stopped) clicks++;
};
const press = (ms: number, pointerType = 'touch', during?: () => void) => {
  listeners.pointerdown!({ pointerType, isPrimary: true, target: button, timeStamp: Date.now() });
  vi.advanceTimersByTime(ms);
  during?.();
  listeners.pointerup!({ clientX: 1, clientY: 1, timeStamp: Date.now() });
};

beforeEach(() => {
  vi.useFakeTimers();
  listeners = {};
  under = button;
  clicks = 0;
  button.isConnected = true;
  vi.stubGlobal('document', { addEventListener: (type: string, run: (e: object) => void) => (listeners[type] = run), elementFromPoint: () => under });
  countLongPresses();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('a long press on an ordinary button', () => {
  it('counts when the browser gives no click', () => {
    press(700);
    vi.advanceTimersByTime(100);
    expect(clicks).toBe(1);
  });

  it('counts once when the browser does give one, early or late', () => {
    press(700);
    click(true);
    vi.advanceTimersByTime(100);
    expect(clicks).toBe(1);
    press(700);
    vi.advanceTimersByTime(100);
    click(true);
    expect(clicks).toBe(2);
    // The next tap is a new one.
    press(80);
    click(true);
    expect(clicks).toBe(3);
  });

  it.each([
    ['the press was short', 200, 'touch', undefined],
    ['it was a mouse', 700, 'mouse', undefined],
    ['the finger slid off', 700, 'touch', () => { under = null; }],
    ['it became a scroll', 700, 'touch', () => listeners.pointercancel!({})],
  ])('is left to the browser when %s', (_, ms, pointer, during) => {
    press(ms, pointer, during);
    vi.advanceTimersByTime(100);
    expect(clicks).toBe(0);
  });

  it('does not swallow what comes from a key or a screen reader later on', () => {
    press(700);
    vi.advanceTimersByTime(2000);
    click(true);
    expect(clicks).toBe(2);
  });

  it('does nothing when the screen has changed under the finger', () => {
    press(700);
    button.isConnected = false;
    vi.advanceTimersByTime(100);
    expect(clicks).toBe(0);
  });
});
