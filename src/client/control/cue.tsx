import type { ComponentChildren } from 'preact';
import { HOLD } from '../../core/engine';
import type { Lang } from '../../core/protocol';
import { AGREED } from '../../core/questions';
import { MOVES } from '../../core/scenario';
import type { ControlView } from '../../core/view';
import { Sign } from '../art/icons';
import { clockOf, headOf, NO_FACTS } from '../reads';
import { useT, type Texts } from '../text/lang';
import { useNow } from '../ui/controls';
import { useReality } from '../ui/reality';
import { CUES } from './cues';
import { isDelivering } from './next';
import { ifNobody, inWords, liveAt, partRight, type Seen } from './summary';
import { toneOf } from './timeline';
import { useWords } from './words';

/** From here on it is a list to look something up in, not a result to read aloud. */
const MANY_LINES = 7;

/** What to say, what to look at, and what happened: large enough to read while standing and talking. */
export function CueCard({ view: now, lang, online, serverNow }: { view: ControlView; lang: Lang; online: boolean; serverNow: () => number }) {
  const t = useT();
  const w = useWords();
  const reality = useReality(online && now.kind === 'reality');
  // The join code or a break is on the big screen: then nobody reads or sees any of this.
  const covered = now.cover !== null;
  // While the room looks back, this card is about what they see.
  const view: Seen = covered ? now : now.again ?? now;
  const cue = CUES[lang][view.at]!;
  const facts = view.facts ?? NO_FACTS;
  const reads = headOf(view, t);
  const nobody = ifNobody(view, w);
  const clock = clockOf(view, t);
  const lines = covered ? [] : inWords(view, t, w, reality);
  const note = covered ? w.covered : now.past ? w.again : null;
  const right = partRight(view);
  const watch = cue.agreed && view.ask?.before === null && right !== null && right >= AGREED ? cue.agreed : cue.watch;
  return (
    <section class={`cue ${toneOf(view)}`} key={view.at}>
      <header>
        <b>{clock ? [clock.time, clock.when].filter(Boolean).join(', ') : t.part[view.section]}</b>
        {clock && <span>{t.part[view.section]}</span>}
      </header>
      <div class="cue-text">
        {note && <p class="cue-note"><Sign name="eye" /> {note}</p>}
        <h1>{cue.name}</h1>
        <p class="say"><span class="hide">{w.say}: </span>{nobody ?? (typeof cue.say === 'string' ? cue.say : cue.say(facts))}</p>
        {isDelivering(now) && <LiveNow view={now} serverNow={serverNow} />}
        <Answers view={view} />
        <dl>
          {lines.length > 0 && <Row name={w.sees} class={lines.length > MANY_LINES ? 'result many' : 'result'}>{lines.map((x, i) => <span key={i}>{x} </span>)}</Row>}
          {cue.dont && <Row name={w.dont} class="dont">{cue.dont}</Row>}
          {watch && !nobody && <Row name={w.watch}>{watch}</Row>}
          {/* What is on the screen at the end of a level is the sentence to say, so that is above already. */}
          {!covered && view.kind !== 'done' && <Row name={w.reads} class="reads">{reads.h}{reads.s ? ` ${/[.?!:…”’]$/.test(reads.h) ? '' : '– '}${reads.s}` : ''}</Row>}
          {cue.asks && !nobody && <Row name={w.asks} class="asks">{cue.asks.map(({ q, a }) => <span key={q}><b>{q}</b> {a}</span>)}</Row>}
        </dl>
      </div>
    </section>
  );
}

/** A delivery takes seconds, so nobody reads then: what changes is large enough to count along with. */
function LiveNow({ view, serverNow }: { view: ControlView; serverNow: () => number }) {
  const { big, quarter, lines } = liveAt(view, useNow(serverNow, 100), useT(), useWords());
  return (
    <div class="live">
      <b class="num">{big}</b>
      {quarter !== null && <ol>{Array.from({ length: HOLD.quarters }, (_, i) => i + 1).map((q) => <li key={q} class={q < quarter ? 'done' : q === quarter ? 'now' : ''}>{q}</li>)}</ol>}
      {lines.map((x, i) => <p key={i}>{x}</p>)}
    </div>
  );
}

/** While people come in: next to who is in, because the rest of the screen is about what has to be ready. */
export function LobbyCard({ view, lang }: { view: ControlView; lang: Lang }) {
  const w = useWords();
  const { say, watch, dont } = CUES[lang][view.at]!;
  return (
    <section class="cue plain lobby-cue">
      <div class="cue-text">
        <p class="say"><span class="hide">{w.say}: </span>{typeof say === 'string' ? say : say(NO_FACTS)}</p>
        <dl>
          {dont && view.parts.check && <Row name={w.dont} class="dont">{dont}</Row>}
          {watch && <Row name={w.watch}>{watch}</Row>}
        </dl>
      </div>
    </section>
  );
}

function Row({ name, class: kind = '', children }: { name: string; class?: string; children: ComponentChildren }) {
  return <div class={kind}><dt>{name}</dt><dd>{children}</dd></div>;
}

const LETTERS = 'ABCD';

function optionsOf(view: Seen, t: Texts): { id: number; mark: string; text: string }[] {
  if (view.ask) {
    const texts = t.q[view.ask.q].options(view.facts ?? NO_FACTS);
    return view.ask.options.map((id, i) => ({ id, mark: LETTERS[i]!, text: texts[id]! }));
  }
  return MOVES.map((m, id) => ({ id, mark: '', text: `${t.area[m.place]}: ${t.LESS[m.action]}` }));
}

/** The answers so far, and which one is right: only this screen shows that before the room has voted. */
export function Answers({ view }: { view: Seen }) {
  const t = useT();
  const { peek } = view;
  if (!peek) return null;
  const most = Math.max(1, ...peek.counts);
  return (
    <ol class="answers">
      {optionsOf(view, t).map(({ id, mark, text }) => (
        <li key={id} class={id === peek.right ? 'right' : ''}>
          <b>{mark}{id === peek.right && <Sign name="yes" label={t.phone.ask.right} />}</b>
          <span>{text}<i style={{ width: `${(peek.counts[id]! / most) * 100}%` }} /></span>
          <b class="num">{peek.counts[id]}</b>
        </li>
      ))}
    </ol>
  );
}
