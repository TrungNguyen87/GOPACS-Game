import { useState } from 'preact/hooks';
import { PAIRS } from '../../core/customers';
import { helpingMove, MOVES, placeFor, type Action } from '../../core/scenario';
import { MARGIN } from '../../core/state';
import type { PlayerView } from '../../core/view';
import { Sign } from '../art/icons';
import { useT } from '../text/lang';
import { HoldToSign, Margin, type Tone } from '../ui/controls';
import { CustomerRow, Effect, MoveGrid, moveOf, Title, useDraft, type PanelProps } from './parts';

/** The lowest and highest cost in the room for customers in Kadijk, as a hint about the competition. */
function costsInKadijk(view: PlayerView): [number, number] {
  // In summer the two costs of a pair have changed places.
  const costs = PAIRS.map((p) => p[view.season === 'summer' ? 'hemweg' : 'kadijk'].cost);
  return [Math.min(...costs), Math.max(...costs)];
}

/** The price in one figure, and below it where it comes from. */
function Sum({ view, action, own, margin }: { view: PlayerView; action: Action; own: number; margin: number }) {
  const t = useT();
  const B = t.phone.bid;
  const { eur } = t.f;
  const order = view.bid!.mode === 'order';
  const buying = order && action === 'more';
  const price = buying ? own - margin : own + margin;
  const power = view.facts!.power;
  const cost = Math.abs(own - (order ? power : 0));
  const sign = buying ? '−' : '+';
  return (
    <div class="sum">
      <p><span>{!buying ? B.ask : price < 0 ? B.get : B.pay}</span><b class="num">{eur(Math.abs(price))}</b><span>{t.perMwh}</span></p>
      <small>{order && <>{B.power} {eur(power)} {sign} </>}{B.costs} {eur(cost)} {sign} <strong>{B.plus} {eur(margin)}</strong></small>
    </div>
  );
}

/** One price for one customer. While the clock runs the server always has the latest setting. */
function PriceForm({ view, send, action, onDone }: PanelProps & { action: Action; onDone?: () => void }) {
  const t = useT();
  const B = t.phone.bid;
  const { mode, now, choices } = view.bid!;
  const { own } = choices.find((c) => c.action === action)!;
  // Follows the server until it is touched: after a reload the last setting arrives a moment later.
  const [mine, setMargin] = useState<number | null>(null);
  const margin = mine ?? now.margin;
  const { draft, now: sendNow } = useDraft(send);
  const contract = mode === 'contract';
  const tone: Tone = contract ? 'contract' : 'redispatch';
  const bid = (m: number, final: boolean) => ({ t: 'bid', at: view.at, action, margin: m, final }) as const;
  return (
    <>
      <Sum view={view} action={action} own={own} margin={margin} />
      <Margin value={margin} max={MARGIN.max} step={MARGIN.step} label={B.profit} from={B.safe} to={B.greedy} tone={tone} onChange={(m) => { setMargin(m); draft(bid(m, false)); }} />
      {contract
        ? <HoldToSign label={B.sign} busy={B.signing} tone={tone} onSign={() => sendNow(bid(margin, true))} />
        : <button type="button" class="btn redispatch" onClick={() => { sendNow(bid(margin, true)); onDone?.(); }}>{B.place}</button>}
    </>
  );
}

function StayOut({ view, send, label, onOut }: PanelProps & { label: string; onOut: () => void }) {
  return <button type="button" class="link" onClick={() => { send({ t: 'out', at: view.at }); onOut(); }}>{label}</button>;
}

export function AuctionPanel(props: PanelProps) {
  const { view, send } = props;
  const t = useT();
  const B = t.phone.bid;
  const { now, choices } = view.bid!;
  const { action, own } = choices[0]!;
  const summer = view.season === 'summer';
  const [tapped, tap] = useState<number | null>(null);
  const [back, setBack] = useState(false);
  const right = helpingMove(view.season!);
  const customer = view.pair.kadijk;

  if (now.final) {
    return (
      <div class="done-card contract">
        <Sign name="yes" />
        <h1>{B.signed}</h1>
        <p>{B.promise(customer.mw, action)}</p>
        <b class="num">{t.f.eur(own + now.margin)}</b><span>{t.perMwh}</span>
        <p>{B.signedS}</p>
      </div>
    );
  }
  if (now.out && !back) {
    return <div class="done-card"><h1>{B.outDone}</h1><button type="button" class="btn quiet" onClick={() => setBack(true)}>{B.outBack}</button></div>;
  }
  // In winter the room has just found the right button together; in summer it is a new puzzle.
  if (summer && now.action === null && tapped !== right) {
    return (
      <>
        <Title>{t.phone.moves.auction}</Title>
        <MoveGrid view={view} selected={tapped} big onPick={(i) => { tap(i); send({ t: 'answer', at: view.at, pick: i }); }} />
        {tapped !== null && <Effect view={view} move={tapped} />}
      </>
    );
  }
  const [lo, hi] = costsInKadijk(view);
  return (
    <>
      <Title>{B.promise(customer.mw, action)}</Title>
      <CustomerRow customer={customer} place="kadijk" />
      <PriceForm {...props} action={action} />
      <p class="note">{B.others(t.f.eur(lo), t.f.eur(hi))} {B.signNote}</p>
      <StayOut {...props} label={B.out} onOut={() => setBack(false)} />
    </>
  );
}

export function OrderPanel(props: PanelProps) {
  const { view, send } = props;
  const t = useT();
  const B = t.phone.bid;
  const { now, choices, yesterday, advice } = view.bid!;
  const season = view.season!;
  const { draft } = useDraft(send);
  const [picked, setMove] = useState<number | null>(null);
  const move = picked ?? (now.action ? moveOf(placeFor(season, now.action), now.action) : null);
  const [changing, change] = useState(false);
  const [back, setBack] = useState(false);

  const helps = MOVES[helpingMove(season)]!.action;
  /** Less in the full area, more elsewhere (or the other way round in summer): only these two are orders. */
  const orderOf = (i: number): Action | null => {
    const m = MOVES[i]!;
    return placeFor(season, m.action) === m.place ? m.action : null;
  };
  const busy = choices.filter((c) => c.busy).map((c) => moveOf(placeFor(season, c.action), c.action));
  const action = move === null ? null : orderOf(move);

  if (now.final && !changing && now.action) {
    const { own } = choices.find((c) => c.action === now.action)!;
    const buying = now.action === 'more';
    const price = buying ? own - now.margin : own + now.margin;
    const customer = view.pair[placeFor(season, now.action)];
    return (
      <div class="done-card redispatch">
        <Sign name="yes" />
        <h1>{B.placed}</h1>
        <p>{t.customer[customer.kind].name}: <strong>{t.mw(customer.mw)} {t.LESS[now.action]}</strong></p>
        <b class="num">{t.f.eur(Math.abs(price))}</b><span>{!buying ? B.ask : price < 0 ? B.get : B.pay}, {t.perMwh}</span>
        <p>{B.placedS}</p>
        <button type="button" class="btn quiet" onClick={() => change(true)}>{B.change}</button>
      </div>
    );
  }
  if (now.out && !back) {
    return <div class="done-card"><h1>{B.outDone}</h1><button type="button" class="btn quiet" onClick={() => setBack(true)}>{B.outBack}</button></div>;
  }
  const pick = (i: number) => {
    setMove(i);
    send({ t: 'answer', at: view.at, pick: i });
    const chosen = orderOf(i);
    // From this tap on the big screen counts the MW.
    if (chosen) draft({ t: 'bid', at: view.at, action: chosen, margin: now.margin, final: false });
  };
  const sayBusy = busy.length > 0 && (move === null || busy.includes(moveOf('kadijk', helps)));
  return (
    <>
      <Title>{t.phone.moves.order}</Title>
      <MoveGrid view={view} selected={move} busy={busy} onPick={pick} />
      {move !== null && !(advice && action === advice) && <Effect view={view} move={move} />}
      {advice && action === advice && <p class="effect good"><Sign name="yes" />{B.advice(MOVES[move!]!.place === 'kadijk' ? t.phone.moves.effect.solves : t.phone.moves.effect.balances)}</p>}
      {sayBusy && move === null && <p class="note">{B.busy}</p>}
      {action && (
        <>
          <PriceForm key={action} {...props} action={action} onDone={() => change(false)} />
          <p class="note">{yesterday ? B.yesterday[action](t.f.eur(yesterday[action])) : B.order[action]}</p>
        </>
      )}
      <StayOut {...props} label={B.outOrder} onOut={() => { setBack(false); change(false); }} />
    </>
  );
}
