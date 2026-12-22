import { Fragment, type ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import type { ClientMsg, Lang } from '../../core/protocol';
import type { HostView } from '../../core/view';
import { LOOK } from '../areas';
import { Sign, type SignName } from '../art/icons';
import { useT, type Texts } from '../text/lang';
import { Qr } from '../ui/bits';
import { useSecondsLeft } from '../ui/controls';

type Send = (msg: ClientMsg) => void;
const LANGS: readonly Lang[] = ['nl', 'en'];
export const otherLang = (lang: Lang): Lang => (lang === 'en' ? 'nl' : 'en');

// ---------------------------------------------------------------- where are we in time?

/** Station of the time strip for the current step; null when the strip is not shown. */
function stationOf(view: HostView): number | null {
  if (!view.season || view.kind === 'who' || view.kind === 'story') return null;
  if (view.kind === 'auction' || view.kind === 'award' || view.beat === 'question:cheapest') return 0;
  if (view.kind === 'call' || view.beat === 'question:early' || view.beat === 'question:latest') return 1;
  if (view.kind === 'gate') return view.stage === 'gate' ? 2 : 3;
  if (view.kind === 'hold') return 4;
  if (view.kind === 'result') return 5;
  return 3;
}

function clockOf(view: HostView, station: number, t: Texts): { time: string; when: string } | null {
  if (view.day === null) return null;
  if (station === 1) return view.stage === 'tennet' ? t.host.call.tennet : t.host.call.ring;
  if (station === 2) return t.host.gate.gate;
  if (station === 3) return t.host.gate[view.day];
  return null;
}

/** Contract, contract, the door, and redispatch from there on. */
const TONES = ['var(--contract)', 'var(--contract)', 'var(--ink)', 'var(--redispatch)', 'var(--redispatch)', 'var(--redispatch)'];

/** One line of time for the whole season: contracts left of the door, redispatch right of it. */
export function Strip({ view }: { view: HostView }) {
  const t = useT();
  const station = stationOf(view);
  if (station === null) return null;
  const clock = clockOf(view, station, t);
  const { mark, ink } = LOOK.kadijk;
  return (
    <header class="strip">
      <div class="strip-day">
        <b>{view.day ? t.day[view.day] : t.season[view.season!]}</b>
        <span class="pill" style={{ background: mark, color: ink }}>{t.strip.full(t.area.kadijk, view.season!)}</span>
      </div>
      <ol>
        {t.strip.stations.map((s, i) => (
          <li key={i} class={`${i === 2 ? 'door' : ''}${i === station ? ' now' : i < station ? ' past' : ''}`} style={{ '--tone': TONES[i], '--from': i <= station ? TONES[i] : null, '--to': i < station ? TONES[i + 1] : null }} aria-current={i === station ? 'step' : undefined}>
            <i>{i < station ? <Sign name="yes" /> : null}</i>
            <b>{s.name}</b>
            <span>{s.sub}</span>
          </li>
        ))}
      </ol>
      <div class="strip-clock">{clock && <><b class="num">{clock.time}</b><span>{clock.when}</span></>}</div>
    </header>
  );
}

// ---------------------------------------------------------------- the facilitator's bar

function Key({ sign, label, onClick, pressed, class: extra = '', disabled, children }: {
  sign?: SignName;
  label: string;
  onClick: () => void;
  pressed?: boolean;
  class?: string;
  disabled?: boolean;
  children?: ComponentChildren;
}) {
  return (
    <button type="button" class={`key-btn ${extra}`} onClick={onClick} aria-label={label} title={label} aria-pressed={pressed} disabled={disabled}>
      {children}
      {sign && <Sign name={sign} />}
    </button>
  );
}

/** The auction is the start of everything, and after the last screen there is nothing left. */
export const canSkip = (view: HostView): boolean => view.kind !== 'lobby' && view.chapter !== 'winter' && view.kind !== 'reality';

export function ControlBar({ view, joinAt, onNext, send, sound, onSound, onPeople, onJoin, onFull, onSkip, serverNow }: {
  view: HostView;
  joinAt: string;
  onNext: () => void;
  send: Send;
  sound: boolean;
  onSound: () => void;
  onPeople: () => void;
  onJoin: () => void;
  onFull: () => void;
  onSkip: () => void;
  serverNow: () => number;
}) {
  const t = useT();
  const { endsAt, pausedLeft, done, kind, stage } = view;
  const holding = kind === 'hold' && stage === 'run';
  const clock = endsAt !== null || pausedLeft !== null;
  const lobby = kind === 'lobby';
  const go = lobby ? t.controls.startGame : t.controls.next;
  // While phones ring, the picture shows who picked up.
  const counted = lobby || kind === 'call' ? null : done;
  useSecondsLeft(endsAt, serverNow);
  return (
    <footer class="bar">
      <button type="button" class="bar-join" onClick={onJoin} title={t.host.lobby.h}>
        <span style={{ fontSize: Math.max(20, Math.min(27, 860 / joinAt.length)) }}>{joinAt}</span>
        <b>{view.code}</b>
      </button>
      <div class="bar-status">
        {counted && <progress max={Math.max(1, counted.of)} value={counted.n} aria-hidden="true" />}
        <p>
          {counted && <b>{(view.ask ? t.controls.answered : t.controls.done)(counted.n, counted.of)}</b>}
          {!lobby && kind !== 'reality' && <span>{t.controls.left(view.minutes)}</span>}
        </p>
      </div>
      <div class="bar-keys">
        {/* In the lobby the language is one of the settings. */}
        {!lobby && (
          <button type="button" class="key-btn lang-key" onClick={() => send({ t: 'setup', lang: otherLang(view.lang) })} lang={otherLang(view.lang)} aria-label={`${LANGS.join(' ')}: ${t.phone.lang}`} title={`${t.phone.lang} (L)`}>
            {LANGS.map((l) => [<span key={l} class={l === view.lang ? 'on' : ''}>{l}</span>, ' '])}
          </button>
        )}
        <Key sign="people" label={`${t.controls.people}: ${view.people.length} (N)`} onClick={onPeople}>{view.people.length}</Key>
        <Key sign={sound ? 'sound' : 'mute'} label={`${sound ? t.controls.sound.on : t.controls.sound.off} (S)`} pressed={sound} onClick={onSound} />
        <Key sign="full" label={`${t.controls.fullscreen} (F)`} onClick={onFull} />
        {canSkip(view) && <Key sign="skip" label={`${t.controls.skip} (K)`} onClick={onSkip} />}
        {clock && !holding && <Key label={`${t.controls.longer} (+)`} onClick={() => send({ t: 'longer' })}>{t.controls.longer}</Key>}
        {clock && !holding && (
          <Key sign={pausedLeft !== null ? 'play' : 'pause'} label={`${pausedLeft !== null ? t.controls.resume : t.controls.pause} (P)`} onClick={() => send({ t: pausedLeft !== null ? 'resume' : 'pause' })} />
        )}
        {kind !== 'reality' && (
          <Key class="next" sign="arrow" label={go} disabled={holding || (lobby && view.people.length === 0)} onClick={onNext}>{go}</Key>
        )}
      </div>
    </footer>
  );
}

// ---------------------------------------------------------------- windows over the stage

export function Overlay({ title, onClose, children }: { title: string; onClose: () => void; children: ComponentChildren }) {
  const t = useT();
  return (
    <div class="overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div class="window" role="dialog" aria-label={title}>
        <header><h2>{title}</h2><Key sign="no" label={t.controls.close} onClick={onClose} /></header>
        {children}
      </div>
    </div>
  );
}

/** For a camera that does not work. The address breaks after a dot only: a hyphen at the end of a line leaves people guessing. */
export function TypeToJoin({ at, code }: { at: string; code: string }) {
  const L = useT().host.lobby;
  return (
    <p>
      {L.or} <b class="address">{at.match(/[^.]+\.?/g)!.map((part, i) => <Fragment key={i}><wbr /><span>{part}</span></Fragment>)}</b><br />
      <span class="type-code">{L.code} <strong class="code">{code}</strong></span>
    </p>
  );
}

export function JoinWindow({ url, joinAt, code, onClose }: { url: string; joinAt: string; code: string; onClose: () => void }) {
  const t = useT();
  return (
    <Overlay title={t.host.lobby.h} onClose={onClose}>
      <div class="join-window">
        <Qr url={url} label={url} />
        <TypeToJoin at={joinAt} code={code} />
      </div>
    </Overlay>
  );
}

export function PeopleWindow({ view, send, onClose }: { view: HostView; send: Send; onClose: () => void }) {
  const t = useT();
  const [sure, setSure] = useState<string | null>(null);
  return (
    <Overlay title={`${t.controls.people} (${view.people.length})`} onClose={onClose}>
      <ul class="people-list">
        {view.people.map((p) => (
          <li key={p.id} class={p.online ? '' : 'off'}>
            <span>{p.name}{p.online ? '' : ` (${t.controls.offline})`}</span>
            {sure === p.id
              ? <button type="button" class="sure" onClick={() => { send({ t: 'remove', id: p.id }); setSure(null); }}>{t.controls.remove(p.name)}</button>
              : <button type="button" onClick={() => setSure(p.id)} aria-label={t.controls.remove(p.name)}><Sign name="no" /></button>}
          </li>
        ))}
      </ul>
      {view.computers > 0 && <p class="small">{t.controls.computers(view.computers)}</p>}
      <p class="small">{t.controls.keys}</p>
    </Overlay>
  );
}

export function SkipWindow({ onYes, onClose }: { onYes: () => void; onClose: () => void }) {
  const t = useT();
  return (
    <Overlay title={t.controls.skipSure} onClose={onClose}>
      <div class="two-buttons">
        <button type="button" class="big-btn quiet" onClick={onClose}>{t.controls.cancel}</button>
        <button type="button" class="big-btn" onClick={onYes}>{t.controls.skip}</button>
      </div>
    </Overlay>
  );
}

