import { render } from 'preact';
import { ControlScreen } from '../../src/client/control/control';
import { WORDS } from '../../src/client/control/words';
import { TEXTS } from '../../src/client/text/lang';
import '../../src/client/ui/base.css';
import { controls, gallery, moments, nothing, only, query, special, watchTexts } from './game';

const big = { n: 1, visible: true, full: true, sound: true };
const none = { n: 0, at: null, visible: false, full: false, sound: false };
const list = [
  ...moments(controls).map((m) => ({ ...m, view: { ...m.view, screens: { ...big, at: m.view.shows } } })),
  ...special(controls, 'auction:winter/open', 'paused', { endsAt: null, pausedLeft: 21_000, screens: { ...big, at: 'auction:winter/open' } }),
  ...special(controls, 'order:eagles/open', 'over', { endsAt: null, over: true, screens: { ...big, at: 'order:eagles/example' } }),
  ...special(controls, 'result:evening/show', 'past', { past: true, shows: 'award:winter/show', screens: { ...big, at: 'award:winter/show' } }),
  ...special(controls, 'result:evening/show', 'pastbreak', { past: true, cover: 'break', rest: true, shows: 'award:winter/show', screens: { ...big, at: 'award:winter/show' } }),
  ...special(controls, 'question:early/open', 'join', { cover: 'join', screens: { ...big, at: 'question:early/open' } }),
  ...special(controls, 'done:ahead/show', 'break', { cover: 'break', screens: { ...big, full: false, at: 'done:ahead/show' } }),
  ...special(controls, 'match:eagles/both', 'nowall', { screens: none }),
  ...special(controls, 'lobby/open', 'nowall', { screens: none }),
].filter((m) => only.test(m.name));

for (const lang of ['en', 'nl'] as const) {
  watchTexts(TEXTS[lang], lang);
  watchTexts(WORDS[lang], `words.${lang}`);
}
let shows = 0;
gallery(list.map((m) => m.name), '.control', (i, lang) => {
  const { view, now } = list[i]!;
  // same=1: the big screen has the same language. lost=1: the connection is gone.
  const session = { view: query.has('same') ? { ...view, lang } : view, status: query.has('lost') ? 'lost' : 'open', refused: null, send: nothing, serverNow: () => now } as const;
  render(
    <div class="full-page" style="height:100%"><ControlScreen key={++shows} session={session} lang={lang} onLang={nothing} joinOrigin={query.get('at') ?? 'http://192.168.178.120:8787'} online /></div>,
    document.getElementById('root')!,
  );
});
