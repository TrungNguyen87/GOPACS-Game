import { useEffect, useRef, useState } from 'preact/hooks';
import { HOLD, HOUR_MS } from '../../core/engine';
import { POINTS } from '../../core/score';
import type { PlayerView } from '../../core/view';
import { Sign } from '../art/icons';
import { levelOf } from '../reads';
import { recall, remember } from '../storage';
import { useT } from '../text/lang';
import { Choice } from '../ui/controls';
import { HoldButton, LookUp, TicketCard, Title, useHolding, type PanelProps } from './parts';

// ---------------------------------------------------------------- before: for whom is this hour?

/** About how wide a letter is in the display font, for letters of size 1. */
const widthOf = (c: string): number =>
  /[mw]/i.test(c) ? 0.8 : /[ijlI'’]/.test(c) ? 0.28 : /[frt-]/.test(c) ? 0.38 : c > '\u024f' ? 1 : c === c.toLowerCase() ? 0.53 : 0.62;
/** The widest part of a name that has to stay on one line decides how large the name can be. */
const widest = (name: string): number =>
  Math.max(...(name.match(/[^\s-]+-?/g) ?? [name]).map((part) => [...part].reduce((sum, c) => sum + widthOf(c), 0)));

/** A board to hold up, as at an airport: whoever reads their own name comes over. */
function Board({ look, me }: { look: string; me: string }) {
  const H = useT().phone.hold;
  return (
    <div class="board">
      <p>{H.look}</p>
      <h1 style={{ '--wide': widest(look) }}>{look}</h1>
      <p>{H.me} <b>{me}</b></p>
    </div>
  );
}

function Partner({ view }: { view: PlayerView }) {
  const t = useT();
  const H = t.phone.hold;
  const { tickets, partner } = view;
  const { name, action, mw, also } = partner!;
  // The biggest partner can be the computer. Then there may still be a person to look for.
  const look = name ?? also[0];
  const others = name === null ? also.slice(1) : also;
  const own = tickets.find((x) => x.why === 'redispatch')!;
  const hour = t.f.clock(own.hour);
  return (
    <>
      {look ? <Board look={look} me={view.name} /> : <Title sub={H.does(mw, action)}>{H.partner}: {H.computer}</Title>}
      {name && <p class="partner-does">{name} {H.does(mw, action)}.</p>}
      {others.length > 0 ? <p class="partner-does">{H.also(others)}</p> : own.mw > mw && <p class="partner-does">{H.rest}</p>}
      <TicketCard ticket={own} />
      {look && <p class="note">{H.notFound(hour)}</p>}
    </>
  );
}

/** Who has nothing to deliver watches the others with an interest of their own. */
function Guess({ view, send }: PanelProps) {
  const t = useT();
  const G = t.phone.guess;
  const [mine, setMine] = useState<boolean | null>(null);
  const holds = mine ?? view.guess!.holds;
  const ask = G.ask[view.day === 'tennet' ? 'tennet' : levelOf(view)!];
  const pick = (next: boolean) => {
    setMine(next);
    remember(guessKey(view), next ? '1' : '0');
    send({ t: 'guess', at: view.at, holds: next });
  };
  return (
    <>
      <Title>{G.h}</Title>
      <p class="question-text">{ask}</p>
      <Choice
        name="guess" legend={ask} list value={holds === null ? null : Number(holds)} onPick={(n) => pick(n === 1)}
        options={[{ value: 1, label: <><b><Sign name="yes" /></b>{G.yes}</> }, { value: 0, label: <><b><Sign name="no" /></b>{G.no}</> }]}
      />
      <p class="note">{holds === null ? G.points(POINTS.guess) : t.phone.ask.saved}</p>
    </>
  );
}

/** The server keeps the guess to itself until the meter has been read. */
const guessKey = (view: PlayerView): string => `guess:${view.code}:${view.day}`;

export function ReadyPanel(props: PanelProps) {
  const t = useT();
  const H = t.phone.hold;
  const { view } = props;
  if (view.guess) return <Guess {...props} />;
  if (view.partner) return <Partner view={view} />;
  const hours = view.tickets.map((x) => t.f.clock(x.hour));
  return (
    <div class="ready">
      <h1>{H.hours(hours)}</h1>
      <i><Sign name="hold" /></i>
      <p>{H.awake}</p>
      {view.tickets.map((x) => <TicketCard key={x.i} ticket={x} />)}
    </div>
  );
}

// ---------------------------------------------------------------- hold the line

export function HoldPanel(props: PanelProps) {
  return props.view.hold!.hours.some((h) => h.mine) ? <Deliver {...props} /> : <Cheer view={props.view} />;
}

function Cheer({ view }: { view: PlayerView }) {
  const t = useT();
  const guess = recall(guessKey(view));
  const yes = guess === '1';
  return (
    <LookUp>
      <p>{t.phone.hold.cheer}</p>
      {guess !== null && <p class="said">{t.phone.ask.yours}: <b><Sign name={yes ? 'yes' : 'no'} /> {yes ? t.phone.guess.yes : t.phone.guess.no}</b></p>}
    </LookUp>
  );
}

function Deliver({ view, send, serverNow }: PanelProps) {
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

  const shown = hour ?? mine.at(-1)!;
  const done = Array.from({ length: HOLD.quarters }, (_, q) => Math.min(1, (held.current[`${shown.hour}:${q}`] ?? 0) / HOLD.enough));
  const tooEarly = hour !== null && early(hour);
  const ready = hour !== null && now >= hour.startsAt - HOLD.gap;
  const tone = levelOf(view) === 'intra' ? 'redispatch' : 'contract';
  const text = (down: boolean) => {
    if (!hour) return H.over;
    if (down && tooEarly) return H.early;
    if (running) return down ? H.down : H.now;
    return ready || down ? <>{t.span(hour.hour)}<small>{Math.max(1, Math.ceil((hour.startsAt - now) / 1000))}</small></> : H.wait(t.f.clock(hour.hour));
  };
  return (
    <div class={`hold-panel${running && since === null ? ' go' : ''}${tooEarly && since !== null ? ' early' : ''}`}>
      <ol class="hour-line">
        {hours.map((h) => (
          <li key={h.hour} class={`${h.mine ? 'mine' : ''}${now >= h.startsAt && now < h.startsAt + HOUR_MS ? ' now' : ''}`}>{h.mine && <Sign name="hold" />}{t.f.clock(h.hour)}</li>
        ))}
      </ol>
      <HoldButton tone={tone} done={done} onHold={(down) => { setSince(down ? serverNow() : null); holding(down); }}>{text}</HoldButton>
    </div>
  );
}
