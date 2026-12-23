import { render } from 'preact';
import { PhoneScreen } from '../../src/client/phone/phone';
import { TextContext, TEXTS } from '../../src/client/text/lang';
import '../../src/client/ui/base.css';
import { count, gallery, moments, nothing, only, phones, query, special, watchTexts } from './game';

// Of the people who were there from the start only the first ones (people=3), and everybody who came in later.
const everybody = [...new Set(phones.map((p) => p.who))];
const list = [...everybody.slice(0, Number(query.get('people') ?? 3)), ...everybody.slice(count)].flatMap((who) => {
  const own = phones.filter((p) => p.who === who);
  return [
    ...moments(own).filter((m) => !/ half$| run[1357]$/.test(m.name)),
    ...special(own, 'auction:winter/open', 'paused', { endsAt: null, pausedLeft: 21_000 }),
    ...special(own, 'order:eagles/open', 'over', { endsAt: null, over: true }),
  ];
}).filter((m) => only.test(m.name));

watchTexts(TEXTS.en, 'en');
watchTexts(TEXTS.nl, 'nl');
let shows = 0;
gallery(list.map((m) => `${m.who} ${m.name}`), '.phone', (i, lang) => {
  const { view, now } = list[i]!;
  // The first look at the two customers has a hint more: new=1.
  if (query.get('new') === '1') localStorage.clear();
  else localStorage.setItem(`gopacs:met:${view.code}`, '1');
  const session = { view, status: 'open', refused: null, send: nothing, serverNow: () => now } as const;
  render(
    <TextContext.Provider value={TEXTS[lang]}><div style="height:100%"><PhoneScreen key={++shows} session={session} lang={lang} onLang={nothing} /></div></TextContext.Provider>,
    document.getElementById('root')!,
  );
});
