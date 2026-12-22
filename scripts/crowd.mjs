#!/usr/bin/env node
/**
 * Fills a game with players who play by themselves. For a rehearsal, or to see whether
 * the server and the Wi-Fi can take a full room.
 *
 *   npm run crowd -- http://localhost:8787 KVTM          30 players
 *   npm run crowd -- https://game.example.org KVTM 100   100 players
 *
 * Stop with Ctrl+C.
 */
import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';
import WebSocket from 'ws';

const [address, code, count = '30'] = process.argv.slice(2);
if (!address || !code) {
  console.error('Usage: npm run crowd -- <address> <code> [players]');
  process.exit(1);
}
// The same bots as in the demo and in the tests, so there is one idea of how people play.
const load = async (file) => (await runnerImport(fileURLToPath(new URL(`../src/core/${file}`, import.meta.url)))).module;
const [bots, chance] = [await load('bots.ts'), await load('random.ts')];

const url = `${address.replace(/^http/, 'ws').replace(/\/$/, '')}/ws/${code.toUpperCase()}`;
const NAMES = ['Aisha', 'Bram', 'Chloe', 'Daan', 'Emre', 'Fenna', 'Guus', 'Hanna', 'Ilias', 'Jet', 'Koen', 'Lotte', 'Mees', 'Noor', 'Omar', 'Puck', 'Quinn', 'Roos', 'Sem', 'Tess', 'Umut', 'Vera', 'Wout', 'Xena', 'Yara', 'Zoë'];
const run = Math.floor(Math.random() * 1e6);
const stats = { messages: 0, bytes: 0, largest: 0, late: [] };

function player(i) {
  const random = new chance.Random(run + i);
  // Some servers turn away visitors that do not say what they are.
  const socket = new WebSocket(url, { headers: { 'User-Agent': 'gopacs-game-crowd/1.0' } });
  const timers = new Set();
  let at = '';
  const say = (msg) => socket.readyState === WebSocket.OPEN && socket.send(JSON.stringify(msg));
  const heart = setInterval(() => socket.readyState === WebSocket.OPEN && socket.send('ping'), 15_000);
  socket.on('open', () => say({ t: 'join', token: `crowd-${run}-${i}`, name: NAMES[i % NAMES.length] }));
  socket.on('message', (data) => {
    const raw = data.toString();
    if (raw === 'pong') return;
    stats.messages++;
    stats.bytes += raw.length;
    stats.largest = Math.max(stats.largest, raw.length);
    const msg = JSON.parse(raw);
    if (msg.t === 'refused') console.log(`Player ${i + 1}: refused (${msg.why})`);
    if (msg.t !== 'view') return;
    stats.late.push(Date.now() - msg.now);
    if (msg.view.at === at) return;
    at = msg.view.at;
    // What was planned for the previous step no longer matters, except letting go of the button.
    for (const { after, msg: act } of bots.actsFor(msg.view, random, bots.CAREFUL, msg.now)) {
      const timer = setTimeout(() => {
        timers.delete(timer);
        say(act);
      }, after);
      timers.add(timer);
    }
  });
  socket.on('close', () => {
    clearInterval(heart);
    timers.forEach(clearTimeout);
  });
  socket.on('error', (e) => console.log(`Player ${i + 1}: ${e.message}`));
  return { socket, at: () => at };
}

const players = [];
for (let i = 0; i < Number(count); i++) {
  players.push(player(i));
  await new Promise((done) => setTimeout(done, 40));
}
console.log(`${count} players are on their way to ${url}`);

const report = setInterval(() => {
  const late = stats.late.sort((a, b) => a - b);
  const part = (p) => late[Math.floor((late.length - 1) * p)] ?? 0;
  const places = [...new Set(players.map((p) => p.at()))];
  const connected = players.filter((p) => p.socket.readyState === WebSocket.OPEN).length;
  console.log(`${new Date().toISOString().slice(11, 19)}  connected ${connected}/${count}  at ${places.slice(0, 3).join(', ')}  messages ${stats.messages}  ${(stats.bytes / 1e6).toFixed(1)} MB  largest ${stats.largest} B  delay median ${part(0.5)} ms, 99% ${part(0.99)} ms`);
  stats.late = [];
}, 5000);
process.on('SIGINT', () => {
  clearInterval(report);
  for (const p of players) p.socket.close();
  setTimeout(() => process.exit(0), 300);
});
