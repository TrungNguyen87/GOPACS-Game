import { parseClientMsg, type ClientMsg, type ServerMsg } from './protocol';
import { isHost, SCREEN, type Actor, type Room } from './room';
import type { ScreenStatus } from './view';

/** What a big screen last told about itself. */
export type Seen = Omit<ScreenStatus, 'n'>;

/** Who is behind a connection. Small enough to keep with the socket while the server sleeps. */
export interface Who {
  actor: Actor;
  seen?: Seen;
}

const isPerson = (actor: Actor | null): actor is Actor => actor !== null && actor !== SCREEN && !isHost(actor);

/**
 * Everything the room needs from the outside world. The Durable Object, the browser-only
 * demo and the tests each supply their own version, so they all run the same game.
 */
export interface RoomIO<Conn> {
  now(): number;
  send(conn: Conn, data: string): void;
  /** Close for good: the client must not reconnect. */
  close(conn: Conn): void;
  /** Time of the last heartbeat, which does not reach the room itself; 0 when there was none. Without this, no connection is ever given up. */
  beat?(conn: Conn): number;
  /** Close a connection that has given up; whoever is still there can come back. */
  hangUp?(conn: Conn): void;
  /** Remember who is behind a connection, also when the server sleeps in between. */
  identify(conn: Conn, who: Who): void;
  save(): void;
  /** Ask to be woken (`onWake`) at this time. Replaces the previous request. */
  wakeAt(time: number): void;
  /** Run once after a short pause; used to bundle bursts of updates. */
  later(ms: number, run: () => void): void;
}

/** The big screen and the control screen are sent at most this often, however many phones talk at once. */
const WALL_PAUSE_MS = 120;
/** And all phones together, when only the last price has changed. */
const CROWD_PAUSE_MS = 1500;
/** Anybody who knows the code can open a big screen; one classroom never needs this many. */
export const MAX_SCREENS = 20;
/** A person cannot do more than this; a broken or hostile phone can. */
const MAX_MESSAGES = 40;
const MESSAGE_WINDOW_MS = 2000;
/** Every screen gives a sign of life each 15 seconds, or each minute when its browser saves power in the background. */
const SILENT_MS = 90_000;
const LISTEN_EVERY_MS = 5000;

interface Line {
  actor: Actor | null;
  /** Only of a big screen. */
  seen: Seen | null;
  /** Last view sent, to leave out updates that change nothing for this screen. */
  sent: string;
  /** When it last said something, apart from the heartbeat. */
  heard: number;
  windowStart: number;
  messages: number;
}

/**
 * Connects sockets to one room: who is who, who needs a new view, when to wake up.
 * Every update is a complete view for one actor, so a client that missed messages is
 * correct again after the next one, and there is nothing to merge or replay.
 */
export class RoomRunner<Conn> {
  private readonly lines = new Map<Conn, Line>();
  private wake: number | undefined;
  private listened = 0;
  private readonly wall: Throttle;
  private readonly crowd: Throttle;

  constructor(
    readonly room: Room,
    private readonly io: RoomIO<Conn>,
  ) {
    this.wall = new Throttle(io, WALL_PAUSE_MS, () => this.sendWall());
    this.crowd = new Throttle(io, CROWD_PAUSE_MS, () => this.sendCrowd());
  }

  /** A connection opened, or was found again after the server slept. */
  attach(conn: Conn, who: Who | null): void {
    const heard = (who && this.io.beat?.(conn)) || this.io.now();
    this.lines.set(conn, { actor: who?.actor ?? null, seen: who?.seen ?? null, sent: '', heard, windowStart: 0, messages: 0 });
    if (!who) return;
    if (isPerson(who.actor)) this.room.setOnline(who.actor, true, this.io.now());
    else this.countScreens();
  }

  onMessage(conn: Conn, raw: unknown): void {
    const line = this.lines.get(conn);
    const now = this.io.now();
    if (!line || !this.mayTalk(line, now)) return;
    line.heard = now;
    const msg = parseClientMsg(raw);
    if (!msg) return;
    this.dropSilent(now);
    this.room.tick(now);
    if (msg.t === 'watch') {
      if (line.actor === null) this.onWatch(conn, line);
    } else if (msg.t === 'seen') {
      if (line.actor === SCREEN) this.onSeen(conn, line, msg);
    } else if (msg.t === 'host' || msg.t === 'join') {
      // One connection is one screen: it cannot fill the room with players.
      if (line.actor === null) this.onHello(conn, line, msg, now);
    } else if (line.actor !== null) this.room.handle(line.actor, msg, now);
    this.afterChange();
  }

  onClose(conn: Conn): void {
    // What was over before this moment, somebody still did.
    this.room.tick(this.io.now());
    this.forget(conn);
    this.afterChange();
  }

  /** Nobody is behind this connection any more. The same person can still have another one. */
  private forget(conn: Conn): void {
    const actor = this.lines.get(conn)?.actor;
    this.lines.delete(conn);
    if (!actor) return;
    if (!isPerson(actor)) this.countScreens();
    else if (![...this.lines.values()].some((l) => l.actor === actor)) this.room.setOnline(actor, false, this.io.now());
  }

  onWake(): void {
    this.wake = undefined;
    const now = this.io.now();
    this.dropSilent(now);
    this.room.tick(now);
    this.afterChange();
  }

  /**
   * A phone that falls asleep or walks out of the Wi-Fi says no goodbye, and its connection can
   * stay open for minutes. Nobody should wait for it, and the computer should take over. This has to
   * come before the clock: it was gone long before the time ran out, so the computer still plays for it.
   */
  private dropSilent(now: number): void {
    const { beat, hangUp } = this.io;
    if (!beat || now < this.listened + LISTEN_EVERY_MS) return;
    this.listened = now;
    const silent = [...this.lines].filter(([conn, line]) => now - Math.max(line.heard, beat(conn)) > SILENT_MS);
    for (const [conn] of silent) {
      hangUp?.(conn);
      this.forget(conn);
    }
  }

  /** Close every connection, for example because the room is deleted. */
  shutDown(): void {
    for (const conn of this.lines.keys()) {
      this.reply(conn, { t: 'gone' });
      this.io.close(conn);
    }
    this.lines.clear();
  }

  private mayTalk(line: Line, now: number): boolean {
    if (now - line.windowStart > MESSAGE_WINDOW_MS) {
      line.windowStart = now;
      line.messages = 0;
    }
    return ++line.messages <= MAX_MESSAGES;
  }

  private onHello(conn: Conn, line: Line, msg: Extract<ClientMsg, { t: 'host' | 'join' }>, now: number): void {
    const result = msg.t === 'host' ? this.room.helloHost(msg, now) : this.room.helloPlayer(msg, now);
    if ('error' in result) {
      this.reply(conn, { t: 'refused', why: result.error });
      return;
    }
    this.identify(conn, line, { actor: result.actor });
    if (isHost(result.actor)) this.countScreens();
    else this.room.setOnline(result.actor, true, now);
    this.room.touch(result.actor);
  }

  private onWatch(conn: Conn, line: Line): void {
    if (this.count((l) => l.actor === SCREEN) >= MAX_SCREENS) {
      this.reply(conn, { t: 'refused', why: 'full' });
      return;
    }
    this.identify(conn, line, { actor: SCREEN });
    this.countScreens();
    this.room.touch(SCREEN);
  }

  private onSeen(conn: Conn, line: Line, { at, visible, full, sound }: Extract<ClientMsg, { t: 'seen' }>): void {
    line.seen = { at, visible, full, sound };
    this.io.identify(conn, { actor: SCREEN, seen: line.seen });
    this.countScreens();
  }

  private identify(conn: Conn, line: Line, who: Who): void {
    line.actor = who.actor;
    line.sent = '';
    this.io.identify(conn, who);
  }

  private count(test: (line: Line) => boolean): number {
    return [...this.lines.values()].filter(test).length;
  }

  /**
   * The game master cannot see the big screen, so the control screen says what is on it.
   * Anybody with the code can open one on a laptop, so the one counts that somebody has put
   * at full screen with sound.
   */
  private countScreens(): void {
    const seen = [...this.lines.values()].flatMap((l) => (l.actor === SCREEN && l.seen ? [l.seen] : []));
    const weight = (x: Seen) => (x.full ? 4 : 0) + (x.sound ? 2 : 0) + (x.visible ? 1 : 0);
    const main = seen.sort((a, b) => weight(b) - weight(a))[0] ?? { at: null, visible: false, full: false, sound: false };
    this.room.setScreens({ n: this.count((l) => l.actor === SCREEN), ...main }, this.count((l) => isHost(l.actor)));
  }

  private afterChange(): void {
    const changes = this.room.takeChanges();
    if (changes) {
      for (const [conn, line] of this.lines) {
        if (line.actor === null) continue;
        if (!this.room.knows(line.actor)) {
          this.reply(conn, { t: 'refused', why: isHost(line.actor) ? 'token' : 'removed' });
          this.io.close(conn);
          this.lines.delete(conn);
          this.countScreens();
        } else if (isPerson(line.actor) && (changes.all || changes.who.has(line.actor))) this.sendView(conn, line);
      }
      this.wall.soon();
      if (changes.crowd && !changes.all) this.crowd.soon();
      if (changes.save) this.io.save();
    }
    const wake = this.room.nextWakeAt(this.io.now());
    if (wake !== this.wake) {
      this.wake = wake;
      this.io.wakeAt(wake);
    }
  }

  /** The control screens and the big screens; all big screens get the same. */
  private sendWall(): void {
    let big: string | undefined;
    for (const [conn, line] of this.lines) {
      if (line.actor === SCREEN) this.sendView(conn, line, (big ??= JSON.stringify(this.room.view(SCREEN))));
      else if (isHost(line.actor)) this.sendView(conn, line);
    }
  }

  private sendCrowd(): void {
    for (const [conn, line] of this.lines) if (isPerson(line.actor) && this.room.knows(line.actor)) this.sendView(conn, line);
  }

  private sendView(conn: Conn, line: Line, view = JSON.stringify(this.room.view(line.actor!))): void {
    if (line.sent === view) return;
    line.sent = view;
    // Assembled by hand so that the clock is not part of the comparison above.
    this.io.send(conn, `{"t":"view","now":${this.io.now()},"view":${view}}`);
  }

  private reply(conn: Conn, msg: ServerMsg): void {
    this.io.send(conn, JSON.stringify(msg));
  }
}

/** Runs something at once, but never more often than once per pause; the last call always counts. */
class Throttle {
  private ranAt = Number.NEGATIVE_INFINITY;
  private waiting = false;

  constructor(
    private readonly io: Pick<RoomIO<unknown>, 'now' | 'later'>,
    private readonly pause: number,
    private readonly run: () => void,
  ) {}

  soon(): void {
    if (this.waiting) return;
    const wait = this.ranAt + this.pause - this.io.now();
    if (wait <= 0) {
      this.now();
      return;
    }
    this.waiting = true;
    this.io.later(wait, () => {
      this.waiting = false;
      this.now();
    });
  }

  private now(): void {
    this.ranAt = this.io.now();
    this.run();
  }
}
