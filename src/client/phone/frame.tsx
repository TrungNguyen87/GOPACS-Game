import type { Ref } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Kind } from '../../core/script';
import type { PlayerView } from '../../core/view';
import { Sign } from '../art/icons';
import { clockOf, levelOf } from '../reads';
import { useT, type Lang } from '../text/lang';
import { useSecondsLeft } from '../ui/controls';

// ---------------------------------------------------------------- the top of the screen

/** Outside the levels whose phone this is; in a level where we are: which level and round, and what time it is in the story. */
export function Head({ view, lang, onLang, onGoal, goal }: {
  view: PlayerView;
  lang: Lang;
  onLang: (lang: Lang) => void;
  onGoal: () => void;
  goal: Ref<HTMLButtonElement>;
}) {
  const t = useT();
  const level = levelOf(view);
  const { round, nth } = view;
  const clock = clockOf(view, t);
  const other = lang === 'en' ? 'nl' : 'en';
  return (
    <header class="ph-head">
      <div>
        <b>{level ? t.part[level] : view.name}</b>
        <span class="ph-turn">{t.phone.turn}</span>
        {view.kind !== 'lobby' && <button ref={goal} type="button" class="ph-goal" aria-haspopup="dialog" onClick={onGoal}><span>{t.phone.goal}</span></button>}
        <button type="button" class="ph-lang" lang={other} onClick={() => onLang(other)}>{t.phone.lang}</button>
      </div>
      {(round || clock) && (
        <p>
          <span>{round && <><i>{t.round(nth!)} · </i>{t.day[round]}</>}</span>
          {clock && <span><Sign name="clock" />{[clock.time, clock.when].filter(Boolean).join(', ')}</span>}
        </p>
      )}
    </header>
  );
}

// ---------------------------------------------------------------- time

/** The delivery has its own clock, a ringing phone must not look like a quiz, and in the warm-up nobody has to choose anything. */
const NO_CLOCK: readonly Kind[] = ['hold', 'call', 'warmup'];
/** While people talk to each other nothing closes on the phone. */
const TALKING: readonly string[] = ['debate:late/talk', 'explain/first', 'explain/second'];
const LAST_SECONDS = 10;

export function TimeBar({ view, serverNow }: { view: PlayerView; serverNow: () => number }) {
  const t = useT();
  const left = useSecondsLeft(view.endsAt, serverNow);
  const most = useRef({ at: '', seconds: 1 });
  if (NO_CLOCK.includes(view.kind)) return null;
  if (view.pausedLeft !== null && !view.reading) return <p class="time-bar paused" role="status"><Sign name="pause" />{t.frame.paused}</p>;
  if (view.over) return <p class="time-bar over" role="status"><Sign name="clock" />{t.frame.over}</p>;
  // Time to read is no time to hurry: the big screen goes on by itself.
  if (view.reading) return null;
  if (left === null) return null;
  if (most.current.at !== view.at) most.current = { at: view.at, seconds: 1 };
  most.current.seconds = Math.max(most.current.seconds, left);
  const last = left <= LAST_SECONDS;
  return (
    <div class={`time-bar${last ? ' last' : ''}`} role="timer">
      <i style={{ width: `${(left / most.current.seconds) * 100}%` }} />
      <b class="num">{last && !TALKING.includes(view.at) ? t.phone.closes(left) : left}</b>
      <span class="hide" aria-live="polite">{last && most.current.seconds > LAST_SECONDS + 5 ? t.phone.hurry : ''}</span>
    </div>
  );
}

// ---------------------------------------------------------------- a part that was cut short

/** What closes an auction or a trade. Any other step after it means that the game master skipped the rest. */
const CLOSERS: readonly Kind[] = ['question', 'award', 'match'];
const SKIPPED_MS = 8000;

/** Was this player still busy with a price when the game went elsewhere? True for a few seconds. */
export function useSkipped(view: PlayerView | null, online: boolean): boolean {
  const [skipped, setSkipped] = useState(false);
  const last = useRef({ busy: false, missed: false });
  useEffect(() => {
    const { busy, missed } = last.current;
    if (view && busy && !missed && !CLOSERS.includes(view.kind)) setSkipped(true);
  }, [view?.at]);
  useEffect(() => {
    last.current = { busy: !!view?.bid && !view.bid.now.out, missed: false };
  }, [view]);
  // Whoever was away for a while has missed steps that did take place.
  useEffect(() => {
    const away = () => (last.current.missed = true);
    if (!online) away();
    document.addEventListener('visibilitychange', away);
    return () => document.removeEventListener('visibilitychange', away);
  }, [online]);
  useEffect(() => {
    if (!skipped) return;
    const id = setTimeout(() => setSkipped(false), SKIPPED_MS);
    return () => clearTimeout(id);
  }, [skipped]);
  return skipped;
}
