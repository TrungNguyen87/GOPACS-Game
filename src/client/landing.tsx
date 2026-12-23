import { useEffect, useState } from 'preact/hooks';
import { CODE_LENGTH, normaliseRoomCode } from '../core/ids';
import type { Lang } from '../core/protocol';
import { City } from './art/city';
import { remember } from './storage';
import { chooseLang, startLang, TextContext, TEXTS, usePageLang } from './text/lang';
import { LangSwitch } from './ui/bits';
import './landing.css';

/** The guides are ordinary pages of the same website, one for each language. */
export const GUIDES: Record<Lang, { players: string; master: string }> = {
  en: { players: '/players', master: '/game-master' },
  nl: { players: '/spelers', master: '/spelleider' },
};

/** The first page: join a game, lead one, or put one on the big screen. */
export function Landing({ go }: { go: (path: string) => void }) {
  const [lang, setLang] = useState<Lang>(() => startLang());
  const [needsKey, setNeedsKey] = useState(false);
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const t = TEXTS[lang];
  const L = t.landing;
  usePageLang(lang);
  useEffect(() => {
    fetch('/api/info').then(async (r) => r.ok && setNeedsKey(((await r.json()) as { needsKey: boolean }).needsKey)).catch(() => undefined);
  }, []);
  const pick = (next: Lang) => {
    chooseLang(next);
    setLang(next);
  };
  const start = async (e: Event) => {
    e.preventDefault();
    setBusy(true);
    setProblem(null);
    try {
      const answer = await fetch('/api/rooms', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ lang, ...(needsKey ? { key } : {}) }) });
      if (answer.status === 403) setProblem(L.wrongKey);
      else if (!answer.ok) setProblem(L.failed);
      else {
        const room = (await answer.json()) as { code: string; hostToken: string };
        remember(`host:${room.code}`, room.hostToken);
        go(`/host/${room.code}`);
        return;
      }
    } catch {
      setProblem(L.failed);
    }
    setBusy(false);
  };
  return (
    <TextContext.Provider value={t}>
      <div class="landing" lang={lang}>
        <div class="landing-city"><City scene="dusk" sky={260} /></div>
        <div class="landing-lang"><LangSwitch lang={lang} onPick={pick} /></div>
        <header>
          <h1>{t.title}</h1>
          <p>{L.lead}</p>
        </header>
        <div class="landing-cards">
          <CodeCard h={L.join} s={L.joinHint} go={L.joinGo} onCode={(code) => go(`/${code}`)} />
          <form class="landing-card" onSubmit={start}>
            <h2>{L.start}</h2>
            <p>{L.startHint}</p>
            {needsKey && <label>{L.key}<input type="password" value={key} autocomplete="off" required onInput={(e) => setKey(e.currentTarget.value)} /></label>}
            <button type="submit" class="btn contract" disabled={busy || (needsKey && !key)}>{L.go}</button>
            {problem && <p class="problem" role="alert">{problem}</p>}
          </form>
          <CodeCard h={L.screen} s={L.screenHint} go={L.screenGo} quiet onCode={(code) => go(`/screen/${code}`)} />
          <div class="landing-card">
            <h2>{L.demo}</h2>
            <p>{L.demoHint}</p>
            <a class="btn quiet" href="/demo" onClick={(e) => { e.preventDefault(); go('/demo'); }}>{L.demo}</a>
          </div>
        </div>
        <footer>
          <nav class="landing-guides" aria-label={L.guides}>
            <b>{L.guides}</b>
            <a href={GUIDES[lang].players}>{L.players}</a>
            <a href={GUIDES[lang].master}>{L.master}</a>
          </nav>
          <p class="unofficial">{L.unofficial}</p>
        </footer>
      </div>
    </TextContext.Provider>
  );
}

function CodeCard({ h, s, go, quiet = false, onCode }: { h: string; s: string; go: string; quiet?: boolean; onCode: (code: string) => void }) {
  const [typed, setTyped] = useState('');
  const code = normaliseRoomCode(typed);
  return (
    <TextContext.Consumer>
      {(t) => (
        <form class="landing-card" onSubmit={(e) => { e.preventDefault(); if (code) onCode(code); }}>
          <h2>{h}</h2>
          <p>{s}</p>
          <label>{t.landing.code}<input class="code-input" value={typed} maxLength={CODE_LENGTH + 2} autocomplete="off" autocapitalize="characters" spellcheck={false} enterkeyhint="go" onInput={(e) => setTyped(e.currentTarget.value.toUpperCase())} /></label>
          <button type="submit" class={`btn${quiet ? ' quiet' : ''}`} disabled={!code}>{go}</button>
        </form>
      )}
    </TextContext.Consumer>
  );
}
