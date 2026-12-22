import { renderSVG } from 'uqr';
import { useMemo } from 'preact/hooks';
import { LANGS, type Lang } from '../text/lang';
import './bits.css';

/** Black on white whatever the surroundings, with the quiet zone that scanners need. */
export function Qr({ url, label }: { url: string; label: string }) {
  const svg = useMemo(() => renderSVG(url, { ecc: 'M', border: 4 }), [url]);
  return <div class="qr" role="img" aria-label={label} dangerouslySetInnerHTML={{ __html: svg }} />;
}

export function LangSwitch({ lang, onPick }: { lang: Lang; onPick: (lang: Lang) => void }) {
  return (
    <div class="langs" role="group" aria-label="Language / Taal">
      {LANGS.map((l) => (
        <button key={l} type="button" lang={l} aria-pressed={l === lang} onClick={() => onPick(l)}>
          {l === 'en' ? 'English' : 'Nederlands'}
        </button>
      ))}
    </div>
  );
}
