import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { actsFor, CAREFUL } from '../core/bots';
import { makeRoomCode } from '../core/ids';
import type { ClientMsg, Lang, ServerMsg } from '../core/protocol';
import { Random } from '../core/random';
import { Room } from '../core/room';
import { HOST, RoomRunner } from '../core/runner';
import type { HostView, PlayerView } from '../core/view';
import { HostScreen } from './host/host';
import type { Link, LinkHandlers } from './link';
import { PhoneScreen } from './phone/phone';
import { useSession, type Connect } from './session';
import { chooseLang, isLang, startLang, TextContext, TEXTS, usePageLang } from './text/lang';
import './demo.css';

const NAMES = ['Aisha', 'Bram', 'Chloe', 'Daan', 'Emre', 'Fenna', 'Guus', 'Hanna', 'Ilias', 'Jet', 'Koen'];
const TOKEN = 'demo';

interface Conn {
  receive(data: string): void;
}

/**
 * A complete room inside this page: the same rules and the same messages as on the
 * server, with eleven players who play by themselves.
 */
class Theatre {
  private readonly runner: RoomRunner<Conn>;
  private wake: ReturnType<typeof setTimeout> | undefined;
  private readonly timers = new Set<ReturnType<typeof setTimeout>>();
  private closed = false;

  constructor(lang: Lang) {
    const random = new Random(crypto.getRandomValues(new Uint32Array(1))[0]!);
    const room = Room.create({ code: makeRoomCode(() => random.next()), hostToken: TOKEN, lang, now: Date.now() });
    this.runner = new RoomRunner<Conn>(room, {
      now: () => Date.now(),
      send: (conn, data) => conn.receive(data),
      close: () => undefined,
      identify: () => undefined,
      save: () => undefined,
      wakeAt: (time) => {
        clearTimeout(this.wake);
        // Browsers cannot wait longer than 24 days, and nobody plays that long.
        this.wake = setTimeout(() => this.runner.onWake(), Math.min(2 ** 31 - 1, Math.max(0, time - Date.now())));
      },
      later: (ms, run) => void this.after(ms, run),
    });
    NAMES.forEach((name, i) => this.after(700 + i * 450, () => this.addBot(name, new Random(random.int(1, 1e9)))));
  }

  private after(ms: number, run: () => void): void {
    const id = setTimeout(() => {
      this.timers.delete(id);
      if (!this.closed) run();
    }, ms);
    this.timers.add(id);
  }

  private addBot(name: string, random: Random): void {
    let at = '';
    const conn: Conn = {
      receive: (data) => {
        const msg = JSON.parse(data) as ServerMsg;
        if (msg.t !== 'view') return;
        const view = msg.view as PlayerView;
        if (view.at === at) return;
        at = view.at;
        for (const { after, msg: act } of actsFor(view, random, CAREFUL, Date.now())) this.after(after, () => this.say(conn, act, act.t === 'bid' && view.kind === 'order' ? view : null));
      },
    };
    this.runner.attach(conn, null);
    this.say(conn, { t: 'join', token: `bot-${name}`, name });
  }

  /** People look at the big screen before they choose a side; so do these. */
  private say(conn: Conn, msg: ClientMsg, ordering: PlayerView | null = null): void {
    if (ordering && msg.t === 'bid' && !ordering.bid!.advice) {
      const tanks = (this.runner.room.view(HOST) as HostView).tanks;
      const short = tanks && (tanks.less <= tanks.more ? 'less' : 'more');
      if (short && ordering.bid!.choices.some((c) => c.action === short && !c.busy)) msg = { ...msg, action: short };
    }
    this.runner.onMessage(conn, JSON.stringify(msg));
  }

  /** A connection like the real one, for one of the two screens. */
  readonly connect: Connect = (handlers: LinkHandlers): Link => {
    const conn: Conn = { receive: (data) => handlers.onMessage(JSON.parse(data) as ServerMsg) };
    this.runner.attach(conn, null);
    handlers.onStatus('open');
    const hello = handlers.hello();
    if (hello) this.runner.onMessage(conn, JSON.stringify(hello));
    return {
      send: (msg) => this.runner.onMessage(conn, JSON.stringify(msg)),
      close: () => this.runner.onClose(conn),
    };
  };

  close(): void {
    this.closed = true;
    clearTimeout(this.wake);
    this.timers.forEach(clearTimeout);
  }
}

/** After a click on the phone the keys belong to the big screen again, except for sliding a price. */
const release = (e: MouseEvent) => {
  const at = document.activeElement;
  if (e.detail > 0 && at instanceof HTMLElement && at.getAttribute('type') !== 'range') setTimeout(() => at.blur());
};

/** The big screen and one phone side by side, without a server. */
export function Demo() {
  const theatre = useMemo(() => new Theatre(startLang()), []);
  useEffect(() => () => theatre.close(), []);
  const host = useSession<HostView>(theatre.connect, () => ({ t: 'host', token: TOKEN }));
  // One person looks at both screens, so here they always speak the same language.
  const lang = isLang(host.view?.lang) ? host.view.lang : startLang();
  const t = TEXTS[lang];
  const phone = useSession<PlayerView>(theatre.connect, () => ({ t: 'join', token: 'me', name: lang === 'nl' ? 'Jij' : 'You' }));
  const [tab, setTab] = useState<'big' | 'phone'>('big');
  usePageLang(lang);
  // Only a change is somebody's choice. The language it opens with is not, and must not
  // stop this phone from following a room later on.
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current) chooseLang(lang);
    opened.current = true;
  }, [lang]);
  const pickLang = (next: Lang) => host.send({ t: 'setup', lang: next });
  return (
    <TextContext.Provider value={t}>
      <div class={`demo show-${tab}`}>
        <div class="demo-big">{host.view && <HostScreen session={host} joinOrigin={t.demo.address} online={false} />}</div>
        <div class="demo-phone" onClick={release}><div>{phone.view && <PhoneScreen session={phone} lang={lang} onLang={pickLang} />}</div></div>
        <nav class="demo-tabs">
          {(['big', 'phone'] as const).map((x) => <button key={x} type="button" aria-pressed={tab === x} onClick={() => setTab(x)}>{x === 'big' ? t.demo.big : t.demo.phone}</button>)}
        </nav>
      </div>
    </TextContext.Provider>
  );
}
