import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { HOLD, HOUR_MS } from '../../core/engine';
import { DAYS, MOVES, placeFor, type Action, type Place } from '../../core/scenario';
import type { Facts, HoldHour, HostView } from '../../core/view';
import { KADIJK, LOOK, PLACES } from '../areas';
import { City } from '../art/city';
import { CompanyTile, Sign } from '../art/icons';
import { Figure } from '../art/people';
import { useT } from '../text/lang';
import { Beam, LoadChart, MeritChart, priceRange, sumMw } from '../ui/charts';
import { Head, type SceneProps } from './stage';

/** Scenes for reading and deciding: white, one headline, one big picture of the numbers. */
function Work({ children, class: extra = '' }: { children: ComponentChildren; class?: string }) {
  return <section class={`work ${extra}`}>{children}</section>;
}

/** A district as the header of whatever happens there. */
export function District({ place, name, scene, hot = false }: { place: Place; name: string; scene: 'dusk' | 'sun' | 'storm'; hot?: boolean }) {
  const { mark, ink, index } = LOOK[place];
  return (
    <div class="district-head" style={{ background: mark, color: ink }}>
      <b>{name}</b>
      <City scene={scene} only={index} hot={hot ? [index] : []} id={`head-${place}`} />
    </div>
  );
}

const sceneOf = (view: HostView) => (view.season === 'summer' ? 'sun' : 'dusk') as 'sun' | 'dusk';

// ---------------------------------------------------------------- which button helps?

/** The four buttons of the phone, with how many people pressed each of them first. */
function MovesBoard({ view, counts, right }: { view: HostView; counts: number[] | null; right: number | null }) {
  const t = useT();
  return (
    <div class="moves">
      {PLACES.map((place) => (
        <div key={place} class="moves-place">
          <District place={place} name={t.area[place]} scene={sceneOf(view)} hot={place === 'kadijk'} />
          <div class="moves-row">
            {MOVES.map((m, i) => m.place === place && (
              <div key={i} class={`move${right === i ? ' right' : right !== null ? ' other' : ''}`}>
                <Sign name={m.action === 'less' ? 'down' : 'up'} />
                <b>{t.LESS[m.action]}</b>
                {counts && <span class="num">{counts[i]}</span>}
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

const total = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0);
const HELPS = { winter: 0, summer: 1 } as const;

/** "71%" of the first taps on the button that helps; null when nobody tapped. */
const tapShare = (view: HostView, index: number): number | null => (view.taps && total(view.taps) > 0 ? view.taps[index]! / total(view.taps) : null);

export function Who({ view, serverNow }: SceneProps) {
  const t = useT();
  const { cable, call } = view.facts!;
  const share = tapShare(view, HELPS.winter);
  return (
    <Work class="split">
      <Head h={t.host.who.h(cable + call, cable)} s={view.stage === 'open' ? t.host.who.s : share === null ? null : t.host.who.shown(t.f.pct(share))} view={view} serverNow={serverNow} />
      <LoadChart chart={view.chart!} width={1040} height={620} />
      <MovesBoard view={view} counts={view.taps} right={view.taps ? HELPS.winter : null} />
    </Work>
  );
}

// ---------------------------------------------------------------- the auction

export function Auction({ view, serverNow }: SceneProps) {
  const t = useT();
  const A = t.host.auction;
  const season = view.season!;
  const { request, minHours } = view.facts!;
  const rows = [
    [A.where, t.area.kadijk],
    [A.why, A.whyText[season]],
    [A.when, A.whenText[season]],
    [A.what, A.whatText(request, season === 'winter' ? 'less' : 'more')],
    [A.least, A.leastText(minHours)],
  ] as const;
  return (
    <Work class="split auction">
      <Head h={A.h[season]} s={A.since} view={view} serverNow={serverNow} />
      <div class="poster">
        <h2>{A.poster}</h2>
        <dl>{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      </div>
      <div class="promise">
        <p>{A.promise[season]}</p>
        <Stamps n={view.done?.n ?? 0} of={view.done?.of ?? 0} />
        <small>{A.final}</small>
      </div>
    </Work>
  );
}

/** One signature line per person that still has to decide. */
function Stamps({ n, of }: { n: number; of: number }) {
  const t = useT();
  return (
    <div class={`stamps ${of > 40 ? 'many' : of > 16 ? 'some' : ''}`} role="img" aria-label={t.controls.done(n, of)}>
      {Array.from({ length: of }, (_, i) => <i key={i} class={i < n ? 'on' : ''}>{i < n && <Sign name="yes" />}</i>)}
    </div>
  );
}

export function Award({ view, serverNow }: SceneProps) {
  const t = useT();
  const bids = view.bids!;
  const { request } = view.facts!;
  const share = tapShare(view, HELPS.summer);
  return (
    <Work class="tall">
      <Head h={t.host.award.h} s={t.host.award.s(bids.filter((b) => b.taken > 0).length)} view={view} serverNow={serverNow}>
        {share !== null && <p class="sub note">{t.host.award.same(t.f.pct(tapShare(view, HELPS.winter) ?? 0))}</p>}
      </Head>
      <div class="fill"><MeritChart bids={bids} need={request} needText={t.host.board.asked(request)} tone="contract" range={priceRange(bids)} mw={Math.max(sumMw(bids), request * 1.3)} width={1792} height={580} /></div>
    </Work>
  );
}

// ---------------------------------------------------------------- the call, after everybody picked up

export function Called({ view, serverNow }: SceneProps) {
  const t = useT();
  const { call } = view.facts!;
  const { hour } = DAYS[view.day!].hours.find((x) => x.why === 'contract')!;
  const action: Action = view.season === 'winter' ? 'less' : 'more';
  return (
    <Work class="split">
      <Head h={t.host.call.h} s={t.host.call.s(view.call!.companies, call, action, hour)} view={view} serverNow={serverNow} />
      <LoadChart chart={view.chart!} width={1040} height={600} />
      <div class="side">
        <Contracts />
        {/* In winter this is the very next question. */}
        {view.season === 'summer' && <p class="big-note">{t.host.money.nobody}</p>}
      </div>
    </Work>
  );
}

// ---------------------------------------------------------------- money

function Party({ name, sum, note, class: extra = '' }: { name: string; sum?: string; note?: string; class?: string }) {
  return <div class={`party ${extra}`}><b>{name}</b>{sum !== undefined && <span class="num">{sum}</span>}{note && <small>{note}</small>}</div>;
}

function Flow({ sum, back = false, tone }: { sum?: string; back?: boolean; tone: 'contract' | 'redispatch' }) {
  return <div class={`flow ${tone}${back ? ' back' : ''}`}><b class="num">{sum}</b><Sign name="arrow" /></div>;
}

function Contracts({ sum }: { sum?: string }) {
  const t = useT();
  return (
    <div class="money contract">
      <Party name={t.host.money.operator} class="operator" />
      <Flow sum={sum} tone="contract" />
      <Party name={t.host.money.companies} />
    </div>
  );
}

/** Buyers pay in, sellers are paid out, and the operator adds what is missing. */
export function Money({ sells, buys, secret = false }: { sells: number; buys: number; secret?: boolean }) {
  const t = useT();
  const M = t.host.money;
  return (
    <div class="money three">
      <Party name={M.buyers} />
      <Flow sum={t.f.eur(Math.abs(buys))} back={buys < 0} tone="redispatch" />
      <Party name={M.operator} class="operator" sum={secret ? '?' : t.f.eur(sells - buys)} note={t.host.order.pays} />
      <Flow sum={t.f.eur(sells)} tone="redispatch" />
      <Party name={M.sellers} />
    </div>
  );
}

// ---------------------------------------------------------------- questions

/** The see-saw with one side still open, and the law of nature that makes it a question. */
function Balance({ mw, width }: { mw: number; width: number }) {
  const t = useT();
  return <figure class="titled balance"><Beam less={mw} more={null} width={width} /><figcaption>{t.host.beam.rule}</figcaption></figure>;
}

const LETTERS = 'ABCD';

function Options({ view, facts }: { view: HostView; facts: Facts }) {
  const t = useT();
  const ask = view.ask!;
  const names = t.q[ask.q].options(facts);
  const all = ask.counts ? total(ask.counts) : 0;
  return (
    <ol class={`options${ask.right !== null ? ' shown' : ''}`}>
      {ask.options.map((option, i) => (
        <li key={option} class={ask.right === null ? '' : option === ask.right ? 'right' : 'wrong'}>
          {ask.counts && all > 0 && <i style={{ width: `${(ask.counts[option]! / all) * 100}%` }} />}
          <b>{ask.right === option ? <Sign name="yes" /> : LETTERS[i]}</b>
          <span>{names[option]}</span>
          {ask.counts && all > 0 && <em class="num">{ask.counts[option]}</em>}
        </li>
      ))}
    </ol>
  );
}

const NO_FACTS: Facts = { companies: 0, cable: 0, power: 0, request: 0, minHours: 1, call: 0, need: 0, sells: 0, buys: 0, blockedPrice: 0, decoyPrice: 0, decoyHours: 0 };

/** What people look at while they think. It never gives the answer away. */
function Evidence({ view, facts }: { view: HostView; facts: Facts }) {
  const t = useT();
  const revealed = view.ask!.right !== null;
  switch (view.ask!.q) {
    case 'cheapest': {
      const bids = view.bids!;
      return <MeritChart bids={bids} need={facts.request} needText={t.host.board.asked(facts.request)} tone="contract" range={priceRange(bids)} mw={Math.max(sumMw(bids), facts.request * 1.3)} width={860} height={560} />;
    }
    case 'noord': {
      const bids = view.buys!;
      return (
        <figure class="titled">
          <figcaption>{t.host.match.buys}</figcaption>
          <MeritChart bids={bids} need={facts.need} needText={t.host.board.needed(facts.need)} tone="redispatch" range={priceRange(bids)} mw={Math.max(sumMw(bids), facts.need * 1.3)} width={860} height={500} />
        </figure>
      );
    }
    case 'early':
      return revealed ? <LoadChart chart={view.chart!} width={860} height={560} /> : <Balance mw={facts.call} width={860} />;
    case 'spread':
      return <Money sells={facts.sells} buys={facts.buys} secret={!revealed} />;
    case 'latest':
      return <Messages view={view} revealed={revealed} />;
    default:
      return null;
  }
}

/** The two calls for one day. The second one contains everything. */
function Messages({ revealed }: { view: HostView; revealed: boolean }) {
  const t = useT();
  const { tennet, again } = t.host.call;
  const message = (from: string, time: string, when: string, hours: readonly number[], class_: string, stamp?: string) => (
    <div class={`message ${class_}`}>
      <header><b>{from}</b><span class="num">{time}</span><small>{when}</small></header>
      <p>{hours.map((h) => <b key={h} class="num">{t.span(h)}</b>)}</p>
      {revealed && stamp && <strong>{stamp}</strong>}
    </div>
  );
  return (
    <div class="messages">
      {message(t.phone.call.tennet, tennet.time, tennet.when, [18], `tennet${revealed ? ' gone' : ''}`, t.host.messages.replaced)}
      {message(t.phone.call.operator, again.time, again.when, [18, 20], 'operator', t.host.messages.complete)}
    </div>
  );
}

export function Question({ view, serverNow }: SceneProps) {
  const t = useT();
  const { q, right, before, after } = view.ask!;
  const facts = view.facts ?? NO_FACTS;
  const again = view.kind === 'again';
  return (
    <Work class={`question${again ? ' alone' : ''}${t.q[q].ask(facts).length > 110 ? ' long' : ''}`}>
      <Head h={t.q[q].ask(facts)} s={again ? t.host.again.h : null} view={view} serverNow={serverNow} />
      <div class="question-left">
        <Options view={view} facts={facts} />
        {right !== null && <p class="why">{t.q[q].why(facts)}</p>}
      </div>
      {!again && <div class="evidence"><Evidence view={view} facts={facts} /></div>}
      {again && before !== null && after !== null && <BeforeNow before={before} now={after} />}
    </Work>
  );
}

function BeforeNow({ before, now }: { before: number; now: number }) {
  const t = useT();
  const column = (label: string, part: number, class_: string) => (
    <div class={class_}><i style={{ height: `${part * 78}%` }}><b class="num">{t.f.pct(part)}</b></i><span>{label}</span></div>
  );
  return (
    <figure class="before-now">
      {column(t.host.again.before, before, 'before')}
      {column(t.host.again.now, now, 'now')}
      <figcaption>{t.host.again.who}</figcaption>
    </figure>
  );
}

/** The same question as at 06:52, eight hours after the market closed. */
export function Debate({ view, serverNow }: SceneProps) {
  const t = useT();
  const D = t.host.debate;
  const facts = view.facts!;
  const { early, late } = t.q;
  if (view.stage === 'talk') {
    return (
      <Work class="talk">
        <Head h={D.talk} s={late.ask(facts)} view={view} serverNow={serverNow} />
        <Balance mw={facts.need} width={1000} />
        <Hint text={D.hint} key={view.at} />
      </Work>
    );
  }
  if (view.stage === 'shown') {
    const row = (time: string, answer: string, why: string, class_: string) => (
      <div class={`twice ${class_}`}><b class="num">{time}</b><h2>{answer}</h2><p>{why}</p></div>
    );
    return (
      <Work class="shown-twice">
        <Head h={D.shown} s={view.ask!.before !== null ? D.before(t.f.pct(view.ask!.before)) : null} view={view} serverNow={serverNow} />
        <div class="two">
          {row(t.host.call.ring.time, early.options(facts)[1]!, early.why(facts), 'first')}
          {row(t.host.gate.winter1.time, late.options(facts)[0]!, late.why(facts), 'second')}
        </div>
        <Options view={view} facts={facts} />
      </Work>
    );
  }
  return (
    <Work class="question">
      <Head h={late.ask(facts)} s={view.stage === 'again' ? D.again : null} view={view} serverNow={serverNow} />
      <div class="question-left"><Options view={view} facts={facts} /></div>
      <div class="evidence"><Balance mw={facts.need} width={860} /></div>
    </Work>
  );
}

/** Help that comes only when the talking has gone on for a while. */
function Hint({ text }: { text: string }) {
  const [shown, show] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => show(true), 15_000);
    return () => clearTimeout(timer);
  }, []);
  return <p class={`hint-line${shown ? ' on' : ''}`}>{text}</p>;
}

// ---------------------------------------------------------------- redispatch: what is wanted, and who offers

/** The worked example with the numbers of the game: a bakery that sells and a greenhouse that buys. */
export function Example({ view, serverNow }: SceneProps) {
  const t = useT();
  const O = t.host.order;
  const { power } = view.facts!;
  const sell = power + 60 + 30;
  const buy = power - 40 - 30;
  const customer = (kind: 'bakery' | 'greenhouse', place: Place, action: Action, sum: number, normal: string) => (
    <div class="card example">
      <District place={place} name={t.area[place]} scene={sceneOf(view)} hot={place === 'kadijk'} />
      <header><CompanyTile kind={kind} area={place} /><div><h2>{t.customer[kind].name}</h2><p>{t.customer[kind][action]}</p></div></header>
      <p class="example-sum"><b class="move-tag">{t.LESS[action]}</b> 1 MW<br />{action === 'less' ? O.gets : O.pays} <b class="num">{t.f.eur(sum)}</b><small>{normal}</small></p>
    </div>
  );
  return (
    <Work class="example-work">
      <Head h={O.example} view={view} serverNow={serverNow} />
      <div class="example-row">
        {customer('bakery', 'kadijk', 'less', sell, O.bought(t.f.eur(power)))}
        <div class="example-mid">
          <Beam less={1} more={1} width={620} />
          <p>{O.exampleOut}</p>
          <b class="num">{t.f.eur(sell)} − {t.f.eur(buy)} = {t.f.eur(sell - buy)}</b>
        </div>
        {customer('greenhouse', 'hemweg', 'more', buy, O.normally(t.f.eur(power)))}
      </div>
    </Work>
  );
}

/** Two tanks that have to be equally full. The side that is short shouts for help. */
export function Orders({ view, serverNow }: SceneProps) {
  const t = useT();
  const O = t.host.order;
  const { need } = view.facts!;
  const tanks = view.tanks!;
  const inside: Action = view.season === 'winter' ? 'less' : 'more';
  const lacks = (a: Action) => tanks[a] < need;
  const both = lacks('less') && lacks('more') && tanks.less === tanks.more;
  const worst: Action | null = both ? null : tanks.less < tanks.more ? (lacks('less') ? 'less' : null) : lacks('more') ? 'more' : null;
  const call = both ? O.both : worst ? O.short[worst] : O.enough;
  // Never so full that the line sinks into the number at the bottom.
  const top = Math.min(need * 3, Math.max(need * 1.6, tanks.less, tanks.more));
  const hour = view.day === 'summer' ? 14 : 19;
  return (
    <Work class="orders">
      <Head h={O.h(need, hour, inside)} s={O.s} view={view} serverNow={serverNow} />
      <div class="tanks">
        {[inside, inside === 'less' ? 'more' as const : 'less' as const].map((a) => {
          const place = placeFor(view.season!, a);
          return (
            <div key={a} class={`tank ${lacks(a) ? 'short' : 'full'}${worst === a ? ' worst' : ''}`} style={{ '--mark': LOOK[place].mark }}>
              <District place={place} name={place === 'kadijk' ? t.area.kadijk : t.area.hemweg} scene={sceneOf(view)} hot={place === 'kadijk'} />
              <div class="tank-body">
                <i class="level" style={{ height: `${Math.min(1, tanks[a] / top) * 100}%` }} />
                <span class="need" style={{ bottom: `${(need / top) * 100}%` }}><b>{t.host.board.needed(need)}</b></span>
                <p><Sign name={a === 'less' ? 'down' : 'up'} /><b>{t.LESS[a]}</b> {O.tank[place]}</p>
                <strong class="num">{t.mw(tanks[a])}{!lacks(a) && <Sign name="yes" />}</strong>
              </div>
            </div>
          );
        })}
        <div class={`shout${worst || both ? '' : ' calm'}`} aria-live="polite"><b>{call}</b>{worst && <span>{O.shortSub[worst]}</span>}</div>
      </div>
    </Work>
  );
}

export function Match({ view, serverNow }: SceneProps) {
  const t = useT();
  const M = t.host.match;
  const { need, sells: sellValue, buys: buyValue } = view.facts!;
  const sells = view.sells!;
  const buys = view.buys!;
  const inside: Action = view.season === 'winter' ? 'less' : 'more';
  const half = view.stage === 'inside';
  const mw = Math.max(sumMw(sells), sumMw(buys), need * 1.3);
  const range = priceRange(sells, buys);
  const taken = sells.reduce((sum, b) => sum + b.taken, 0);
  const solved = taken >= need;
  const share = tapShare(view, HELPS.winter);
  const blocked = buys.some((b) => b.blocked);
  const side = (a: Action) => {
    const place = placeFor(view.season!, a);
    return (
      <div key={a} class="board">
        <District place={place} name={place === 'kadijk' ? t.area.kadijk : t.host.match.elsewhere} scene={sceneOf(view)} />
        <h2>{a === 'less' ? M.sells : M.buys}</h2>
        <div class="fill"><MeritChart bids={a === 'less' ? sells : buys} need={need} needText={t.host.board.needed(need)} tone="redispatch" range={range} mw={mw} width={860} height={430} /></div>
      </div>
    );
  };
  return (
    <Work class="match">
      <Head h={half ? M.inside[view.day!] : M.both[view.day!]} s={solved ? null : M.left(need - taken)} view={view} serverNow={serverNow} />
      <div class="two">
        {side(inside)}
        {half
          ? <div class="board outcome not"><Beam less={taken} more={0} width={860} /><p>{solved ? M.insideS : taken > 0 ? M.insideNot : M.bothNot}</p></div>
          : side(inside === 'less' ? 'more' : 'less')}
      </div>
      {!half && (
        <div class="match-foot">
          <p class={solved ? 'ok' : ''}>{solved ? <><Sign name="yes" /> {M.bothS}</> : M.bothNot}</p>
          {/* On the first day this is the question that follows. */}
          {taken > 0 && view.day !== 'winter1' && <p>{t.host.order.exampleOut}: <b class="num">{t.f.eur(sellValue - buyValue)}</b></p>}
          {blocked ? <p>{M.outsider}</p> : share !== null && view.day === 'summer' ? <p>{M.same(t.f.pct(share))}</p> : null}
        </div>
      )}
    </Work>
  );
}

// ---------------------------------------------------------------- hold the line

const MAX_PAIRS = 14;

export function Partners({ view, serverNow }: SceneProps) {
  const t = useT();
  const H = t.host.hold;
  const pairs = view.pairs!.filter((p) => p.less !== null || p.more !== null);
  const shown = pairs.slice(0, pairs.length > MAX_PAIRS ? MAX_PAIRS - 1 : MAX_PAIRS);
  const rows = Math.ceil((shown.length + Number(pairs.length > shown.length)) / 2);
  return (
    <Work class="partners">
      <Head h={H.partners} s={H.s} view={view} serverNow={serverNow} />
      <div class={`pairs${pairs.length > 6 ? ' many' : ''}`}>
        {[shown.slice(0, rows), shown.slice(rows)].map((column, c) => (column.length > 0 || c === 0) && (
          <ul key={c}>
            <li class="pairs-head"><span>{t.LESS.less}</span><span>{t.LESS.more}</span></li>
            {column.map((p, i) => (
              <li key={i}>
                <span class={p.less ? '' : 'nobody'}>{p.less ?? H.computer}</span>
                <b class="num">{t.mw(p.mw)}</b>
                <span class={p.more ? '' : 'nobody'}>{p.more ?? H.computer}</span>
              </li>
            ))}
            {c === 1 && pairs.length > shown.length && <li class="pairs-more">{H.more(pairs.length - shown.length)}</li>}
          </ul>
        ))}
      </div>
    </Work>
  );
}

/** Re-renders often enough for a clock that runs a quarter-hour per second. */
function useNow(serverNow: () => number): number {
  const [now, setNow] = useState(serverNow);
  useEffect(() => {
    const id = setInterval(() => setNow(serverNow()), 100);
    return () => clearInterval(id);
  }, []);
  return now;
}

export function HoldBoard({ view, serverNow }: SceneProps) {
  const t = useT();
  const H = t.host.hold;
  const now = useNow(serverNow);
  const hours = view.hold!;
  const first = hours[0]!.startsAt;
  const last = hours.at(-1)!.startsAt + HOUR_MS;
  const before = now < first;

  const panel = (h: HoldHour) => {
    const running = now >= h.startsAt && now < h.startsAt + HOUR_MS;
    // One button serves all hours of a player, so an hour stays still until the one before it is over.
    // When its own time is over people let go, but what the meter saw stays.
    const { relief, counter } = now < h.startsAt - HOLD.gap ? { relief: 0, counter: 0 } : now < h.startsAt + HOUR_MS ? h : h.read;
    const left = Math.max(0, h.need - relief);
    const quarter = Math.min(HOLD.quarters, Math.max(0, Math.floor((now - h.startsAt) / HOLD.quarter)));
    const state = running ? 'now' : now < h.startsAt ? 'later' : 'past';
    const ok = left <= h.need * 0.1;
    const span = h.need * 1.15;
    const tennet = h.why === 'tennet';
    return (
      <div key={h.hour} class={`hour ${state} ${ok ? 'ok' : 'over'} ${h.why}`}>
        <header><b class="num">{t.span(h.hour)}</b><span>{tennet ? t.phone.call.tennet : h.why === 'redispatch' ? t.host.result.redispatch : t.host.result.calls}</span></header>
        <div class="column">
          <i class="excess" style={{ height: `${ok ? 0 : (left / span) * 62}%` }} />
          <span class="column-text">{state === 'later' ? '' : ok ? <><Sign name="yes" /> {H.ok}</> : tennet ? H.toGo(t.mw(left)) : `+${t.mw(left)}`}</span>
          <i class="cable" />
          <em>{tennet ? H.tennet : t.host.warmup.limit(h.limit)}</em>
        </div>
        {h.why === 'redispatch' && (
          <p class="counter"><i style={{ width: `${Math.min(1, counter / h.need) * 100}%` }} /><span>{t.area.hemweg}: {t.f.num(counter)} / {t.mw(h.need)} {t.less[view.season === 'summer' ? 'less' : 'more']}</span></p>
        )}
        <ol class="quarters">{Array.from({ length: HOLD.quarters }, (_, q) => <li key={q} class={state === 'past' || quarter > q ? 'done' : running && quarter === q ? 'now' : ''} />)}</ol>
      </div>
    );
  };

  return (
    <section class="hold-stage">
      <City scene={view.season === 'summer' ? 'sun' : 'dusk'} sky={460} hot={hours.some((h) => h.why !== 'tennet' && now >= h.startsAt && now < h.startsAt + HOUR_MS && h.need - h.relief > h.need * 0.1) ? [KADIJK] : []} />
      <div class="hold-head">
        <h1 style={{ visibility: before || now < last ? null : 'hidden' }}>{before ? H.ready : H.run}</h1>
        {before && <b class="num countdown">{Math.max(1, Math.ceil((first - now) / 1000))}</b>}
      </div>
      <div class="hours">{hours.map(panel)}</div>
    </section>
  );
}

// ---------------------------------------------------------------- the meter

export function Result({ view, serverNow }: SceneProps) {
  const t = useT();
  const R = t.host.result;
  const o = view.outcome!;
  const [inside, outside]: Action[] = view.season === 'summer' ? ['more', 'less'] : ['less', 'more'];
  // Every MWh that was promised is in one of these rows, also the other half of redispatch.
  const rows = o.hours.flatMap(({ hour, why, need, relief, counter }) => {
    if (why !== 'redispatch') return [{ hour, tone: 'contract', name: why === 'tennet' ? t.phone.call.tennet : R.calls, got: relief, of: need }];
    const half = (place: Place, action: Action, got: number, of: number) => ({ hour, tone: 'redispatch', name: `${R.redispatch}, ${t.area[place]}: ${t.LESS[action]}`, got, of });
    return [half('kadijk', inside!, relief, need), ...(counter && counter.need > 0 ? [half('hemweg', outside!, counter.done, counter.need)] : [])];
  });
  const widest = Math.max(1, ...rows.map((r) => r.of));
  const redispatched = o.hours.filter((h) => h.why === 'redispatch').reduce((sum, h) => sum + h.relief, 0);
  return (
    <Work class={`result ${o.ok ? 'ok' : 'not'}`}>
      <Head h={<><Sign name={o.ok ? 'yes' : 'no'} /> {o.ok ? R.ok : R.notOk}</>} s={o.ok ? t.lessons[3]!.text : o.unsolved > 0 ? `${t.host.match.left(o.unsolved)} ${R.forced}` : R.forced} view={view} serverNow={serverNow} />
      <div class="meters">
        {rows.map((r) => (
          <div key={r.name} class={r.tone}>
            <p><b class="num">{t.span(r.hour)}</b>{r.name}</p>
            <span class="meter-bar" style={{ width: `${(r.of / widest) * 100}%` }}><i style={{ width: `${Math.min(1, r.of === 0 ? 1 : r.got / r.of) * 100}%` }} /></span>
            <span class="meter-text"><b class="num">{t.f.num(r.got)}</b> / {t.mw(r.of)}</span>
          </div>
        ))}
      </div>
      <div class="result-foot">
        <div class="card fact"><span>{R.promised}</span><b class="num">{t.mwh(o.promised)}</b></div>
        <div class="card fact"><span>{R.metered}</span><b class="num">{t.mwh(o.metered)}</b></div>
        <div class="card fact contract"><span>{R.calls}</span><b class="num">{t.f.eur(o.contractBill)}</b>{o.contractMwh > 0 && <small>{R.perMwh(o.contractBill / o.contractMwh)}</small>}</div>
        <div class="card fact redispatch"><span>{R.redispatch}</span><b class="num">{t.f.eur(o.redispatchBill)}</b>{redispatched > 0 && <small>{R.perMwh(o.redispatchBill / redispatched)}</small>}</div>
      </div>
    </Work>
  );
}

// ---------------------------------------------------------------- talking about it

export function Debrief({ view, serverNow, answer, onAnswer }: SceneProps & { answer: boolean; onAnswer: () => void }) {
  const t = useT();
  const M = t.host.debriefMore;
  const card = view.stage as keyof typeof t.host.debrief;
  const { h, a } = t.host.debrief[card];
  const r = view.review!;
  let body: ComponentChildren = null;
  if (card === 'clocks') {
    const vote = (time: string, answerText: string, part: number | null) => (
      <div class="twice"><b class="num">{time}</b><h2>{answerText}</h2>{part !== null && <p>{M.said(t.f.pct(part))}</p>}</div>
    );
    body = <div class="two">{vote(M.vote.early, t.q.early.options(NO_FACTS)[1]!, r.early)}{vote(M.vote.late, t.q.late.options(NO_FACTS)[0]!, r.late)}</div>;
  } else if (card === 'money') {
    const last = r.days.findLast((d) => d.outcome.redispatchBill !== 0);
    body = (
      <div class="money-both">
        <b>{M.early}</b>
        <Contracts sum={t.f.eur(r.contractBill)} />
        <b class="redispatch">{M.lateBill}</b>
        <div class="money three">
          <Party name={t.host.money.buyers} />
          <Flow tone="redispatch" />
          <Party name={t.host.money.operator} class="operator" sum={last ? t.f.eur(r.redispatchBill) : undefined} note={t.host.money.difference} />
          <Flow tone="redispatch" />
          <Party name={t.host.money.sellers} />
        </div>
      </div>
    );
  } else if (card === 'auction') {
    body = <div class="colleague"><svg viewBox="-170 90 340 470" aria-hidden="true"><Figure body="#20304a" skin="#c98d63" hair="#5b5f66" talks={!answer} /></svg><p>{M.quote}</p></div>;
  } else if (card === 'choice') {
    const list = (title: string, items: readonly string[], tone: string) => <div class={`card choice-card ${tone}`}><h2>{title}</h2><ul>{items.map((x) => <li key={x}>{x}</li>)}</ul></div>;
    body = <div class="two">{list(t.phone.ticket.contract, M.choice.contract, 'contract')}{list(t.phone.ticket.redispatch, M.choice.redispatch, 'redispatch')}</div>;
  } else if (card === 'bill') {
    const rows = [
      { name: M.early, sum: r.contractBill, tone: 'contract' },
      ...(r.contractBill > 0 ? [{ name: M.waited, sum: r.withoutContracts, tone: 'ghost contract' }] : []),
      { name: M.lateBill, sum: r.redispatchBill, tone: 'redispatch' },
      ...(r.redispatchBill > 0 ? [{ name: M.atCost, sum: r.redispatchAtCost, tone: 'ghost redispatch' }] : []),
    ];
    const most = Math.max(1, ...rows.map((x) => x.sum));
    body = <div class="bill">{rows.map((x) => <div key={x.name} class={x.tone}><span>{x.name}</span><i><em style={{ width: `${(Math.max(0, x.sum) / most) * 100}%` }} /></i><b class="num">{t.f.eur(x.sum)}</b></div>)}</div>;
  } else if (card === 'left') {
    body = <ul class="left-out">{M.left.map((x) => <li key={x}>{x}</li>)}</ul>;
  }
  return (
    <Work class={`debrief card-${card}`}>
      <Head h={h} s={card === 'clocks' ? M.question : null} view={view} serverNow={serverNow} />
      <div class="debrief-body">{body}</div>
      {a && (answer
        ? <p class="our-answer">{a}</p>
        : <button type="button" class="big-btn quiet show-answer" onClick={onAnswer}>{M.show} (A)</button>)}
    </Work>
  );
}
