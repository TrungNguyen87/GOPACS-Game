import { useEffect, useState } from 'preact/hooks';
import { HOLD, HOUR_MS } from '../../core/engine';
import { DAYS, SEASONS } from '../../core/scenario';
import type { HoldHour, ScreenView } from '../../core/view';
import { KADIJK } from '../areas';
import { City } from '../art/city';
import { Sign } from '../art/icons';
import { levelOf } from '../reads';
import { useT } from '../text/lang';
import { Beam } from '../ui/charts';
import { otherAction, sceneOf, Work } from './boards';
import { Head, type SceneProps } from './stage';

// ---------------------------------------------------------------- who, and when?

export function Ready({ view }: SceneProps) {
  const H = useT().wall.hold;
  const { pairs, crew } = view;
  // It happens in a room that did not sign or order anything. Then this is what everybody has to know.
  if (pairs ? pairs.length === 0 : crew!.names.length + crew!.computers === 0) {
    return <Work class="hold-ready"><Head view={view} sub={false} /><p class="nobody-delivers">{H.nobody}</p><p class="others">{H.others}</p></Work>;
  }
  return pairs ? <Pairs view={view} /> : <Crew view={view} />;
}

/** Level 1: which hours, and who was called for them. In a quiet hour nobody has to hold. */
function Crew({ view }: { view: ScreenView }) {
  const H = useT().wall.hold;
  const { names, computers } = view.crew!;
  return (
    <Work class="hold-ready">
      <Head view={view} />
      <div class="crew">
        <Hours view={view} />
        <div>
          <ul class={names.length > 40 ? 'many' : names.length > 14 ? 'some' : ''}>{names.map((name, i) => <li key={i}><Sign name="phone" />{name}</li>)}</ul>
          {computers > 0 && <p>{H.crew(computers, names.length > 0)}</p>}
        </div>
      </div>
      <p class="others">{H.others}</p>
    </Work>
  );
}

function Hours({ view }: { view: ScreenView }) {
  const t = useT();
  return (
    <ol class="hours-ahead">
      {DAYS[view.day!].hours.map(({ hour, why }) => (
        <li key={hour} class={why}><b class="num">{t.span(hour)}</b>{why === 'quiet' ? <span>{t.wall.hold.quiet}</span> : <Sign name="hold" />}</li>
      ))}
    </ol>
  );
}

/** More names than this do not fit on the board. */
const MAX_PAIRS = 14;
/** Longer names than this get smaller letters. */
const LONG = 12;

/** Level 2: everybody can find the partner to deliver with. */
function Pairs({ view }: { view: ScreenView }) {
  const t = useT();
  const H = t.wall.hold;
  // Computers find each other without a board, unless there is nobody else to show.
  const people = view.pairs!.filter((p) => p.less !== null || p.more !== null);
  const pairs = people.length > 0 ? people : view.pairs!;
  const shown = pairs.slice(0, pairs.length > MAX_PAIRS ? MAX_PAIRS - 1 : MAX_PAIRS);
  const left = pairs.length - shown.length;
  const rows = Math.ceil((shown.length + Math.sign(left)) / 2);
  const who = (name: string | null) => <span class={name === null ? 'nobody' : name.length > LONG ? 'long' : ''}>{name ?? H.computer}</span>;
  return (
    <Work class="hold-ready">
      <Head view={view} />
      <div class={`pairs${rows > 5 ? ' many' : rows > 3 ? ' some' : ''}`}>
        {[shown.slice(0, rows), shown.slice(rows)].map((column, c) => column.length > 0 && (
          <ul key={c}>
            <li class="pairs-head"><span>{t.LESS.less}</span><span>{t.LESS.more}</span></li>
            {column.map((p, i) => <li key={i}>{who(p.less)}<b class="num">{t.mw(p.mw)}</b>{who(p.more)}</li>)}
            {c === 1 && left > 0 && <li class="pairs-more">{H.more(left)}</li>}
          </ul>
        ))}
      </div>
      <div class="ready-foot"><Hours view={view} /><p class="others">{H.others}</p></div>
    </Work>
  );
}

// ---------------------------------------------------------------- hold the line

/** Both sides of the scales of the country, from what happens in Kadijk and elsewhere. */
const countryOf = (view: ScreenView, relief: number, counter: number) => (SEASONS[view.season!].action === 'less' ? { less: relief, more: counter } : { less: counter, more: relief });

/** Re-renders often enough for a clock that runs a quarter-hour per second. */
function useNow(serverNow: () => number): number {
  const [now, setNow] = useState(serverNow);
  useEffect(() => {
    const id = setInterval(() => setNow(serverNow()), 100);
    return () => clearInterval(id);
  }, []);
  return now;
}

/** An hour is fine when at least nine tenths is delivered. */
const NEARLY = 0.1;

export function HoldBoard({ view, serverNow }: SceneProps) {
  const t = useT();
  const H = t.wall.hold;
  const now = useNow(serverNow);
  const hours = view.hold!;
  const first = hours[0]!.startsAt;
  const last = hours.at(-1)!.startsAt + HOUR_MS;
  const before = now < first;
  const runs = (h: HoldHour) => now >= h.startsAt && now < h.startsAt + HOUR_MS;
  // In a quiet hour nobody has to hold, so then the headline does not ask for it.
  const wanted = hours.some((h) => runs(h) && h.why !== 'quiet');
  // One button serves all hours of a player, so an hour stays still until the one before it is over.
  // When its own time is over people let go, but what the meter saw stays.
  const live = (h: HoldHour) => (now < h.startsAt - HOLD.gap ? { relief: 0, counter: 0 } : now < h.startsAt + HOUR_MS ? h : h.read);
  const tooMuch = (h: HoldHour) => h.why !== 'tennet' && h.need - live(h).relief > h.need * NEARLY;

  const panel = (h: HoldHour) => {
    const { relief } = live(h);
    const left = Math.max(0, h.need - relief);
    const quarter = Math.min(HOLD.quarters, Math.max(0, Math.floor((now - h.startsAt) / HOLD.quarter)));
    const state = runs(h) ? 'now' : now < h.startsAt ? 'later' : 'past';
    const ok = left <= h.need * NEARLY;
    const tennet = h.why === 'tennet';
    return (
      <div key={h.hour} class={`hour ${state} ${ok ? 'ok' : 'over'} ${h.why}`}>
        <header><b class="num">{t.span(h.hour)}</b><span>{tennet ? t.phone.call.tennet : h.why === 'quiet' ? '' : h.why === 'redispatch' ? t.area.kadijk : t.phone.call.operator}</span></header>
        <div class="column">
          <i class="excess" style={{ height: `${ok ? 0 : (left / (h.need * 1.15)) * 62}%` }} />
          <span class="column-text">{h.why === 'quiet' ? <small>{H.quiet}</small> : ok ? <><Sign name="yes" /> {H.ok}</> : tennet ? H.toGo(t.mw(left)) : `+${t.mw(left)}`}</span>
          <i class="cable" />
          <em>{tennet ? H.tennet : t.wall.warmup.limit(h.limit)}</em>
        </div>
        <ol class="quarters">{Array.from({ length: HOLD.quarters }, (_, q) => <li key={q} class={state === 'past' || quarter > q ? 'done' : runs(h) && quarter === q ? 'now' : ''} />)}</ol>
      </div>
    );
  };

  return (
    <section class="hold-stage">
      <City scene={sceneOf(view)} sky={460} hot={hours.some((h) => runs(h) && tooMuch(h)) ? [KADIJK] : []} />
      <div class="hold-head">
        {now < last && <h1>{wanted ? H.run : H.soon}</h1>}
        {before && <b class="num countdown">{Math.max(1, Math.ceil((first - now) / 1000))}</b>}
      </div>
      <div class="hours">
        {hours.map(panel)}
        {/* In level 2 there are two things to keep in order at the same moment. */}
        {hours.map((h) => h.why === 'redispatch' && (
          <div key="country" class="hour country">
            <Beam {...countryOf(view, live(h).relief, live(h).counter)} width={620} />
          </div>
        ))}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- the meter

/** MW in one hour, in one place. */
interface Meter { hour: number; name: string; need: number; promised: number; metered: number }

/** What happened to the cable and to the country, what the meter saw, and what it cost. */
export function Result({ view }: SceneProps) {
  const t = useT();
  const R = t.wall.result;
  const { ok, hours, unsolved, bill, agreed } = view.outcome!;
  const { action } = SEASONS[view.season!];
  const level = levelOf(view)!;
  const fine = hours.every((h) => h.why === 'tennet' || h.relief >= h.need * (1 - NEARLY));
  // Every MWh that was promised is in one of these, also the other half of redispatch.
  const meters: Meter[] = hours.flatMap(({ hour, why, need, relief, counter }) => {
    const here = { hour, need, promised: need - unsolved, metered: relief };
    if (!counter) return [{ ...here, name: why === 'tennet' ? t.phone.call.tennet : t.phone.call.operator }];
    return [
      { ...here, name: `${t.area.kadijk}: ${t.LESS[action]}` },
      { hour, need: counter.need, promised: counter.need, metered: counter.done, name: `${t.wall.match.elsewhere}: ${t.LESS[otherAction(action)]}` },
    ];
  }).filter((m) => m.need > 0);
  const widest = Math.max(1, ...meters.map((m) => m.need));
  const short = (m: Meter) => m.promised < m.need;
  const bar = (m: Meter, kind: 'promised' | 'metered') => (
    <>
      <span>{R[kind]}</span>
      <i class={`bar-${kind}${short(m) ? ' short' : ''}`} style={{ width: `${(m.need / widest) * 100}%` }}><em style={{ width: `${(m[kind] / m.need) * 100}%` }} /></i>
      <b class="num">{t.mw(m[kind])}</b>
    </>
  );
  return (
    <Work class={`result ${ok ? 'held' : 'lost'}`}>
      <Head view={view} sign={ok ? 'yes' : 'no'} />
      <div class="result-picture">
        {/* In level 1 it is about one cable. In level 2 the rest of the country takes part. */}
        <City scene={sceneOf(view)} only={level === 'ahead' ? KADIJK : undefined} hot={fine ? [] : [KADIJK]} />
        {hours.map(({ hour, relief, counter }) => counter && <Beam key={hour} {...countryOf(view, relief, counter.done)} width={760} />)}
      </div>
      <div class="meters">
        {meters.map((m) => (
          <div key={m.name}>
            <h2><b class="num">{t.span(m.hour)}</b> {m.name}{short(m) && <small>{t.wall.board.needed(m.need)}</small>}</h2>
            {bar(m, 'promised')}
            {bar(m, 'metered')}
          </div>
        ))}
      </div>
      <p class="result-bill">{R.bill[level]} <b class="num">{t.f.eur(bill)}</b>{agreed.mwh > 0 && <span>{R.perMwh(agreed.bill / agreed.mwh)}</span>}</p>
    </Work>
  );
}
