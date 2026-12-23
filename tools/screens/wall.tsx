import { render } from 'preact';
import { TEXTS } from '../../src/client/text/lang';
import { WallScreen } from '../../src/client/wall/wall';
import '../../src/client/ui/base.css';
import { gallery, moments, nothing, only, query, special, walls, watchTexts } from './game';

const list = [
  ...moments(walls).filter((m) => !m.name.endsWith(' half') || /lobby|warmup|order|auction|call/.test(m.at)),
  ...special(walls, 'auction:winter/open', 'paused', { endsAt: null, pausedLeft: 21_000 }),
  ...special(walls, 'order:eagles/open', 'over', { endsAt: null, over: true }),
  ...special(walls, 'result:evening/show', 'past', { past: true }),
  ...special(walls, 'question:early/open', 'join', { cover: 'join' }),
  ...special(walls, 'done:ahead/show', 'break', { cover: 'break' }),
].filter((m) => only.test(m.name));

watchTexts(TEXTS.en, 'en');
watchTexts(TEXTS.nl, 'nl');
let shows = 0;
gallery(list.map((m) => m.name), '.stage', (i, lang) => {
  const { view, now } = list[i]!;
  const session = { view: { ...view, lang }, status: 'open', refused: null, send: nothing, serverNow: () => now } as const;
  render(
    <div class="full-page" style="height:100%"><WallScreen key={++shows} session={session} joinOrigin={query.get('at') ?? 'http://192.168.178.120:8787'} online /></div>,
    document.getElementById('root')!,
  );
});
