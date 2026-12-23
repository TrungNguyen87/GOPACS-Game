import { useEffect, useRef, useState } from 'preact/hooks';
import { QUESTIONS } from '../../core/questions';
import { SEASONS, type DayId } from '../../core/scenario';
import { POINTS, type BidResult } from '../../core/score';
import { cardOf, type Turn } from '../../core/script';
import type { Earning, PhoneAsk, PlayerView } from '../../core/view';
import { ACTIONS, LOOK, PLACES } from '../areas';
import { City } from '../art/city';
import { CompanyTile, Sign } from '../art/icons';
import { levelOf, NO_FACTS } from '../reads';
import { recall, remember } from '../storage';
import { useT } from '../text/lang';
import { Choice } from '../ui/controls';
import { AuctionPanel, Offer, OrderPanel, sawExample } from './bid';
import { LevelCard } from './card';
import { HoldPanel, ReadyPanel } from './hold';
import { Costs, Effect, HoldButton, LookUp, MoveGrid, Points, TicketCard, Title, useHolding, type PanelProps, type Send } from './parts';

// ---------------------------------------------------------------- a phone that rings

function Ringing({ who, note, small, onAccept }: { who: string; note: string; small?: string; onAccept: () => void }) {
  const t = useT();
  useEffect(() => {
    const buzz = () => navigator.vibrate?.([350, 150, 350]);
    buzz();
    const id = setInterval(buzz, 1800);
    return () => {
      clearInterval(id);
      navigator.vibrate?.(0);
    };
  }, []);
  return (
    <div class="incoming">
      <div><h1>{who}</h1><p>{t.phone.call.calling}</p></div>
      <span class="incoming-icon" aria-hidden="true"><Sign name="phone" /></span>
      <p>{note}</p>
      <button type="button" class="accept" onClick={onAccept}><Sign name="phone" />{t.phone.call.accept}</button>
      {small && <small>{small}</small>}
    </div>
  );
}

function CallPanel({ view, send }: PanelProps) {
  const t = useT();
  const C = t.phone.call;
  const { ringing, tickets, stage } = view;
  if (ringing && !view.over) return <Ringing key={view.at} who={C[ringing]} note={C.must} onAccept={() => send({ t: 'accept', at: view.at })} />;
  if (tickets.length > 0) {
    const message = (from: string, list: PlayerView['tickets']) => (
      <section class="message-box"><h2>{from}</h2>{list.map((x) => <TicketCard key={x.i} ticket={x} />)}</section>
    );
    const tennet = view.day === 'tennet';
    const missed = view.missed || ringing !== null;
    // Two messages for one day: which one counts is the question that follows.
    const next = !tennet ? C.then(tickets.map((x) => t.f.clock(x.hour))) : stage === 'tennet' ? undefined : C.two;
    return (
      <>
        <Title sub={missed ? [C.missed, next].filter(Boolean).join(' ') : next}>{missed ? C.called : C.accepted}</Title>
        {tennet && message(C.tennet, tickets.slice(0, 1))}
        {stage !== 'tennet' && message(C.operator, tickets)}
      </>
    );
  }
  return (
    <LookUp>
      <p><strong>{stage === 'shown' ? C.silent : C.other}</strong></p>
      <p>{view.contract?.chosen ? C.silentContract : C.silentNone}</p>
    </LookUp>
  );
}

// ---------------------------------------------------------------- lobby and warm-up

function LobbyPanel({ view, send, onHelp }: PanelProps) {
  const t = useT();
  const L = t.phone.lobby;
  const key = `called:${view.code}`;
  const [called, setCalled] = useState(() => recall(key) !== null);
  const holding = useHolding(send);
  const checks = view.checks ?? [];
  const [i, setI] = useState(() => {
    const first = checks.findIndex((c) => c.pick === null);
    return first < 0 ? checks.length : first;
  });
  if (!called) {
    const accept = () => {
      remember(key, '1');
      setCalled(true);
    };
    return <Ringing who={t.phone.test.who} note={t.phone.test.h} small={t.phone.test.s} onAccept={accept} />;
  }
  const check = checks[i];
  if (check) {
    return (
      <>
        <Title sub={L.checkHint}>{L.check(i + 1, checks.length)}</Title>
        <Answers
          key={check.q} view={view} ask={check}
          onPick={(pick, passing) => {
            send({ t: 'answer', at: view.at, q: check.q, pick });
            // Long enough to see what you chose.
            if (!passing) setTimeout(() => setI(i + 1), 500);
          }}
        />
      </>
    );
  }
  return (
    <>
      <Title sub={L.goal}>{L.in}</Title>
      <div class="practise">
        <HoldButton onHold={holding} done={[]} tone="">{(down) => (down ? L.down : L.hold)}</HoldButton>
        <p class="note">{L.practise}</p>
      </div>
      {/* Only on https a page can keep the screen on. */}
      {!('wakeLock' in navigator) && <p class="awake"><Sign name="phone" /><span>{L.awake}</span></p>}
      <button type="button" class="btn quiet" onClick={onHelp}>{t.phone.sheet.h}</button>
    </>
  );
}

function WarmupPanel({ view, send }: PanelProps) {
  const W = useT().phone.warmup;
  const holding = useHolding(send);
  if (view.stage === 'dark') return <div class="dark-panel"><Sign name="bolt" /><h1>{W.dark}</h1></div>;
  const text = view.stage === 'story' ? W.story : view.stage === 'letgo' ? W.letgo : null;
  return (
    <div class={`warmup ${view.stage}`}>
      <HoldButton onHold={holding} done={[]} tone="" disabled={view.stage === 'story'}>{(down) => text ?? (down ? W.down : W.hold)}</HoldButton>
    </div>
  );
}

// ---------------------------------------------------------------- your customers

export function MeetPanel({ view, late, onSeen }: { view: PlayerView; late?: boolean; onSeen?: () => void }) {
  const t = useT();
  const M = t.phone.meet;
  return (
    <>
      <Title>{late && view.tookOver ? M.late : M.h}</Title>
      <div class="meet">
        {PLACES.map((place, i) => {
          const { kind, mw, cost } = view.pair[place];
          return (
            <section key={place} style={{ '--mark': LOOK[place].mark, '--on': LOOK[place].ink }}>
              <div class="meet-picture"><b>{t.area[place]}</b><City scene="dusk" only={LOOK[place].index} /></div>
              <header><CompanyTile kind={kind} area={place} /><div><h2>{t.customer[kind].name}</h2><p>{M.can(mw)}</p></div></header>
              {ACTIONS.map((a) => <p key={a}><b><Sign name={a === 'less' ? 'down' : 'up'} />{t.LESS[a]}</b>{t.customer[kind][a]}</p>)}
              <p class="meet-cost">{M.cost(t.f.eur(cost))}{i === 0 && ` ${M.mwh}`}</p>
              {!late && <q>{t.customer[kind].joke}</q>}
            </section>
          );
        })}
      </div>
      {onSeen && <div class="ph-act"><button type="button" class="btn" onClick={onSeen}>{M.go}</button></div>}
    </>
  );
}

function WhoPanel({ view, send }: PanelProps) {
  const { moves } = useT().phone;
  const { first, last, right } = view.tapped!;
  const [picked, pick] = useState<number | null>(null);
  const move = picked ?? last;
  const shown = view.stage === 'shown';
  // Whoever needed a second try also ends with the right button, and the screen says so.
  const found = first === right ? moves.first : last === right ? moves.found : moves.answer;
  return (
    <>
      <Title>{moves.who}</Title>
      <MoveGrid view={view} selected={shown ? right : move} big off={shown || view.over} onPick={(i) => { pick(i); send({ t: 'answer', at: view.at, pick: i }); }} />
      {move !== null && !shown && <Effect view={view} move={move} />}
      {shown && <p class="effect good"><Sign name="yes" /><span>{found}</span></p>}
    </>
  );
}

// ---------------------------------------------------------------- questions

const LETTERS = 'ABCD';

function Answers({ view, ask, onPick }: { view: PlayerView; ask: PhoneAsk; onPick: (pick: number, passing: boolean) => void }) {
  const Q = useT().q[ask.q];
  // The view follows a moment later; the finger should see its choice at once.
  const [mine, setMine] = useState<number | null>(null);
  const facts = view.facts ?? NO_FACTS;
  const names = Q.options(facts);
  return (
    <>
      <p class="question-text">{Q.ask(facts)}</p>
      <Choice
        // When time is up only what has arrived counts. In a second vote that can be the first one.
        name={ask.q} legend={Q.ask(facts)} list disabled={view.over} value={view.over ? ask.pick : mine ?? (ask.given ? ask.pick : null)}
        onPick={(pick, passing) => { setMine(pick); onPick(pick, passing); }}
        options={ask.options.map((o, i) => ({ value: o, label: <><b>{LETTERS[i]}</b>{names[o]}</> }))}
      />
    </>
  );
}

function AskPanel({ view, send }: PanelProps) {
  const t = useT();
  const A = t.phone.ask;
  const { q, right, pick, given, options, points, earlier } = view.ask!;
  const facts = view.facts ?? NO_FACTS;
  const names = t.q[q].options(facts);
  const letterOf = (option: number): string => LETTERS[options.indexOf(option)]!;
  if (right !== null) {
    return (
      <div class={`verdict ${pick === right ? 'good' : ''}`}>
        <h1>{pick === null ? A.none : <><Sign name={pick === right ? 'yes' : 'no'} /> {pick === right ? A.right : A.wrong}</>}</h1>
        {/* Directly under a cross, the right answer looks like the wrong one. So first what was said, and then a label. */}
        {pick !== null && pick !== right && <p>{A.yours}: <strong>{letterOf(pick)}. {names[pick]}</strong></p>}
        <p class="answer"><b>{letterOf(right)}</b><span>{pick !== right && <small>{A.answer} </small>}{names[right]}</span></p>
        <p>{t.q[q].why(facts)}</p>
        {earlier !== null && <p class="earlier">{A.earlier(earlier === QUESTIONS.early.right)}</p>}
        <Points n={points} why={pick === right ? 'plain' : 'tried'} />
      </div>
    );
  }
  if (view.stage === 'talk') {
    return (
      <div class="talk-panel">
        <Sign name="say" />
        <h1>{A.talk}</h1>
        <p class="question-text">{t.q[q].ask(facts)}</p>
        {pick === null ? <p>{A.notVoted}</p> : <p class="said">{A.yours}: <b>{letterOf(pick)}. {names[pick]}</b></p>}
      </div>
    );
  }
  return (
    <>
      {view.stage === 'again' && <Title sub={pick === null || given ? undefined : A.before(letterOf(pick))}>{A.again}</Title>}
      <Answers key={view.at} view={view} ask={view.ask!} onPick={(p) => send({ t: 'answer', at: view.at, pick: p })} />
      {view.over ? !given && <p class="note">{pick === null ? A.none : A.first}</p> : given && <p class="note">{A.saved}</p>}
    </>
  );
}

// ---------------------------------------------------------------- how good was the price?

/** Feedback on a price: what was possible, and why. A bid is for a contract; an order sells or buys. */
function useJudge(): (r: BidResult, what: 'bid' | 'sell' | 'buy') => string {
  const t = useT();
  const J = t.phone.judge;
  const { eur } = t.f;
  return ({ price, limit, best, used, tied, hopeless }, what) => {
    if (limit === null) return J.empty;
    // Below zero a buyer gets money too.
    const gets = (x: number) => what === 'buy' && x < 0;
    if (price === null) return hopeless ? J.stayedRight : gets(limit) ? J.stayedGet(eur(-limit)) : J.stayed(eur(limit));
    if (best) {
      if (best.next === null) return price === limit ? J.free : gets(limit) ? J.evenGet(eur(-limit)) : J.even(eur(limit));
      if (price === limit) return J.exact;
      // Another price would have changed how much of the order was used.
      if (used !== best.mw) return gets(limit) ? J.partGet(eur(-limit), best.mw) : J.part(eur(limit), best.mw);
      return what === 'bid' ? J.could.bid(eur(limit)) : gets(limit) ? J.could.get(eur(-limit)) : J.could[what](eur(limit));
    }
    if (tied) return what === 'bid' ? J.tied.bid : J.tied.order(eur(price));
    if (hopeless) return J.unlucky;
    return gets(price) ? J.greedy.get(eur(-price), eur(Math.abs(limit)), limit >= 0) : J.greedy[what](eur(price), eur(limit));
  };
}

function AwardPanel({ view }: PanelProps) {
  const t = useT();
  const judge = useJudge();
  const A = t.phone.award;
  const c = view.contract;
  if (!c) return <LookUp />;
  const bid = c.price !== null;
  const { late } = view;
  // Whoever came in later did not choose this price, so there is nothing to judge.
  return (
    <div class={`verdict ${c.chosen ? 'contract' : ''}`}>
      <h1>{c.chosen ? A.won : bid || late ? A.lost : A.none}</h1>
      {late && !bid && <p>{A.late}</p>}
      {bid && !late && !c.signed && <p>{A.unsigned}</p>}
      {c.chosen && <p class="answer">{A.wonS(c.mw, t.f.eur(c.price!))}</p>}
      {c.rank && <p>{A.rank(c.rank.n, c.rank.of)}</p>}
      {!c.chosen && (bid ? <p>{A.lostS}</p> : !late && sawExample(view) && <p>{A.noneS}</p>)}
      {!late && <p>{judge(c, 'bid')}</p>}
      {(bid || !late) && <Points n={c.points} by={view} />}
    </div>
  );
}

function MatchPanel({ view }: PanelProps) {
  const t = useT();
  const judge = useJudge();
  const M = t.phone.match;
  if (view.stage === 'inside') return <LookUp>{view.waiting && <p>{M.wait}</p>}</LookUp>;
  const o = view.order;
  if (!o) return <LookUp />;
  const ticket = view.tickets.find((x) => x.why === 'redispatch');
  const { late } = view;
  if (late && o.price === null) return <div class="verdict"><h1>{M.none}</h1><p>{M.late}</p></div>;
  return (
    <div class={`verdict ${o.chosen ? 'redispatch' : ''}`}>
      <h1>{o.chosen ? M.chosen : o.price === null ? M.none : M.not}</h1>
      {ticket ? <TicketCard ticket={ticket} /> : <Offer view={view} action={o.action} />}
      {o.chosen && o.used < o.mw && <p>{M.part(o.used, o.mw)}</p>}
      {!late && <p>{o.short === null ? judge(o, o.action === 'more' ? 'buy' : 'sell') : t.phone.judge.short(o.short, view.facts!.need)}</p>}
      <Points n={o.points} by={view} />
    </div>
  );
}

// ---------------------------------------------------------------- the meter

/** What the own thumb meant for the others: on the full cable, on the other side of the country, or for TenneT. */
function useMeaning(view: PlayerView): (e: Earning) => string {
  const { helped, missed, tennet } = useT().phone.result;
  return (e) => {
    const all = e.quarters.every(Boolean);
    if (e.why === 'tennet') return all ? tennet(e.mw) : missed.tennet;
    const side = e.action === SEASONS[view.season!].action ? 'relief' : 'counter';
    return all ? helped[side](e.mw) : missed[side];
  };
}

/** Where the profit comes from. All hours of one day have the same price. */
function useHow(view: PlayerView): (earnings: readonly Earning[]) => string {
  const t = useT();
  const { eur } = t.f;
  const H = t.phone.result.how;
  return (earnings) => {
    const { why, action, price, own } = earnings[0]!;
    const { power } = view.facts!;
    const mwh = earnings.reduce((sum, e) => sum + (e.mw * e.quarters.filter(Boolean).length) / e.quarters.length, 0);
    if (why !== 'redispatch') return H.contract(mwh, eur(price), eur(own));
    return action === 'less' ? H.sell(mwh, eur(price), eur(power), eur(own - power)) : H.buy(mwh, eur(power), eur(power - own), eur(Math.abs(price)), price < 0);
  };
}

function ResultPanel({ view }: PanelProps) {
  const t = useT();
  const R = t.phone.result;
  const meaning = useMeaning(view);
  const earnings = view.earnings ?? [];
  const profit = earnings.reduce((sum, e) => sum + e.profit, 0);
  const how = useHow(view);
  return (
    <>
      <Title>{R.h}</Title>
      {earnings.length === 0 && <Guessed view={view} />}
      {earnings.map((e) => {
        const n = e.quarters.filter(Boolean).length;
        return (
          <div key={e.i} class={`metered ${e.why === 'redispatch' ? 'redispatch' : 'contract'}`}>
            <p><b class="num">{t.span(e.hour)}</b><span>{n === e.quarters.length ? R.all : n === 0 ? R.none : R.quarters(n, e.quarters.length)}</span></p>
            <ol>{e.quarters.map((ok, i) => <li key={i} class={ok ? 'ok' : ''}><Sign name={ok ? 'yes' : 'no'} /></li>)}</ol>
            <p>{e.early ? R.early : meaning(e)}</p>
          </div>
        );
      })}
      {earnings.length > 0 && <><p class="profit">{R.profit(t.f.eur(profit))} <small>{how(earnings)}</small></p><Points n={view.delivered} why="deliver" by={view} /></>}
      {anyScore(view) && <Score label={R.score} score={view.tally!.score} />}
    </>
  );
}

/** Who had nothing to deliver may have said beforehand how it would go. */
function Guessed({ view }: { view: PlayerView }) {
  const t = useT();
  const G = t.phone.guess;
  const { guess } = view;
  if (!guess || guess.holds === null || guess.held === null) return <p>{t.phone.result.idle}</p>;
  const right = guess.holds === guess.held;
  return (
    <div class={`verdict ${right ? 'good' : ''}`}>
      <h1><Sign name={right ? 'yes' : 'no'} /> {right ? G.right : G.wrong}</h1>
      <p>{t.phone.ask.yours}: {guess.holds ? G.yes : G.no}</p>
      <Points n={right ? POINTS.guess : 0} />
    </div>
  );
}

/** Whoever has only just come in has no score yet: that is something else than nought per cent. */
const anyScore = ({ tally }: PlayerView): boolean => tally!.market.of + tally!.know.of + tally!.deliver.of > 0;

function Score({ label, score }: { label: string; score: number }) {
  const t = useT();
  return <p class="score"><span>{label} <small>{t.phone.result.scoreOf}</small></span><b class="num">{t.f.pct(score / 100)}</b></p>;
}

/** Your own part in the level that has just ended; the stars on the big screen are for everybody together. */
function DonePanel({ view }: PanelProps) {
  const t = useT();
  const D = t.phone.done;
  if (!anyScore(view)) return <LookUp />;
  const level = levelOf(view)!;
  const { deals, of, quarters, held, profit, game } = view.deeds!;
  return (
    <>
      <div class="level-end">
        <h1>{t.wall.done.h[level]}</h1>
        <b class="num">{t.f.pct(view.tally!.score / 100)}</b>
        <p>{D.score} <small>{t.phone.result.scoreOf}</small></p>
        {level === 'intra' && <p>{D.game(t.f.pct(game / 100))}</p>}
      </div>
      <ul class="deeds">
        {of > 0 && <li><Sign name={level === 'ahead' ? 'pen' : 'tag'} />{D.deals[level](deals, of)}</li>}
        <li><Sign name="hold" />{quarters > 0 ? D.held(held, quarters) : D.nothing}</li>
        {quarters > 0 && <li><Sign name="plus" />{t.phone.result.profit(t.f.eur(profit))}</li>}
      </ul>
    </>
  );
}

// ---------------------------------------------------------------- the end

/** Now people talk to each other, not to a screen. */
function FaceDown() {
  const E = useT().phone.explain;
  return (
    <div class="look-up">
      <svg viewBox="0 0 150 100" aria-hidden="true">
        <path d="M6 88H144" stroke="#15181d" stroke-width="6" stroke-linecap="round" />
        <rect x="28" y="70" width="94" height="14" rx="6" fill="#15181d" /><rect x="40" y="64" width="16" height="6" rx="3" fill="#15181d" />
        <path d="M75 8v38M59 32l16 16 16-16" fill="none" stroke="#145ec1" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
      <h1>{E.down}</h1>
      <p>{E.downS}</p>
    </div>
  );
}

function ExplainPanel({ view, send }: PanelProps) {
  const t = useT();
  const { stage, heard } = view;
  if (stage !== 'swap' && stage !== 'last') return stage === 'shown' ? <LookUp /> : <FaceDown />;
  if (heard !== null) return <div class="done-card"><Sign name="yes" /><h1>{t.phone.explain.thanks}</h1></div>;
  return <Forgotten key={stage} at={view.at} turn={stage} send={send} />;
}

/** The listener marks what was not said, and sends it in one go. */
function Forgotten({ at, turn, send }: { at: string; turn: Turn; send: Send }) {
  const t = useT();
  const E = t.phone.explain;
  const [missed, setMissed] = useState<readonly number[]>([]);
  const marked = useRef(missed);
  marked.current = missed;
  const sent = useRef(false);
  const report = () => {
    sent.current = true;
    send({ t: 'heard', at, items: t.heard.map((_, i) => i).filter((i) => !marked.current.includes(i)) });
  };
  // Whoever was still marking when the clock stopped has been listening too.
  useEffect(() => () => { if (!sent.current && marked.current.length > 0) report(); }, []);
  return (
    <>
      <Title sub={E.only[turn]}>{E.forgot}</Title>
      <div class="forgot">
        {t.heard.map((line, i) => (
          <button key={i} type="button" aria-pressed={missed.includes(i)} onClick={() => setMissed(missed.includes(i) ? missed.filter((x) => x !== i) : [...missed, i])}>
            {missed.includes(i) && <Sign name="no" />}{line}
          </button>
        ))}
      </div>
      <div class="ph-act"><button type="button" class="btn" onClick={report}>{missed.length > 0 ? E.done : E.nothing}</button></div>
    </>
  );
}

function EndPanel({ view }: PanelProps) {
  const t = useT();
  const F = t.phone.final;
  const { score, market, know, deliver } = view.tally!;
  const part = (name: string, item: { got: number; of: number }) => item.of > 0 && (
    <li><span>{name}</span><i><em style={{ width: `${(100 * item.got) / item.of}%` }} /></i><b class="num">{t.f.pct(item.got / item.of)}</b></li>
  );
  return (
    <>
      <Title>{F.h(view.name)}</Title>
      {view.best.map((strength) => <p key={strength} class="effect good"><Sign name="star" /><span>{F.best[strength]}</span></p>)}
      {anyScore(view) && <div class="final-score"><p><span>{F.score} <small>{F.scoreOf}</small></span><b class="num">{t.f.pct(score / 100)}</b></p><ul>{part(F.market, market)}{part(F.know, know)}{part(F.deliver, deliver)}</ul></div>}
      {/* Not before the last screen: these lines answer the questions that the room is talking about. */}
      {view.kind === 'reality' && (
        <>
          <h2>{F.keep}</h2>
          <ol class="keep">{t.lessons.map((l) => <li key={l.key}><b>{l.key}</b> {l.text}</li>)}</ol>
          <p class="note">{F.week}</p>
        </>
      )}
    </>
  );
}

// ---------------------------------------------------------------- the big screen, in the language of this phone

function Told({ h, s }: { h: string; s?: string }) {
  return <LookUp><p><strong>{h}</strong></p>{s && <p>{s}</p>}</LookUp>;
}

/** A new day can bring another season, and with it other costs. */
function DayPanel({ view, turned, h, s }: PanelProps & { h: string; s: string }) {
  return <><Told h={h} s={s} />{turned && <Costs view={view} turned={turned} />}</>;
}

function SurprisePanel(props: PanelProps) {
  const { h, s } = useT().wall.surprise[props.view.day as Extract<DayId, 'eagles' | 'frost' | 'clouds'>];
  return <DayPanel {...props} h={h} s={s(props.view.facts!.need)} />;
}

function ExamplePanel() {
  const { example, exampleOut } = useT().wall.order;
  return <Told h={example} s={exampleOut} />;
}

function CardPanel({ view }: PanelProps) {
  const t = useT();
  const { card, answered } = cardOf(view.stage);
  const { h, a } = t.wall.debrief[card];
  const { question, quote } = t.wall.debriefMore;
  return <Told h={h} s={answered ? a : card === 'clocks' ? question : card === 'auction' ? t.f.quote(quote) : undefined} />;
}

export function Panel(props: PanelProps) {
  const t = useT();
  const { view } = props;
  switch (view.kind) {
    case 'lobby': return <LobbyPanel {...props} />;
    case 'warmup': return <WarmupPanel {...props} />;
    case 'meet': return <MeetPanel view={view} />;
    case 'level': return <LevelCard level={levelOf(view)!} />;
    case 'who': return <WhoPanel {...props} />;
    case 'auction': return <AuctionPanel {...props} />;
    case 'question': case 'debate': case 'again': return <AskPanel {...props} />;
    case 'award': return <AwardPanel {...props} />;
    case 'call': return <CallPanel {...props} />;
    case 'gate': return <DayPanel {...props} {...t.phone.gate} />;
    case 'surprise': return <SurprisePanel {...props} />;
    case 'order': return view.bid ? <OrderPanel {...props} /> : <ExamplePanel />;
    case 'match': return <MatchPanel {...props} />;
    case 'hold': return view.hold ? <HoldPanel {...props} /> : <ReadyPanel {...props} />;
    case 'result': return <ResultPanel {...props} />;
    case 'story': return <Told h={t.wall.story.h} s={t.wall.story.s} />;
    case 'done': return <DonePanel {...props} />;
    case 'explain': return <ExplainPanel {...props} />;
    case 'debrief': return <CardPanel {...props} />;
    case 'final': case 'reality': return <EndPanel {...props} />;
  }
}
