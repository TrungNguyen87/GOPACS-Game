import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { SNAPSHOT, type Reality } from '../../core/reality';
import type { Person } from '../../core/view';
import { ACTIONS, KADIJK, LOOK } from '../areas';
import { City, type CityState } from '../art/city';
import { CompanyTile, Sign } from '../art/icons';
import { warmupOf } from '../reads';
import { useT } from '../text/lang';
import { Qr } from '../ui/bits';
import { LoadChart } from '../ui/charts';
import { joinUrl, TypeToJoin } from './frame';
import { MarketHall } from './hall';
import { Head, type SceneProps } from './stage';

/** Scenes that play in the city. The sky is where the words go. */
export function Picture({ children, class: extra = '', ...city }: CityState & { children: ComponentChildren; class?: string }) {
  return (
    <section class={`picture ${city.scene} ${extra}`}>
      <City {...city} sky={460} />
      <div class="over-picture">{children}</div>
    </section>
  );
}

/** Names shrink when the room fills up, so that everybody stays on the screen. */
const crowd = (n: number): string => (n <= 8 ? 'few' : n <= 45 ? 'some' : 'many');

function Names({ people }: { people: readonly Person[] }) {
  const size = crowd(people.length);
  // A hundred names may not fit. Whoever holds the button is looking for their own name, so they come first.
  const shown = size === 'many' ? [...people].reverse().sort((a, b) => Number(b.lit) - Number(a.lit)) : people;
  return (
    <ul class={`names ${size}`}>
      {shown.map((p) => (
        <li key={p.id} class={`${p.lit ? 'lit' : ''}${p.online ? '' : ' off'}`}>
          {p.name}{p.ready && <Sign name="yes" />}
        </li>
      ))}
    </ul>
  );
}

// ---------------------------------------------------------------- before the first level

export function Lobby({ view, joinOrigin }: SceneProps & { joinOrigin: string }) {
  const t = useT();
  const L = t.wall.lobby;
  const n = view.people.length;
  const url = joinUrl(joinOrigin, view.code);
  return (
    <Picture scene="dusk" class="lobby">
      <div class="card join-card">
        <h2>{L.h}</h2>
        <Qr url={url} label={`QR: ${url}`} />
        <TypeToJoin joinOrigin={joinOrigin} code={view.code} />
      </div>
      <div class="lobby-side">
        <h1 class="title">{t.title}</h1>
        <p class="subtitle">{t.subtitle}</p>
        <p class="lobby-line">{n === 0 ? L.waiting : <><b class="num"><Sign name="people" /> {n}</b> {L.practise(view.parts.check)}</>}</p>
        <Names people={view.people} />
        {n < 10 && <p class="filler">{L.few}</p>}
      </div>
    </Picture>
  );
}

export function Warmup({ view }: SceneProps) {
  const t = useT();
  const { load, limit, peak } = warmupOf(view);
  const { stage } = view;
  const over = load > limit;
  const wide = peak * 1.08;
  const part = (mw: number) => `${(mw / wide) * 100}%`;
  return (
    <Picture scene={stage === 'dark' ? 'night' : 'dusk'} hot={over ? [KADIJK] : []} dark={stage === 'dark' ? [KADIJK] : []} class="warm-up">
      <Head view={view} />
      {stage !== 'dark' && (
        <div class={`gauge${over ? ' over' : ''}`}>
          <b class="num">{t.mw(load)}</b>
          <div class="gauge-bar">
            <i style={{ width: part(Math.min(load, limit)) }} />
            <em style={{ left: part(limit), width: part(Math.max(0, load - limit)) }} />
            <span style={{ left: part(limit) }}>{t.wall.warmup.limit(limit)}</span>
          </div>
        </div>
      )}
      {(stage === 'cook' || stage === 'letgo') && <Names people={view.people} />}
    </Picture>
  );
}

export function Meet({ view }: SceneProps) {
  const t = useT();
  const M = t.wall.meet;
  const example = (kind: 'icerink' | 'greenhouse', area: 'kadijk' | 'hemweg') => (
    <div class={`card sample ${area}`} style={{ '--mark': LOOK[area].mark }}>
      <header><CompanyTile kind={kind} area={area} /><div><span>{t.area[area]}</span><h2>{t.customer[kind].name}</h2></div></header>
      {ACTIONS.map((a) => <p key={a}><b>{t.LESS[a]}</b> {t.customer[kind][a]}</p>)}
    </div>
  );
  return (
    <Picture scene="dusk" class="meeting">
      <Head view={view}><p class="sub">{M.job}</p></Head>
      {example('greenhouse', 'hemweg')}
      {example('icerink', 'kadijk')}
      <p class="units">{M.units}</p>
    </Picture>
  );
}

// ---------------------------------------------------------------- the operator calls

export function Ringing({ view }: SceneProps) {
  const t = useT();
  const { accepted, companies } = view.call!;
  return (
    <Picture scene={view.stage === 'ring' && view.season === 'summer' ? 'dusk' : 'night'} class="calling">
      <Head view={view} />
      <div class={`ringing ${view.stage}`} aria-hidden="true"><i /><i /><i /><span><Sign name="phone" /></span></div>
      {companies > 0 && (
        <div class="card picked">
          <b>{t.wall.call.picked(accepted, companies)}</b>
          <ul>{Array.from({ length: Math.min(companies, 60) }, (_, i) => <li key={i} class={i < accepted ? 'yes' : ''}><Sign name={i < accepted ? 'yes' : 'phone'} /></li>)}</ul>
        </div>
      )}
    </Picture>
  );
}

// ---------------------------------------------------------------- the door closes, and something changes

export function Gate({ view }: SceneProps) {
  const G = useT().wall.gate;
  return (
    <section class="gate">
      <MarketHall state="closing" />
      <div>
        <b class="num noon">{G.time}</b>
        <Head view={view} />
        <p class="small">{G.called}</p>
      </div>
    </section>
  );
}

export function Surprise({ view }: SceneProps) {
  const t = useT();
  const day = view.day as 'eagles' | 'frost' | 'clouds';
  return (
    <Picture scene={({ eagles: 'storm', frost: 'night', clouds: 'sun' } as const)[day]} hot={[KADIJK]} surprise={day} class="surprise">
      <Head view={view}>{day === 'eagles' && <p class="late"><Sign name="no" /> {t.wall.surprise.late}</p>}</Head>
      <div class="card">
        <LoadChart chart={view.chart!} width={860} height={390} />
      </div>
    </Picture>
  );
}

export function Story({ view }: SceneProps) {
  return (
    <Picture scene="sun" hot={[KADIJK]} class="story">
      <Head view={view} />
      <p class="card">{useT().wall.story.again}</p>
    </Picture>
  );
}

// ---------------------------------------------------------------- outside the game

/** Live figures, or the dated copy that comes with the game. */
function useReality(live: boolean): Reality {
  const [data, setData] = useState<Reality>(SNAPSHOT);
  useEffect(() => {
    if (!live) return;
    const stop = new AbortController();
    fetch('/api/reality', { signal: stop.signal }).then((r) => (r.ok ? r.json() : null)).then((d) => d && setData(d as Reality), () => undefined);
    return () => stop.abort();
  }, [live]);
  return data;
}

export function RealWorld({ online }: { online: boolean }) {
  const t = useT();
  const R = t.wall.reality;
  const data = useReality(online);
  return (
    <Picture scene="sun" class="real">
      <header class="head"><h1>{R.h}</h1><p class="sub">{R.s(t.f.date(data.date))}</p></header>
      <div class="real-cards">
        <div class="card big-number"><b class="num">{data.requests}</b><span>{R.requests}</span></div>
        <div class="card big-number"><b class="num">{t.mw(Math.round(data.mw))}</b><span>{R.asked}</span><p>{R.direction(data.offtake, data.feedIn)}</p></div>
        <div class="card places">
          <h2>{R.where}</h2>
          <ul>{data.examples.map((e, i) => <li key={i}><b>{e.place.replaceAll("'", '’')}</b><span>{t.mw(Math.round(e.mw * 10) / 10)}</span><small>{e.operator}, {R.from(t.f.date(e.from))}</small></li>)}</ul>
        </div>
      </div>
      <p class="thanks">{R.thanks} <small>{R.more}</small></p>
    </Picture>
  );
}
