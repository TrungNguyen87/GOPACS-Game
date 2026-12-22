import { useEffect, useState } from 'preact/hooks';
import { CODE_LENGTH, normaliseRoomCode } from '../core/ids';
import type { Lang } from '../core/protocol';
import { City } from './art/city';
import { remember } from './storage';
import { chooseLang, startLang, TextContext, TEXTS } from './text/lang';
import { LangSwitch } from './ui/bits';
import './landing.css';

/** The first page: start a game here, or join one. */
export function Landing({ go }: { go: (path: string) => void }) {
  const [lang, setLang] = useState<Lang>(() => startLang());
  const [needsKey, setNeedsKey] = useState(false);
  const [key, setKey] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const t = TEXTS[lang];
  const L = t.landing;
  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = t.title;
  }, [lang]);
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
  const joinable = normaliseRoomCode(code);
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
          <form class="landing-card" onSubmit={(e) => { e.preventDefault(); if (joinable) go(`/${joinable}`); }}>
            <h2>{L.join}</h2>
            <label>{L.code}<input class="code-input" value={code} maxLength={CODE_LENGTH + 2} autocomplete="off" autocapitalize="characters" spellcheck={false} enterkeyhint="go" onInput={(e) => setCode(e.currentTarget.value.toUpperCase())} /></label>
            <button type="submit" class="btn" disabled={!joinable}>{L.go}</button>
          </form>
          <form class="landing-card" onSubmit={start}>
            <h2>{L.start}</h2>
            <p>{L.startHint}</p>
            {needsKey && <label>{L.key}<input type="password" value={key} autocomplete="off" required onInput={(e) => setKey(e.currentTarget.value)} /></label>}
            <button type="submit" class="btn contract" disabled={busy || (needsKey && !key)}>{L.start}</button>
            {problem && <p class="problem" role="alert">{problem}</p>}
          </form>
          <div class="landing-card">
            <h2>{L.demo}</h2>
            <p>{L.demoHint}</p>
            <button type="button" class="btn quiet" onClick={() => go('/demo')}>{L.demo}</button>
          </div>
        </div>
        <p class="unofficial">{L.unofficial}</p>
      </div>
    </TextContext.Provider>
  );
}
