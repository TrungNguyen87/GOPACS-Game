import type { ComponentChildren } from 'preact';
import { DAYS, helpingMove, MOVES, placeFor, SEASONS, type Action, type Place } from '../../core/scenario';
import type { ScreenView } from '../../core/view';
import { LOOK, PLACES } from '../areas';
import { City } from '../art/city';
import { CompanyTile, Sign } from '../art/icons';
import { EXAMPLE, headOf, takenMw } from '../reads';
import { useT } from '../text/lang';
import { Beam, LoadChart, MeritChart, mwRange, priceRange } from '../ui/charts';
import { Head, type SceneProps } from './stage';

/** Scenes for reading and deciding: white, one headline, one big picture of the numbers. */
export function Work({ children, class: extra = '' }: { children: ComponentChildren; class?: string }) {
  return <section class={`work ${extra}`}>{children}</section>;
}

export const sceneOf = (view: ScreenView) => (view.season === 'summer' ? 'sun' : 'dusk') as 'sun' | 'dusk';
export const otherAction = (action: Action): Action => (action === 'less' ? 'more' : 'less');

/** A district as the header of whatever happens there. In level 2 it stands for everything outside Kadijk. */
function District({ view, place, name, hot = false }: { view: ScreenView; place: Place; name: string; hot?: boolean }) {
  const { mark, ink, index } = LOOK[place];
  return (
    <div class="district-head" style={{ background: mark, color: ink }}>
      <b>{name}</b>
      <City scene={sceneOf(view)} only={index} hot={hot ? [index] : []} />
    </div>
  );
}

// ---------------------------------------------------------------- which button helps?

export function Who({ view }: SceneProps) {
  const t = useT();
  const right = view.taps ? helpingMove(view.season!) : null;
  return (
    <Work class="split">
      <Head view={view} />
      <LoadChart chart={view.chart!} width={1040} height={570} />
      {/* The four buttons of the phone, with how many people pressed each of them first. */}
      <div class="moves">
        {PLACES.map((place) => (
          <div key={place} class="moves-place">
            <District view={view} place={place} name={t.area[place]} hot={place === 'kadijk'} />
            <div class="moves-row">
              {MOVES.map((m, i) => m.place === place && (
                <div key={i} class={`move${right === i ? ' right' : right !== null ? ' other' : ''}`}>
                  <Sign name={right === i ? 'yes' : m.action === 'less' ? 'down' : 'up'} />
                  <b>{t.LESS[m.action]}</b>
                  {view.taps && <span class="num">{view.taps[i]}</span>}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </Work>
  );
}

// ---------------------------------------------------------------- the auction

/** What the grid operator asks for. While people bid, only what they need for their price is left. */
function Poster({ view, small = false }: { view: ScreenView; small?: boolean }) {
  const t = useT();
  const A = t.wall.auction;
  const season = view.season!;
  const { request, minHours } = view.facts!;
  const rows = [
    ...(small ? [] : [[A.where, t.area.kadijk], [A.why, A.whyText[season]]]),
    [A.when, A.whenText[season]],
    [A.what, A.whatText(request, SEASONS[season].action)],
    [A.least, A.leastText(minHours)],
  ];
  return (
    <div class={`poster${small ? ' small-poster' : ''}`}>
      <h2>{A.poster}</h2>
      <dl>{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    </div>
  );
}

export function Auction({ view }: SceneProps) {
  const A = useT().wall.auction;
  if (view.stage === 'request') {
    return (
      <Work class="auction">
        <Head view={view} sub={false}><p class="sub">{A.since}</p></Head>
        <Poster view={view} />
        <div class="promise">
          <Sign name="pen" />
          <p>{A.promise[view.season!]}</p>
          <small>{A.once}</small>
        </div>
      </Work>
    );
  }
  return (
    <Work class="auction">
      <Head view={view} />
      <Poster view={view} small />
      <div class="signing">
        <Stamps n={view.done?.n ?? 0} of={view.done?.of ?? 0} />
        <p>{A.final}</p>
      </div>
    </Work>
  );
}

/** One signature line per person that still has to decide. */
function Stamps({ n, of }: { n: number; of: number }) {
  const t = useT();
  return (
    <div class={`stamps ${of > 40 ? 'many' : of > 15 ? 'some' : ''}`} role="img" aria-label={t.frame.ready(n, of)}>
      {Array.from({ length: of }, (_, i) => <i key={i} class={i < n ? 'on' : ''}><Sign name={i < n ? 'yes' : 'pen'} /></i>)}
    </div>
  );
}

/** In summer, whoever still thinks of winter presses the wrong button first. This is their part of the room. */
function stillWinter({ taps }: ScreenView): number {
  const all = taps?.reduce((a, b) => a + b, 0) ?? 0;
  return all > 0 ? taps![helpingMove('winter')]! / all : 0;
}

export function Award({ view }: SceneProps) {
  const t = useT();
  const bids = view.bids!;
  const { request } = view.facts!;
  const winter = view.season === 'summer' ? stillWinter(view) : 0;
  return (
    <Work class="tall">
      <Head view={view}>
        {winter > 0 && <p class="sub">{t.wall.award.same(t.f.pct(winter))}</p>}
      </Head>
      <div class="fill"><MeritChart bids={bids} need={request} needText={t.wall.board.asked(request)} tone="contract" range={priceRange(bids)} mw={mwRange(bids, request)} width={1792} height={640} /></div>
    </Work>
  );
}

// ---------------------------------------------------------------- the call, after everybody picked up

export function Called({ view }: SceneProps) {
  return (
    <Work class="split">
      <Head view={view} />
      <LoadChart chart={view.chart!} width={1040} height={600} />
      <div class="side">{view.call!.companies > 0 && <Messages view={view} shown={false} />}</div>
    </Work>
  );
}

/** What stands in the calls for this day. When there are two, the second one contains everything. */
export function Messages({ view, shown }: { view: ScreenView; shown: boolean }) {
  const t = useT();
  const { tennet, ring } = t.wall.call;
  const called = DAYS[view.day!].hours.filter((h) => h.why !== 'quiet').map((h) => h.hour);
  const message = (from: string, time: string, when: string, hours: readonly number[], class_: string, stamp?: string) => (
    <div class={`message ${class_}`}>
      <header><b>{from}</b><span class="num">{time}</span><small>{when}</small></header>
      <p>{hours.map((h) => <b key={h} class="num">{t.span(h)}</b>)}</p>
      {shown && stamp && <strong>{stamp}</strong>}
    </div>
  );
  return (
    <div class="messages">
      {view.day === 'tennet' && message(t.phone.call.tennet, tennet.time, t.when.twoDays, called.slice(0, 1), `tennet${shown ? ' gone' : ''}`, t.wall.messages.replaced)}
      {message(t.phone.call.operator, ring.time, t.when.dayBefore, called, 'operator', t.wall.messages.complete)}
    </div>
  );
}

// ---------------------------------------------------------------- money

export function Party({ name, sum, note, class: extra = '' }: { name: string; sum?: string; note?: string; class?: string }) {
  return <div class={`party ${extra}`}><b>{name}</b>{sum !== undefined && <span class="num">{sum}</span>}{note && <small>{note}</small>}</div>;
}

export function Flow({ sum, back = false, tone }: { sum?: string; back?: boolean; tone: 'contract' | 'redispatch' }) {
  return <div class={`flow ${tone}${back ? ' back' : ''}`}><b class="num">{sum}</b><Sign name="arrow" /></div>;
}

/** The grid operator pays who is called, and nobody else is needed. */
export function Contracts({ sum }: { sum?: string }) {
  const { operator, companies, nobody } = useT().wall.money;
  return <div class="money contract"><Party name={operator} class="operator" /><Flow sum={sum} tone="contract" /><Party name={companies} /><p>{nobody}</p></div>;
}

/** Buyers pay in, sellers are paid out, and the operator adds what is missing. */
export function Money({ sells, buys, secret }: { sells: number; buys: number; secret: boolean }) {
  const t = useT();
  const M = t.wall.money;
  return (
    <div class="money three">
      <Party name={M.buyers} />
      <Flow sum={t.f.eur(Math.abs(buys))} back={buys < 0} tone="redispatch" />
      <Party name={M.operator} class="operator" sum={secret ? '?' : t.f.eur(sells - buys)} note={t.wall.order.pays} />
      <Flow sum={t.f.eur(sells)} tone="redispatch" />
      <Party name={M.sellers} />
    </div>
  );
}

// ---------------------------------------------------------------- redispatch: what is wanted, and who offers

/** The worked example with easy numbers: a bakery that sells and a greenhouse that buys. */
export function Example({ view }: SceneProps) {
  const t = useT();
  const O = t.wall.order;
  const { sell, buy } = EXAMPLE;
  const power = t.f.eur(view.facts!.power);
  const customer = (kind: 'bakery' | 'greenhouse', place: Place, action: Action, sum: number, normal: string) => (
    <div class="card example">
      <District view={view} place={place} name={place === 'kadijk' ? t.area.kadijk : t.wall.match.elsewhere} hot={place === 'kadijk'} />
      <header><CompanyTile kind={kind} area={place} /><div><h2>{t.customer[kind].name}</h2><p>{t.customer[kind][action]}</p></div></header>
      <p class="example-sum"><b class="tag"><Sign name={action === 'less' ? 'down' : 'up'} /> {t.mw(1)} {t.LESS[action]}</b><span>{action === 'less' ? O.gets : O.pays} <b class="num">{t.f.eur(sum)}</b></span><small>{normal}</small></p>
    </div>
  );
  return (
    <Work class="example-work">
      <Head view={view} sub={false} />
      <div class="example-row">
        {customer('bakery', 'kadijk', 'less', sell, O.bought(power))}
        <div class="example-mid">
          <Beam less={1} more={1} width={620} />
          <p>{O.exampleOut}</p>
          <b class="num">{t.f.eur(sell)} − {t.f.eur(buy)} = {t.f.eur(sell - buy)}</b>
        </div>
        {customer('greenhouse', 'hemweg', 'more', buy, O.normally(power))}
      </div>
    </Work>
  );
}

/** Two tanks that have to be equally full. The side that is short shouts for help. */
export function Orders({ view }: SceneProps) {
  const t = useT();
  const O = t.wall.order;
  const { need } = view.facts!;
  const tanks = view.tanks!;
  const { action: inside } = SEASONS[view.season!];
  const lacks = (a: Action) => tanks[a] < need;
  const both = lacks('less') && lacks('more') && tanks.less === tanks.more;
  const worst: Action | null = both ? null : tanks.less < tanks.more ? (lacks('less') ? 'less' : null) : lacks('more') ? 'more' : null;
  // Never so full that the line sinks into the number at the bottom.
  const top = Math.min(need * 3, Math.max(need * 1.6, tanks.less, tanks.more));
  return (
    <Work class="orders">
      <Head view={view} />
      <div class="tanks">
        {[inside, otherAction(inside)].map((a) => {
          const place = placeFor(view.season!, a);
          return (
            <div key={a} class={`tank ${lacks(a) ? 'short' : 'full'}${worst === a ? ' worst' : ''}`} style={{ '--mark': LOOK[place].mark }}>
              <District view={view} place={place} name={place === 'kadijk' ? t.area.kadijk : t.wall.match.elsewhere} hot={place === 'kadijk'} />
              <div class="tank-body">
                <i class="level" style={{ height: `${Math.min(1, tanks[a] / top) * 100}%` }} />
                <span class="need" style={{ bottom: `${(need / top) * 100}%` }}><b>{t.wall.board.needed(need)}</b></span>
                <p><Sign name={a === 'less' ? 'down' : 'up'} /><b>{t.LESS[a]}</b> {O.tank[place]}</p>
                <strong class="num">{t.mw(tanks[a])}{!lacks(a) && <Sign name="yes" />}</strong>
              </div>
            </div>
          );
        })}
        <div class={`shout${worst || both ? '' : ' calm'}`} aria-live="polite"><b>{both ? O.both : worst ? O.short[worst] : O.enough}</b>{worst && <span>{O.shortSub[worst]}</span>}</div>
      </div>
    </Work>
  );
}

export function Match({ view }: SceneProps) {
  const t = useT();
  const M = t.wall.match;
  const { need, sells: sellValue, buys: buyValue } = view.facts!;
  const sells = view.sells!;
  const buys = view.buys!;
  const { action: inside } = SEASONS[view.season!];
  const half = view.stage === 'inside';
  const mw = Math.max(mwRange(sells, need), mwRange(buys, need));
  const range = priceRange(sells, buys);
  const taken = takenMw(sells);
  const solved = taken >= need;
  const winter = view.day === 'clouds' ? stillWinter(view) : 0;
  const side = (a: Action) => {
    const place = placeFor(view.season!, a);
    return (
      <div key={a} class="order-book">
        <District view={view} place={place} name={place === 'kadijk' ? t.area.kadijk : M.elsewhere} />
        <h2>{a === 'less' ? M.sells : M.buys}</h2>
        <div class="fill"><MeritChart bids={a === 'less' ? sells : buys} need={need} needText={t.wall.board.needed(need)} tone="redispatch" range={range} mw={mw} width={860} height={430} /></div>
      </div>
    );
  };
  return (
    <Work class="match">
      <Head view={view} sub={false}>
        {!half && <p class={`match-verdict${solved ? '' : ' not'}`}><Sign name={solved ? 'yes' : 'no'} /> {headOf(view, t).s}</p>}
      </Head>
      <div class="two">
        {side(inside)}
        {half
          ? <div class="order-book outcome"><Beam less={taken} more={0} width={860} /><p>{solved ? M.insideS : taken > 0 ? M.insideNot : M.bothNot}</p><p class="rule">{t.wall.beam.rule}</p></div>
          : side(otherAction(inside))}
      </div>
      {!half && (
        <div class="match-foot">
          {/* On the first day the price is the question that follows. */}
          {taken > 0 && view.day !== 'eagles' && <p>{t.wall.order.exampleOut}: <b class="num">{t.f.eur(sellValue - buyValue)}</b></p>}
          {buys.some((b) => b.blocked) ? <p class="match-note">{M.outsider}</p> : winter > 0 && <p class="match-note">{M.same(t.f.pct(winter))}</p>}
        </div>
      )}
    </Work>
  );
}
