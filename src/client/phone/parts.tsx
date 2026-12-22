import type { ComponentChildren } from 'preact';
import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import type { Customer } from '../../core/customers';
import type { Ticket } from '../../core/engine';
import type { ClientMsg } from '../../core/protocol';
import { helpingMove, MOVES, placeFor, type Action, type Place } from '../../core/scenario';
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

export function Points({ n, tried = false }: { n: number | null | undefined; tried?: boolean }) {
  const t = useT();
  return n ? <b class="points">{(tried ? t.phone.ask.tried : t.phone.judge.points)(n)}</b> : null;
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

export type CustomerState = keyof Texts['phone']['state'];

/** Can this customer still shift? Once a day is all it can do. */
export function stateOf(view: PlayerView, place: Place): CustomerState {
  if (!view.season) return 'free';
  const mine = view.tickets.filter((x) => placeFor(view.season!, x.action) === place);
  if (mine.some((x) => x.why !== 'redispatch')) return 'called';
  if (mine.length > 0) return mine[0]!.action === 'more' ? 'bought' : 'sold';
  if (place !== 'kadijk' || !view.contract?.chosen) return 'free';
  // Before the phones have rung nobody knows whether this contract is needed.
  return view.day && view.kind !== 'call' ? 'idle' : 'promised';
}

export function CustomerRow({ customer, place, state, children }: { customer: Customer; place: Place; state?: CustomerState; children?: ComponentChildren }) {
  const t = useT();
  return (
    <div class="customer-row">
      <CompanyTile kind={customer.kind} area={place} />
      <div class="customer-name">
        <b>{t.customer[customer.kind].name}</b>
        <span>{t.area[place]}, {t.mw(customer.mw)}</span>
        {state && state !== 'free' && <span class={`state ${state}`}>{t.phone.state[state]}</span>}
      </div>
      {children}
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
export function MoveGrid({ view, selected, busy = [], big = false, onPick }: {
  view: PlayerView;
  /** Index in MOVES. */
  selected: number | null;
  /** Moves that cannot be chosen today. */
  busy?: readonly number[];
  big?: boolean;
  onPick: (move: number) => void;
}) {
  const t = useT();
  return (
    <div class={`move-grid${big ? ' big' : ''}`}>
      {PLACES.map((place) => (
        <CustomerRow key={place} customer={view.pair[place]} place={place} state={stateOf(view, place)}>
          <div class="move-buttons" style={{ '--mark': LOOK[place].mark, '--on': LOOK[place].ink }}>
            {MOVES.map((m, i) => m.place === place && (
              <button key={i} type="button" aria-pressed={selected === i} disabled={busy.includes(i)} onClick={() => onPick(i)} aria-label={`${t.area[place]}: ${t.LESS[m.action]}`}>
                <Sign name={m.action === 'less' ? 'down' : 'up'} />{t.LESS[m.action]}
              </button>
            ))}
          </div>
        </CustomerRow>
      ))}
    </div>
  );
}

/** What this button would do, in one sentence, right after it was pressed. */
export function Effect({ view, move }: { view: PlayerView; move: number }) {
  const t = useT();
  const E = t.phone.moves.effect;
  const { place, action } = MOVES[move]!;
  const helps = MOVES[helpingMove(view.season!)]!.action;
  const order = view.kind === 'order';
  const facts = view.facts!;
  const from = facts.cable + (order ? facts.need : facts.call);
  const { mw } = view.pair.kadijk;
  let good = false;
  let text: string;
  if (place === 'kadijk') {
    good = action === helps;
    text = !good ? E.worse(from, from + mw) : order ? E.solves : E.better(from, from - mw);
  } else {
    good = order && action !== helps;
    text = !order ? E.nothing : good ? E.balances : E.wrongSide[helps];
  }
  return <p key={move} class={`effect ${good ? 'good' : 'bad'}`} role="status"><Sign name={good ? 'yes' : 'no'} />{text}{!good && <> {t.phone.moves.again}</>}</p>;
}

export const actionOf = (move: number): Action => MOVES[move]!.action;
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
