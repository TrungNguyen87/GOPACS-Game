import { useEffect, useRef, useState } from 'preact/hooks';
import type { Level } from '../../core/scenario';
import type { PlayerView } from '../../core/view';
import { Sign, type SignName } from '../art/icons';
import { GUIDES } from '../landing';
import { levelOf } from '../reads';
import { useT, type Lang } from '../text/lang';

/** What you do in a level, with the same symbols as on the big screen. */
const STEP_SIGNS: Record<Level, readonly (readonly SignName[])[]> = {
  ahead: [['pen'], ['phone'], ['hold']],
  intra: [['down', 'up'], ['tag'], ['hold']],
};

/**
 * The card of the second level answers the question that the room votes on first. So until it
 * has been on the big screen, a phone only says that something is coming.
 */
export const isSecret = (view: PlayerView): boolean => view.kind === 'gate' || view.kind === 'debate' || view.beat === 'surprise:eagles';

/** Goal, actions and consequences of a level. */
export function LevelCard({ level, secret = false }: { level: Level; secret?: boolean }) {
  const t = useT();
  const { n, name, sub } = t.level[level];
  const C = t.card;
  const card = C[level];
  return (
    <article class={`level-card ${level}`}>
      <header><h1><small>{n}</small> {name}</h1>{!secret && <p>{sub}</p>}</header>
      {secret && <p class="card-goal">{C.secret}</p>}
      {!secret && (
        <>
          <section class="card-goal"><h2>{C.goal}</h2><p>{card.goal}</p></section>
          <section>
            <h2>{C.doing}</h2>
            <ol>
              {card.steps.map((step, i) => (
                <li key={i}><i>{STEP_SIGNS[level][i]!.map((name) => <Sign key={name} name={name} />)}</i><p><b>{step.h}</b> {step.s}</p></li>
              ))}
            </ol>
          </section>
          <section>
            <h2>{C.then}</h2>
            <ul>{card.ifs.map((x, i) => <li key={i}><b>{x.when}</b> <Sign name="arrow" /> {x.then}</li>)}</ul>
          </section>
          <p class="card-points">{card.points}</p>
        </>
      )}
    </article>
  );
}

/** Four sentences about the whole game, and the way to the complete guide. */
function HowItWorks({ lang }: { lang: Lang }) {
  const S = useT().phone.sheet;
  return (
    <article class="how">
      <h1>{S.h}</h1>
      {S.s.map((line, i) => <p key={i}>{line}</p>)}
      <a href={GUIDES[lang].players} target="_blank" rel="noopener">{S.guide}</a>
    </article>
  );
}

/** Lies over the step, so that a price or an answer below it stays as it was. */
export function Sheet({ view, lang, general, onClose }: { view: PlayerView; lang: Lang; general: boolean; onClose: () => void }) {
  const t = useT();
  const level = levelOf(view);
  const [game, setGame] = useState(general || level === null);
  const top = useRef<HTMLDivElement>(null);
  // A keyboard or a screen reader starts at the top of what has just opened.
  useEffect(() => {
    top.current!.scrollTo(0, 0);
    top.current!.focus({ preventScroll: true });
  }, [game]);
  // On the whole window: after a tap on plain text no element of the sheet has the focus.
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  return (
    <div class="sheet" role="dialog" aria-modal="true" aria-label={game ? t.phone.sheet.h : t.phone.goal}>
      <div ref={top} class="sheet-text" tabIndex={-1}>
        {/* Above the card, because below it nobody finds it. */}
        {!game && <button type="button" class="link" onClick={() => setGame(true)}>{t.phone.sheet.h}</button>}
        {game || !level ? <HowItWorks lang={lang} /> : <LevelCard level={level} secret={isSecret(view)} />}
      </div>
      <button type="button" class="btn" onClick={onClose}>{t.phone.sheet.back}</button>
    </div>
  );
}
