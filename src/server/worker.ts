import { DurableObject } from 'cloudflare:workers';
export interface Env { ROOMS: DurableObjectNamespace<GameRoom>; ASSETS: Fetcher }
export class GameRoom extends DurableObject<Env> {
  async fetch(req: Request): Promise<Response> {
    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1], ['probe']);
    await this.ctx.storage.setAlarm(Date.now() + 500);
    return new Response(null, { status: 101, webSocket: pair[0] });
  }
  async webSocketMessage(ws: WebSocket, m: string | ArrayBuffer) { for (const s of this.ctx.getWebSockets()) s.send('echo:' + m); }
  async alarm() { for (const s of this.ctx.getWebSockets()) s.send('alarm'); }
}
export default {
  async fetch(req, env) {
    const u = new URL(req.url);
    if (u.pathname.startsWith('/ws/')) return env.ROOMS.get(env.ROOMS.idFromName('x')).fetch(req);
    return new Response('api ' + u.pathname);
  },
} satisfies ExportedHandler<Env>;
