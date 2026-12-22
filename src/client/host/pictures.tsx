import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { SNAPSHOT, type Reality } from '../../core/reality';
import type { ClientMsg } from '../../core/protocol';
import { CABLE_MW, scaleFor } from '../../core/scenario';
import type { Parts } from '../../core/script';
import type { Person } from '../../core/view';
import { ACTIONS, KADIJK, LOOK } from '../areas';
import { City, type CityState } from '../art/city';
import { CompanyTile, Sign } from '../art/icons';
import { useT } from '../text/lang';
import { LangSwitch, Qr } from '../ui/bits';
import { LoadChart } from '../ui/charts';
import { Head, type SceneProps } from './stage';

/** Scenes that play in the city. The sky is where the words go. */
function Picture({ children, ...city }: CityState & { children: ComponentChildren }) {
  return (
    <section class={`picture ${city.scene}`}>
      <City {...city} sky={460} />
      <div class="over-picture">{children}</div>
    </section>
  );
}

/** Names shrink when the room fills up, so that everybody stays on the screen. */
const crowd = (n: number): string => (n <= 16 ? 'few' : n <= 45 ? 'some' : 'many');

function Names({ people, only }: { people: readonly Person[]; only?: 'lit' }) {
  const size = crowd(people.length);
  // A hundred names do not fit. Whoever holds the button is looking for their own name, so they come first.
  const all = size === 'many' ? [...people].reverse().sort((a, b) => Number(b.lit) - Number(a.lit)) : people;
  const shown = only ? all.filter((p) => p.lit) : all;
  return (
    <ul class={`names ${size}`}>
      {shown.map((p) => (
        <li key={p.id} class={`${p.lit ? 'lit' : ''}${p.online ? '' : ' off'}`}>
          {p.name}{p.ready && !only && <Sign name="yes" />}
        </li>
      ))}
    </ul>
  );
}

// ---------------------------------------------------------------- lobby

export function Lobby({ view, send, joinAt, joinUrl }: SceneProps & { send: (msg: ClientMsg) => void; joinAt: string; joinUrl: string }) {
  const t = useT();
  const L = t.host.lobby;
  const part = (key: keyof Parts, name: string, hint: string) => (
    <label class="switch">
      <input type="checkbox" role="switch" checked={view.parts[key]} onChange={(e) => send({ t: 'setup', parts: { [key]: e.currentTarget.checked } })} />
      <i aria-hidden="true" />
      <span><b>{name}</b> <em>{hint}</em></span>
    </label>
  );
  const size = crowd(view.people.length);
  const compact = size !== 'few';
  return (
    <Picture scene="dusk">
      <div class="lobby">
        <div class="card join-card">
          <h2>{L.h}</h2>
          <Qr url={joinUrl} label={`QR: ${joinUrl}`} />
          <p>{L.or} <b>{joinAt}</b><br />{L.code} <strong class="code">{view.code}</strong></p>
        </div>
        <div class={`lobby-side${compact ? ' compact' : ''}`}>
          <h1 class="title">{t.title}</h1>
          {!compact && <p class="subtitle">{t.subtitle}</p>}
          {view.people.length === 0 ? <p class="waiting">{L.waiting}</p> : <p class="hint">{L.practise}</p>}
          <Names people={view.people} />
        </div>
        <div class={`card settings${compact ? ' small' : ''}`}>
          <header><h2>{L.settings}</h2><span>{L.minutes(view.minutes)}</span></header>
          {part('winter2', L.winter2, L.winter2Hint)}
          {part('summer', L.summer, L.summerHint)}
          {part('check', L.check, L.checkHint)}
          <footer>
            <LangSwitch lang={view.lang} onPick={(lang) => send({ t: 'setup', lang })} />
            {view.people.length + view.computers < 10 && <span>{L.few}</span>}
          </footer>
        </div>
      </div>
    </Picture>
  );
}

// ---------------------------------------------------------------- warm-up

/** For ten companies. The room together can take a third off the peak; six in ten people are enough. */
const PEAK_MW = 50;
const TOGETHER_MW = 16.7;
const SCALE_MW = 54;

export const warmupLoad = (people: readonly Person[]): number =>
  PEAK_MW - TOGETHER_MW * (people.filter((p) => p.lit).length / Math.max(1, people.filter((p) => p.online).length));

export function Warmup({ view, serverNow }: SceneProps) {
  const t = useT();
  const W = t.host.warmup;
  const stage = view.stage as 'story' | 'cook' | 'letgo' | 'dark';
  const load = stage === 'story' ? 38 : stage === 'dark' ? 0 : warmupLoad(view.people);
  const over = Math.round(load) > CABLE_MW;
  // The same cable as in the rest of the game: it grows with the group.
  const scale = scaleFor(view.people.length + view.computers);
  const says = stage === 'story' ? W.story.s(CABLE_MW * scale, PEAK_MW * scale) : stage === 'cook' && !over ? W.cook.ok : W[stage].s;
  return (
    <Picture scene={stage === 'dark' ? 'night' : 'dusk'} hot={over ? [KADIJK] : []} dark={stage === 'dark' ? [KADIJK] : []}>
      <Head h={W[stage].h} s={says} view={view} serverNow={serverNow} />
      {stage !== 'dark' && (
        <div class={`gauge${over ? ' over' : ''}`}>
          <b class="num">{t.mw(Math.round(load * scale))}</b>
          <div class="gauge-bar">
            <i style={{ width: `${(Math.min(load, CABLE_MW) / SCALE_MW) * 100}%` }} />
            <em style={{ left: `${(CABLE_MW / SCALE_MW) * 100}%`, width: `${(Math.max(0, load - CABLE_MW) / SCALE_MW) * 100}%` }} />
            <span style={{ left: `${(CABLE_MW / SCALE_MW) * 100}%` }}>{W.limit(CABLE_MW * scale)}</span>
          </div>
        </div>
      )}
      {(stage === 'cook' || stage === 'letgo') && <Names people={view.people} only="lit" />}
    </Picture>
  );
}

// ---------------------------------------------------------------- meet your customers

export function Meet({ view, serverNow }: SceneProps) {
  const t = useT();
  const M = t.host.meet;
  const example = (kind: 'icerink' | 'greenhouse', area: 'kadijk' | 'hemweg') => (
    <div class={`card sample ${area}`} style={{ '--mark': LOOK[area].mark }}>
      <header><CompanyTile kind={kind} area={area} /><div><span>{t.area[area]}</span><h2>{t.customer[kind].name}</h2></div></header>
      {ACTIONS.map((a) => <p key={a}><b>{t.LESS[a]}</b> {t.customer[kind][a]}</p>)}
    </div>
  );
  return (
    <Picture scene="dusk">
      <Head h={M.h} s={M.s} view={view} serverNow={serverNow}><p class="sub">{M.job}</p></Head>
      {example('greenhouse', 'hemweg')}
      {example('icerink', 'kadijk')}
    </Picture>
  );
}

// ---------------------------------------------------------------- the operator calls

function RingingPhone() {
  return (
    <div class="ringing" aria-hidden="true">
      <i /><i /><i />
      <span><Sign name="phone" /></span>
    </div>
  );
}

export function Ring({ view, serverNow }: SceneProps) {
  const t = useT();
  const text = view.stage === 'tennet' ? t.host.call.tennet : view.day === 'winter2' ? t.host.call.again : t.host.call.ring;
  const { accepted, companies } = view.call!;
  return (
    <Picture scene={view.stage === 'tennet' ? 'night' : view.season === 'summer' ? 'dusk' : 'night'}>
      <Head h={text.h} s={text.s} view={view} serverNow={serverNow} />
      <RingingPhone />
      <div class="card picked">
        <b>{t.host.call.picked(accepted, companies)}</b>
        <ul>{Array.from({ length: Math.min(companies, 60) }, (_, i) => <li key={i} class={i < accepted ? 'yes' : ''}><Sign name={i < accepted ? 'yes' : 'phone'} /></li>)}</ul>
      </div>
    </Picture>
  );
}

// ---------------------------------------------------------------- the door closes, and something changes

/** The hall of the day-ahead market. At twelve the doors slide shut. */
function Doors({ sign, closed }: { sign: string; closed: string }) {
  return (
    <svg class="doors" viewBox="0 0 1100 620" aria-hidden="true">
      <path d="M40 620V170L550 24L1060 170V620z" fill="#a4533c" />
      <path d="M550 24L1060 170V206L550 60L40 206V170z" fill="#f0e7da" />
      <path d="M40 620V206L90 192V620zM1010 620V192L1060 206V620z" fill="#8a4330" />
      <rect x="150" y="196" width="800" height="86" rx="10" fill="#15181d" />
      <text x="550" y="256" text-anchor="middle" class="door-sign">{sign}</text>
      <rect x="220" y="312" width="660" height="308" fill="#3a2a1c" />
      <g class="hall">
        <rect x="220" y="312" width="660" height="308" fill="#ffd98a" />
        <path d="M290 620V440h110v180zM430 620V400h110v220zM570 620V452h110v168zM710 620V418h110v202z" fill="#e2a24a" />
        <path d="M282 440h126l-14 -34H296zM422 400h126l-14 -34H436zM562 452h126l-14 -34H576zM702 418h126l-14 -34H716z" fill="#c43c0a" />
        <path d="M330 620v-70a18 18 0 0 1 36 0v70zM470 620v-82a18 18 0 0 1 36 0v82zM612 620v-66a18 18 0 0 1 36 0v66zM750 620v-78a18 18 0 0 1 36 0v78z" fill="#5a3a22" />
        <circle cx="348" cy="516" r="15" fill="#5a3a22" /><circle cx="488" cy="502" r="15" fill="#5a3a22" /><circle cx="630" cy="520" r="15" fill="#5a3a22" /><circle cx="768" cy="506" r="15" fill="#5a3a22" />
      </g>
      <svg x="220" y="312" width="660" height="308" viewBox="220 312 660 308">
        <g class="door left"><rect x="220" y="312" width="330" height="308" fill="#1f5a4c" /><path d="M250 342h270v110H250zM250 474h270v116H250z" fill="none" stroke="#17443a" stroke-width="8" /><circle cx="526" cy="470" r="11" fill="#eaa82b" /></g>
        <g class="door right"><rect x="550" y="312" width="330" height="308" fill="#1f5a4c" /><path d="M580 342h270v110H580zM580 474h270v116H580z" fill="none" stroke="#17443a" stroke-width="8" /><circle cx="574" cy="470" r="11" fill="#eaa82b" /></g>
      </svg>
      <g class="closed-sign">
        <path d="M430 400L550 352L670 400" fill="none" stroke="#f0e7da" stroke-width="6" />
        <rect x="386" y="396" width="328" height="104" rx="12" fill="#f0e7da" />
        <text x="550" y="466" text-anchor="middle" class="door-closed">{closed}</text>
      </g>
    </svg>
  );
}

export function Gate({ view, serverNow }: SceneProps) {
  const t = useT();
  const G = t.host.gate;
  if (view.stage === 'gate') {
    return (
      <section class="gate">
        <Doors sign={G.gate.sign} closed={G.gate.closed} />
        <div>
          <b class="num noon">{G.gate.time}</b>
          <h1>{G.gate.h}</h1>
          <p class="sub">{G.gate.s}</p>
        </div>
      </section>
    );
  }
  const text = G[view.day!];
  return (
    <Picture scene={view.season === 'summer' ? 'sun' : 'storm'} hot={[KADIJK]} eagles={view.day === 'winter1'}>
      <Head h={text.h} s={text.s(view.facts!.need)} view={view} serverNow={serverNow} />
      <div class="card surprise">
        <LoadChart chart={view.chart!} width={900} height={400} />
        <p class="late"><Sign name="no" /> {G.late}</p>
      </div>
    </Picture>
  );
}

export function Story({ view, serverNow }: SceneProps) {
  const t = useT();
  return (
    <Picture scene="sun" hot={[KADIJK]}>
      <Head h={t.host.story.h} s={t.host.story.s} view={view} serverNow={serverNow} />
      <p class="card story-note">{t.host.story.again}</p>
    </Picture>
  );
}

// ---------------------------------------------------------------- explain it to your neighbour

function Talkers({ who }: { who: 'left' | 'right' | null }) {
  const person = (x: number, flip: boolean, body: string, skin: string, hair: string, talks: boolean) => (
    <g transform={`translate(${x} 0)${flip ? ' scale(-1 1)' : ''}`} class={talks ? 'talks' : ''}>
      <path d="M-150 560C-150 420 -90 360 0 360S150 420 150 560z" fill={body} />
      <path d="M-26 300h64v84a32 32 0 0 1 -64 0z" fill={skin} />
      <ellipse cx="8" cy="232" rx="86" ry="102" fill={skin} />
      <path d="M-88 246C-112 120 -30 92 30 104C96 112 104 164 92 190C60 196 6 180 -22 150C-34 190 -46 210 -58 214C-66 236 -70 250 -88 246z" fill={hair} />
      <path d="M94 236l22 26l-24 8z" fill={skin} />
      {talks ? <path class="mouth" d="M44 282q26 22 44 -6q-8 34 -30 30q-14 -4 -14 -24z" fill="#7c2f28" /> : <path d="M46 286q20 12 38 -4" fill="none" stroke="#7c2f28" stroke-width="6" stroke-linecap="round" />}
      <circle cx="52" cy="222" r="8" fill="#15181d" />
    </g>
  );
  const bubble = (x: number, flip: boolean) => (
    <g transform={`translate(${x} 0)${flip ? ' scale(-1 1)' : ''}`} class="bubble">
      <path d="M-150 40H170a34 34 0 0 1 34 34V174a34 34 0 0 1 -34 34H-60L-132 262L-116 208H-150a34 34 0 0 1 -34 -34V74a34 34 0 0 1 34 -34z" fill="#fff" />
      <path d="M-130 86H150M-130 124H120M-130 162H60" stroke="#c3cdd5" stroke-width="14" stroke-linecap="round" />
    </g>
  );
  return (
    <svg class="talkers" viewBox="0 0 1200 560" aria-hidden="true">
      {person(250, false, '#145ec1', '#e8b48e', '#4a2c1a', who === 'left')}
      {person(950, true, '#c43c0a', '#a86f4c', '#1d1a1a', who === 'right')}
      {who === 'left' && bubble(590, false)}
      {who === 'right' && bubble(610, true)}
    </svg>
  );
}

export function Explain({ view, serverNow }: SceneProps) {
  const t = useT();
  const E = t.host.explain;
  const stage = view.stage as keyof typeof E;
  if (stage === 'shown') {
    const { part, listeners } = view.heard!;
    const least = Math.min(...part);
    return (
      <section class="work">
        <Head h={E.shown.h} s={E.shown.s} view={view} serverNow={serverNow} />
        <div class="heard">
          {t.heard.map((line, i) => (
            <div key={i} class={listeners > 0 && part[i] === least ? 'least' : ''}>
              <p>{line}</p>
              <span class="heard-bar"><i style={{ width: `${part[i]! * 100}%` }} /></span>
              <b class="num">{t.f.pct(part[i]!)}</b>
            </div>
          ))}
        </div>
      </section>
    );
  }
  return (
    <Picture scene="dusk">
      <Head h={E[stage].h} s={E[stage].s} view={view} serverNow={serverNow} />
      <Talkers who={stage === 'first' ? 'left' : stage === 'second' ? 'right' : null} />
    </Picture>
  );
}

// ---------------------------------------------------------------- the end

export function Final({ view, serverNow }: SceneProps) {
  const t = useT();
  const F = t.host.final;
  const { days, checks, best } = view.review!;
  if (view.stage === 'names') {
    const cards = [
      { title: F.market, list: best.market, class: 'market' },
      { title: F.know, list: best.know, class: 'know' },
      { title: F.deliver, list: best.deliver, class: 'deliver' },
    ];
    return (
      <Picture scene="dusk">
        <Head h={F.names} view={view} serverNow={serverNow} />
        <div class="winners">
          {cards.map(({ title, list, class: c }, i) => list && (
            <div key={c} class={`card winner ${c}`} style={{ animationDelay: `${i * 0.7}s` }}>
              <span>{title}</span>
              <h2>{t.f.list(list.names.slice(0, 3))}</h2>
              {list.names.length > 3 && <p>{F.others(list.names.length - 3)}</p>}
              <b class="num">{F.of(list.value)}</b>
            </div>
          ))}
        </div>
      </Picture>
    );
  }
  // The three questions and the first three lessons are about the same things, in the same order.
  const shifts = checks.map((c, i) => ({ ...c, key: t.lessons[i]!.key })).filter((c) => c.before !== null && c.after !== null);
  return (
    <Picture scene="dusk">
      <Head h={F.room} view={view} serverNow={serverNow} />
      <div class="results">
        <div class="card">
          <h2>{F.days}</h2>
          <ul class="day-list">
            {days.map(({ day, outcome }) => (
              <li key={day} class={outcome.ok ? 'ok' : 'not'}><Sign name={outcome.ok ? 'yes' : 'no'} /><span>{t.day[day]}</span></li>
            ))}
          </ul>
        </div>
        {shifts.length > 0 && (
          <div class="card wide">
            <h2>{F.learned}</h2>
            {shifts.map(({ key, before, after }) => (
              <div key={key} class="shift"><span>{key}</span><Shift before={before!} after={after!} /></div>
            ))}
          </div>
        )}
      </div>
    </Picture>
  );
}

/** Two dots on one line: how many were right before, and how many now. */
export function Shift({ before, after }: { before: number; after: number }) {
  const t = useT();
  const [lo, hi] = before < after ? [before, after] : [after, before];
  const close = hi - lo < 0.09;
  return (
    <span class="shift-line" role="img" aria-label={`${t.host.again.before}: ${t.f.pct(before)}, ${t.host.again.now}: ${t.f.pct(after)}`}>
      <i class="way" style={{ left: `${lo * 100}%`, width: `${(hi - lo) * 100}%` }} />
      <i class="from" style={{ left: `${before * 100}%` }}>{!close && <b>{t.f.pct(before)}</b>}</i>
      <i class="to" style={{ left: `${after * 100}%` }}><b>{t.f.pct(after)}</b></i>
    </span>
  );
}

/** Live figures, or the dated copy that comes with the game. */
function useReality(live: boolean): { data: Reality; live: boolean } {
  const [data, setData] = useState<Reality | null>(null);
  useEffect(() => {
    if (!live) return;
    const stop = new AbortController();
    fetch('/api/reality', { signal: stop.signal }).then((r) => (r.ok ? r.json() : null)).then((d) => d && setData(d as Reality), () => undefined);
    return () => stop.abort();
  }, [live]);
  return { data: data ?? SNAPSHOT, live: data !== null };
}

export function RealWorld({ view, serverNow, live }: SceneProps & { live: boolean }) {
  const t = useT();
  const R = t.host.reality;
  const { data } = useReality(live);
  return (
    <Picture scene="sun">
      <Head h={R.h} s={R.s(t.f.date(data.date))} view={view} serverNow={serverNow} />
      <div class="reality">
        <div class="card big-number"><b class="num">{data.requests}</b><span>{R.requests}</span></div>
        <div class="card big-number"><b class="num">{t.mw(Math.round(data.mw))}</b><span>{R.asked}</span><p>{R.direction(data.offtake, data.feedIn)}</p></div>
        <div class="card places">
          <h2>{R.where}</h2>
          <ul>{data.examples.map((e, i) => <li key={i}><b>{e.place}</b><span>{t.mw(Math.round(e.mw * 10) / 10)}</span><small>{e.operator}, {R.from(t.f.date(e.from))}</small></li>)}</ul>
        </div>
      </div>
      <p class="thanks">{R.thanks} <small>{R.more}</small></p>
    </Picture>
  );
}
