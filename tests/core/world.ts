import { actsFor, type Style } from '../../src/core/bots';
import type { ClientMsg, ServerMsg } from '../../src/core/protocol';
import type { Random } from '../../src/core/random';
import { Room } from '../../src/core/room';
import { RoomRunner, type Actor } from '../../src/core/runner';
import type { State } from '../../src/core/state';
import type { HostView, PlayerView } from '../../src/core/view';

/** A socket as the server sees it, plus what the screen behind it last received. */
export class Screen<View> {
  view: View | null = null;
  refused: string | null = null;
  gone = false;
  closed = false;
  views = 0;
  actor: Actor | null = null;
  onView: ((view: View) => void) | null = null;

  constructor(readonly world: World) {}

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

/** The outside world with a clock that we turn ourselves. */
export class World {
  now = 1_000_000;
  runner!: RoomRunner<AnyScreen>;
  saved = '';
  saves = 0;
  readonly screens = new Set<AnyScreen>();
  private timers: { at: number; run: () => void; wake: boolean }[] = [];

  constructor() {
    this.start(Room.create({ code: 'KVTM', hostToken: 'host-secret', lang: 'en', now: this.now }));
    this.saved = this.runner.room.serialise();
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
      identify: (screen, actor) => {
        screen.actor = actor;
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
    for (const screen of this.screens) if (!screen.closed) this.runner.attach(screen, screen.actor);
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

  open<View extends HostView | PlayerView>(): Screen<View> {
    const screen = new Screen<View>(this);
    this.screens.add(screen);
    this.runner.attach(screen, null);
    return screen;
  }

  host(): Screen<HostView> {
    const screen = this.open<HostView>();
    screen.send({ t: 'host', token: 'host-secret' });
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
    for (const { after, msg } of actsFor(view, random, style, world.now)) world.at(after, () => screen.send(msg));
  };
  if (screen.view) screen.onView(screen.view);
}

/** The facilitator goes on, waiting for clocks where there are any, until a moment is reached. */
export function goTo(world: World, host: Screen<HostView>, at: string): void {
  if (!host.view) world.pass(200);
  for (let i = 0; i < 400; i++) {
    if (host.view!.at === at) return;
    const { at: before, endsAt } = host.view!;
    if (endsAt !== null) {
      // Exactly to the end of the clock, so that tests can count from the start of a step.
      world.pass(Math.max(1, endsAt - world.now));
      world.pass(130);
    } else {
      host.send({ t: 'next', at: before });
      world.pass(130);
    }
  }
  throw new Error(`never reached ${at}`);
}

/** Lets the facilitator click through the whole game. `each` sees every new moment. */
export function playThrough(world: World, host: Screen<HostView>, each?: (view: HostView) => void): HostView[] {
  const seen: HostView[] = [];
  for (let clicks = 0; clicks < 400; clicks++) {
    const view = host.view!;
    seen.push(view);
    each?.(view);
    if (view.kind === 'reality') return seen;
    const before = view.at;
    if (view.endsAt !== null) {
      // Wait for the clock like a real facilitator; it always ends.
      for (let s = 0; s < 200 && host.view!.at === before; s++) world.pass(1000);
    } else {
      world.pass(3000);
      host.send({ t: 'next', at: host.view!.at });
      world.pass(200);
    }
    if (host.view!.at === before) throw new Error(`stuck at ${before}`);
  }
  throw new Error('the game does not end');
}
