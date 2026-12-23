import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { LENT_MS, type ClientMsg, type Lang } from '../../core/protocol';
import { SEASONS } from '../../core/scenario';
import type { Kind, Section } from '../../core/script';
import type { Cover } from '../../core/state';
import type { ControlView, Facts } from '../../core/view';
import { Sign, type SignName } from '../art/icons';
import { GUIDES } from '../landing';
import { levelOf, NO_FACTS } from '../reads';
import { useT } from '../text/lang';
import { LangSwitch, Qr } from '../ui/bits';
import { CUES } from './cues';
import { coverFor, isDelivering } from './next';
import { blockAt, hourOf, type Block } from './plan';
import { titleOf } from './timeline';
import { useWords } from './words';
import type { Words } from './words.en';
import { openWall } from './wallstatus';

export type DrawerName = 'sheet' | 'people' | 'lend' | 'picture' | 'more';
type Send = (msg: ClientMsg) => void;

/** Opens over the side of the screen: the cue card, the clock and Next stay where they are. */
export function Drawer({ title, onClose, children, foot }: { title: string; onClose: () => void; children: ComponentChildren; foot?: ComponentChildren }) {
  const t = useT();
  const box = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    box.current!.focus();
    // The run sheet opens where the game is.
    const now = box.current!.querySelector<HTMLElement>('article.now');
    if (now) now.closest('.drawer-body')!.scrollTop = now.offsetTop - 12;
  }, []);
  return (
    <section class="drawer" role="dialog" aria-label={title} tabIndex={-1} ref={box}>
      <header><h2>{title}</h2><button type="button" class="ctl-key" onClick={onClose}><Sign name="no" /> {t.frame.close}</button></header>
      <div class="drawer-body">{children}</div>
      {foot && <footer>{foot}</footer>}
    </section>
  );
}

export function Key({ sign, name, on, onPress, disabled }: { sign: SignName; name: string; on?: boolean; onPress: () => void; disabled?: boolean }) {
  return <button type="button" class="ctl-key" aria-pressed={on} disabled={disabled} onClick={onPress}><Sign name={sign} /><span>{name}</span></button>;
}

/** A press that cannot be undone asks once more, in the same place. */
function Sure({ ask, yes, children, onYes }: { ask: string; yes: string; children: (open: () => void) => ComponentChildren; onYes: () => void }) {
  const [open, setOpen] = useState(false);
  if (!open) return <>{children(() => setOpen(true))}</>;
  return <Question ask={ask} yes={yes} onYes={() => { setOpen(false); onYes(); }} onNo={() => setOpen(false)} />;
}

function Question({ ask, yes, onYes, onNo }: { ask: string; yes: string; onYes: () => void; onNo: () => void }) {
  const t = useT();
  return (
    <div class="sure" role="alert">
      <p>{ask}</p>
      <button type="button" class="ctl-key white" onClick={onYes}>{yes}</button>
      <button type="button" class="ctl-key" onClick={onNo}>{t.frame.cancel}</button>
    </div>
  );
}

// ---------------------------------------------------------------- the run sheet

const SECTIONS: readonly Section[] = ['start', 'ahead', 'intra', 'end'];
/** Steps with something that is worth seeing twice. */
const AGAIN: readonly Kind[] = ['level', 'who', 'question', 'award', 'debate', 'match', 'result', 'done', 'surprise', 'again', 'explain', 'final'];
/** Before a round is played nobody knows its numbers, except those of the power station that always joins. */
const DECOY = SEASONS.winter.decoy!;
const UNKNOWN = { ...NO_FACTS, request: NaN, call: NaN, need: NaN, sells: NaN, buys: NaN, cable: NaN, decoyPrice: DECOY.price, decoyHours: DECOY.maxHours } satisfies Facts;

export function RunSheet({ view, plan, lang, send, onDone }: { view: ControlView; plan: readonly Block[]; lang: Lang; send: Send; onDone: () => void }) {
  const t = useT();
  const w = useWords();
  const S = w.sheet;
  const cues = CUES[lang];
  const here = blockAt(plan, view.beat);
  const [opened, setOpened] = useState(plan[here]!.id);
  const steps = (block: Block, i: number) => {
    const all = block.beats.flatMap((beat) => beat.stages.map((stage, x) => ({ beat, at: `${beat.id}/${stage.id}`, last: x === beat.stages.length - 1 })));
    const now = all.findIndex((x) => x.at === view.at);
    return (
      <ol class="run-steps">
        {all.map(({ beat, at, last }, x) => {
          const cue = cues[at]!;
          const past = i < here || (i === here && x < now);
          // A step that was cut short is behind us as well, but nobody has seen it.
          const seen = past && (beat.id === view.beat || view.played.includes(beat.id));
          return (
            <li key={at} class={past ? 'past' : x === now ? 'now' : ''}>
              <b>{seen && <Sign name="yes" label={S.played} />}{cue.name}{x === now && <em>{S.now}</em>}</b>
              {!past && x !== now && <p>{(typeof cue.say === 'string' ? cue.say : cue.say(UNKNOWN)).replace(/€?NaN/g, '…')}</p>}
              {seen && beat.id !== view.beat && last && AGAIN.includes(beat.kind) && <button type="button" onClick={() => { send({ t: 'look', beat: beat.id }); onDone(); }}><Sign name="eye" /> {S.again}</button>}
            </li>
          );
        })}
      </ol>
    );
  };
  return (
    <>
      <p class="hint">{S.s}</p>
      {SECTIONS.map((section) => (
        <section key={section} class={`run-part ${section}`}>
          <h3>{t.part[section]}</h3>
          {plan.map((block, i) => block.section === section && (
            <article key={block.id} class={`${i === here ? 'now' : i < here ? 'past' : ''}${block.out ? ' out' : ''}`}>
              <header>
                <button type="button" aria-expanded={opened === block.id} onClick={() => setOpened(opened === block.id ? plan[here]!.id : block.id)}>
                  <b>{titleOf(block, t, w)}</b>
                  <small>{[block.day ? `${hourOf(block.day)}:00` : null, block.out ? S.leftOut : i < here ? S.played : i === here ? S.now : null, i < here || block.minutes === 0 ? null : S.minutes(block.minutes)].filter(Boolean).join(' · ')}</small>
                </button>
                {block.part && i > here && (
                  <button type="button" class="ctl-key" onClick={() => send({ t: 'setup', parts: { [block.part!]: block.out } })}>{block.out ? S.play : S.leave}</button>
                )}
              </header>
              {opened === block.id && !block.out && steps(block, i)}
            </article>
          ))}
        </section>
      ))}
    </>
  );
}

/** The first round of a level explains what the next ones build on. A shortcut has to say so before it is taken. */
export function losesOf(view: ControlView, over: 'round' | 'level', { loses }: Words['sheet']): string | null {
  if (levelOf(view) === 'ahead') return view.played.includes('question:early') ? null : loses.early;
  return over === 'round' && view.day === 'eagles' && ['surprise', 'debate', 'level'].includes(view.kind) ? loses.example : null;
}

/** Over the rest of a round or a level: there is no way back, so it says where it leads and asks again. */
export function Jumps({ view, lang, send, onDone }: { view: ControlView; lang: Lang; send: Send; onDone: () => void }) {
  const w = useWords();
  const S = w.sheet;
  const [asks, setAsks] = useState<'round' | 'level' | null>(null);
  const level = levelOf(view);
  const { round, level: rest } = view.jumps;
  const to = asks && view.jumps[asks];
  if (to) {
    return (
      <Question
        ask={[S.sure(to.minutes, CUES[lang][to.at]!.name), losesOf(view, asks, S)].filter(Boolean).join(' ')} yes={S.yes} onNo={() => setAsks(null)}
        onYes={() => { send({ t: 'jump', at: view.at, over: asks }); onDone(); }}
      />
    );
  }
  return (
    <div class="jumps">
      <b>{S.finish}</b>
      {round && <button type="button" class="ctl-key" onClick={() => setAsks('round')}><Sign name="skip" /> {level ? S.round : S.end}</button>}
      {level && rest && <button type="button" class="ctl-key" onClick={() => setAsks('level')}><Sign name="skip" /> {S.level[level]}</button>}
    </div>
  );
}

// ---------------------------------------------------------------- players

export function People({ view, send }: { view: ControlView; send: Send }) {
  const w = useWords();
  const P = w.people;
  return (
    <div class="people">
      {view.people.length === 0 && <p class="hint">{P.none}</p>}
      <ul>
        {view.people.map((p) => (
          <li key={p.id} class={p.online ? '' : 'offline'}>
            <Sure ask={P.sure(p.name)} yes={P.yes} onYes={() => send({ t: 'remove', id: p.id })}>
              {(open) => <><span>{p.name}{!p.online && <small> {P.offline}</small>}</span><button type="button" onClick={open} aria-label={P.remove(p.name)} title={P.remove(p.name)}><Sign name="no" /></button></>}
            </Sure>
          </li>
        ))}
      </ul>
      {view.computers > 0 && <p class="hint">{P.computers(view.computers)}</p>}
    </div>
  );
}

// ---------------------------------------------------------------- another device

/** Long enough that nobody can guess it in the two minutes that it works. */
function newKey(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(18)), (x) => x.toString(36).padStart(2, '0')).join('');
}

/** The key is only on the screen after a press: this page may be on a projector by mistake. */
export function Lend({ view, send, joinOrigin, serverNow }: { view: ControlView; send: Send; joinOrigin: string; serverNow: () => number }) {
  const w = useWords();
  const L = w.lend;
  const [lent, setLent] = useState<{ key: string; controls: number; until: number } | null>(null);
  const [, redraw] = useState(0);
  useEffect(() => {
    const id = setInterval(() => redraw((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, []);
  const show = () => {
    const key = newKey();
    setLent({ key, controls: view.controls, until: serverNow() + LENT_MS });
    send({ t: 'lend', key });
  };
  const left = lent ? Math.max(0, Math.ceil((lent.until - serverNow()) / 1000)) : 0;
  const taken = lent !== null && view.controls > lent.controls;
  return (
    <div class="lend">
      <p>{w.setup.phoneS}</p>
      <p class="warning"><Sign name="warn" /> {L.warn}</p>
      {taken ? <p class="good"><Sign name="yes" /> {L.done}</p> : lent && left > 0 ? (
        <>
          <Qr url={`${joinOrigin}/host/${view.code}#k=${lent.key}`} label={L.scan} />
          <p><b>{L.scan}</b> {L.valid(left)}</p>
        </>
      ) : (
        <>
          {lent && <p>{L.over}</p>}
          <button type="button" class="ctl-key white" onClick={show}><Sign name="qr" /> {L.show}</button>
        </>
      )}
      <p class="hint">{L.awake}</p>
      <p>{L.on(view.controls)}</p>
      {view.controls > 1 && <button type="button" class="ctl-key" onClick={() => send({ t: 'reclaim' })}><Sign name="back" /> {L.back}</button>}
    </div>
  );
}

// ---------------------------------------------------------------- everything else

export function More({ view, lang, onLang, send, onOpen, online }: { view: ControlView; lang: Lang; onLang: (lang: Lang) => void; send: Send; onOpen: (name: DrawerName) => void; online: boolean }) {
  const t = useT();
  const w = useWords();
  const cover = (key: Cover) => send({ t: 'cover', what: coverFor(view, key) });
  return (
    <div class="more">
      <div class="keys">
        <Key sign="list" name={w.sheet.h} onPress={() => onOpen('sheet')} />
        <Key sign="people" name={w.people.h(view.people.length)} onPress={() => onOpen('people')} />
        <Key sign="qr" name={view.cover === 'join' ? w.join.off : w.join.on} on={view.cover === 'join'} disabled={isDelivering(view)} onPress={() => cover('join')} />
        <Key sign="cup" name={view.rest ? w.pauseCover.off : w.pauseCover.on} on={view.rest} disabled={isDelivering(view)} onPress={() => cover('break')} />
        <Key sign="bell" name={w.bell} onPress={() => send({ t: 'signal', what: 'bell' })} />
        <Key sign={view.sound ? 'sound' : 'mute'} name={view.sound ? w.sound.on : w.sound.off} on={view.sound} onPress={() => send({ t: 'setup', sound: !view.sound })} />
        {online && <Key sign="eye" name={w.wall.picture} onPress={() => onOpen('picture')} />}
        {online && <Key sign="screen" name={w.wall.open} onPress={() => void openWall(view.code)} />}
        {online && <Key sign="phone" name={w.lend.h} onPress={() => onOpen('lend')} />}
        {document.fullscreenEnabled && <Key sign="full" name={t.frame.fullscreen} onPress={() => void document.documentElement.requestFullscreen()} />}
      </div>
      <div class="langs-row"><span>{w.langWall}</span><LangSwitch lang={view.lang} onPick={(l) => send({ t: 'setup', lang: l })} /></div>
      <div class="langs-row"><span>{w.langOwn}</span><LangSwitch lang={lang} onPick={onLang} /></div>
      <a class="ctl-key" href={GUIDES[lang].master} target="_blank" rel="noopener"><Sign name="list" /> {w.guide}</a>
      <section class="key-list">
        <h3>{w.keys.h}</h3>
        <dl>{w.keys.list.map(({ key, does }) => <div key={key}><dt><kbd>{key}</kbd></dt><dd>{does}</dd></div>)}</dl>
        <p class="hint">{w.keys.clicker}</p>
      </section>
    </div>
  );
}
