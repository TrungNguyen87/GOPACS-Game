import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { HostView } from '../../core/view';
import { Sign } from '../art/icons';
import { useSecondsLeft } from '../ui/controls';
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

/** Seconds left, as a number in a ring that empties. */
export function Timer({ view, serverNow }: { view: HostView; serverNow: () => number }) {
  const t = useT();
  const left = useSecondsLeft(view.endsAt, serverNow);
  const seconds = view.pausedLeft !== null ? Math.ceil(view.pausedLeft / 1000) : left;
  // The length of a clock is not sent; the most we have seen in this step is good enough.
  const most = useRef({ at: '', seconds: 1 });
  if (seconds === null) return null;
  if (most.current.at !== view.at) most.current = { at: view.at, seconds: 1 };
  most.current.seconds = Math.max(most.current.seconds, seconds);
  const share = seconds / most.current.seconds;
  return (
    <div class={`timer${seconds <= 5 && view.pausedLeft === null ? ' last' : ''}`} role="timer" aria-label={view.pausedLeft !== null ? t.controls.paused : undefined}>
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <circle cx="60" cy="60" r="53" class="rail" />
        <circle cx="60" cy="60" r="53" class="run" pathLength="1" stroke-dasharray={`${share} 1`} />
      </svg>
      <b class="num">{view.pausedLeft !== null ? <Sign name="pause" /> : seconds}</b>
    </div>
  );
}

/** Headline of a step, with the clock on the right. */
export function Head({ h, s, view, serverNow, children }: {
  h: ComponentChildren;
  s?: ComponentChildren;
  view: HostView;
  serverNow: () => number;
  children?: ComponentChildren;
}) {
  return (
    <header class="head">
      <div>
        <h1>{h}</h1>
        {s && <p class="sub">{s}</p>}
        {children}
      </div>
      <Timer view={view} serverNow={serverNow} />
    </header>
  );
}

/** What every scene gets. */
export interface SceneProps {
  view: HostView;
  serverNow: () => number;
}
