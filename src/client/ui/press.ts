/** From here on a phone may no longer take it for a tap. */
const LONG_MS = 400;
/** Some browsers do give a click then, and theirs comes first. */
const BROWSER_FIRST_MS = 50;
/** Later than this it is not the same press any more, but a key or a screen reader. */
const SAME_PRESS_MS = 1000;
/** Everything that wants a tap. The two buttons to hold look after themselves. */
const TAPPED = 'button:not(.hold, .sign-btn), label, input[type=radio], input[type=checkbox]';

/**
 * Whoever has just learned to hold the big button presses the others too long as well. On an
 * answer that gives no click in Safari on an iPhone (measured: from about 0.6 seconds). So it
 * comes from here, if the finger is still on the same button when it lets go.
 */
export function countLongPresses(): void {
  let pressed: { on: HTMLElement; since: number } | null = null;
  let own: ReturnType<typeof setTimeout> | undefined;
  /** When ours was first. If the browser follows after all, one press must not count twice. */
  let given = 0;
  const listen = <K extends keyof DocumentEventMap>(type: K, run: (e: DocumentEventMap[K]) => void) => document.addEventListener(type, run, true);

  listen('pointerdown', (e) => {
    given = 0;
    const on = e.pointerType === 'touch' && e.isPrimary ? (e.target as Element).closest<HTMLElement>(TAPPED) : null;
    pressed = on && { on, since: e.timeStamp };
  });
  // It became a scroll, for example.
  listen('pointercancel', () => (pressed = null));
  listen('pointerup', (e) => {
    const was = pressed;
    pressed = null;
    if (!was || e.timeStamp - was.since < LONG_MS || !was.on.contains(document.elementFromPoint(e.clientX, e.clientY))) return;
    own = setTimeout(() => {
      // The screen may have changed under the finger.
      if (!was.on.isConnected) return;
      given = Date.now();
      was.on.click();
    }, BROWSER_FIRST_MS);
  });
  listen('click', (e) => {
    clearTimeout(own);
    if (!e.isTrusted || Date.now() - given > SAME_PRESS_MS) return;
    given = 0;
    e.preventDefault();
    e.stopImmediatePropagation();
  });
}
