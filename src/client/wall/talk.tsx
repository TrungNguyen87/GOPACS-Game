import type { ComponentChildren } from 'preact';
import { DAYS, type Level } from '../../core/scenario';
import { cardOf } from '../../core/script';
import { Sign } from '../art/icons';
import { Figure, Talkers } from '../art/people';
import { headOf, NO_FACTS } from '../reads';
import { useT } from '../text/lang';
import { Contracts, Flow, Party, Work } from './boards';
import { Door } from './hall';
import { Picture } from './pictures';
import { Head, type SceneProps } from './stage';

// ---------------------------------------------------------------- explain it to your neighbour

export function Explain({ view }: SceneProps) {
  const t = useT();
  const { stage } = view;
  if (stage !== 'shown') {
    return (
      <Picture scene="dusk" class="explain">
        <Head view={view} />
        <Talkers who={stage === 'first' ? 'left' : stage === 'second' ? 'right' : null} />
      </Picture>
    );
  }
  const { part, listeners } = view.heard!;
  const least = Math.min(...part);
  return (
    <Work>
      <Head view={view} />
      <div class="heard">
        {t.heard.map((line, i) => (
          <div key={i} class={listeners > 0 && part[i] === least ? 'least' : ''}>
            <p>{line}</p>
            <span class="heard-bar"><i style={{ width: `${part[i]! * 100}%` }} /></span>
            <b class="num">{t.f.pct(part[i]!)}</b>
          </div>
        ))}
      </div>
    </Work>
  );
}

// ---------------------------------------------------------------- what this room did

const LEVELS: readonly Level[] = ['ahead', 'intra'];
const MOST_NAMES = 3;

export function Final({ view }: SceneProps) {
  const t = useT();
  const F = t.wall.final;
  const { days, checks, best } = view.review!;
  if (view.stage === 'names') {
    const cards = [
      { title: F.market, list: best.market, class: 'market' },
      { title: F.know, list: best.know, class: 'know' },
      { title: F.deliver, list: best.deliver, class: 'deliver' },
    ];
    return (
      <Picture scene="dusk" class="final">
        <Head view={view}>{cards.every((c) => !c.list) && <p class="sub">{F.nobody}</p>}</Head>
        <div class="winners">
          {cards.map(({ title, list, class: c }, i) => list && (
            <div key={c} class={`card winner ${c}`} style={{ animationDelay: `${i * 0.7}s` }}>
              <span>{title}</span>
              {/* Three names out of ten who did equally well would be unfair. */}
              {list.names.length > MOST_NAMES
                ? <h2>{F.several(list.names.length)}</h2>
                : <h2 class={list.names.length > 1 ? 'several' : ''}>{list.names.map((name, x) => <span key={x}>{name}</span>)}</h2>}
              <b class="num">{F.of(list.value)}</b>
            </div>
          ))}
        </div>
      </Picture>
    );
  }
  // The three questions and the first three lessons are about the same things, in the same order.
  const shifts = checks.map((c, i) => ({ ...c, key: t.lessons[i]!.key })).filter((c) => c.before !== null && c.after !== null);
  return (
    <Picture scene="dusk" class="final">
      <Head view={view} />
      <div class="results">
        {days.length > 0 && (
          <div class="card">
            <h2>{F.days}</h2>
            {LEVELS.map((level) => {
              const rounds = days.filter(({ day }) => DAYS[day].level === level);
              return rounds.length > 0 && (
                <div key={level} class={`day-list ${level}`}>
                  <h3>{t.part[level]}</h3>
                  <ul>{rounds.map(({ day, outcome }) => <li key={day} class={outcome.ok ? 'ok' : 'not'}><Sign name={outcome.ok ? 'yes' : 'no'} /><span>{t.day[day]}</span></li>)}</ul>
                </div>
              );
            })}
          </div>
        )}
        {shifts.length > 0 && (
          <div class="card wide">
            <h2>{F.learned}</h2>
            {shifts.map(({ key, before, after }) => <div key={key} class="shift"><span>{key}</span><Shift before={before!} after={after!} /></div>)}
            <p class="shift-key"><i class="from" /> {t.wall.again.before} <i class="to" /> {t.wall.again.now}</p>
          </div>
        )}
      </div>
    </Picture>
  );
}

/** Two dots on one line: how many were right before, and how many now. */
function Shift({ before, after }: { before: number; after: number }) {
  const t = useT();
  const [lo, hi] = before < after ? [before, after] : [after, before];
  // Two numbers that would touch each other each go to their own side.
  const side = (x: number) => (hi - lo > 0.14 ? '' : x === lo ? 'lower' : 'higher');
  return (
    <span class="shift-line" role="img" aria-label={`${t.wall.again.before}: ${t.f.pct(before)}, ${t.wall.again.now}: ${t.f.pct(after)}`}>
      <i class="way" style={{ left: `${lo * 100}%`, width: `${(hi - lo) * 100}%` }} />
      <i class="from" style={{ left: `${before * 100}%` }}>{before !== after && <b class={side(before)}>{t.f.pct(before)}</b>}</i>
      <i class="to" style={{ left: `${after * 100}%` }}><b class={before === after ? '' : side(after)}>{t.f.pct(after)}</b></i>
    </span>
  );
}

// ---------------------------------------------------------------- the talk at the end

/** Every card first asks, and most of them have our own answer as a second step. */
export function Debrief({ view }: SceneProps) {
  const t = useT();
  const M = t.wall.debriefMore;
  const { card, answered } = cardOf(view.stage);
  const { early, late, bills, waited } = view.review!;
  let body: ComponentChildren = null;
  if (card === 'clocks') {
    const vote = (open: boolean, time: string, answer: string, part: number | null) => (
      <div class="twice"><Door open={open} /><div><b class="num">{time}</b><h2>{answer}</h2>{part !== null && <p>{M.said(t.f.pct(part))}</p>}</div></div>
    );
    body = <div class="two">{vote(true, M.vote.early, t.q.early.options(NO_FACTS)[1]!, early)}{vote(false, M.vote.late, t.q.late.options(NO_FACTS)[0]!, late)}</div>;
  } else if (card === 'money') {
    // The question is who pays whom, so the arrows and the amounts come with the answer.
    body = (
      <div class={`money-both${answered ? '' : ' unanswered'}`}>
        <b>{M.ahead}</b>
        <Contracts sum={bills.ahead ? t.f.eur(bills.ahead.paid) : undefined} />
        <b class="redispatch">{M.intra}</b>
        <div class="money three">
          <Party name={t.wall.money.buyers} />
          <Flow tone="redispatch" />
          <Party name={t.wall.money.operator} class="operator" sum={bills.intra ? t.f.eur(bills.intra.paid) : undefined} note={t.wall.money.difference} />
          <Flow tone="redispatch" />
          <Party name={t.wall.money.sellers} />
        </div>
      </div>
    );
  } else if (card === 'auction') {
    body = <div class="colleague"><svg viewBox="-170 90 340 470" aria-hidden="true"><Figure body="#20304a" skin="#c98d63" hair="#5b5f66" talks={!answered} /></svg><p>{t.f.quote(M.quote)}</p></div>;
  } else if (card === 'choice') {
    const list = (title: string, items: readonly string[], tone: string) => <div class={`card choice-card ${tone}`}><h2>{title}</h2><ul>{items.map((x) => <li key={x}>{x}</li>)}</ul></div>;
    body = <div class="two">{list(t.phone.ticket.contract, M.choice.contract, 'contract')}{list(t.phone.ticket.redispatch, M.choice.redispatch, 'redispatch')}</div>;
  } else if (card === 'bill') {
    const rows = [
      ...(bills.ahead ? [{ name: M.ahead, sum: bills.ahead.paid, price: bills.ahead.price, tone: 'contract' }] : []),
      ...(waited !== null ? [{ name: M.waited, sum: waited, price: null, tone: 'ghost contract' }] : []),
      ...(bills.intra ? [{ name: M.intra, sum: bills.intra.paid, price: bills.intra.price, tone: 'redispatch' }, { name: M.atCost, sum: bills.intra.atCost, price: null, tone: 'ghost redispatch' }] : []),
    ];
    const most = Math.max(1, ...rows.map((x) => x.sum));
    // The levels did not solve the same number of MWh, so the length of a bar alone would say the wrong thing.
    body = <div class="bill">{rows.map((x) => <div key={x.name} class={x.tone}><span>{x.name}{x.price !== null && <small>{t.wall.result.perMwh(x.price)}</small>}</span><i><em style={{ width: `${(Math.max(0, x.sum) / most) * 100}%` }} /></i><b class="num">{t.f.eur(x.sum)}</b></div>)}</div>;
  } else {
    body = <ul class="left-out">{M.left.map((x) => <li key={x}>{x}</li>)}</ul>;
  }
  return (
    <Work class={`debrief${t.wall.debrief[card].a ? ' asks' : ''}`}>
      <Head view={view} sub={false}>{card === 'clocks' && <p class="sub">{M.question}</p>}</Head>
      <div class="debrief-body">{body}</div>
      {answered && <p class="our-answer">{headOf(view, t).s}</p>}
    </Work>
  );
}
