#!/usr/bin/env node
/**
 * Runs the game on this computer so that phones on the same Wi-Fi can join.
 *
 *   npm run play                     detect this computer's address
 *   npm run play -- --host 10.0.0.5  use this address in the QR code
 *   npm run play -- --port 9000
 *
 * No Cloudflare account is needed for this.
 */
import { spawn } from 'node:child_process';
import { createSocket } from 'node:dgram';
import { createServer } from 'node:net';
import { networkInterfaces } from 'node:os';

const args = process.argv.slice(2);
const option = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};

/** The address from which this computer reaches others. It only asks for the route, and sends nothing. */
const outgoing = () => new Promise((resolve) => {
  const socket = createSocket('udp4');
  socket.connect(9, '203.0.113.1', (error) => {
    const ip = error ? undefined : socket.address().address;
    socket.close(() => resolve(ip));
  });
});

/** Addresses other devices can probably reach, best guess first. */
async function lanAddresses() {
  const virtual = /^(docker|br-|veth|vEthernet|vmnet|vmware|vboxnet|virtualbox|utun|tun|tap|tailscale|zt|zerotier|wg|virbr)/i;
  const best = await outgoing();
  // VirtualBox gives its own network 192.168.56.1, whatever Windows calls the adapter.
  const rank = (ip) => (ip.startsWith('192.168.56.') ? 4 : ip.startsWith('192.168.') ? 0 : ip.startsWith('10.') ? 1 : /^172\.(1[6-9]|2\d|3[01])\./.test(ip) ? 2 : 3);
  return Object.entries(networkInterfaces())
    .filter(([name]) => !virtual.test(name))
    .flatMap(([, list]) => list ?? [])
    .filter((a) => a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.'))
    .map((a) => a.address)
    .sort((a, b) => rank(a) - rank(b) || Number(b === best) - Number(a === best));
}

const port = Number(option('port') ?? 8787);
const found = await lanAddresses();
const host = option('host') ?? found[0];
const origin = host ? `http://${host}:${port}` : undefined;

const line = '─'.repeat(78);
function tell() {
  console.log(`\n${line}`);
  if (origin) {
    // Only on localhost may a page keep the screen of the laptop awake.
    console.log(`
  The game is ready. Open this on this computer, and start a game:
  Het spel staat klaar. Open dit op deze computer, en start een spel:

      http://localhost:${port}

  Phones on the same Wi-Fi join with the QR code, or at this address:
  Telefoons op dezelfde wifi doen mee met de QR-code, of op dit adres:

      ${origin}
`);
    if (found.length > 1 && !option('host')) {
      console.log(`  Other addresses of this computer / Andere adressen van deze computer:
      ${found.slice(1).join(', ')}
  Choose one with / Kies er een met: npm run play -- --host ${found[1]}
`);
    }
    console.log(`  Phones cannot connect? Guest and company Wi-Fi often block this. Then put the
  game online, see the README: "Option 2: online, with Cloudflare".
  Lukt het niet op de telefoons? Gastwifi en bedrijfsnetwerken houden dit vaak
  tegen. Zet het spel dan online, zie de README: "Met een groep, online".
`);
  } else {
    console.log(`
  No network found, so phones cannot join. You can still try the game here:
  Geen netwerk gevonden, dus telefoons kunnen niet meedoen. Proberen kan wel:

      http://localhost:${port}
`);
  }
  console.log(`${line}\n`);
}

const free = await new Promise((resolve) => {
  const probe = createServer().once('error', (e) => resolve(e.code !== 'EADDRINUSE')).listen(port, '0.0.0.0', () => probe.close(() => resolve(true)));
});
if (!free) {
  console.log(`
  Something is running on port ${port} already. Perhaps this game, in another window.
  Close that first, or use another port:
  Er draait al iets op poort ${port}. Misschien dit spel, in een ander venster.
  Sluit dat eerst, of neem een andere poort:

      npm run play -- --port ${port + 1}
`);
  process.exit(1);
}

console.log('\n  Starting the game... / Het spel start...');
const child = spawn(
  process.execPath,
  [
    'node_modules/wrangler/bin/wrangler.js',
    'dev',
    '--ip', '0.0.0.0',
    '--port', String(port),
    '--log-level', 'warn',
    '--show-interactive-dev-session=false',
    ...(origin ? ['--var', `JOIN_ORIGIN:${origin}`] : []),
  ],
  { stdio: 'inherit', env: { ...process.env, WRANGLER_SEND_METRICS: process.env.WRANGLER_SEND_METRICS ?? 'false', WRANGLER_HIDE_BANNER: 'true' } },
);
child.on('exit', (code) => process.exit(code ?? 0));
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal));

// Whoever opens the address too early sees an error, so it is only shown once the game answers.
for (;;) {
  const answer = await fetch(`http://127.0.0.1:${port}/api/info`, { signal: AbortSignal.timeout(2000) }).then((r) => r.json()).catch(() => null);
  if (answer?.joinOrigin) break;
  await new Promise((resolve) => setTimeout(resolve, 300));
}
tell();
