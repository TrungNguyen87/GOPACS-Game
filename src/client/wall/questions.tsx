import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { ScreenView } from '../../core/view';
import { Sign } from '../art/icons';
import { Talkers } from '../art/people';
import { NO_FACTS } from '../reads';
import { useT } from '../text/lang';
import { LoadChart, MeritChart, mwRange, priceRange } from '../ui/charts';
import { Messages, Money, Work } from './boards';
import { Door, MarketHall } from './hall';
import { Head, type SceneProps } from './stage';

const LETTERS = 'ABCD';

function Options({ view }: { view: ScreenView }) {
  const t = useT();
  const { q, options, right, counts } = view.ask!;
  const names = t.q[q].options(view.facts ?? NO_FACTS);
  const all = counts?.reduce((a, b) => a + b, 0) ?? 0;
  return (
    <ol class={`options${right !== null ? ' shown' : ''}`}>
      {options.map((option, i) => (
        <li key={option} class={right === null ? '' : option === right ? 'right' : 'wrong'}>
          {counts && all > 0 && <i style={{ width: `${(counts[option]! / all) * 100}%` }} />}
          <b>{right === option ? <Sign name="yes" /> : LETTERS[i]}</b>
          <span>{names[option]}</span>
          {/* Its place is there from the beginning, or the words would move when the answer comes. */}
          <em class="num">{counts && all > 0 && counts[option]}</em>
        </li>
      ))}
    </ol>
  );
}

/** What people look at while they think. It never gives the answer away. */
function Evidence({ view }: { view: ScreenView }) {
  const t = useT();
  const { q, right } = view.ask!;
  const facts = view.facts ?? NO_FACTS;
  const shown = right !== null;
  switch (q) {
    case 'cheapest': {
      const bids = view.bids!;
      return <div class="fill"><MeritChart bids={bids} need={facts.request} needText={t.wall.board.asked(facts.request)} tone="contract" range={priceRange(bids)} mw={mwRange(bids, facts.request)} width={860} height={540} /></div>;
    }
    case 'noord': {
      const bids = view.buys!;
      return (
        <figure class="titled">
          <figcaption>{t.wall.match.buys}</figcaption>
          <div class="fill"><MeritChart bids={bids} need={facts.need} needText={t.wall.board.needed(facts.need)} tone="redispatch" range={priceRange(bids)} mw={mwRange(bids, facts.need)} width={860} height={500} /></div>
        </figure>
      );
    }
    case 'early':
      return <div class="fill"><MarketHall state="open" /></div>;
    case 'late':
      return <LoadChart chart={view.chart!} width={860} height={540} />;
    case 'spread':
      return <Money sells={facts.sells} buys={facts.buys} secret={!shown} />;
    case 'latest':
      return <Messages view={view} shown={shown} />;
    default:
      return null;
  }
}

/** The headline of a question is the question itself, and that can be long. */
const LONG = 110;

/** The question, what you can answer, and what you may look at while you think. Below that, in the end, why. */
function Asking({ view, evidence, kicker }: { view: ScreenView; evidence?: ComponentChildren; kicker?: string }) {
  const t = useT();
  const { q, options, right } = view.ask!;
  const facts = view.facts ?? NO_FACTS;
  return (
    <Work class={`question${t.q[q].ask(facts).length > LONG ? ' long' : ''}${evidence ? '' : ' alone'}${options.length > 3 ? ' four' : ''}`}>
      <Head view={view} kicker={kicker} sub={false} />
      <Options view={view} />
      {evidence && <div class="evidence">{evidence}</div>}
      {right !== null && <p class="why">{t.q[q].why(facts)}</p>}
    </Work>
  );
}

export function Question({ view }: SceneProps) {
  return <Asking view={view} evidence={<Evidence view={view} />} />;
}

/** One of the three questions from before the game. The room sees what it has learned. */
export function Again({ view }: SceneProps) {
  const { before, after } = view.ask!;
  return <Asking view={view} kicker={useT().wall.again.h} evidence={before !== null && after !== null && <BeforeNow before={before} now={after} />} />;
}

function BeforeNow({ before, now }: { before: number; now: number }) {
  const t = useT();
  const column = (label: string, part: number, class_: string) => (
    <div class={class_}><i style={{ height: `${part * 76}%` }}><b class="num">{t.f.pct(part)}</b></i><span>{label}</span></div>
  );
  return (
    <figure class="before-now">
      {column(t.wall.again.before, before, 'before')}
      {column(t.wall.again.now, now, 'now')}
      <figcaption>{t.wall.again.who}</figcaption>
    </figure>
  );
}

/** The same question as at 06:52, after the market has closed. */
export function Debate({ view }: SceneProps) {
  const t = useT();
  const D = t.wall.debate;
  const { stage } = view;
  if (stage === 'talk') {
    return (
      <Work class="talk">
        <Head view={view} />
        <Talkers who="both" />
        <Later key={view.at} class="hint-line" ms={HINT_MS}>{D.hint}</Later>
      </Work>
    );
  }
  if (stage === 'shown') return <Twice view={view} />;
  return <Asking view={view} kicker={stage === 'again' ? D.again : undefined} evidence={<Evidence view={view} />} />;
}

/** One question, two answers: only the door of the market makes the difference. And how the room did. */
function Twice({ view }: { view: ScreenView }) {
  const t = useT();
  const D = t.wall.debate;
  const { before, counts, right, earlier } = view.ask!;
  const all = counts?.reduce((a, b) => a + b, 0) ?? 0;
  const votes = [
    { say: D.earlier, part: earlier },
    { say: D.before, part: before },
    // When nearly everybody was right at once, there was no second vote.
    { say: before === null ? D.only : D.after, part: all > 0 ? counts![right!]! / all : null },
  ];
  return (
    <Work class="shown-twice">
      <Head view={view} sub={false} />
      <div class="two">
        {[D.then, D.now].map(({ time, answer }, i) => <div key={time} class="twice"><Door open={i === 0} /><div><b class="num">{time}</b><h2>{answer}</h2></div></div>)}
      </div>
      <ul class="votes">
        {votes.map(({ say, part }, i) => part !== null && <li key={i}><span>{say(t.f.pct(part))}</span><i><em style={{ width: `${part * 100}%` }} /></i></li>)}
      </ul>
      <Later class="why" ms={view.past ? 0 : WHY_MS}>{D.why}</Later>
    </Work>
  );
}

/** Help that comes only when the talking has gone on for a while. */
const HINT_MS = 15_000;
/** First somebody in the room tries to explain it. */
const WHY_MS = 12_000;

/** Comes later, in a place that was kept free for it. */
function Later({ ms, class: extra, children }: { ms: number; class: string; children: ComponentChildren }) {
  const [shown, show] = useState(ms === 0);
  useEffect(() => {
    const timer = setTimeout(() => show(true), ms);
    return () => clearTimeout(timer);
  }, []);
  return <p class={`${extra} later${shown ? ' on' : ''}`}>{children}</p>;
}
