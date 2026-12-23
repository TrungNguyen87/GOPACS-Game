import { Fragment, type ComponentChildren } from 'preact';
import { useRef } from 'preact/hooks';
import type { ScreenView } from '../../core/view';
import { Sign } from '../art/icons';
import { clockOf, levelOf, roundOf, stationOf } from '../reads';
import { plainAddress } from '../room';
import { useT } from '../text/lang';
import { Qr } from '../ui/bits';
import { useSecondsLeft } from '../ui/controls';
import { Door } from './hall';
import type { SceneProps } from './stage';

// ---------------------------------------------------------------- where are we?

/** The door of the day-ahead market is the border between the two levels. */
const DOOR = { ahead: 2, intra: 0 } as const;

/** The level and the round, the line of time, and the clock of the story. */
export function Strip({ view }: { view: ScreenView }) {
  const t = useT();
  const level = levelOf(view);
  if (!level) return null;
  const { n, name } = t.level[level];
  const round = roundOf(view, t);
  const clock = clockOf(view, t);
  const station = stationOf(view);
  const now = station ?? -1;
  return (
    <header class="strip">
      {/* On the card of a level, its name stands right below this, as large as it can be. */}
      {view.kind === 'level'
        ? <div class="strip-level title"><b>{n}</b></div>
        : <div class="strip-level"><b>{n} <span>{name}</span></b>{round && <p>{round}</p>}</div>}
      <ol>
        {t.strip.rail[level].map((s, i) => (
          <li key={i} class={i === now ? 'now' : i < now ? 'past' : ''} aria-current={i === now ? 'step' : undefined}>
            {i === DOOR[level] ? <i class="door"><Door open={level === 'ahead' && now < DOOR.ahead} /></i> : <i>{i < now && <Sign name="yes" />}</i>}
            <b>{s.name}</b>
            <span>{s.sub}</span>
          </li>
        ))}
      </ol>
      <div class="strip-clock">{clock && <>{clock.time && <b class="num">{clock.time}</b>}<span class={clock.time ? '' : 'alone'}>{clock.when}</span></>}</div>
    </header>
  );
}

// ---------------------------------------------------------------- clocks

/** Seconds left, as a number in a ring that empties. */
function Ring({ at, endsAt, serverNow }: { at: string; endsAt: number; serverNow: () => number }) {
  const seconds = useSecondsLeft(endsAt, serverNow)!;
  // The length of a clock is not sent; the most we have seen in this step is good enough.
  const most = useRef({ at, seconds });
  if (most.current.at !== at) most.current = { at, seconds };
  most.current.seconds = Math.max(1, most.current.seconds, seconds);
  return (
    <div class={`corner timer${seconds <= 5 ? ' last' : ''}`} role="timer">
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <circle cx="60" cy="60" r="53" class="rail" />
        <circle cx="60" cy="60" r="53" class="run" pathLength="1" stroke-dasharray={`${seconds / most.current.seconds} 1`} />
      </svg>
      <b class="num">{seconds}</b>
    </div>
  );
}

/** While they deliver, the hours themselves are the clock. */
const holding = (view: ScreenView): boolean => view.kind === 'hold' && view.stage === 'run';

/** Does this step have a clock for the players? Its corner stays free, or the headline would jump when the time is up. */
export const hasClock = (view: ScreenView): boolean =>
  !view.past && !view.reading && !holding(view) && (view.endsAt !== null || view.pausedLeft !== null || view.over);

/** What stands in the top corner. Time to read is not a clock: then nobody has to do anything. */
export function Corner({ view, serverNow }: SceneProps) {
  const t = useT();
  const tab = view.past ? t.frame.past : view.pausedLeft !== null ? t.frame.paused : null;
  return (
    <>
      {tab
        ? <p class="tab">{!view.past && <Sign name="pause" />}{tab}</p>
        : view.over ? <p class="corner time-up">{t.frame.over}</p> : hasClock(view) && <Ring at={view.at} endsAt={view.endsAt!} serverNow={serverNow} />}
    </>
  );
}

/** A thin quiet line that is full when the next step comes by itself. */
function ReadingLine({ endsAt, serverNow }: { endsAt: number; serverNow: () => number }) {
  useSecondsLeft(endsAt, serverNow);
  const left = Math.max(0, endsAt - serverNow());
  const most = useRef(left);
  most.current = Math.max(1, most.current, left);
  return <i class="reading" style={{ width: `${(1 - left / most.current) * 100}%` }} />;
}

// ---------------------------------------------------------------- the foot

/** How to come in late, and how many people are ready. */
export function Foot({ view, joinOrigin, serverNow }: SceneProps & { joinOrigin: string }) {
  const t = useT();
  if (view.kind === 'lobby') return null;
  const { done, endsAt } = view;
  // While phones ring, the picture itself shows who picked up.
  const counts = done && done.of > 0 && view.kind !== 'call' && !view.over && !view.past;
  return (
    <footer class="foot">
      {view.reading && endsAt !== null && !view.past && <ReadingLine key={view.at} endsAt={endsAt} serverNow={serverNow} />}
      <p>{t.frame.join}: <b>{plainAddress(joinOrigin)}</b> {t.frame.code} <b class="code">{view.code}</b></p>
      {counts && <div><progress max={done.of} value={done.n} aria-hidden="true" /><b>{t.frame.ready(done.n, done.of)}</b></div>}
    </footer>
  );
}

// ---------------------------------------------------------------- coming in

/** For a camera that does not work. The address breaks after a dot only: a hyphen at the end of a line leaves people guessing. */
export function TypeToJoin({ joinOrigin, code }: { joinOrigin: string; code: string }) {
  const L = useT().wall.lobby;
  return (
    <p class="type-to-join">
      {L.or} <b class="join-address">{plainAddress(joinOrigin).match(/[^.]+\.?/g)!.map((part, i) => <Fragment key={i}><wbr /><span>{part}</span></Fragment>)}</b><br />
      <span class="type-code">{L.code} <strong class="code">{code}</strong></span>
    </p>
  );
}

export const joinUrl = (joinOrigin: string, code: string): string => `${joinOrigin}/${code}`;

/** Lies over the step while people come in, or while everybody has a break. */
export function Cover({ view, joinOrigin, children }: { view: ScreenView; joinOrigin: string; children?: ComponentChildren }) {
  const t = useT();
  const { h, s } = view.cover === 'join' ? t.wall.joinCover : t.wall.breakCover;
  const url = joinUrl(joinOrigin, view.code);
  return (
    <main class={`cover ${view.cover}`}>
      {children}
      <div>
        {view.cover === 'break' && <Sign name="cup" />}
        <h1>{h}</h1>
        <p class="sub">{s}</p>
        {view.cover === 'join' && <TypeToJoin joinOrigin={joinOrigin} code={view.code} />}
      </div>
      <div class="cover-code">
        <Qr url={url} label={`QR: ${url}`} />
        {view.cover === 'break' && <TypeToJoin joinOrigin={joinOrigin} code={view.code} />}
      </div>
    </main>
  );
}
