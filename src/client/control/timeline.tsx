import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import type { ClientMsg } from '../../core/protocol';
import type { Section } from '../../core/script';
import type { ControlView } from '../../core/view';
import { Sign } from '../art/icons';
import { levelOf, roundOf } from '../reads';
import { useT, type Texts } from '../text/lang';
import { blockAt, expected, stepIn, type Block } from './plan';
import { useWords } from './words';
import type { Words } from './words.en';

const SECTIONS: readonly Section[] = ['start', 'ahead', 'intra', 'end'];

/** A round by its number, the rest by one word. */
export function shortName(block: Block, t: Texts, w: Words): ComponentChildren {
  if (block.day) return block.nth;
  if (block.id === 'gate') return t.wall.gate.time;
  if (block.id.startsWith('done:')) return <Sign name="nostar" label={w.sheet.result} />;
  return w.sheet.short[block.id as keyof typeof w.sheet.short];
}

/** "round 2 · A sunny Sunday" */
export function titleOf(block: Block, t: Texts, w: Words): string {
  if (block.day) return block.nth ? `${t.round(block.nth)} · ${t.day[block.day]}` : t.day[block.day];
  if (block.id.startsWith('done:')) return w.sheet.result;
  return w.sheet.parts[block.id as keyof typeof w.sheet.parts];
}

/** Everything that is played on one line: parts, rounds, and only the current block opened. A press opens the run sheet, with what is left out as well. */
export function Timeline({ view, plan, onOpen }: { view: ControlView; plan: readonly Block[]; onOpen: () => void }) {
  const t = useT();
  const w = useWords();
  const here = blockAt(plan, view.beat);
  const { n, of } = stepIn(plan[here]!, view.at);
  return (
    <button type="button" class="line-of-time" onClick={onOpen} title={`${w.sheet.h} (T)`} aria-label={`${w.sheet.h}: ${where(view, plan, t, w)}`}>
      {SECTIONS.map((section) => {
        const blocks = plan.map((b, i) => ({ b, i })).filter(({ b }) => b.section === section && !b.out);
        const inside = plan[here]!.section === section;
        return (
          <span key={section} class={`part ${section}${inside ? ' here' : ''}${blocks.at(-1)!.i < here ? ' past' : ''}`}>
            <small>{section === 'ahead' || section === 'intra' ? <>{t.level[section].n}<span> · {t.level[section].name}</span></> : t.part[section]}</small>
            <span class="blocks">
              {blocks.map(({ b, i }) => (
                <b key={b.id} class={i === here ? 'now' : i < here ? 'past' : ''}>
                  {shortName(b, t, w)}
                  {i === here && of > 1 && <i class="steps" aria-hidden="true">{Array.from({ length: of }, (_, x) => <i key={x} class={x < n - 1 ? 'past' : x === n - 1 ? 'now' : ''} />)}</i>}
                </b>
              ))}
            </span>
          </span>
        );
      })}
    </button>
  );
}

/** "Level 2 · round 1 · Eagles · step 2 of 15" */
export function where(view: ControlView, plan: readonly Block[], t: Texts, w: Words): string {
  const block = plan[blockAt(plan, view.beat)]!;
  const { n, of } = stepIn(block, view.at);
  const level = levelOf(view);
  return [level ? t.level[level].n : t.part[view.section], roundOf(view, t), of > 1 ? w.steps(n, of) : null].filter(Boolean).join(' · ');
}

/** The same for a phone: one line of words, and a bar in which every block is as long as it takes. */
export function ShortLine({ view, plan, onOpen }: { view: ControlView; plan: readonly Block[]; onOpen: () => void }) {
  const t = useT();
  const w = useWords();
  const here = blockAt(plan, view.beat);
  return (
    <button type="button" class="short-line" onClick={onOpen}>
      <span>{where(view, plan, t, w)}</span>
      <span class="bar-of-time" aria-hidden="true">
        {plan.filter((b) => !b.out).map((b) => <i key={b.id} class={`${b.section}${plan.indexOf(b) < here ? ' past' : plan.indexOf(b) === here ? ' now' : ''}`} style={{ flexGrow: Math.max(1, b.minutes) }} />)}
      </span>
    </button>
  );
}

/** What Next leads to, for as far as there is room: the steps of this round, and what comes after it. */
export function ThisRound({ view, plan, nameOf }: { view: ControlView; plan: readonly Block[]; nameOf: (at: string) => string }) {
  const t = useT();
  const w = useWords();
  const list = useRef<HTMLOListElement>(null);
  const here = blockAt(plan, view.beat);
  const steps = plan[here]!.beats.flatMap((b) => b.stages.map((s) => `${b.id}/${s.id}`));
  const now = steps.indexOf(view.at);
  const after = plan.slice(here + 1).find((b) => !b.out);
  useLayoutEffect(() => {
    // The small copy above this list comes and goes, so there is not always the same room for it.
    const watch = new ResizeObserver(([entry]) => {
      const box = entry!.target;
      const top = (box.children[Math.max(0, now - 1)] as HTMLElement).offsetTop;
      box.scrollTop = top;
      // Near the end of the list the first row in sight is cut as well.
      box.classList.toggle('cut', top - box.scrollTop > 1);
    });
    watch.observe(list.current!);
    return () => watch.disconnect();
  }, [now]);
  return (
    <section class={`this-round ${view.section}`}>
      <ol ref={list}>
        {steps.map((at, i) => (
          <li key={at} class={i < now ? 'past' : i === now ? 'now' : ''} aria-current={i === now ? 'step' : undefined}>
            <i>{i < now && <Sign name="yes" label={w.sheet.played} />}</i>{nameOf(at)}
          </li>
        ))}
      </ol>
      {after && <p>{w.next.then(titleOf(after, t, w))}</p>}
    </section>
  );
}

/** Who moves the game: the most important switch, so it is always visible. */
export function ModeSwitch({ view, send }: { view: ControlView; send: (msg: ClientMsg) => void }) {
  const w = useWords();
  const key = (auto: boolean, name: string, title: string) => (
    <button type="button" aria-pressed={view.auto === auto} title={title} onClick={() => view.auto !== auto && send({ t: 'setup', auto })}>{name}</button>
  );
  return <div class="mode" role="group" aria-label={w.setup.how}>{key(false, w.mode.hand, `${w.mode.handS} (A)`)}{key(true, w.mode.auto, `${w.mode.autoS} (A)`)}</div>;
}

/** When the bell will ring: that is what a teacher wants to know. */
export function DoneAt({ view }: { view: ControlView }) {
  const w = useWords();
  const at = new Date(Date.now() + expected(view) * 60_000);
  return <p class="done-at">{w.doneAt(`${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`)}</p>;
}

/** Colour of a part of the game. */
export const toneOf = (view: Pick<ControlView, 'section'>): string => levelOf(view) ?? 'plain';
