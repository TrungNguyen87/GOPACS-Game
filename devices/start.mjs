// node devices/start.mjs
//
// Does the game start on this computer the way the README says, and can a group play it? Starts `npm run play`, looks at
// every page, lets ten automatic players join, and leads them by hand up to the meter of the first round.
import { spawn, spawnSync } from 'node:child_process';

const AT = 'http://localhost:8787';
const t0 = Date.now(), good = [];
const check = (what, ok, more = '') => { good.push(Boolean(ok)); console.log(((Date.now() - t0) / 1000).toFixed(1).padStart(6), ok ? 'good ' : 'WRONG', what, more); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (test, ms) => { for (const t = Date.now(); Date.now() - t < ms; await sleep(200)) { try { const v = await test(); if (v) return v; } catch { /* not yet */ } } return null; };
let said = '';
const windows = process.platform === 'win32', running = [];
const start = (command) => { const p = spawn(command, { shell: true, detached: !windows, stdio: ['ignore', 'pipe', 'pipe'] }); for (const s of [p.stdout, p.stderr]) s.on('data', (d) => (said += d)); running.push(p); };
// The programs that a command starts have to stop as well, otherwise the game keeps running in the background.
const stop = (code) => {
  for (const { pid } of running) { if (windows) spawnSync('taskkill', ['/pid', String(pid), '/T', '/F']); else try { process.kill(-pid); } catch { /* already gone */ } }
  process.exit(code);
};

console.log(process.platform, process.version, process.cwd());
start('npm run play');
const info = await until(async () => (await fetch(`${AT}/api/info`)).json(), 120_000);
check('npm run play starts the game', info, JSON.stringify(info));
check('the window says where to open it', await until(() => said.includes(`http://localhost:8787`), 10_000));
if (!info) { console.log(said.slice(-3000)); stop(1); }

const { code, hostToken } = await (await fetch(`${AT}/api/rooms`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ lang: 'nl' }) })).json();
check('a game can be opened', code, code);
for (const path of ['/', `/${code}`, `/host/${code}`, `/screen/${code}`, '/demo']) {
  const r = await fetch(AT + path); const text = await r.text();
  const script = /src="(\/assets\/[^"]+\.js)"/.exec(text)?.[1];
  check(`page ${path}`, r.ok && script && (await fetch(AT + script)).ok, script);
}
for (const [path, words] of [['/players', 'guide for players'], ['/spelers', 'handleiding voor spelers'], ['/game-master', 'guide for the game master'], ['/spelleider', 'handleiding voor de spelleider']]) {
  const r = await fetch(AT + path); const text = await r.text();
  const pictures = [...text.matchAll(/<img src="([^"]+)"/g)].map((m) => m[1]);
  check(`page ${path}`, r.ok && text.includes(words) && pictures.length > 0 && (await Promise.all(pictures.map((p) => fetch(AT + p)))).every((p) => p.ok), `${pictures.length} picture(s)`);
}

start(`npm run crowd -- ${AT} ${code} 10`);
let view = null;
const ws = new WebSocket(`${AT.replace('http', 'ws')}/ws/${code}`);
ws.onmessage = ({ data }) => { if (data === 'pong') return; const m = JSON.parse(data); if (m.t === 'view') view = m.view; };
ws.onopen = () => { ws.send(JSON.stringify({ t: 'host', token: hostToken })); setInterval(() => ws.send('ping'), 15_000); };
check('ten players join', await until(() => view?.people.filter((p) => p.online).length === 10, 30_000), `${view?.people.length}`);
const seen = [];
for (const began = Date.now(); view?.at !== 'result:evening/show' && Date.now() - began < 240_000;) {
  const { at } = view;
  if (seen.at(-1) !== at) seen.push(at);
  // Time for the players to do something. Whoever leads too fast sees nobody answer.
  await until(() => view.at !== at || view.over || (view.done?.of > 0 && view.waiting.length === 0), view.endsAt === null ? 400 : view.kind === 'auction' ? 12_000 : 5_000);
  if (view.at === at) ws.send(JSON.stringify({ t: 'next', at }));
  await until(() => view.at !== at || view.over, 2_000);
}
check('the first round is played up to the meter', view?.at === 'result:evening/show', `${seen.length} steps: ${seen.slice(-4).join(', ')}`);
check('the players have bid and delivered', view?.outcome?.metered > 0, JSON.stringify({ ok: view?.outcome?.ok, promised: view?.outcome?.promised, metered: view?.outcome?.metered }));
console.log(good.every(Boolean) ? 'EVERYTHING IS GOOD' : 'SOMETHING IS WRONG');
if (!good.every(Boolean)) console.log(said.slice(-3000));
stop(good.every(Boolean) ? 0 : 1);
