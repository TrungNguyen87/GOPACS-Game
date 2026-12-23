import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { ScreenView } from '../../core/view';
import { Sign, type SignName } from '../art/icons';
import { headOf } from '../reads';
import { useT } from '../text/lang';

/** Sizes on the big screen are in units of this picture, so one layout fits every projector. */
const WIDTH = 1920;
const HEIGHT = 1080;

/** At least 1920 x 1080 units, stretched in one direction when the window has another shape. */
export function Stage({ at, children }: { at: string; children: ComponentChildren }) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: WIDTH, height: HEIGHT, scale: 0.5 });
  useLayoutEffect(() => {
    const measure = () => {
      const { clientWidth, clientHeight } = box.current!;
      const scale = Math.max(0.05, Math.min(clientWidth / WIDTH, clientHeight / HEIGHT));
      setSize({ width: clientWidth / scale, height: clientHeight / scale, scale });
    };
    const watch = new ResizeObserver(measure);
    watch.observe(box.current!);
    measure();
    return () => watch.disconnect();
  }, []);
  return (
    <div class="stage-box" ref={box}>
      <div class="stage" data-at={at} style={{ width: `${size.width}px`, height: `${size.height}px`, transform: `scale(${size.scale})` }}>
        {children}
      </div>
    </div>
  );
}

/** What every scene gets. */
export interface SceneProps {
  view: ScreenView;
  serverNow: () => number;
}

/** A compound word does not break at its hyphen: "a fast-" at the end of a line leaves people guessing. */
const whole = (x: string): string => x.replace(/-(?=[a-z])/g, '-\u2060');

/**
 * The headline of a step: the same words that the control screen repeats for the game master.
 * Without `sub` when the scene itself shows what stands below it.
 */
export function Head({ view, sign, kicker, sub = true, children }: { view: ScreenView; sign?: SignName; kicker?: string; sub?: boolean; children?: ComponentChildren }) {
  const { h, s } = headOf(view, useT());
  return (
    <header class="head">
      {kicker && <p class="kicker">{kicker}</p>}
      <h1>{sign && <Sign name={sign} />}{whole(h)}</h1>
      {sub && s && <p class="sub">{s}</p>}
      {children}
    </header>
  );
}
