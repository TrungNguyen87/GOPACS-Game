import { render } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Lang } from '../../src/core/protocol';
import { City } from '../../src/client/art/city';
import { Demo } from '../../src/client/demo';
import { GUIDES } from '../../src/client/landing';
import { chooseLang, startLang, TextContext, TEXTS, usePageLang } from '../../src/client/text/lang';
import { LangSwitch } from '../../src/client/ui/bits';
import { countLongPresses } from '../../src/client/ui/press';
import '../../src/client/ui/base.css';
import '../../src/client/landing.css';
import './page.css';

/** The game without a server: one cover, and then the three screens side by side. */
function Cover({ onStart }: { onStart: () => void }) {
  const [lang, setLang] = useState<Lang>(() => startLang());
  usePageLang(lang);
  const t = TEXTS[lang];
  const L = t.landing;
  const pick = (next: Lang) => { chooseLang(next); setLang(next); };
  return (
    <TextContext.Provider value={t}>
      <div class="landing" lang={lang}>
        <div class="landing-city"><City scene="dusk" sky={260} /></div>
        <div class="landing-lang"><LangSwitch lang={lang} onPick={pick} /></div>
        <header>
          <h1>{t.title}</h1>
          <p>{L.lead}</p>
        </header>
        <div class="landing-cards one">
          <div class="landing-card">
            <h2>{L.demo}</h2>
            <p>{L.demoHint}</p>
            <button type="button" class="btn contract" onClick={onStart}>{L.go}</button>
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

const PATHS = Object.values(GUIDES).flatMap((g) => [g.players, g.master]);

/** Every link to a guide, also those inside the game, opens it on top of the page. */
function Guide() {
  const [path, setPath] = useState<string | null>(null);
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const open = (e: MouseEvent) => {
      const href = (e.target as Element).closest?.('a')?.getAttribute('href');
      if (!href || !PATHS.includes(href)) return;
      e.preventDefault();
      setPath(href);
    };
    document.addEventListener('click', open);
    return () => document.removeEventListener('click', open);
  }, []);
  useEffect(() => {
    if (path) box.current!.showModal();
  }, [path]);
  if (!path) return null;
  const lang = path === GUIDES.nl.players || path === GUIDES.nl.master ? 'nl' : 'en';
  const t = TEXTS[lang];
  const name = path === GUIDES[lang].players ? t.landing.players : t.landing.master;
  return (
    <dialog ref={box} class="guide-box" lang={lang} aria-label={name} onClose={() => setPath(null)}>
      <div><b>{name}</b><button type="button" class="btn quiet" onClick={() => box.current!.close()}>{t.frame.close}</button></div>
      <iframe title={name} src={`.${path}.html`} />
    </dialog>
  );
}

function Page() {
  const [on, setOn] = useState(false);
  return <>{on ? <Demo /> : <Cover onStart={() => setOn(true)} />}<Guide /></>;
}

countLongPresses();
render(<Page />, document.getElementById('app')!);
