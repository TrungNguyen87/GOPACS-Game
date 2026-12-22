import { parseClientMsg, type ClientMsg, type ServerMsg } from './protocol';
import type { Room } from './room';

/** `host`, or the public id of a player. */
export type Actor = string;
export const HOST: Actor = 'host';

/**
 * Everything the room needs from the outside world. The Durable Object, the browser-only
 * demo and the tests each supply their own version, so they all run the same game.
 */
export interface RoomIO<Conn> {
  now(): number;
  send(conn: Conn, data: string): void;
  /** Close for good: the client must not reconnect. */
  close(conn: Conn): void;
  /** Remember who is behind a connection, also when the server sleeps in between. */
  identify(conn: Conn, actor: Actor): void;
  save(): void;
  /** Ask to be woken (`onWake`) at this time. Replaces the previous request. */
  wakeAt(time: number): void;
  /** Run once after a short pause; used to bundle bursts of updates. */
  later(ms: number, run: () => void): void;
}

/** The big screen is sent at most this often, however many phones talk at once. */
const HOST_PAUSE_MS = 120;
/** A person cannot do more than this; a broken or hostile phone can. */
const MAX_MESSAGES = 40;
const MESSAGE_WINDOW_MS = 2000;

interface Line {
  actor: Actor | null;
  /** Last view sent, to leave out updates that change nothing for this screen. */
  sent: string;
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
  private hostSentAt = 0;
  private hostWaiting = false;

  constructor(
    readonly room: Room,
    private readonly io: RoomIO<Conn>,
  ) {}

  /** A connection opened, or was found again after the server slept. */
  attach(conn: Conn, actor: Actor | null): void {
    this.lines.set(conn, { actor, sent: '', windowStart: 0, messages: 0 });
    if (actor !== null && actor !== HOST) this.room.setOnline(actor, true, this.io.now());
  }

  onMessage(conn: Conn, raw: unknown): void {
    const line = this.lines.get(conn);
    const now = this.io.now();
    if (!line || !this.mayTalk(line, now)) return;
    const msg = parseClientMsg(raw);
    if (!msg) return;
    this.room.tick(now);
    if (msg.t === 'host' || msg.t === 'join') {
      // One connection is one screen: it cannot fill the room with players.
      if (line.actor === null) this.onHello(conn, line, msg, now);
    } else if (line.actor !== null) this.room.handle(line.actor, msg, now);
    this.afterChange();
  }

  onClose(conn: Conn): void {
    const actor = this.lines.get(conn)?.actor;
    this.lines.delete(conn);
    if (!actor || actor === HOST) return;
    const now = this.io.now();
    this.room.tick(now);
    if (![...this.lines.values()].some((l) => l.actor === actor)) this.room.setOnline(actor, false, now);
    this.afterChange();
  }

  onWake(): void {
    this.wake = undefined;
    this.room.tick(this.io.now());
    this.afterChange();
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
    const result = msg.t === 'host' ? this.room.helloHost(msg.token) : this.room.helloPlayer(msg, now);
    if ('error' in result) {
      this.reply(conn, { t: 'refused', why: result.error });
      return;
    }
    line.actor = result.actor;
    line.sent = '';
    this.io.identify(conn, result.actor);
    if (result.actor !== HOST) this.room.setOnline(result.actor, true, now);
    this.room.touch(result.actor);
  }

  private afterChange(): void {
    const changes = this.room.takeChanges();
    if (changes) {
      let host = false;
      for (const [conn, line] of this.lines) {
        if (line.actor === null) continue;
        if (line.actor === HOST) host = true;
        else if (!this.room.hasPlayer(line.actor)) {
          this.reply(conn, { t: 'refused', why: 'removed' });
          this.io.close(conn);
          this.lines.delete(conn);
        } else if (changes.all || changes.who.has(line.actor)) this.sendView(conn, line);
      }
      if (host) this.hostSoon();
      if (changes.save) this.io.save();
    }
    const wake = this.room.nextWakeAt();
    if (wake !== this.wake) {
      this.wake = wake;
      this.io.wakeAt(wake);
    }
  }

  private hostSoon(): void {
    if (this.hostWaiting) return;
    const pause = this.hostSentAt + HOST_PAUSE_MS - this.io.now();
    if (pause <= 0) {
      this.sendHost();
      return;
    }
    this.hostWaiting = true;
    this.io.later(pause, () => {
      this.hostWaiting = false;
      this.sendHost();
    });
  }

  private sendHost(): void {
    this.hostSentAt = this.io.now();
    for (const [conn, line] of this.lines) if (line.actor === HOST) this.sendView(conn, line);
  }

  private sendView(conn: Conn, line: Line): void {
    const view = JSON.stringify(this.room.view(line.actor!));
    if (line.sent === view) return;
    line.sent = view;
    // Assembled by hand so that the clock is not part of the comparison above.
    this.io.send(conn, `{"t":"view","now":${this.io.now()},"view":${view}}`);
  }

  private reply(conn: Conn, msg: ServerMsg): void {
    this.io.send(conn, JSON.stringify(msg));
  }
}
