import { useEffect, useRef, useState } from 'preact/hooks';

/** Panels that are one message are read out completely; of the others only the first line. */
const MESSAGES = '.incoming, .look-up, .verdict, .done-card, .talk-panel, .level-card, .board';
const wordsOf = (el: Element): string => [...el.childNodes].map((n) => (n instanceof Element ? ` ${n.textContent} ` : n.textContent)).join('').replace(/\s+/g, ' ').trim();
/** Running text, so that a voice pauses in the right places. */
const asText = (parts: readonly string[]): string => parts.reduce((all, x) => `${all}${/[.!?…]$/.test(all) || /^\p{Ll}/u.test(x) ? ' ' : '. '}${x}`);

/**
 * Says aloud what is new on this screen, for who cannot see that something changed. Whoever
 * plays with a keyboard goes on from there, because the button that was pressed is gone.
 */
export function Spoken() {
  const box = useRef<HTMLParagraphElement>(null);
  const [said, say] = useState('');
  useEffect(() => {
    const phone = box.current!.parentElement!;
    let last: readonly string[] = [];
    let at: Element | null = null;
    let keyed = false;
    const read = () => {
      const first = phone.querySelector<HTMLElement>('main :is(h1, .question-text, .hold > span)');
      if (!first) return;
      const hold = first.closest<HTMLElement>('.hold');
      const message = first.closest(MESSAGES);
      const parts = message ? [...message.querySelectorAll('h1, h2, p, ul li')].map(wordsOf) : [hold ? first.firstChild?.textContent ?? '' : wordsOf(first)];
      // What a button does, or which one was right; and whether the price on the screen counts already.
      parts.push(...[...phone.querySelectorAll('main :is(.effect, .status)')].map(wordsOf));
      const fresh = parts.filter((x) => x && !last.includes(x));
      if (first === at && fresh.length === 0) return;
      last = parts;
      at = first;
      if (fresh.length > 0) say(asText(fresh));
      if (!keyed || document.activeElement !== document.body) return;
      if (!hold) first.tabIndex = -1;
      (hold ?? first).focus({ preventScroll: true });
    };
    const key = (e: KeyboardEvent) => (keyed = e.target instanceof Node && phone.contains(e.target));
    const pointer = () => (keyed = false);
    read();
    const watch = new MutationObserver(read);
    watch.observe(phone, { childList: true, characterData: true, subtree: true });
    window.addEventListener('keydown', key, true);
    window.addEventListener('pointerdown', pointer, true);
    return () => {
      watch.disconnect();
      window.removeEventListener('keydown', key, true);
      window.removeEventListener('pointerdown', pointer, true);
    };
  }, []);
  return <p ref={box} class="hide" aria-live="assertive">{said}</p>;
}
