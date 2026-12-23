import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { actsFor, CAREFUL, perform } from '../core/bots';
import { makeRoomCode } from '../core/ids';
import type { Lang, ServerMsg } from '../core/protocol';
import { Random } from '../core/random';
import { Room } from '../core/room';
import { RoomRunner } from '../core/runner';
import type { ControlView, PlayerView, ScreenView } from '../core/view';
import { ControlScreen } from './control/control';
import type { Link, LinkHandlers } from './link';
import { PhoneScreen } from './phone/phone';
import { useSession, type Connect } from './session';
import { chooseLang, isLang, startLang, TextContext, TEXTS, usePageLang } from './text/lang';
import { WallScreen } from './wall/wall';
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
    let view: PlayerView | null = null;
    const conn: Conn = {
      receive: (data) => {
        const msg = JSON.parse(data) as ServerMsg;
        if (msg.t !== 'view') return;
        const before = view?.at;
        const now = (view = msg.view as PlayerView);
        if (now.at === before) return;
        for (const act of actsFor(now, random, CAREFUL, Date.now())) {
          this.after(act.after, () => perform(act, view, now.at, (does) => this.runner.onMessage(conn, JSON.stringify(does))));
        }
      },
    };
    this.runner.attach(conn, null);
    this.runner.onMessage(conn, JSON.stringify({ t: 'join', token: `bot-${name}`, name }));
  }

  /** A connection like the real one, for one of the three screens. */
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

/** After a click on the phone the keys belong to the control screen again, except for sliding a price. */
const release = (e: MouseEvent) => {
  const at = document.activeElement;
  if (e.detail > 0 && at instanceof HTMLElement && at.getAttribute('type') !== 'range') setTimeout(() => at.blur());
};

type Tab = 'control' | 'big' | 'phone';
const TABS: readonly Tab[] = ['control', 'big', 'phone'];

/** The three screens of a game on one page, without a server: one person is the game master, the room and a player. */
export function Demo() {
  const theatre = useMemo(() => new Theatre(startLang()), []);
  useEffect(() => () => theatre.close(), []);
  const control = useSession<ControlView>(theatre.connect, () => ({ t: 'host', token: TOKEN }));
  const wall = useSession<ScreenView>(theatre.connect, () => ({ t: 'watch' }));
  // One person looks at all of them, so here they always speak the same language.
  const lang = isLang(control.view?.lang) ? control.view.lang : startLang();
  const t = TEXTS[lang];
  const me = lang === 'nl' ? 'Jij' : 'You';
  const phone = useSession<PlayerView>(theatre.connect, () => ({ t: 'join', token: 'me', name: me }));
  const [tab, setTab] = useState<Tab>('control');
  usePageLang(lang);
  // Only a change is somebody's choice. The language it opens with is not, and must not
  // stop this phone from following a room later on.
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current) chooseLang(lang);
    opened.current = true;
  }, [lang]);
  const pickLang = (next: Lang) => control.send({ t: 'setup', lang: next });
  /** The game waits for this phone, but on a small screen another one may be in front. */
  const wanted = control.view?.waiting.includes(phone.view?.name ?? me) ?? false;
  const pane = (name: Tab, screen: ComponentChildren) => (
    <section class={`demo-${name}`} aria-label={t.demo[name]}>
      <h2>{t.demo[name]}</h2>
      <div onClick={name === 'phone' ? release : undefined}>{screen}</div>
    </section>
  );
  return (
    <TextContext.Provider value={t}>
      <div class={`demo show-${tab}`} lang={lang}>
        {pane('big', wall.view && <WallScreen session={wall} joinOrigin={t.demo.address} online={false} />)}
        {pane('control', control.view && <ControlScreen session={{ ...control, view: control.view }} joinOrigin={t.demo.address} online={false} lang={lang} onLang={pickLang} />)}
        {pane('phone', phone.view && <PhoneScreen session={phone} lang={lang} onLang={pickLang} />)}
        <nav class="demo-tabs">
          {TABS.map((x) => (
            <button key={x} type="button" aria-pressed={tab === x} class={x === 'phone' && wanted ? 'wanted' : ''} onClick={() => setTab(x)}>{t.demo[x]}</button>
          ))}
        </nav>
      </div>
    </TextContext.Provider>
  );
}
