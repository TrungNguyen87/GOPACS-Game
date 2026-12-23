import type { ComponentChildren } from 'preact';
import type { Lang } from '../../core/protocol';
import { MOVES } from '../../core/scenario';
import type { ControlView } from '../../core/view';
import { Sign } from '../art/icons';
import { clockOf, headOf, NO_FACTS } from '../reads';
import { useT, type Texts } from '../text/lang';
import { CUES } from './cues';
import { ifNobody, inWords } from './summary';
import { toneOf } from './timeline';
import { useWords } from './words';

/** What to say, what to look at, and what happened: large enough to read while standing and talking. */
export function CueCard({ view, lang }: { view: ControlView; lang: Lang }) {
  const t = useT();
  const w = useWords();
  const cue = CUES[lang][view.at]!;
  const facts = view.facts ?? NO_FACTS;
  const reads = headOf(view, t);
  const lines = inWords(view, t, w);
  const nobody = ifNobody(view, w);
  const clock = clockOf(view, t);
  return (
    <section class={`cue ${toneOf(view)}`} key={view.at}>
      <header>
        <b>{clock ? [clock.time, clock.when].filter(Boolean).join(', ') : t.part[view.section]}</b>
        {clock && <span>{t.part[view.section]}</span>}
      </header>
      <div class="cue-text">
        <h1>{cue.name}</h1>
        <p class="say"><span class="hide">{w.say}: </span>{nobody ?? (typeof cue.say === 'string' ? cue.say : cue.say(facts))}</p>
        <Answers view={view} />
        <dl>
          {lines.length > 0 && <Row name={w.sees} class="result">{lines.map((x) => <span key={x}>{x} </span>)}</Row>}
          {cue.dont && <Row name={w.dont} class="dont">{cue.dont}</Row>}
          {cue.watch && !nobody && <Row name={w.watch}>{cue.watch}</Row>}
          <Row name={w.reads} class="reads">{reads.h}{reads.s ? ` ${/[.?!:”’]$/.test(reads.h) ? '' : '– '}${reads.s}` : ''}</Row>
          {cue.asks && !nobody && <Row name={w.asks} class="asks">{cue.asks.map(({ q, a }) => <span key={q}><b>{q}</b> {a}</span>)}</Row>}
        </dl>
      </div>
    </section>
  );
}

function Row({ name, class: kind = '', children }: { name: string; class?: string; children: ComponentChildren }) {
  return <div class={kind}><dt>{name}</dt><dd>{children}</dd></div>;
}

const LETTERS = 'ABCD';

function optionsOf(view: ControlView, t: Texts): { id: number; mark: string; text: string }[] {
  if (view.ask) {
    const texts = t.q[view.ask.q].options(view.facts ?? NO_FACTS);
    return view.ask.options.map((id, i) => ({ id, mark: LETTERS[i]!, text: texts[id]! }));
  }
  return MOVES.map((m, id) => ({ id, mark: '', text: `${t.area[m.place]}: ${t.LESS[m.action]}` }));
}

/** The answers so far, and which one is right: only this screen shows that before the room has voted. */
export function Answers({ view }: { view: ControlView }) {
  const t = useT();
  const { peek } = view;
  if (!peek) return null;
  const most = Math.max(1, ...peek.counts);
  return (
    <ol class="answers">
      {optionsOf(view, t).map(({ id, mark, text }) => (
        <li key={id} class={id === peek.right ? 'right' : ''}>
          <b>{id === peek.right ? <Sign name="yes" label={t.phone.ask.right} /> : mark}</b>
          <span>{text}<i style={{ width: `${(peek.counts[id]! / most) * 100}%` }} /></span>
          <b class="num">{peek.counts[id]}</b>
        </li>
      ))}
    </ol>
  );
}
