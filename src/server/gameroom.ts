import { DurableObject } from 'cloudflare:workers';
import { Room, type NewRoom } from '../core/room';
import { RoomRunner, type Who } from '../core/runner';

/** Longer waits are left to the alarm, so that a quiet room can be put to sleep. */
const EXACT_TIMER_MS = 120_000;

/**
 * One game room. The object holds the only copy of the game, handles one message at a
 * time, and stores the game after every change. It may be put to sleep between messages
 * without anybody noticing: sockets stay open, and the constructor picks up the thread.
 */
export class GameRoom extends DurableObject<Env> {
  private runner: RoomRunner<WebSocket> | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    // Answered by the runtime itself, so heartbeats do not wake the object.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    const saved = ctx.storage.kv.get<string>('room');
    const room = saved === undefined ? null : Room.restore(saved);
    if (room) this.start(room);
    // From before an update: nobody can play it any more, and there are names in it.
    else if (saved !== undefined) void ctx.blockConcurrencyWhile(() => ctx.storage.deleteAll());
  }

  /** Create the room. False when this code is in use. */
  open(options: Omit<NewRoom, 'now'>): boolean {
    if (this.runner) return false;
    const room = Room.create({ ...options, now: Date.now() });
    this.ctx.storage.kv.put('room', room.serialise());
    this.start(room);
    this.runner!.onWake();
    return true;
  }

  /** What a phone may know before it has joined. */
  info(): { lang: string; full: boolean } | null {
    return this.runner?.room.publicInfo() ?? null;
  }

  override async fetch(request: Request): Promise<Response> {
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server);
    if (this.runner) {
      this.runner.attach(server, null);
    } else {
      server.send(JSON.stringify({ t: 'refused', why: 'no-room' }));
      server.close(4000, 'no such room');
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  override webSocketMessage(ws: WebSocket, data: string | ArrayBuffer): void {
    this.runner?.onMessage(ws, data);
  }

  override webSocketClose(ws: WebSocket, code: number, reason: string): void {
    // A sleeping object has to finish the closing handshake itself; without this the
    // phone waits ten seconds. Codes such as 1006 may be received but not sent.
    const sendable = code >= 1000 && code < 5000 && ![1004, 1005, 1006, 1015].includes(code);
    if (sendable) ws.close(code, reason);
    else ws.close();
    this.runner?.onClose(ws);
  }

  override webSocketError(ws: WebSocket): void {
    this.runner?.onClose(ws);
  }

  override alarm(): void {
    if (!this.runner) return;
    if (this.runner.room.expired(Date.now())) {
      this.runner.shutDown();
      this.runner = null;
      clearTimeout(this.timer);
      void this.ctx.storage.deleteAll();
      return;
    }
    this.runner.onWake();
  }

  private start(room: Room): void {
    const { storage } = this.ctx;
    this.runner = new RoomRunner<WebSocket>(room, {
      now: () => Date.now(),
      send(ws, data) {
        try {
          ws.send(data);
        } catch {
          // The phone just left; its close event follows.
        }
      },
      close: (ws) => ws.close(4000, 'removed'),
      beat: (ws) => this.ctx.getWebSocketAutoResponseTimestamp(ws)?.getTime() ?? 0,
      hangUp: (ws) => ws.close(4001, 'silent'),
      identify: (ws, who) => ws.serializeAttachment(who),
      save: () => storage.kv.put('room', room.serialise()),
      wakeAt: (time) => {
        clearTimeout(this.timer);
        // The alarm also works after a restart; the timer is exact as long as we are awake.
        void storage.setAlarm(time);
        const wait = time - Date.now();
        if (wait < EXACT_TIMER_MS) this.timer = setTimeout(() => this.runner?.onWake(), Math.max(0, wait));
      },
      later: (ms, run) => void setTimeout(run, ms),
    });
    const sockets = this.ctx.getWebSockets();
    for (const ws of sockets) this.runner.attach(ws, ws.deserializeAttachment() as Who | null);
    // After a sleep they are all still there; after a crash there are none.
    if (sockets.length === 0) room.expectAll();
  }
}
