// node devices/brain.mjs <folder with photos>
//
// One player on an iPhone, up to the end of the first winter day, with real touches. A finger without a brain (see
// finger/) does what this program writes in /tmp/finger. The page tells where its buttons are and what it feels: a
// small server in between adds a spy to the page and passes everything else on. The host and the other players are
// played over bare connections.
import { execFile, spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import { networkInterfaces } from 'node:os';
import { promisify } from 'node:util';

const run = promisify(execFile);

const out = process.argv[2];
const GAME = Number(process.env.GAME ?? 8787), DOOR = Number(process.env.DOOR ?? 8700), LANG = process.env.LANGUAGE_OF_GAME ?? 'nl';
const LAN = process.env.LAN ?? Object.values(networkInterfaces()).flat().find((a) => a.family === 'IPv4' && !a.internal).address;
const UDID = process.env.UDID;
mkdirSync(out, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (test, ms = 15_000) => { const t = Date.now(); for (;;) { const v = await test(); if (v) return v; if (Date.now() - t > ms) return null; await sleep(30); } };
const t0 = Date.now(); const say = (...x) => console.log(((Date.now() - t0) / 1000).toFixed(1).padStart(6), ...x);
const report = []; const check = (what, ok, more = '') => { report.push(ok); say(ok ? 'good ' : 'WRONG', what, more); };

// ------------------------------------------------------------- the page
function spy() {
  const LOOK = ['#a', '#b', '#c', '.join-form input', '.join-form .btn', '.accept', '.choice label', '.choice input', '.hold', '.move-buttons button', '.margin button', '.margin input', '.sign-btn', '.btn.redispatch', '.done-card', '.metered li', '.metered li.ok', '.hold-panel.go', '.meet .btn', '.lost'];
  let log = [], last = '', id = Math.random().toString(36).slice(2, 5);
  const name = (e) => (e && e.tagName ? e.tagName.toLowerCase() + (typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\s+/)[0] : '') : '?');
  for (const n of ['touchstart', 'touchend', 'touchcancel', 'pointercancel', 'click', 'contextmenu', 'selectstart', 'gesturestart', 'focusin', 'submit']) addEventListener(n, (e) => { const p = e.changedTouches ? e.changedTouches[0] : e; log.push([n, name(e.target), Math.round(p.clientX ?? 0), Math.round(p.clientY ?? 0), Math.round(e.timeStamp)]); }, { capture: true, passive: true });
  document.addEventListener('selectionchange', () => { const s = String(getSelection()); if (s) log.push(['SELECTED', s.slice(0, 40), 0, 0]); });
  addEventListener('error', (e) => log.push(['ERROR', e.message, 0, 0]));
  const box = (e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map(Math.round); };
  setInterval(() => {
    const v = window.visualViewport;
    const now = { id, at: document.querySelector('.phone')?.dataset.at ?? null, view: [innerWidth, innerHeight, Math.round(v.width), Math.round(v.height), Math.round(v.offsetLeft), Math.round(v.offsetTop), v.scale], scroll: Math.round(scrollY), wide: document.documentElement.scrollWidth - innerWidth,
      text: (document.querySelector('.phone') ?? document.body ?? document.documentElement).innerText?.replace(/\s+/g, ' ').slice(0, 300),
      things: Object.fromEntries(LOOK.map((s) => [s, [...document.querySelectorAll(s)].map((e) => ({ box: box(e), off: Boolean(e.disabled), on: e.matches(':checked'), value: e.value, min: e.min, max: e.max, text: (e.innerText || '').replace(/\s+/g, ' ').slice(0, 40), class: String(e.className) }))]).filter(([, l]) => l.length)) };
    const text = JSON.stringify(now);
    if (text === last && !log.length) return;
    last = text; const events = log; log = [];
    fetch('/spy', { method: 'POST', body: JSON.stringify({ ...now, events }) }).then((r) => r.json()).then((o) => { if (o.show) document.querySelectorAll(o.show[0])[o.show[1]]?.scrollIntoView({ block: 'nearest' }); }).catch(() => { log = [...events, ...log]; last = ''; });
  }, 60);
}
let page = null, events = [], orders = [];
const server = http.createServer((q, r) => {
  if (q.url === '/raw') { r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(`<!doctype html><head><script>(${spy})()</script><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content"><style>button,label{display:block;width:300px;height:80px;margin:14px 20px;font:20px sans-serif;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}#b{touch-action:manipulation}label{position:relative;background:#ddd}label input{position:absolute;inset:0;opacity:0;width:100%;height:100%;margin:0}</style></head><body><p style="height:90px"></p><button id="a">plain</button><button id="b">manipulation</button><label><input type="radio" id="c">radio</label></body>`); return; }
  if (q.url === '/spy') { let body = ''; q.on('data', (d) => (body += d)).on('end', () => { page = JSON.parse(body); events.push(...page.events); r.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(orders.shift() ?? {})); }); return; }
  const onward = http.request({ host: '127.0.0.1', port: GAME, path: q.url, method: q.method, headers: { ...q.headers, 'accept-encoding': 'identity' } }, (a) => {
    if (!String(a.headers['content-type']).includes('text/html')) { r.writeHead(a.statusCode, a.headers); a.pipe(r); return; }
    let html = ''; a.setEncoding('utf8'); a.on('data', (d) => (html += d)).on('end', () => { const h = { ...a.headers }; for (const k of ['content-length', 'content-security-policy', 'etag', 'transfer-encoding']) delete h[k]; r.writeHead(a.statusCode, { ...h, 'cache-control': 'no-store' }).end(html.replace('<head>', `<head><script>(${spy})()</script>`)); });
  });
  onward.on('error', () => r.destroy()); q.pipe(onward);
});
server.on('upgrade', (q, s, head) => { const o = net.connect(GAME, '127.0.0.1', () => { o.write(`GET ${q.url} HTTP/1.1\r\n${Object.entries(q.headers).map(([k, v]) => `${k}: ${v}\r\n`).join('')}\r\n`); o.write(head); s.pipe(o); o.pipe(s); }); s.on('error', () => o.destroy()).on('close', () => o.destroy()); o.on('error', () => s.destroy()).on('close', () => s.destroy()); });
await new Promise((r) => server.listen(DOOR, '0.0.0.0', r));

// ------------------------------------------------------------- the finger
let turn = 0;
const finger = async (what, asked = {}, ms = 60_000) => {
  const n = ++turn; writeFileSync(`/tmp/finger/${n}.tmp`, JSON.stringify({ do: what, ...asked })); renameSync(`/tmp/finger/${n}.tmp`, `/tmp/finger/${n}.json`);
  if (!(await until(() => existsSync(`/tmp/finger/${n}.done`), ms))) throw new Error(`the finger does not answer: ${what}`);
  await sleep(120); return JSON.parse(readFileSync(`/tmp/finger/${n}.done`, 'utf8'));
};
let shift = [0, 0]; // From the page to the screen of the phone.
const get = (sel, i = 0) => page?.things?.[sel]?.[i] ?? null;
const spot = async (sel, i = 0) => {
  const seen = () => { const t = get(sel, i); return t && t.box[1] >= -2 && t.box[3] <= page.view[1] + 2 ? t : null; };
  if (!(await until(seen, 1_500))) { orders.push({ show: [sel, i] }); await sleep(500); }
  const t = seen() ?? get(sel, i); if (!t) return null; const [l, a, r, b] = t.box;
  return { x: Math.round((l + r) / 2 + shift[0]), y: Math.round((a + b) / 2 + shift[1]), box: t.box };
};
/** What was felt, with the time since the finger came down. */
const felt = () => { const t = events.find((e) => e[0] === 'touchstart')?.[4] ?? 0; return events.map((e) => `${e[0]} ${e[1]} ${e[4] === undefined ? '' : e[4] - t}`.trim()); };
const touch = (what) => async (sel, i = 0, more = {}) => {
  for (let again = false; ; again = true) {
    const p = await spot(sel, i); if (!p) { check(`${what} ${sel} ${i}: it is there`, false, page?.at); return null; }
    events = []; const a = await finger(what, { x: p.x, y: p.y, ...more }); const first = events.find((e) => e[0] === 'touchstart');
    const off = first ? [p.x - first[2] - shift[0], p.y - first[3] - shift[1]] : [0, 0];
    if (again || Math.hypot(...off) < 4) return { ...a, felt: felt() };
    shift = [shift[0] + off[0], shift[1] + off[1]]; say('the page has moved on the screen by', JSON.stringify(off), 'so once more; felt', JSON.stringify(felt()));
  }
};
const tap = touch('tap'), hold = touch('hold'), double = touch('double'), taps = touch('taps'), fast = touch('fast');
/** What the phone would tell a screen reader. */
const names = async (where) => say(`names on ${where}:`, JSON.stringify((await finger('names')).names));
/** Anything a finger should never cause on this page. */
const odd = () => events.filter((e) => ['SELECTED', 'touchcancel', 'pointercancel', 'contextmenu', 'gesturestart', 'ERROR'].includes(e[0])).map((e) => `${e[0]} ${e[1]}`);
let shots = 0; const developing = [];
const photo = (name) => {
  const file = `${out}/${String(++shots).padStart(2, '0')}-${name.replace(/[^\w.-]+/g, '-')}.jpg`;
  if (!UDID) return writeFileSync('/tmp/finger/photo.request', file);
  developing.push(run('xcrun', ['simctl', 'io', UDID, 'screenshot', '--type=jpeg', file]).then(() => run('sips', ['-Z', '900', '-s', 'formatOptions', '60', file])).catch((e) => say('no photo', name, String(e.message).slice(0, 80))));
};

// ------------------------------------------------------------- the host and the others
const made = await (await fetch(`http://127.0.0.1:${GAME}/api/rooms`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ lang: LANG }) })).json();
const host = new WebSocket(`ws://127.0.0.1:${GAME}/ws/${made.code}`); let big = null;
host.onmessage = (e) => { if (String(e.data).startsWith('{')) big = JSON.parse(e.data).view ?? big; };
await new Promise((r) => (host.onopen = r)); host.send(JSON.stringify({ t: 'host', token: made.hostToken })); await until(() => big);
setInterval(() => host.send('ping'), 15_000).unref();
const NAME = 'Wilhelmina';
const me = () => big.people.find((p) => p.name === NAME);
const next = async () => { const from = big.at; await sleep(1_050); if (big.at === from) host.send(JSON.stringify({ t: 'next', at: from })); await until(() => big.at !== from, 5_000); };
const onPhone = (at) => until(() => page?.at === at, 5_000);

// ------------------------------------------------------------- the game
try {
  say('waiting for the finger'); if (!(await until(() => existsSync('/tmp/finger/ready'), 240_000))) throw new Error('no finger');
  const people = spawn('node', ['scripts/crowd.mjs', `http://127.0.0.1:${GAME}`, made.code, '9'], { stdio: 'ignore' });
  // First without the game: what does this phone do with slow and with quick taps?
  await finger('open', { url: `http://${LAN}:${DOOR}/raw` });
  if (!(await until(() => get('#a'), 40_000))) throw new Error('no page');
  await sleep(1_500); await finger('tap', { x: 100, y: 60 }); await sleep(900); events = []; await finger('tap', { x: 100, y: 60 }); await sleep(300);
  { const f = events.find((e) => e[0] === 'touchstart'); if (f) shift = [100 - f[2], 60 - f[3]]; say('the bare page lies at', JSON.stringify(shift)); }
  const starts = (r) => ({ good: r?.good, down: r?.felt.filter((x) => x.startsWith('touchstart')).length, clicks: r?.felt.filter((x) => x.startsWith('click')).length, felt: r?.felt.map((x) => x.replace(/ (button|input)/, '').replace('touchstart', 'v').replace('touchend', '^')).join(' ') });
  for (const sel of ['#a', '#b', '#c']) { await tap(sel); for (const every of [0.25, 0.18, 0.13, 0.1]) { await sleep(600); say(`bare ${sel}, 5 taps, ${every} s apart:`, JSON.stringify(starts(await fast(sel, 0, { n: 5, every })))); } }
  const url = `http://${LAN}:${DOOR}/${made.code}`; say('open', url, JSON.stringify(await finger('open', { url })));
  if (!(await until(() => get('.join-form input'), 40_000))) throw new Error('no name form');
  await sleep(1_500); photo('first-look');
  // Where is the page on the screen? The first touch only closes a tip of a fresh Safari.
  await finger('tap', { x: 100, y: 195 }); await sleep(900); events = []; await finger('tap', { x: 100, y: 195 }); await sleep(300);
  const first = events.find((e) => e[0] === 'touchstart'); if (first) shift = [100 - first[2], 195 - first[3]]; say('page', JSON.stringify(page.view), 'lies at', JSON.stringify(shift), JSON.stringify(events));
  await names('the name form');

  // The name, with the keyboard of the phone.
  await tap('.join-form input'); const keys = await finger('keyboard'); await sleep(700); photo('keyboard'); say('keyboard', JSON.stringify(keys), 'page', JSON.stringify(page.view));
  await finger('type', { text: NAME }); await until(() => get('.join-form input')?.value === NAME, 8_000); check('the typed name arrives', get('.join-form input')?.value === NAME, get('.join-form input')?.value); photo('typed');
  { const b = get('.join-form .btn').box, bottom = b[3] + shift[1]; check('the button is visible above the keyboard', !keys.frame || bottom <= keys.frame[1] + 2, `button ends at ${bottom}, keyboard begins at ${keys.frame?.[1]}`); }
  const joined = await tap('.join-form .btn'); await until(() => page.at, 5_000); check('joining with a tap on the button, with the keyboard open', Boolean(page.at), JSON.stringify(joined?.felt)); check('nothing odd', !odd().length, odd().join(', '));
  if (!page.at) {
    // Why not? Where on the screen does the page feel a finger, and what does the phone itself say about the button?
    photo('not-joined'); await sleep(1_500); const label = get('.join-form .btn')?.text; say('the phone says', JSON.stringify(await finger('where', { name: label })), JSON.stringify(page.view), JSON.stringify(get('.join-form .btn')));
    for (const y of [60, 100, 140, 165, 200, 220, 237, 255, 280, 300]) { if (page.at) break; events = []; await finger('tap', { x: 187, y }); await sleep(350); say('a tap at', y, JSON.stringify(events)); }
    photo('after-looking'); if (!page.at) { events = []; say('a tap by name', JSON.stringify(await finger('where', { name: label, tap: true }))); await sleep(1_500); say(page.at ? 'that works' : 'nor does that', JSON.stringify(events)); }
  }
  if (!page.at) { await finger('type', { text: '\n' }); check('joining with the key of the keyboard', Boolean(await until(() => page.at, 5_000))); }
  await sleep(600); photo('joined'); say('page', JSON.stringify(page.view), 'scroll', page.scroll, 'too wide', page.wide);

  // The lobby: pick up, three questions (one with a long press), and light up the name.
  if (get('.accept')) { await tap('.accept'); await until(() => !get('.accept'), 3_000); check('the call is accepted', !get('.accept')); }
  for (let i = 0; i < 3 && (await until(() => get('.choice label'), 3_000)); i++) { const was = page.text; const r = i === 1 ? await hold('.choice label', 1, { s: 1.0 }) : await tap('.choice label', i); const ok = await until(() => get('.choice input', i)?.on || page.text !== was, 3_000); check(`question ${i + 1} answered with a ${i === 1 ? 'long press' : 'tap'}`, Boolean(ok), JSON.stringify(r?.felt)); await sleep(700); }
  if (!(await until(() => get('.hold'), 4_000))) say('no button to hold; the phone says:', page.text);
  await names('the lobby'); photo('lobby'); let lit = 0, dark = 0; const watch = setInterval(() => (me()?.lit ? lit++ : dark++), 50);
  setTimeout(() => photo('lobby-holding'), 1_300); const h = await hold('.hold', 0, { s: 3 }); await sleep(300); clearInterval(watch);
  check('the name is lit while the button is held for 3 s', lit * 50 > 2_300, `${lit * 50} ms, took ${h?.ms} ms`); check('nothing odd while holding', !odd().length, odd().join(', ')); check('the name is dark again', !me()?.lit);
  { const l = me()?.lit; await tap('.hold'); say('after a short tap', l, me()?.lit); }

  // Up to the end of the first winter day.
  for (let n = 0; n < 60; n++) {
    const at = big.at; await onPhone(at); const [beat, stage] = at.split('/'); const kind = beat.split(':')[0]; await sleep(500); events = []; const from = Date.now();
    if (at === 'warmup/cook') { setTimeout(() => void next(), 1_600); setTimeout(() => photo('warmup-holding'), 1_000); const r = await hold('.hold', 0, { s: 4 }); check('held through the change of the screen', !odd().length, odd().join(', ') || `${r?.ms} ms`); }
    else if (kind === 'who' && stage === 'open') { await tap('.move-buttons button', 1); await sleep(500); photo(at); await tap('.move-buttons button', 0); await sleep(300); }
    else if (kind === 'auction' && stage === 'open') {
      await names(at);
      const v0 = Number(get('.margin input')?.value); const dd = await double('.margin button', 1); await sleep(400); const v1 = Number(get('.margin input')?.value); check('two quick taps on + are two steps, without zooming in', v1 === v0 + 20 && page.view[6] === 1, `${v0} -> ${v1}, zoom ${page.view[6]} ${JSON.stringify(dd?.felt)}`); const five = await taps('.margin button', 1, { n: 5 }); await sleep(400); { const v = Number(get('.margin input')?.value); check('five taps on + are five steps', v === v1 + 50, `${v1} -> ${v}`); for (const every of [0.18, 0.12]) { for (let k = 0; k < 5; k++) await tap('.margin button', 0); await sleep(300); const from = Number(get('.margin input')?.value), r = await fast('.margin button', 1, { n: 5, every }); await sleep(500); const to = Number(get('.margin input')?.value); check(`five quick taps on +, ${every} s apart, are five steps`, to === from + 50, `${from} -> ${to} ${JSON.stringify(starts(r))}`); } } for (let k = 0; k < 5; k++) await tap('.margin button', 0); await sleep(300);
      const now = Number(get('.margin input')?.value), s = await spot('.margin input'), [l, , r] = s.box, f = (now - get('.margin input').min) / (get('.margin input').max - get('.margin input').min), X = (g) => Math.round(l + 15 + g * (r - l - 30) + shift[0]);
      await finger('drag', { x: X(f), y: s.y, x2: X(0.75), y2: s.y }); await sleep(300); const v2 = Number(get('.margin input')?.value); check('the price follows a finger', v2 > now, `${now} -> ${v2}`); photo(at);
      await finger('drag', { x: X(0.75), y: s.y, x2: X(0.08), y2: s.y }); await sleep(300); say('and back', get('.margin input')?.value);
      setTimeout(() => photo('signing'), 700); const g = await hold('.sign-btn', 0, { s: 1.8 }); check('signed by holding', Boolean(await until(() => get('.done-card'), 3_000)), `${g?.ms} ms ${odd().join(', ')}`); await sleep(300); photo('signed'); if (process.env.UNTIL === at) break; }
    else if (kind === 'question' && stage === 'open') { const r = await hold('.choice label', 0, { s: 0.8 }); check(`${at}: an answer with a long press`, Boolean(await until(() => get('.choice input')?.on, 2_000)), `${JSON.stringify(r?.felt)} ${odd().join(', ')}`); }
    else if (kind === 'debate' && /open|again/.test(stage)) { await tap('.choice label', 0); check(`${at}: an answer with a tap`, Boolean(await until(() => get('.choice input')?.on, 2_000))); }
    else if (kind === 'call' && stage === 'ring') { if (get('.accept')) { await tap('.accept'); check('contract call accepted', Boolean(await until(() => !get('.accept'), 3_000))); } else say('no call for this player'); photo(at); }
    else if (kind === 'order' && stage === 'open') { const list = page.things['.move-buttons button'] ?? []; if (!get('.margin input')) await tap('.move-buttons button', Math.max(0, list.findIndex((b) => !b.off))); await sleep(500); photo(at); await names(at); await tap('.btn.redispatch'); check('order placed', Boolean(await until(() => get('.done-card'), 3_000))); photo('placed'); }
    else if (at === 'hold:winter1/run') { let hours = 0; while (big.at === at && Date.now() - from < 40_000) { if (get('.hold-panel.go')) { hours++; setTimeout(() => photo(`delivering-${hours}`), 1_200); const r = await hold('.hold', 0, { s: 3.6 }); check(`hour ${hours} held`, !odd().length, `${r?.ms} ms ${odd().join(', ')}`); } else await sleep(20); } say('own hours:', hours); }
    else if (at === 'result:winter1/show') { await sleep(1_500); photo(at); await names(at); const all = page.things['.metered li']?.length ?? 0, ok = page.things['.metered li.ok']?.length ?? 0; check('the meter counted the deliveries', all > 0 && ok >= all * 0.7, `${ok} of ${all} quarter-hours`); break; }
    else if (kind === 'meet') photo(at);
    // The others need a moment for their bids and answers.
    if (/open|again|ring/.test(stage)) await until(() => big.at !== at || (big.done?.n ?? 0) >= 0.8 * (big.done?.of ?? 1), 11_000);
    if (big.at === at && !(at.startsWith('hold') && stage === 'run')) await next();
  }
  people.kill('SIGINT');
} catch (e) { check(`it went on: ${e.message}`, false); photo('stopped'); say('phone', JSON.stringify(page)?.slice(0, 900)); }
await finger('end', {}, 5_000).catch(() => undefined); await Promise.allSettled(developing);
say(`${report.filter(Boolean).length} of ${report.length} checks good`); host.close(); server.close(); process.exit(report.every(Boolean) ? 0 : 1);
