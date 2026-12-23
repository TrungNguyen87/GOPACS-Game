import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import type { ClientMsg, Lang } from '../../core/protocol';
import { LENGTHS, PART_KEYS, type Length } from '../../core/script';
import type { ControlView } from '../../core/view';
import { Sign } from '../art/icons';
import { plainAddress } from '../room';
import { LangSwitch } from '../ui/bits';
import { Key, People } from './drawer';
import { expected } from './plan';
import { openWall } from './wallstatus';
import { useWords } from './words';

type Send = (msg: ClientMsg) => void;
const CHOICES = Object.keys(LENGTHS).map(Number) as Length[];

/** Before the start this takes the place of the cue card: everything that is better settled now than halfway. */
export function Setup({ view, lang, onLang, send, joinOrigin, online, onLend }: {
  view: ControlView; lang: Lang; onLang: (lang: Lang) => void; send: Send; joinOrigin: string; online: boolean; onLend: () => void;
}) {
  const w = useWords();
  const S = w.setup;
  const [blocked, setBlocked] = useState(false);
  const [own, setOwn] = useState(false);
  const chosen = CHOICES.find((l) => PART_KEYS.every((k) => LENGTHS[l][k] === view.parts[k]));
  const all = expected(view);
  const seen = view.screens.n > 0;
  return (
    <div class="setup">
      <h1>{S.h}</h1>
      <p class="hint">{w.only}</p>
      <div class="setup-steps">
        {online && (
          <Step sign="screen" title={S.screen} done={seen}>
            {seen ? <p class="good"><b>{S.see(view.code)}</b></p> : <p>{S.screenS}</p>}
            <button type="button" class={`ctl-key${seen ? '' : ' white'}`} onClick={() => setBlocked(!openWall(view.code))}><Sign name="screen" /> {w.wall.open}</button>
            {blocked && <p class="warning"><Sign name="warn" /> {S.blocked}</p>}
            <p>{S.other} <b class="address">{plainAddress(joinOrigin)}/screen/{view.code}</b></p>
            <p class="hint">{S.twice}</p>
          </Step>
        )}
        {/* High on the page: with this out of sight, people start a game that is too long. */}
        <Step sign="clock" title={S.long}>
          <div class="pick" role="group" aria-label={S.long}>
            {CHOICES.map((l) => <button key={l} type="button" aria-pressed={l === chosen} onClick={() => send({ t: 'setup', parts: LENGTHS[l] })}>{S.longS(l)}</button>)}
          </div>
          <p>{S.total(view.minutes, Math.max(0, all - view.minutes))}</p>
          <button type="button" class="ctl-key" aria-expanded={own} onClick={() => setOwn(!own)}><Sign name={own ? 'up' : 'down'} /> {S.rounds}</button>
          {own && (
            <ul class="switches">
              {PART_KEYS.map((k) => (
                <li key={k}><label><input type="checkbox" checked={view.parts[k]} onChange={() => send({ t: 'setup', parts: { [k]: !view.parts[k] } })} /><span><b>{w.part[k]}</b><small>{w.partS[k]}</small></span></label></li>
              ))}
            </ul>
          )}
        </Step>
        {online && (
          <Step sign="sound" title={S.test}>
            <p>{S.testS}</p>
            <button type="button" class="ctl-key" disabled={!seen} onClick={() => send({ t: 'signal', what: 'test' })}><Sign name="bell" /> {S.test}</button>
          </Step>
        )}
        <Step sign="arrow" title={S.how}>
          <div class="pick" role="group" aria-label={S.how}>
            <button type="button" aria-pressed={!view.auto} onClick={() => send({ t: 'setup', auto: false })}>{w.mode.hand}</button>
            <button type="button" aria-pressed={view.auto} onClick={() => send({ t: 'setup', auto: true })}>{w.mode.auto}</button>
          </div>
          <p>{view.auto ? w.mode.autoS : w.mode.handS} {S.howS}</p>
        </Step>
        <Step sign="say" title={S.langs}>
          <div class="langs-row"><span>{w.langWall}</span><LangSwitch lang={view.lang} onPick={(l) => send({ t: 'setup', lang: l })} /></div>
          <div class="langs-row"><span>{w.langOwn}</span><LangSwitch lang={lang} onPick={onLang} /></div>
          <p>{S.langsS}</p>
        </Step>
        {online && (
          <Step sign="phone" title={S.phone}>
            <p>{S.phoneS}</p>
            <Key sign="qr" name={w.lend.h} onPress={onLend} />
          </Step>
        )}
      </div>
    </div>
  );
}

function Step({ sign, title, done = false, children }: { sign: Parameters<typeof Sign>[0]['name']; title: string; done?: boolean; children: ComponentChildren }) {
  return (
    <section class={`setup-step${done ? ' done' : ''}`}>
      <h2><Sign name={done ? 'yes' : sign} /> {title}</h2>
      {children}
    </section>
  );
}

export function WhoIsIn({ view, send }: { view: ControlView; send: Send }) {
  const w = useWords();
  const { done } = view;
  return (
    <section class="who-is-in">
      <h2>{w.setup.people} <b class="num">{view.people.length}</b></h2>
      {done && done.of > 0 && <p>{w.setup.ready(done.n, done.of)}</p>}
      <People view={view} send={send} />
      {view.people.length > 0 && <p class="hint">{w.setup.peopleS}</p>}
    </section>
  );
}
