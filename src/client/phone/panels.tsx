import { useEffect, useRef, useState } from 'preact/hooks';
import { HOLD, HOUR_MS } from '../../core/engine';
import { MOVES } from '../../core/scenario';
import type { DebriefCard } from '../../core/script';
import type { PhoneAsk, PlayerView } from '../../core/view';
import { ACTIONS, LOOK, PLACES } from '../areas';
import { City } from '../art/city';
import { CompanyTile, Sign } from '../art/icons';
import { recall, remember } from '../storage';
import { useT } from '../text/lang';
import { Choice } from '../ui/controls';
import { AuctionPanel, OrderPanel } from './bid';
import { Effect, HoldButton, LookUp, MoveGrid, Points, TicketCard, Title, useHolding, type PanelProps, type Send } from './parts';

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
  if (view.ringing) {
    return <Ringing key={view.at} who={view.ringing === 'tennet' ? C.tennet : C.operator} note={C.must} onAccept={() => send({ t: 'accept', at: view.at })} />;
  }
  if (view.tickets.length > 0) {
    const message = (from: string, tickets: PlayerView['tickets']) => (
      <section class="message-box"><h2>{from}</h2>{tickets.map((x) => <TicketCard key={x.i} ticket={x} />)}</section>
    );
    // Two messages for one day: which one counts is the question that follows.
    const both = view.day === 'winter2' && view.stage !== 'tennet';
    return (
      <>
        <Title sub={both ? C.two : undefined}>{C.accepted}</Title>
        {view.day === 'winter2' && message(C.tennet, view.tickets.slice(0, 1))}
        {view.stage !== 'tennet' && message(C.operator, view.tickets)}
      </>
    );
  }
  return (
    <LookUp>
      <p>{view.stage === 'shown' ? C.silent : C.other}</p>
      <p class="note">{view.contract?.chosen ? C.silentContract : C.silentNone}</p>
    </LookUp>
  );
}

// ---------------------------------------------------------------- lobby and warm-up

function LobbyPanel({ view, send }: PanelProps) {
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
      <Title sub={L.practise}>{L.in}</Title>
      <div class="practise"><HoldButton onHold={holding} done={[]} tone="">{(down) => (down ? L.down : L.hold)}</HoldButton></div>
    </>
  );
}

function WarmupPanel({ view, send }: PanelProps) {
  const t = useT();
  const W = t.phone.warmup;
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
        {PLACES.map((place) => {
          const { kind, mw, cost } = view.pair[place];
          return (
            <section key={place} style={{ '--mark': LOOK[place].mark, '--on': LOOK[place].ink }}>
              <div class="meet-picture"><b>{t.area[place]}</b><City scene="dusk" only={LOOK[place].index} id={`meet-${place}`} /></div>
              <header><CompanyTile kind={kind} area={place} /><div><h2>{t.customer[kind].name}</h2><p>{M.can(mw)}. {M.cost(t.f.eur(cost))}.</p></div></header>
              {ACTIONS.map((a) => <p key={a}><b>{t.LESS[a]}</b>{t.customer[kind][a]}</p>)}
              {!late && <q>{t.customer[kind].joke}</q>}
            </section>
          );
        })}
      </div>
      {onSeen && <button type="button" class="btn" onClick={onSeen}>{M.go}</button>}
    </>
  );
}

function WhoPanel({ view, send }: PanelProps) {
  const t = useT();
  const { first, last, right } = view.tapped!;
  const [picked, pick] = useState<number | null>(null);
  const move = picked ?? last;
  const shown = view.stage === 'shown';
  // Whoever needed a second try also ends with the right button, and the screen says so.
  const found = first === right ? t.phone.moves.first : last === right ? t.phone.moves.found : null;
  return (
    <>
      <Title>{t.phone.moves.who}</Title>
      <MoveGrid view={view} selected={shown ? right : move} big busy={shown ? MOVES.map((_, i) => i).filter((i) => i !== right) : []} onPick={(i) => { if (shown) return; pick(i); send({ t: 'answer', at: view.at, pick: i }); }} />
      {move !== null && !shown && <Effect view={view} move={move} />}
      {shown && <p class="effect good"><Sign name="yes" />{found ?? t.phone.moves.answer}</p>}
    </>
  );
}

// ---------------------------------------------------------------- questions

const LETTERS = 'ABCD';

function Answers({ view, ask, onPick }: { view: PlayerView; ask: PhoneAsk; onPick: (pick: number, passing: boolean) => void }) {
  const t = useT();
  // The view follows a moment later; the finger should see its choice at once.
  const [mine, setMine] = useState<number | null>(null);
  const names = t.q[ask.q].options(view.facts ?? NOTHING);
  const chosen = mine ?? (ask.given ? ask.pick : null);
  return (
    <>
      <p class="question-text">{t.q[ask.q].ask(view.facts ?? NOTHING)}</p>
      <Choice
        name={ask.q} legend={t.q[ask.q].ask(view.facts ?? NOTHING)} list value={chosen} onPick={(pick, passing) => { setMine(pick); onPick(pick, passing); }}
        options={ask.options.map((o, i) => ({ value: o, label: <><b>{LETTERS[i]}</b>{names[o]}</> }))}
      />
    </>
  );
}
const NOTHING = { companies: 0, cable: 0, power: 0, request: 0, minHours: 1, call: 0, need: 0, sells: 0, buys: 0, blockedPrice: 0, decoyPrice: 0, decoyHours: 0 };

function AskPanel({ view, send }: PanelProps) {
  const t = useT();
  const A = t.phone.ask;
  const ask = view.ask!;
  const { q, right, pick, given, options, points } = ask;
  const facts = view.facts ?? NOTHING;
  const names = t.q[q].options(facts);
  if (right !== null) {
    return (
      <div class={`verdict ${pick === right ? 'good' : ''}`}>
        <h1>{pick === null ? A.none : <><Sign name={pick === right ? 'yes' : 'no'} /> {pick === right ? A.right : A.wrong}</>}</h1>
        <p class="answer"><b>{LETTERS[options.indexOf(right)]}</b>{names[right]}</p>
        <p>{t.q[q].why(facts)}</p>
        <Points n={points} tried={pick !== right} />
      </div>
    );
  }
  if (view.stage === 'talk') {
    return (
      <div class="talk-panel">
        <h1>{A.talk}</h1>
        <p>{pick === null ? A.notVoted : <>{A.yours}: <b>{LETTERS[options.indexOf(pick)]}</b> {names[pick]}</>}</p>
      </div>
    );
  }
  return (
    <>
      {view.stage === 'again' && <Title sub={pick === null ? undefined : A.before(LETTERS[options.indexOf(pick)]!)}>{A.again}</Title>}
      <Answers key={view.at} view={view} ask={ask} onPick={(p) => send({ t: 'answer', at: view.at, pick: p })} />
      {given && <p class="note">{A.saved}</p>}
    </>
  );
}

// ---------------------------------------------------------------- how good was the price?

/** One sentence of feedback on a price: what was possible, and why. */
function useJudge(): (r: NonNullable<PlayerView['contract']>, buying: boolean) => string {
  const t = useT();
  const J = t.phone.judge;
  const { eur } = t.f;
  return ({ price, limit, chosen, free, tied, points }, buying) => {
    if (limit === null) return J.empty;
    if (price === null) return points === null ? J.stayedRight : J.stayed(eur(limit));
    if (free && price === limit) return J.free;
    if (chosen && price === limit) return buying ? J.exactBuy : J.exact;
    // Below zero a buyer gets money too.
    if (chosen) return buying && limit < 0 ? J.couldGet(eur(-limit)) : (buying ? J.couldBuy : J.could)(eur(limit));
    if (tied) return J.tied;
    if (points === null) return J.unlucky;
    return buying && price < 0 ? J.greedyGet(eur(-price), eur(limit)) : (buying ? J.greedyBuy : J.greedy)(eur(price), eur(limit));
  };
}

function AwardPanel({ view }: PanelProps) {
  const t = useT();
  const judge = useJudge();
  const A = t.phone.award;
  const c = view.contract;
  if (!c) return <LookUp />;
  return (
    <div class={`verdict ${c.chosen ? 'contract' : ''}`}>
      <h1>{c.chosen ? A.won : c.price === null ? A.none : A.lost}</h1>
      {c.chosen ? <p class="answer">{A.wonS(c.mw, t.f.eur(c.price!))}</p> : <p>{A.lostS}</p>}
      <p>{judge(c, false)}</p>
      <Points n={c.points} />
    </div>
  );
}

function MatchPanel({ view }: PanelProps) {
  const t = useT();
  const judge = useJudge();
  const M = t.phone.match;
  if (view.stage === 'inside') return <LookUp><p>{t.phone.bid.combine}</p></LookUp>;
  const o = view.order;
  if (!o) return <LookUp />;
  const ticket = view.tickets.find((x) => x.why === 'redispatch');
  return (
    <div class={`verdict ${o.chosen ? 'redispatch' : ''}`}>
      <h1>{o.chosen ? M.chosen : o.price === null ? M.none : M.not}</h1>
      {o.chosen && o.filled < o.mw && <p>{M.part(o.filled, o.mw)}</p>}
      {ticket && <TicketCard ticket={ticket} />}
      <p>{judge(o, o.action === 'more')}</p>
      <Points n={o.points} />
    </div>
  );
}

// ---------------------------------------------------------------- hold the line

function PartnerPanel({ view }: PanelProps) {
  const t = useT();
  const H = t.phone.hold;
  const { tickets, partner } = view;
  if (tickets.length === 0) return <LookUp><p>{H.noHour}</p><p class="note">{H.cheer}</p></LookUp>;
  return (
    <>
      <Title>{H.hours(tickets.map((x) => t.f.clock(x.hour)))}</Title>
      {/* First, so that nobody has to scroll to find out whom to wave at. */}
      {partner && (
        <div class="partner">
          <span>{H.partner}</span>
          <h2>{partner.name ?? H.computer}</h2>
          <p>{H.does(partner.mw, partner.action)}</p>
          {partner.also.length > 0 ? <p>{H.also(partner.also)}</p> : tickets.some((x) => x.why === 'redispatch' && x.mw > partner.mw) && <p>{H.rest}</p>}
          {(partner.name ?? partner.also[0]) && <b>{H.wave}</b>}
        </div>
      )}
      {tickets.map((x) => <TicketCard key={x.i} ticket={x} />)}
      {!partner && <p class="note">{H.alone}</p>}
    </>
  );
}

function HoldPanel({ view, send, serverNow }: PanelProps) {
  const t = useT();
  const H = t.phone.hold;
  const holding = useHolding(send);
  const [now, setNow] = useState(serverNow);
  const [since, setSince] = useState<number | null>(null);
  const { hours } = view.hold!;
  const mine = hours.filter((h) => h.mine);
  // What the meter will see, estimated here; the server decides.
  const held = useRef<Record<string, number>>({});
  const last = useRef(now);

  useEffect(() => {
    const id = setInterval(() => setNow(serverNow()), 80);
    return () => clearInterval(id);
  }, []);

  const early = (h: (typeof hours)[number]) => {
    const before = hours[hours.indexOf(h) - 1];
    return !(before === undefined || before.mine) && since !== null && since < h.startsAt - HOLD.gap;
  };
  const hour = mine.find((h) => now < h.startsAt + HOUR_MS) ?? null;
  const running = hour !== null && now >= hour.startsAt;
  if (hour && running && since !== null && !early(hour)) {
    const key = `${hour.hour}:${Math.min(HOLD.quarters - 1, Math.floor((now - hour.startsAt) / HOLD.quarter))}`;
    held.current[key] = (held.current[key] ?? 0) + Math.max(0, now - last.current);
  }
  last.current = now;

  if (mine.length === 0) return <LookUp><p>{H.noHour}</p><p class="note">{H.cheer}</p></LookUp>;
  const shown = hour ?? mine.at(-1)!;
  const done = Array.from({ length: HOLD.quarters }, (_, q) => Math.min(1, (held.current[`${shown.hour}:${q}`] ?? 0) / HOLD.enough));
  const tooEarly = hour !== null && early(hour);
  const ready = hour !== null && now >= hour.startsAt - HOLD.gap;
  const tone = view.tickets.find((x) => x.hour === shown.hour)?.why === 'redispatch' ? 'redispatch' : 'contract';
  const text = (down: boolean) => {
    if (!hour) return H.over;
    if (down && tooEarly) return H.early;
    if (running) return down ? H.down : H.now;
    return ready || down ? <>{t.span(hour.hour)}<small>{Math.max(1, Math.ceil((hour.startsAt - now) / 1000))}</small></> : H.wait(t.f.clock(hour.hour));
  };
  return (
    <div class={`hold-panel${running && since === null ? ' go' : ''}`}>
      <ol class="hour-line">
        {hours.map((h) => <li key={h.hour} class={`${h.mine ? 'mine' : ''}${now >= h.startsAt && now < h.startsAt + HOUR_MS ? ' now' : ''}`}>{t.f.clock(h.hour)}{h.mine && <small>{H.you}</small>}</li>)}
      </ol>
      <HoldButton tone={tone} done={done} onHold={(down) => { setSince(down ? serverNow() : null); holding(down); }}>{text}</HoldButton>
    </div>
  );
}

// ---------------------------------------------------------------- the meter

function ResultPanel({ view }: PanelProps) {
  const t = useT();
  const R = t.phone.result;
  const earnings = view.earnings ?? [];
  const profit = earnings.reduce((sum, e) => sum + e.profit, 0);
  return (
    <>
      <Title>{R.h}</Title>
      {earnings.length === 0 && <p>{R.idle}</p>}
      {earnings.map((e) => {
        const n = e.quarters.filter(Boolean).length;
        return (
          <div key={e.i} class={`metered ${e.why === 'redispatch' ? 'redispatch' : 'contract'}`}>
            <b class="num">{t.span(e.hour)}</b>
            <ol>{e.quarters.map((ok, i) => <li key={i} class={ok ? 'ok' : ''}><Sign name={ok ? 'yes' : 'no'} /></li>)}</ol>
            <p>{n === e.quarters.length ? R.all : n === 0 ? R.none : R.quarters(n, e.quarters.length)}</p>
          </div>
        );
      })}
      {earnings.length > 0 && <p class="profit">{R.profit(t.f.eur(profit))}</p>}
      <p class="score"><span>{R.score} <small>{R.scoreOf}</small></span><b class="num">{t.f.pct(view.tally!.score / 100)}</b></p>
    </>
  );
}

// ---------------------------------------------------------------- the end

/** Now people talk to each other, not to a screen. */
function FaceDown() {
  const t = useT();
  return (
    <div class="look-up">
      <svg viewBox="0 0 150 100" aria-hidden="true">
        <path d="M6 88H144" stroke="#15181d" stroke-width="6" stroke-linecap="round" />
        <rect x="28" y="70" width="94" height="14" rx="6" fill="#15181d" /><rect x="40" y="64" width="16" height="6" rx="3" fill="#15181d" />
        <path d="M75 8v38M59 32l16 16 16-16" fill="none" stroke="#145ec1" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
      <h1>{t.phone.explain.down}</h1>
      <p>{t.phone.explain.downS}</p>
    </div>
  );
}

function ExplainPanel(props: PanelProps) {
  const t = useT();
  const { stage, heard } = props.view;
  if (stage !== 'swap' && stage !== 'last') return stage === 'shown' ? <LookUp /> : <FaceDown />;
  if (heard !== null) return <div class="done-card"><Sign name="yes" /><h1>{t.phone.explain.thanks}</h1></div>;
  return <Forgotten send={props.send} />;
}

/** The listener marks what was not said, and sends it in one go. */
function Forgotten({ send }: { send: Send }) {
  const t = useT();
  const E = t.phone.explain;
  const [missed, setMissed] = useState<readonly number[]>([]);
  const marked = useRef(missed);
  marked.current = missed;
  const sent = useRef(false);
  const report = () => {
    sent.current = true;
    send({ t: 'heard', items: t.heard.map((_, i) => i).filter((i) => !marked.current.includes(i)) });
  };
  // Whoever was still marking when the clock stopped has been listening too.
  useEffect(() => () => { if (!sent.current && marked.current.length > 0) report(); }, []);
  return (
    <>
      <Title sub={E.only}>{E.forgot}</Title>
      <div class="forgot">
        {t.heard.map((line, i) => (
          <button key={i} type="button" aria-pressed={missed.includes(i)} onClick={() => setMissed(missed.includes(i) ? missed.filter((x) => x !== i) : [...missed, i])}>
            {missed.includes(i) && <Sign name="no" />}{line}
          </button>
        ))}
      </div>
      <button type="button" class="btn" onClick={report}>{missed.length > 0 ? E.done : E.nothing}</button>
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
      <div class="final-score"><p><span>{F.score} <small>{F.scoreOf}</small></span><b class="num">{t.f.pct(score / 100)}</b></p><ul>{part(F.market, market)}{part(F.know, know)}{part(F.deliver, deliver)}</ul></div>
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

/** The question on the big screen, in the language of this phone. */
function CardPanel({ view }: PanelProps) {
  const t = useT();
  const card = view.stage as DebriefCard;
  return <LookUp><p>{t.host.debrief[card].h}</p>{card === 'auction' && <p><strong>{t.f.quote(t.host.debriefMore.quote)}</strong></p>}</LookUp>;
}

/** The story, also in the language of this phone: the big screen speaks only one at a time. */
function Told({ h, s }: { h: string; s: string }) {
  return <LookUp><p><strong>{h}</strong></p><p>{s}</p></LookUp>;
}

function GatePanel({ view }: PanelProps) {
  const t = useT();
  const surprise = t.host.gate[view.day!];
  return view.stage === 'gate' ? <LookUp><p>{t.phone.gate}</p></LookUp> : <Told h={surprise.h} s={surprise.s(view.facts!.need)} />;
}

function ExamplePanel() {
  const { example, exampleOut } = useT().host.order;
  return <LookUp><p>{example}. {exampleOut}.</p></LookUp>;
}

function StoryPanel() {
  return <Told {...useT().host.story} />;
}

export function Panel(props: PanelProps) {
  const { view } = props;
  switch (view.kind) {
    case 'lobby': return <LobbyPanel {...props} />;
    case 'warmup': return <WarmupPanel {...props} />;
    case 'meet': return <MeetPanel view={view} />;
    case 'who': return <WhoPanel {...props} />;
    case 'auction': return <AuctionPanel {...props} />;
    case 'question': case 'debate': case 'again': return <AskPanel {...props} />;
    case 'award': return <AwardPanel {...props} />;
    case 'call': return <CallPanel {...props} />;
    case 'gate': return <GatePanel {...props} />;
    case 'order': return view.bid ? <OrderPanel {...props} /> : <ExamplePanel />;
    case 'match': return <MatchPanel {...props} />;
    case 'hold': return view.hold ? <HoldPanel {...props} /> : <PartnerPanel {...props} />;
    case 'result': return <ResultPanel {...props} />;
    case 'story': return <StoryPanel />;
    case 'explain': return <ExplainPanel {...props} />;
    case 'debrief': return <CardPanel {...props} />;
    default: return <EndPanel {...props} />;
  }
}

