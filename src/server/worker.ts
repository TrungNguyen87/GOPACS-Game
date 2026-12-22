import { makeRoomCode, makeToken, normaliseRoomCode } from '../core/ids';
import { summariseOfferings } from '../core/reality';

export { GameRoom } from './gameroom';

const OFFERINGS = 'https://api.gopacs-services.eu/auctions/v1/offerings';

export default {
  async fetch(request, env, ctx): Promise<Response> {
    const url = new URL(request.url);
    const [, area, name, extra] = url.pathname.split('/');

    if (area === 'ws' && name !== undefined && extra === undefined) {
      const code = normaliseRoomCode(name);
      return code ? roomStub(env, code).fetch(request) : notFound();
    }
    if (area === 'api' && extra === undefined) {
      if (name === 'rooms' && request.method === 'POST') return openRoom(request, env);
      if (name === 'info' && request.method === 'GET') {
        return Response.json({ joinOrigin: env.JOIN_ORIGIN ?? url.origin, needsKey: Boolean(env.HOST_KEY) });
      }
      if (name === 'reality' && request.method === 'GET') return reality(url, ctx);
    }
    if (area === 'api' && name === 'rooms' && extra !== undefined && request.method === 'GET') {
      const code = normaliseRoomCode(extra);
      const info = code && (await roomStub(env, code).info());
      return info ? Response.json(info) : notFound();
    }
    return notFound();
  },
} satisfies ExportedHandler<Env>;

/** Rooms hold the names of players, so they live and stay in the EU. */
function roomStub(env: Env, code: string) {
  let rooms = env.ROOMS;
  try {
    rooms = env.ROOMS.jurisdiction('eu');
  } catch {
    // `wrangler dev` has no regions: there everything is on this computer.
  }
  return rooms.getByName(code);
}

function notFound(): Response {
  return Response.json({ error: 'not found' }, { status: 404 });
}

async function openRoom(request: Request, env: Env): Promise<Response> {
  const body = (await request.json().catch(() => ({}))) as { lang?: unknown; key?: unknown };
  if (env.HOST_KEY && body.key !== env.HOST_KEY) return Response.json({ error: 'key' }, { status: 403 });
  const random = () => crypto.getRandomValues(new Uint32Array(1))[0]! / 2 ** 32;
  const hostToken = makeToken();
  // Around 50,000 codes exist and rooms live for a day, so a clash is rare; ten in a row means something else is wrong.
  for (let attempt = 0; attempt < 10; attempt++) {
    const code = makeRoomCode(random);
    const opened = await roomStub(env, code).open({
      code,
      hostToken,
      seed: Math.floor(random() * 2 ** 32),
      lang: body.lang === 'nl' ? 'nl' : 'en',
    });
    if (opened) return Response.json({ code, hostToken });
  }
  return Response.json({ error: 'no free code' }, { status: 503 });
}

/** Live figures of the real GOPACS Auctions, kept for an hour. The client has a dated copy for when this fails. */
async function reality(url: URL, ctx: ExecutionContext): Promise<Response> {
  const cache = await caches.open('reality');
  const key = new Request(`${url.origin}/api/reality`);
  const hit = await cache.match(key);
  if (hit) return hit;
  try {
    const answer = await fetch(OFFERINGS, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(5000) });
    const summary = answer.ok ? summariseOfferings(await answer.json(), new Date().toISOString().slice(0, 10)) : null;
    if (summary) {
      const response = Response.json(summary, { headers: { 'Cache-Control': 'public, max-age=3600' } });
      ctx.waitUntil(cache.put(key, response.clone()));
      return response;
    }
  } catch {
    // Offline classroom, slow API or a changed format: fall through.
  }
  return Response.json({ error: 'unavailable' }, { status: 503 });
}
