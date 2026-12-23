import type { Level } from '../../core/scenario';
import { Sign, type SignName } from '../art/icons';
import { headOf, levelOf } from '../reads';
import { useT } from '../text/lang';
import { Head, type SceneProps } from './stage';

/** What a level begins and ends with. Both cards have to be readable from the back row. */

const ACTIONS: Record<Level, readonly (readonly SignName[])[]> = {
  ahead: [['pen'], ['phone'], ['hold']],
  intra: [['down', 'up'], ['tag'], ['hold']],
};

/**
 * Goal, actions and consequences: the most important picture of the game.
 * The number of the level stands above this, in the strip.
 */
export function LevelCard({ view }: SceneProps) {
  const t = useT();
  const level = levelOf(view)!;
  const { name, sub } = t.level[level];
  const { goal, doing, then, [level]: card } = t.card;
  return (
    <section class="level-poster">
      <header>
        <div>
          <h1>{name}</h1>
          <p>{sub}</p>
        </div>
        <div class="level-goal">
          <h2><Sign name="goal" /> {goal}</h2>
          <strong>{card.goal}</strong>
        </div>
      </header>
      <div class="level-body">
        <div>
          <h2>{doing}</h2>
          <ol>
            {card.steps.map(({ h, s }, i) => (
              <li key={h}>
                <i>{ACTIONS[level][i]!.map((x) => <Sign key={x} name={x} />)}</i>
                <div><h3><b class="num">{i + 1}</b> {h}</h3><p>{s}</p></div>
              </li>
            ))}
          </ol>
        </div>
        <div>
          <h2>{then}</h2>
          <ul>{card.ifs.map((x) => <li key={x.when}><b>{x.when}</b><p><Sign name="arrow" /><span>{x.then}</span></p></li>)}</ul>
        </div>
        <p class="level-points"><Sign name="star" /> {card.points}</p>
      </div>
    </section>
  );
}

/** Three stars, each for a part of the goal, and what this level was about. */
export function LevelDone({ view }: SceneProps) {
  const t = useT();
  const D = t.wall.done;
  const { level, rounds, stars, insight: { first, last }, bill, earlier } = view.level!;
  const star = (won: boolean | null, name: string, text: string, more?: string) => (
    <li class={won ? 'won' : ''}>
      <Sign name={won ? 'star' : 'nostar'} />
      <div>
        <h2>{name}</h2>
        <p>{text}</p>
        {more && <p>{more}</p>}
      </div>
    </li>
  );
  return (
    <section class="work level-done">
      <Head view={view} sub={false} />
      <ul class="stars">
        {star(stars.offers, D.stars.offers, D.offers[level][stars.offers ? 'yes' : 'no'])}
        {star(stars.delivered, D.stars.delivered, stars.delivered ? D.delivered.yes : bill ? D.delivered.no[level] : D.delivered.none)}
        {star(
          stars.understood, D.stars.understood, last === null ? D.unasked : D.understood(t.f.pct(last)),
          level === 'intra' && first !== null && last !== null ? t.wall.debate.before(t.f.pct(first)) : undefined,
        )}
      </ul>
      <ul class="done-rounds">
        {rounds.map(({ day, outcome: { ok } }) => (
          <li key={day} class={ok ? 'held' : 'lost'}><Sign name={ok ? 'yes' : 'no'} /><p>{t.day[day]}<b>{ok ? D.held : D.notHeld}</b></p></li>
        ))}
      </ul>
      <div class="done-end">
        {bill && (earlier && earlier.price !== null && bill.price !== null
          ? <p class="done-bill both"><span class="what">{D.billPer}</span><span>{t.level.ahead.n}<b class="num">{t.f.eur(earlier.price)}</b></span><span class="now">{t.level.intra.n}<b class="num">{t.f.eur(bill.price)}</b></span></p>
          : <p class="done-bill">{D.bill}<b class="num">{t.f.eur(bill.paid)}</b>{bill.price !== null && t.wall.result.perMwh(bill.price)}</p>)}
        <p class="remember"><b>{D.remember}</b>{headOf(view, t).s}</p>
      </div>
    </section>
  );
}
