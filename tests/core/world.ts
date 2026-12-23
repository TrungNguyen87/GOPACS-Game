import { actsFor, perform, type Style } from '../../src/core/bots';
import { timeLeft } from '../../src/client/control/next';
import type { ClientMsg, ServerMsg } from '../../src/core/protocol';
import type { Random } from '../../src/core/random';
import { Room, type Actor } from '../../src/core/room';
import { RoomRunner, type Who } from '../../src/core/runner';
import type { Parts } from '../../src/core/script';
import type { State } from '../../src/core/state';
import type { ControlView, PlayerView, ScreenView } from '../../src/core/view';

/** A socket as the server sees it, plus what the screen behind it last received. */
export class Screen<View> {
  view: View | null = null;
  refused: string | null = null;
  gone = false;
  closed = false;
  /** The last sign of life, when the phone has fallen asleep without closing its connection. */
  asleepSince: number | null = null;
  views = 0;
  who: Who | null = null;
  onView: ((view: View) => void) | null = null;

  constructor(readonly world: World) {}

  get actor(): Actor | null {
    return this.who?.actor ?? null;
  }

  send(msg: ClientMsg | Record<string, unknown> | string): void {
    if (!this.closed) this.world.runner.onMessage(this, typeof msg === 'string' ? msg : JSON.stringify(msg));
  }

  receive(data: string): void {
    const msg = JSON.parse(data) as ServerMsg;
    if (msg.t === 'refused') this.refused = msg.why;
    else if (msg.t === 'gone') this.gone = true;
    else {
      this.view = msg.view as View;
      this.views++;
      this.onView?.(this.view);
    }
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.world.runner.onClose(this);
  }
}

// The world does not care which kind of screen it is talking to.
type AnyScreen = Screen<any>;

/** Every round and every question. */
export const ALL: Parts = { tennet: true, sunday: true, frost: true, clouds: true, check: true, talk: true };

/** The outside world with a clock that we turn ourselves. */
export class World {
  now = 1_000_000;
  runner!: RoomRunner<AnyScreen>;
  saved = '';
  saves = 0;
  readonly screens = new Set<AnyScreen>();
  private timers: { at: number; run: () => void; wake: boolean }[] = [];

  constructor(parts: Partial<Parts> = {}) {
    const room = Room.create({ code: 'KVTM', hostToken: 'host-secret', lang: 'en', now: this.now });
    room.handle('host:1', { t: 'setup', parts }, this.now);
    this.start(room);
    this.saved = room.serialise();
  }

  private start(room: Room): void {
    this.runner = new RoomRunner<AnyScreen>(room, {
      now: () => this.now,
      send: (screen, data) => {
        if (!screen.closed) screen.receive(data);
      },
      close: (screen) => {
        screen.closed = true;
      },
      beat: (screen) => screen.asleepSince ?? this.now,
      hangUp: (screen) => {
        screen.closed = true;
      },
      identify: (screen, who) => {
        screen.who = who;
      },
      save: () => {
        this.saved = room.serialise();
        this.saves++;
      },
      wakeAt: (at) => {
        this.timers = this.timers.filter((t) => !t.wake);
        this.timers.push({ at, wake: true, run: () => this.runner.onWake() });
      },
      later: (ms, run) => {
        this.timers.push({ at: this.now + ms, run, wake: false });
      },
    });
  }

  /** The server restarts: only what was saved is left, plus the open sockets. */
  restart(): void {
    this.timers = this.timers.filter((t) => t.wake);
    this.start(Room.restore(this.saved)!);
    for (const screen of this.screens) if (!screen.closed) this.runner.attach(screen, screen.who);
  }

  /** The server crashes: the connections are lost as well, and every phone has to come back by itself. */
  crash(): void {
    for (const screen of this.screens) screen.closed = true;
    this.screens.clear();
    this.restart();
    this.runner.room.expectAll();
  }

  get state(): State {
    return JSON.parse(this.runner.room.serialise()) as State;
  }

  at(ms: number, run: () => void): void {
    this.timers.push({ at: this.now + ms, run, wake: false });
  }

  /** Turns the clock, running everything that falls due on the way. */
  pass(ms: number): void {
    const end = this.now + ms;
    for (;;) {
      const next = this.timers.reduce<(typeof this.timers)[number] | null>((a, b) => (a && a.at <= b.at ? a : b), null);
      if (!next || next.at > end) break;
      this.timers.splice(this.timers.indexOf(next), 1);
      this.now = Math.max(this.now, next.at);
      next.run();
    }
    this.now = end;
  }

  open<View extends ControlView | ScreenView | PlayerView>(): Screen<View> {
    const screen = new Screen<View>(this);
    this.screens.add(screen);
    this.runner.attach(screen, null);
    return screen;
  }

  /** A control screen: with the token of who started the game, or of another device with the key it was lent. */
  host(token = 'host-secret', key?: string): Screen<ControlView> {
    const screen = this.open<ControlView>();
    screen.send({ t: 'host', token, ...(key ? { key } : {}) });
    return screen;
  }

  /** A big screen: nobody asks it for a key. It tells what it shows, like the real one. */
  wall(status = { visible: true, full: true, sound: true }): Screen<ScreenView> {
    const screen = this.open<ScreenView>();
    let told = '';
    screen.onView = ({ at }) => {
      if (at === told) return;
      told = at;
      this.at(50, () => screen.send({ t: 'seen', at, ...status }));
    };
    screen.send({ t: 'watch' });
    return screen;
  }

  join(name: string, token = `token-${name}`): Screen<PlayerView> {
    const screen = this.open<PlayerView>();
    screen.send({ t: 'join', token, name });
    return screen;
  }
}

/** Plays by itself: reacts to every new moment like a person with a phone would. */
export function autoplay(screen: Screen<PlayerView>, random: Random, style: Style): void {
  let done = '';
  const { world } = screen;
  screen.onView = (view) => {
    if (done === view.at) return;
    done = view.at;
    for (const act of actsFor(view, random, style, world.now)) world.at(act.after, () => perform(act, screen.view, view.at, (msg) => screen.send(msg)));
  };
  if (screen.view) screen.onView(screen.view);
}

/** The button "+20 s". */
export function longer(host: Screen<ControlView>): void {
  const view = host.view!;
  host.send({ t: 'longer', at: view.at, left: timeLeft(view, host.world.now) });
}

/** The end of this step: when the clock is at zero, and one press later unless it goes on by itself. */
function step(world: World, host: Screen<ControlView>): void {
  const { at, endsAt } = host.view!;
  if (endsAt !== null) {
    // Exactly to the end of the clock, so that tests can count from the start of a step.
    world.pass(Math.max(1, endsAt - world.now));
    world.pass(130);
  }
  if (host.view!.at !== at) return;
  host.send({ t: 'next', at });
  world.pass(130);
}

/** The game master goes on, giving people all the time on the clock, until a moment is reached. */
export function goTo(world: World, host: Screen<ControlView>, at: string): void {
  if (!host.view) world.pass(200);
  for (let i = 0; i < 400; i++) {
    if (host.view!.at === at) return;
    step(world, host);
  }
  throw new Error(`never reached ${at}`);
}

/** The game master walks through the whole game. `each` sees every new moment. */
export function playThrough(world: World, host: Screen<ControlView>, each?: (view: ControlView) => void): ControlView[] {
  const seen: ControlView[] = [];
  for (let i = 0; i < 400; i++) {
    const view = host.view!;
    seen.push(view);
    each?.(view);
    if (view.kind === 'reality') return seen;
    if (view.endsAt === null) world.pass(3000);
    step(world, host);
    if (host.view!.at === view.at) throw new Error(`stuck at ${view.at}`);
  }
  throw new Error('the game does not end');
}

/** Nobody touches the control screen after Start: the game goes on by itself, up to the talk at the end. */
export function watchThrough(world: World, host: Screen<ControlView>, each?: (view: ControlView) => void): ControlView[] {
  host.send({ t: 'setup', auto: true });
  host.send({ t: 'next', at: host.view!.at });
  const seen: ControlView[] = [];
  for (let s = 0; s < 6 * 3600; s++) {
    world.pass(500);
    const view = host.view!;
    if (seen.at(-1)?.at === view.at) continue;
    seen.push(view);
    each?.(view);
    if (view.kind === 'debrief') return seen;
  }
  throw new Error(`the game stops at ${host.view!.at}`);
}
