import { useEffect, useRef } from 'preact/hooks';
import { HOUR_MS } from '../../core/engine';
import type { ScreenView } from '../../core/view';
import { warmupOf } from '../reads';
import { SLAM_S } from './hall';
import type { Sound } from './sound';

/** Between two rings of the phone. */
const RING_MS = 2200;

/** One sound when a step begins; none for most of them. */
function opening(view: ScreenView, sound: Sound): void {
  const { kind, stage } = view;
  if (view.at === 'warmup/dark') sound.blackout();
  else if (kind === 'gate') sound.slam(SLAM_S);
  else if (kind === 'surprise') sound.alarm();
  else if (kind === 'award' || (kind === 'match' && stage === 'both')) sound.chime();
  else if (kind === 'done' || (kind === 'final' && stage === 'names') || (kind === 'result' && view.outcome?.ok)) sound.success();
  else if (kind === 'result') sound.alarm();
}

/** What the room hears during the game. Not when it looks back, and not in a break. */
export function useSounds(view: ScreenView, serverNow: () => number, sound: Sound): void {
  const latest = useRef(view);
  latest.current = view;
  const { at, past } = view;

  // Not for the step that was already there when this window was opened, or that comes back after looking back.
  const heard = useRef(past ? null : at);
  useEffect(() => {
    if (past || heard.current === at) return;
    if (heard.current !== null && view.cover !== 'break') opening(latest.current, sound);
    heard.current = at;
  }, [at, past]);

  const { n } = view.signal;
  const signals = useRef(n);
  useEffect(() => {
    if (n > signals.current) sound[latest.current.signal.what === 'bell' ? 'bell' : 'ring']();
    signals.current = n;
  }, [n]);

  useEffect(() => {
    let second = -1;
    let rang = 0;
    const id = setInterval(() => {
      const v = latest.current;
      const now = serverNow();
      const quiet = v.past || v.cover === 'break';
      sound.setHum(quiet ? 0 : humOf(v, now));
      if (quiet) return;
      if (v.kind === 'call') {
        // Not during a pause: then nobody can pick up.
        if (v.stage !== 'shown' && v.endsAt !== null && v.call!.ringing > 0 && now - rang > RING_MS) {
          rang = now;
          sound.ring();
        }
        return;
      }
      const running = v.kind === 'hold' && v.stage === 'run';
      const until = running ? v.hold![0]!.startsAt : v.reading ? null : v.endsAt;
      if (until === null) return;
      const left = Math.ceil((until - now) / 1000);
      if (left !== second && left > 0 && left <= (running ? 3 : 5)) sound.tick();
      second = left;
    }, 100);
    return () => {
      clearInterval(id);
      sound.setHum(0);
    };
  }, [at]);
}

/** The transformer hums louder when the cable is too full; 1 is exactly full. */
function humOf(view: ScreenView, now: number): number {
  if (view.kind === 'warmup' && (view.stage === 'cook' || view.stage === 'letgo')) {
    const { load, limit } = warmupOf(view);
    return 0.6 + Math.max(0, load / limit - 0.9) * 4.4;
  }
  const hour = view.kind === 'hold' && view.stage === 'run' ? view.hold!.find((h) => now >= h.startsAt - 1500 && now < h.startsAt + HOUR_MS) : undefined;
  return hour ? 1 + (hour.need > 0 ? Math.max(0, hour.need - hour.relief) / hour.need : 0) * 0.9 : 0;
}
