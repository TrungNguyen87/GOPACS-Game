import type { ComponentChildren } from 'preact';
import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import type { Ticket } from '../../core/engine';
import type { ClientMsg } from '../../core/protocol';
import { helpingMove, MOVES, placeFor, type Action, type Place, type Season } from '../../core/scenario';
import type { PlayerView } from '../../core/view';
import { LOOK, PLACES } from '../areas';
import { CompanyTile, Sign } from '../art/icons';
import { recall, remember } from '../storage';
import { useT, type Texts } from '../text/lang';
import { Hold } from '../ui/controls';

export type Send = (msg: ClientMsg) => void;
export interface PanelProps {
  view: PlayerView;
  send: Send;
  serverNow: () => number;
  /** The season that began since the costs of the customers were shown last: they are different now. */
  turned: Season | null;
  /** Opens the explanation of the whole game. */
  onHelp: () => void;
}

// ---------------------------------------------------------------- small pieces

export function Title({ children, sub }: { children: ComponentChildren; sub?: ComponentChildren }) {
  return <div class="ph-title"><h1>{children}</h1>{sub && <p>{sub}</p>}</div>;
}

/** For moments when everything happens on the big screen. */
export function LookUp({ children }: { children?: ComponentChildren }) {
  const t = useT();
  return (
    <div class="look-up">
      <svg viewBox="0 0 120 90" aria-hidden="true">
        <rect x="8" y="6" width="104" height="62" rx="7" fill="#15181d" /><rect x="14" y="12" width="92" height="50" rx="3" fill="#8fb4e6" />
        <path d="M14 62V44h14V30h14v20h12V24h16v26h10V38h12v24z" fill="#145ec1" /><path d="M60 68v14M40 84h40" stroke="#15181d" stroke-width="6" stroke-linecap="round" />
      </svg>
      <h1>{t.phone.look}</h1>
      {children}
    </div>
  );
}

/** What this moment brought. Nothing is worth a line too: otherwise the score drops and nobody knows why. */
export function Points({ n, why = 'plain', by }: { n: number | null; why?: keyof Texts['phone']['points']; by?: Pick<PlayerView, 'helped' | 'late'> }) {
  const P = useT().phone;
  if (by?.helped) return <p class="note">{P.helped}</p>;
  if (by?.late) return <p class="note">{P.before}</p>;
  return n === null ? <p class="note">{P.uncounted}</p> : <b class={`points${n === 0 ? ' none' : ''}`}>{P.points[n === 0 ? 'plain' : why](n)}</b>;
}

export function TicketCard({ ticket }: { ticket: Ticket }) {
  const t = useT();
  const W = t.phone.ticket;
  const { why, action, mw, price, hour } = ticket;
  const contract = why !== 'redispatch';
  const pays = !contract && action === 'more' && price >= 0;
  return (
    <div class={`ticket ${contract ? 'contract' : 'redispatch'}`}>
      <span>{contract ? W.contract : W.redispatch}</span>
      <b class="num">{t.span(hour)}</b>
      <p><strong>{t.mw(mw)} {t.LESS[action]}</strong> {pays ? W.pay(t.f.eur(price)) : W.get(t.f.eur(Math.abs(price)))}</p>
    </div>
  );
}

// ---------------------------------------------------------------- the two customers

type CustomerState = keyof Texts['phone']['state'];

/** What has been agreed for this customer. A contract from the first level keeps nobody from taking part in the second. */
function stateOf(view: PlayerView, place: Place): CustomerState {
  if (!view.season) return 'free';
  const mine = view.tickets.filter((x) => placeFor(view.season!, x.action) === place);
  const intra = view.section === 'intra';
  // Nobody knows yet whether it is taken.
  if (view.waiting && placeFor(view.season, view.waiting) === place) return intra ? 'order' : 'bid';
  if (intra) return mine.length === 0 ? 'free' : mine[0]!.action === 'more' ? 'bought' : 'sold';
  if (mine.length > 0) return 'called';
  if (place !== 'kadijk' || !view.contract?.chosen) return 'free';
  // Before the phones have rung nobody knows whether this contract is needed.
  return view.day && view.kind !== 'call' ? 'idle' : 'promised';
}

interface CustomerProps {
  view: PlayerView;
  place: Place;
  /** What this customer is going to do, when that has been chosen. */
  action?: Action;
  /** Also say what it costs to shift. */
  costs?: boolean;
  /** The season has turned: these costs are new. */
  fresh?: boolean;
  children?: ComponentChildren;
}

export function CustomerRow({ view, place, action, costs = false, fresh = false, children }: CustomerProps) {
  const t = useT();
  const { kind, mw, cost } = view.pair[place];
  const state = stateOf(view, place);
  // With the season the two costs of a pair change places.
  const before = view.pair[place === 'kadijk' ? 'hemweg' : 'kadijk'].cost;
  return (
    <div class="customer-row">
      <CompanyTile kind={kind} area={place} />
      <div class="customer-name">
        <b>{t.customer[kind].name}</b>
        <span>{action ? <strong>{t.mw(mw)} {t.LESS[action]}</strong> : `${t.area[place]}, ${t.mw(mw)}`}</span>
        {costs && <span class={fresh ? 'fresh' : ''}>{t.phone.bid.costs} {fresh && <s>{t.f.eur(before)}</s>} <strong>{t.f.eur(cost)}</strong></span>}
        {!costs && state !== 'free' && <span class={`state ${state}`}>{t.phone.state[state]}</span>}
      </div>
      {children}
    </div>
  );
}

/** What it costs now to shift the power use of each customer. */
export function Costs({ view, turned }: Pick<PanelProps, 'view' | 'turned'>) {
  const t = useT();
  return (
    <div class="costs">
      {turned && <p>{t.phone.meet.season[turned]}</p>}
      {PLACES.map((place) => <CustomerRow key={place} view={view} place={place} costs fresh={turned !== null} />)}
    </div>
  );
}

/** Both customers with their state, at the bottom of the screen. */
export function Customers({ view }: { view: PlayerView }) {
  const t = useT();
  return (
    <footer class="ph-foot">
      {PLACES.map((place) => {
        const state = stateOf(view, place);
        const { kind } = view.pair[place];
        return (
          <div key={place}>
            <CompanyTile kind={kind} area={place} />
            <p><b>{t.customer[kind].name}</b><span class={`state ${state}`}>{t.phone.state[state]}</span></p>
          </div>
        );
      })}
    </footer>
  );
}

/** Four buttons: two customers, less or more. The same everywhere in the game. */
export function MoveGrid({ view, selected, off = false, big = false, costs = false, turned = null, onPick }: {
  view: PlayerView;
  /** Index in MOVES. */
  selected: number | null;
  /** Nothing can be chosen any more; only what was chosen still stands out. */
  off?: boolean;
  big?: boolean;
  costs?: boolean;
  turned?: Season | null;
  onPick: (move: number) => void;
}) {
  const t = useT();
  return (
    <div class={`move-grid${big ? ' big' : ''}`}>
      {PLACES.map((place) => (
        <CustomerRow key={place} view={view} place={place} costs={costs} fresh={turned !== null}>
          <div class="move-buttons" style={{ '--mark': LOOK[place].mark, '--on': LOOK[place].ink }}>
            {MOVES.map((m, i) => m.place === place && (
              <button key={i} type="button" aria-pressed={selected === i} disabled={off && selected !== i} onClick={() => off || onPick(i)} aria-label={`${t.area[place]}: ${t.LESS[m.action]}`}>
                <Sign name={m.action === 'less' ? 'down' : 'up'} />{t.LESS[m.action]}
              </button>
            ))}
          </div>
        </CustomerRow>
      ))}
    </div>
  );
}

/** Would this button help now, and why? In the first level only the full cable counts; in the second also the other side. */
export function effectOf(view: PlayerView, move: number, t: Texts): { good: boolean; text: string } {
  const E = t.phone.moves.effect;
  const { place, action } = MOVES[move]!;
  const helps = MOVES[helpingMove(view.season!)]!.action;
  const order = view.kind === 'order';
  const { cable, need, call } = view.facts!;
  const from = cable + (order ? need : call);
  const { mw } = view.pair.kadijk;
  if (place === 'kadijk') {
    const good = action === helps;
    return { good, text: !good ? E.worse[view.season!](from, from + mw) : order ? E.solves : E.better(from, from - mw) };
  }
  const good = order && action !== helps;
  return { good, text: !order ? E.nothing : good ? E.balances : E.wrongSide[helps] };
}

/** What this button would do, in one sentence, right after it was pressed. */
export function Effect({ view, move }: { view: PlayerView; move: number }) {
  const t = useT();
  const { good, text } = effectOf(view, move, t);
  return <p key={move} class={`effect ${good ? 'good' : 'bad'}`}><Sign name={good ? 'yes' : 'no'} /><span>{text}{!good && ` ${t.phone.moves.again}`}</span></p>;
}

export const moveOf = (place: Place, action: Action): number => MOVES.findIndex((m) => m.place === place && m.action === action);

// ---------------------------------------------------------------- talking to the server

const DRAFT_MS = 250;
/** The server forgets a finger when it restarts, so a phone keeps telling it. */
const REPEAT_MS = 700;

/** Sends the last value after a short pause, so that a moving slider does not flood the room. */
export function useDraft(send: Send): { draft: (msg: ClientMsg) => void; now: (msg: ClientMsg) => void } {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const waiting = useRef<ClientMsg | null>(null);
  const flush = () => {
    clearTimeout(timer.current);
    timer.current = undefined;
    if (waiting.current) send(waiting.current);
    waiting.current = null;
  };
  useEffect(() => flush, []);
  return {
    draft(msg) {
      waiting.current = msg;
      timer.current ??= setTimeout(flush, DRAFT_MS);
    },
    now(msg) {
      clearTimeout(timer.current);
      timer.current = undefined;
      waiting.current = null;
      send(msg);
    },
  };
}

/** The button that delivers, and the way out for whoever cannot keep a finger on it. Chosen once, it lasts. */
export function HoldButton(props: Omit<Parameters<typeof Hold>[0], 'lock'>) {
  const { tap, tapOn } = useT().phone.hold;
  const [tapping, setTapping] = useState(() => recall('tap') === '1');
  const swap = () => {
    remember('tap', tapping ? '0' : '1');
    setTapping(!tapping);
  };
  return <><Hold {...props} lock={tapping} /><button type="button" class="link" onClick={swap}>{tapping ? tapOn : tap}</button></>;
}

export function useHolding(send: Send): (down: boolean) => void {
  const repeat = useRef<ReturnType<typeof setInterval>>(undefined);
  useEffect(() => () => clearInterval(repeat.current), []);
  return useCallback((down: boolean) => {
    clearInterval(repeat.current);
    send({ t: 'hold', down });
    if (down) repeat.current = setInterval(() => send({ t: 'hold', down: true }), REPEAT_MS);
  }, []);
}
