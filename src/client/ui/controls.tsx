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
  /** `passing`: an arrow key walked onto it, maybe on the way to another one. */
  onPick: (value: T, passing: boolean) => void;
  tone?: Tone;
  list?: boolean;
  disabled?: boolean;
}) {
  const arrow = useRef(false);
  return (
    <fieldset class={`choice ${list ? 'list' : 'row'} ${tone}`} disabled={disabled} onKeyUp={() => (arrow.current = false)}>
      <legend class="hide">{legend}</legend>
      {options.map((o) => (
        <label key={o.value} class={o.class}>
          {/* Tapping what is already chosen is an answer too, but gives no change event. */}
          <input
            type="radio" name={name} checked={o.value === value}
            onKeyDown={(e) => {
              arrow.current = e.key.startsWith('Arrow');
              // Browsers give no click for a space on what is already chosen.
              if (e.key === 'Enter' || (e.key === ' ' && o.value === value)) onPick(o.value, false);
            }}
            onChange={() => onPick(o.value, arrow.current)}
            onClick={() => o.value === value && onPick(o.value, arrow.current)}
          />
          <span class="box">{o.label}</span>
        </label>
      ))}
    </fieldset>
  );
}

/** From safe to greedy: how much profit to ask on top of the costs. */
export function Margin({ value, onChange, max, step, label, from, to, less, more, tone }: {
  value: number;
  onChange: (value: number) => void;
  max: number;
  step: number;
  label: string;
  /** Words at both ends. */
  from: string;
  to: string;
  /** What the two buttons do, for a voice. */
  less: string;
  more: string;
  tone: Tone;
}) {
  const set = (v: number) => onChange(Math.min(max, Math.max(0, v)));
  return (
    <div class={`margin ${tone}`} style={{ '--part': value / max }}>
      <button type="button" onClick={() => set(value - step)} disabled={value <= 0} aria-label={`€${step} ${less}`}>−</button>
      <div>
        <input type="range" min="0" max={max} step={step} value={value} aria-label={label} aria-valuetext={`€${value}`} onInput={(e) => set(Number(e.currentTarget.value))} />
        <p aria-hidden="true"><span>{from}</span><span>{to}</span></p>
      </div>
      <button type="button" onClick={() => set(value + step)} disabled={value >= max} aria-label={`€${step} ${more}`}>+</button>
    </div>
  );
}

const SIGN_MS = 1000;

/** A signature: hold for a second. Prevents accidents, because it cannot be undone. */
export function HoldToSign({ onSign, label, busy, tone }: { onSign: () => void; label: string; busy: string; tone: Tone }) {
  const [down, setDown] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const stop = () => {
    clearTimeout(timer.current);
    setDown(false);
  };
  const start = () => {
    clearTimeout(timer.current);
    setDown(true);
    timer.current = setTimeout(() => {
      navigator.vibrate?.(40);
      onSign();
    }, SIGN_MS);
  };
  useEffect(() => stop, []);
  const isKey = (e: KeyboardEvent) => e.key === ' ' || e.key === 'Enter';
  return (
    <button
      type="button"
      class={`btn sign-btn ${tone} ${down ? 'down' : ''}`}
      onPointerDown={start}
      onPointerUp={stop}
      onPointerCancel={stop}
      onPointerLeave={stop}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => isKey(e) && (e.preventDefault(), e.repeat || start())}
      onKeyUp={(e) => isKey(e) && stop()}
      // A screen reader cannot hold; its click has no pointer behind it.
      onClick={(e) => e.detail === 0 && !down && onSign()}
    >
      <span>{down ? busy : label}</span>
    </button>
  );
}

/**
 * Press and hold. Reports every press and release once; `done` fills the ring (0 to 1 per
 * quarter). With `lock` a tap presses and the next tap releases, for who cannot hold.
 */
export function Hold({ onHold, done, tone, lock = false, disabled = false, children }: {
  onHold: (down: boolean) => void;
  done: readonly number[];
  tone: Tone;
  lock?: boolean;
  disabled?: boolean;
  children: (down: boolean) => ComponentChildren;
}) {
  const [down, setDown] = useState(false);
  const isDown = useRef(false);
  const report = useRef(onHold);
  report.current = onHold;
  const locked = useRef(lock);
  locked.current = lock;
  const change = (next: boolean) => {
    if (isDown.current === next) return;
    isDown.current = next;
    setDown(next);
    report.current(next);
    if (next) navigator.vibrate?.(20);
  };
  useEffect(() => {
    // Finger slid off the screen, a call came in, the tab was hidden: that is letting go.
    const release = () => locked.current || change(false);
    const hidden = () => document.hidden && change(false);
    window.addEventListener('blur', release);
    document.addEventListener('visibilitychange', hidden);
    return () => {
      window.removeEventListener('blur', release);
      document.removeEventListener('visibilitychange', hidden);
      change(false);
    };
  }, []);
  // From tapping back to holding: there is no finger on the button now.
  useEffect(() => {
    if (disabled || !lock) change(false);
  }, [disabled, lock]);
  const press = () => change(lock ? !isDown.current : true);
  const release = () => lock || change(false);
  const isKey = (e: KeyboardEvent) => e.key === ' ' || e.key === 'Enter';
  const n = done.length;
  const gap = 0.012;
  return (
    <button
      type="button"
      class={`hold ${tone} ${down ? 'down' : ''}`}
      aria-pressed={down}
      disabled={disabled}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        press();
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => isKey(e) && (e.preventDefault(), e.repeat || press())}
      onKeyUp={(e) => isKey(e) && release()}
      // A screen reader has no way to hold; its click has no pointer behind it.
      onClick={(e) => e.detail === 0 && change(!isDown.current)}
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

/** The server clock, for what moves while the view stays the same. */
export function useNow(serverNow: () => number, every: number): number {
  const [now, setNow] = useState(serverNow);
  useEffect(() => {
    const id = setInterval(() => setNow(serverNow()), every);
    return () => clearInterval(id);
  }, []);
  return now;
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
