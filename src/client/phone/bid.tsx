import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { PAIRS } from '../../core/customers';
import { opposite } from '../../core/engine';
import { helpingMove, MOVES, placeFor, SEASONS, type Action } from '../../core/scenario';
import { MARGIN } from '../../core/state';
import type { PlayerView } from '../../core/view';
import { LOOK } from '../areas';
import { Sign } from '../art/icons';
import { useT } from '../text/lang';
import { HoldToSign, Margin, useSecondsLeft, type Tone } from '../ui/controls';
import { Costs, CustomerRow, Effect, effectOf, LookUp, MoveGrid, moveOf, Title, useDraft, type PanelProps } from './parts';

/** The lowest and highest cost in the room for customers in Kadijk, as a hint about the competition. */
function costsInKadijk(view: PlayerView): [number, number] {
  // In summer the two costs of a pair have changed places.
  const costs = PAIRS.map((p) => p[view.season === 'summer' ? 'hemweg' : 'kadijk'].cost);
  return [Math.min(...costs), Math.max(...costs)];
}

// ---------------------------------------------------------------- one price

/** What the customer does for it: ask money, or pay for extra power. */
const priceOf = (view: PlayerView, action: Action, margin: number): number => {
  const { mode, choices } = view.bid!;
  const { own } = choices.find((c) => c.action === action)!;
  return mode === 'order' && action === 'more' ? own - margin : own + margin;
};

/** The price in one figure, and what that means: asked, paid, or below zero even received. */
function Price({ view, action, margin }: { view: PlayerView; action: Action; margin: number }) {
  const t = useT();
  const B = t.phone.bid;
  const price = priceOf(view, action, margin);
  const buying = view.bid!.mode === 'order' && action === 'more';
  return <p class="price"><span>{!buying ? B.ask : price < 0 ? B.get : B.pay}</span><b class="num">{t.f.eur(Math.abs(price))}</b><span>{t.perMwh}</span></p>;
}

/** Where the price comes from. */
function Sum({ view, action, margin }: { view: PlayerView; action: Action; margin: number }) {
  const t = useT();
  const B = t.phone.bid;
  const { eur } = t.f;
  const order = view.bid!.mode === 'order';
  const { cost } = view.pair[placeFor(view.season!, action)];
  const sign = order && action === 'more' ? '−' : '+';
  return (
    <div class="sum">
      <Price view={view} action={action} margin={margin} />
      <small>{order && <>{B.power} {eur(view.facts!.power)} {sign} </>}{B.costs} {eur(cost)} {sign} <strong>{B.plus} {eur(margin)}</strong></small>
    </div>
  );
}

/** One price for one customer. While the clock runs the server always has the latest setting. */
function PriceForm({ view, send, action, live, onDone, children }: Pick<PanelProps, 'view' | 'send'> & {
  action: Action;
  /** Where this price stands now; right above the button, where the thumb is. */
  live?: ComponentChildren;
  onDone?: () => void;
  children?: ComponentChildren;
}) {
  const t = useT();
  const B = t.phone.bid;
  const { mode, now } = view.bid!;
  // Follows the server until it is touched: after a reload the last setting arrives a moment later.
  const [mine, setMargin] = useState<number | null>(null);
  const margin = mine ?? now.margin;
  const contract = mode === 'contract';
  // Whoever has chosen a customer in the second level has an order already, with the price that comes with it.
  const counts = !contract || now.counts || mine !== null;
  // Somebody who only looks at an order again still has it.
  const status = now.final && mine === null ? `${B.placed}. ${B.placedS}` : counts ? B.counts[mode] : B.example;
  const { draft, now: sendNow } = useDraft(send);
  const tone: Tone = contract ? 'contract' : 'redispatch';
  const bid = (m: number, final: boolean) => ({ t: 'bid', at: view.at, action, margin: m, final }) as const;
  return (
    <>
      <Sum view={view} action={action} margin={margin} />
      <Margin value={margin} max={MARGIN.max} step={MARGIN.step} label={B.profit} from={B.safe} to={B.greedy} less={B.less} more={B.more} tone={tone} onChange={(m) => { setMargin(m); draft(bid(m, false)); }} />
      {children}
      <div class="ph-act">
        {live}
        <p class={`status${counts ? ' counts' : ''}`}><Sign name={counts ? 'clock' : 'tag'} /><span>{status}</span></p>
        {contract
          ? <HoldToSign label={B.sign} busy={B.signing} tone={tone} onSign={() => sendNow(bid(margin, true))} />
          : <button type="button" class="btn redispatch" onClick={() => { sendNow(bid(margin, true)); onDone?.(); }}>{B.place}</button>}
      </div>
    </>
  );
}

// ---------------------------------------------------------------- nothing to choose any more

function StayOut({ view, send, label, onOut }: Pick<PanelProps, 'view' | 'send'> & { label: string; onOut: () => void }) {
  return <button type="button" class="link" onClick={() => { send({ t: 'out', at: view.at }); onOut(); }}>{label}</button>;
}

/** Not taking part is a choice too, and until time is up it can be taken back. */
function OutCard({ onBack }: { onBack?: () => void }) {
  const B = useT().phone.bid;
  return <div class="done-card"><h1>{B.outDone}</h1>{onBack && <button type="button" class="btn quiet" onClick={onBack}>{B.outBack}</button>}</div>;
}

/** In winter everybody starts with a price on the screen that is no bid yet. In summer they first choose a customer. */
export const sawExample = (view: PlayerView): boolean => view.season === 'winter';

/** Time is up, and this price was never signed or placed. Does it count? */
function Closed({ view }: { view: PlayerView }) {
  const t = useT();
  const { mode, now } = view.bid!;
  const contract = mode === 'contract';
  if (now.out) return <OutCard />;
  if (!now.counts || !now.action) {
    const { award, match } = t.phone;
    const why = view.late ? (contract ? award : match).late : contract && sawExample(view) ? award.noneS : null;
    return <div class="done-card"><h1>{contract ? award.none : match.none}</h1>{why && <p>{why}</p>}</div>;
  }
  return (
    <div class={`done-card ${contract ? 'contract' : 'redispatch'}`}>
      <Offer view={view} action={now.action} />
      <Price view={view} action={now.action} margin={now.margin} />
      <p>{view.late ? t.phone.before : contract ? t.phone.award.unsigned : t.phone.match.unplaced}</p>
    </div>
  );
}

/** Whoever took over a company when it was too late to decide, sees what the computer had decided. */
function Before({ view }: { view: PlayerView }) {
  const t = useT();
  return view.late ? <p class="note">{t.phone.before}</p> : null;
}

/** Which customer does what. */
export function Offer({ view, action }: { view: PlayerView; action: Action }) {
  const t = useT();
  const { kind, mw } = view.pair[placeFor(view.season!, action)];
  return <p class="offer">{t.customer[kind].name}: <strong>{t.mw(mw)} {t.LESS[action]}</strong></p>;
}

// ---------------------------------------------------------------- level 1: a promise, once, sealed

/** First the big screen explains what is asked; the phone says for which customers, and what they would need. */
function Request({ view, turned }: PanelProps) {
  const A = useT().wall.auction;
  return (
    <>
      <LookUp><p><strong>{A.h[view.season!]}</strong></p><p>{A.promise[view.season!]}</p></LookUp>
      <Costs view={view} turned={turned} />
    </>
  );
}

export function AuctionPanel(props: PanelProps) {
  const { view, send, turned } = props;
  const t = useT();
  const B = t.phone.bid;
  const [tapped, tap] = useState<number | null>(null);
  const [back, setBack] = useState(false);
  if (!view.bid) return <Request {...props} />;

  const { now, choices } = view.bid;
  const { action } = choices[0]!;
  const right = helpingMove(view.season!);
  const promise = B.promise(view.pair.kadijk.mw, action);
  if (now.final) {
    return (
      <div class="done-card contract">
        <Sign name="yes" />
        <h1>{B.signed}</h1>
        <Offer view={view} action={action} />
        <p>{promise}</p>
        <p class="yours">{B.yours(t.f.eur(priceOf(view, action, now.margin)))}</p>
        <p>{B.signedS}</p>
        <Before view={view} />
      </div>
    );
  }
  if (view.over) return <Closed view={view} />;
  if (now.out && !back) return <OutCard onBack={() => setBack(true)} />;
  // In winter the room has just found the right button together; in summer it is a new puzzle.
  if (view.season === 'summer' && now.action === null && tapped !== right) {
    return (
      <>
        <Title>{t.phone.moves.auction}</Title>
        <MoveGrid view={view} selected={tapped} big costs turned={turned} onPick={(i) => { tap(i); send({ t: 'answer', at: view.at, pick: i }); }} />
        {tapped !== null && <Effect view={view} move={tapped} />}
      </>
    );
  }
  const [lo, hi] = costsInKadijk(view);
  return (
    <>
      <div class="paper"><h1>{promise}</h1><CustomerRow view={view} place="kadijk" /></div>
      <PriceForm view={view} send={send} action={action}><p class="note">{B.others(t.f.eur(lo), t.f.eur(hi))} <span>{B.signNote}</span></p></PriceForm>
      <StayOut view={view} send={send} label={B.out} onOut={() => setBack(false)} />
    </>
  );
}

// ---------------------------------------------------------------- level 2: an order, open to change

/** How many MW are on offer on both sides, live. */
function BookBars({ view }: { view: PlayerView }) {
  const t = useT();
  const { book } = view.bid!;
  const inside = SEASONS[view.season!].action;
  return (
    <div class="book">
      {([['kadijk', inside], ['hemweg', opposite(inside)]] as const).map(([place, action]) => {
        const { mw } = book![action];
        return (
          <p key={place} style={{ '--mark': LOOK[place].mark, '--part': Math.min(1, mw / book!.need) }}>
            <b>{t.LESS[action]} {t.wall.order.tank[place]}</b> <span>{t.phone.book.mw(mw, book!.need)}</span>
          </p>
        );
      })}
    </div>
  );
}

/** Would this order be used if time were up now? */
function Standing({ view }: { view: PlayerView }) {
  const t = useT();
  const K = t.phone.book;
  const { book, now } = view.bid!;
  if (!book?.mine || !now.action) return null;
  const { last } = book[now.action];
  const text = book.mine === 'in' ? K.in
    : book.mine === 'other' || last === null ? K.other
      : priceOf(view, now.action, now.margin) === last ? K.tied : K.price[now.action](t.f.eur(last));
  const used = book.mine === 'in';
  return <p class={`standing${used ? ' used' : ''}`} aria-live="polite"><Sign name={used ? 'yes' : 'warn'} /><span>{text}</span></p>;
}

/** Whoever waits this long may like to know where help is needed most. */
const HINT_AT = 45;

export function OrderPanel(props: PanelProps) {
  const { view, send, serverNow, turned } = props;
  const t = useT();
  const B = t.phone.bid;
  const { now, book } = view.bid!;
  const season = view.season!;
  const left = useSecondsLeft(view.endsAt, serverNow);
  const [picked, pick] = useState<number | null>(null);
  /** Back at the four buttons, or back at a price that was already placed. */
  const [choosing, choose] = useState(false);
  const [changing, change] = useState(false);
  const [switched, setSwitched] = useState(false);
  const [back, setBack] = useState(false);
  /** Less in the full area, more elsewhere (or the other way round in summer): only these two are orders. */
  const orderOf = (i: number): Action | null => {
    const m = MOVES[i]!;
    return placeFor(season, m.action) === m.place ? m.action : null;
  };
  const move = picked ?? (now.action ? moveOf(placeFor(season, now.action), now.action) : null);
  const action = move === null ? null : orderOf(move);

  if (now.final && now.action && (!changing || view.over)) {
    return (
      <div class="done-card redispatch">
        <Sign name="yes" />
        <h1>{B.placed}</h1>
        <Offer view={view} action={now.action} />
        <Price view={view} action={now.action} margin={now.margin} />
        <BookBars view={view} />
        <Standing view={view} />
        <Before view={view} />
        {!view.over && <><p>{B.placedS}</p><button type="button" class="btn quiet" onClick={() => change(true)}>{B.change}</button></>}
      </div>
    );
  }
  if (view.over) return <Closed view={view} />;
  if (now.out && !back) return <OutCard onBack={() => setBack(true)} />;

  const press = (i: number) => {
    pick(i);
    send({ t: 'answer', at: view.at, pick: i });
    const chosen = orderOf(i);
    if (!chosen) return;
    // From this tap on the big screen counts the MW.
    send({ t: 'bid', at: view.at, action: chosen, margin: now.margin, final: false });
    setSwitched(now.action !== null && now.action !== chosen);
    choose(false);
  };
  const out = <StayOut view={view} send={send} label={B.outOrder} onOut={() => { setBack(false); change(false); pick(null); }} />;

  if (!action || choosing) {
    const short: Action = book!.less.mw <= book!.more.mw ? 'less' : 'more';
    const hint = move === null && left !== null && left <= HINT_AT && book![short].mw < book!.need;
    return (
      <>
        <Title sub={t.card.intra.steps[0]!.s}>{t.phone.moves.order}</Title>
        <MoveGrid view={view} selected={move} costs turned={turned} onPick={press} />
        {move !== null && <Effect view={view} move={move} />}
        <BookBars view={view} />
        {hint && <p class="standing"><Sign name="people" /><span>{t.phone.book.short[short]}</span></p>}
        {out}
      </>
    );
  }
  return (
    <>
      <div class="chosen">
        <CustomerRow view={view} place={placeFor(season, action)} action={action}><button type="button" class="btn quiet" onClick={() => choose(true)}>{B.change}</button></CustomerRow>
        <p>{effectOf(view, move!, t).text} {B.order[action](t.f.eur(view.facts!.power))}</p>
        {switched && <p class="switched"><b>{B.switched}</b></p>}
      </div>
      <PriceForm key={action} view={view} send={send} action={action} live={<Standing view={view} />} onDone={() => change(false)}><BookBars view={view} /></PriceForm>
      {out}
    </>
  );
}
