import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import './controls.css';

export type Tone = 'contract' | 'redispatch' | '';

/** Radio buttons that look like big keys. */
export function Choice<T extends string | number>({ name, legend, options, value, onPick, tone = '', list = false, disabled = false }: {
  name: string;
  legend: string;
  options: readonly { value: T; label: ComponentChildren; class?: string }[];
  value: T | null;
  onPick: (value: T) => void;
  tone?: Tone;
  list?: boolean;
  disabled?: boolean;
}) {
  return (
    <fieldset class={`choice ${list ? 'list' : 'row'} ${tone}`} disabled={disabled}>
      <legend class="hide">{legend}</legend>
      {options.map((o) => (
        <label key={o.value} class={o.class}>
          <input type="radio" name={name} checked={o.value === value} onChange={() => onPick(o.value)} />
          <span class="box">{o.label}</span>
        </label>
      ))}
    </fieldset>
  );
}

/**
 * A price between 0 and `max`. The mark on the track is the player's own break-even
 * point; the hatched side of it is where a deal would lose money.
 */
export function Price({ value, onChange, max, step, breakEven, lossBelow, costLabel, label, unit, tone }: {
  value: number;
  onChange: (value: number) => void;
  max: number;
  step: number;
  breakEven: number;
  /** True when a low price loses money (selling), false when a high one does (buying). */
  lossBelow: boolean;
  costLabel: string;
  label: string;
  unit: string;
  tone: Tone;
}) {
  const set = (v: number) => onChange(Math.min(max, Math.max(0, v)));
  // The thumb is 2.4rem wide and stays inside the track, so marks move by the same rule.
  const at = (v: number) => `calc(1.2rem + (100% - 2.4rem) * ${Math.min(1, v / max)})`;
  const share = breakEven / max;
  return (
    <div class={`price ${tone}`}>
      <div class="figure">
        <button type="button" onClick={() => set(value - step)} aria-label={`− €${step}`}>−</button>
        <output>€{value}<small>{unit}</small></output>
        <button type="button" onClick={() => set(value + step)} aria-label={`+ €${step}`}>+</button>
      </div>
      <div class="track">
        <div class="zones"><i style={lossBelow ? { left: 0, width: at(breakEven) } : { left: at(breakEven), right: 0 }} /></div>
        <div class={`cost ${share < 0.22 ? 'start' : share > 0.78 ? 'end' : ''}`} style={{ left: at(breakEven) }}><b>{costLabel}</b></div>
        <input type="range" min="0" max={max} step={step} value={value} aria-label={label} onInput={(e) => set(Number(e.currentTarget.value))} />
      </div>
    </div>
  );
}

/** Press and hold. Reports every press and release once; `done` fills the ring (0 to 1 per quarter). */
export function Hold({ onHold, done, tone, children }: {
  onHold: (down: boolean) => void;
  done: readonly number[];
  tone: Tone;
  children: (down: boolean) => ComponentChildren;
}) {
  const [down, setDown] = useState(false);
  const isDown = useRef(false);
  const report = useRef(onHold);
  report.current = onHold;
  const change = (next: boolean) => {
    if (isDown.current === next) return;
    isDown.current = next;
    setDown(next);
    report.current(next);
    if (next) navigator.vibrate?.(20);
  };
  useEffect(() => {
    // Finger slid off the screen, a call came in, the tab was hidden: that is letting go.
    const release = () => change(false);
    const hidden = () => document.hidden && change(false);
    window.addEventListener('blur', release);
    document.addEventListener('visibilitychange', hidden);
    return () => {
      window.removeEventListener('blur', release);
      document.removeEventListener('visibilitychange', hidden);
      release();
    };
  }, []);
  const n = done.length;
  const gap = 0.012;
  return (
    <button
      type="button"
      class={`hold ${tone} ${down ? 'down' : ''}`}
      aria-pressed={down}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        change(true);
      }}
      onPointerUp={() => change(false)}
      onPointerCancel={() => change(false)}
      onLostPointerCapture={() => change(false)}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => (e.key === ' ' || e.key === 'Enter') && !e.repeat && (e.preventDefault(), change(true))}
      onKeyUp={(e) => (e.key === ' ' || e.key === 'Enter') && change(false)}
    >
      <svg viewBox="0 0 200 200" aria-hidden="true">
        {done.map((share, i) => {
          const length = 1 / n - gap;
          return (
            <g key={i}>
              <circle class="rail" cx="100" cy="100" r="94" pathLength="1" stroke-dasharray={`${length} 1`} stroke-dashoffset={-(i / n + gap / 2)} />
              {share > 0 && <circle class="done" cx="100" cy="100" r="94" pathLength="1" stroke-dasharray={`${length * share} 1`} stroke-dashoffset={-(i / n + gap / 2)} />}
            </g>
          );
        })}
      </svg>
      <span>{children(down)}</span>
    </button>
  );
}

/** Whole seconds until `endsAt` on the server clock. */
export function useSecondsLeft(endsAt: number | null, serverNow: () => number): number | null {
  const [, redraw] = useState(0);
  useEffect(() => {
    if (endsAt === null) return;
    const id = setInterval(() => redraw((n) => n + 1), 200);
    return () => clearInterval(id);
  }, [endsAt]);
  return endsAt === null ? null : Math.max(0, Math.ceil((endsAt - serverNow()) / 1000));
}
