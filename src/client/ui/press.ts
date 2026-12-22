/** After this long a phone no longer takes it for a tap. */
const LONG_MS = 400;
/** Some browsers do give a click then, and theirs comes first. */
const BROWSER_FIRST_MS = 50;
/** Everything that wants a tap. The two buttons to hold look after themselves. */
const TAPPED = 'button:not(.hold, .sign-btn), label, input[type=radio], input[type=checkbox]';

/**
 * Whoever has just learned to hold the big button presses the others too long as well, and
 * for that Safari on an iPhone gives no click. So it comes from here, if the finger is still
 * on the same button when it lets go.
 */
export function countLongPresses(): void {
  let pressed: { on: HTMLElement; since: number } | null = null;
  let own: ReturnType<typeof setTimeout> | undefined;
  /** Ours was first. If the browser follows after all, one press must not count twice. */
  let given = false;
  const listen = <K extends keyof DocumentEventMap>(type: K, run: (e: DocumentEventMap[K]) => void) => document.addEventListener(type, run, true);

  listen('pointerdown', (e) => {
    given = false;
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
      given = true;
      was.on.click();
    }, BROWSER_FIRST_MS);
  });
  listen('click', (e) => {
    clearTimeout(own);
    if (!e.isTrusted || !given) return;
    given = false;
    e.preventDefault();
    e.stopImmediatePropagation();
  });
}
