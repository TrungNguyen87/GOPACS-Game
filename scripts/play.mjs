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
import { networkInterfaces } from 'node:os';

const args = process.argv.slice(2);
const option = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};

/** Addresses other devices can probably reach, best guess first. */
function lanAddresses() {
  const virtual = /^(docker|br-|veth|vEthernet|vmnet|vboxnet|utun|tun|tap|tailscale|zt|wg|virbr)/i;
  const rank = (ip) => (ip.startsWith('192.168.') ? 0 : ip.startsWith('10.') ? 1 : /^172\.(1[6-9]|2\d|3[01])\./.test(ip) ? 2 : 3);
  return Object.entries(networkInterfaces())
    .filter(([name]) => !virtual.test(name))
    .flatMap(([, list]) => list ?? [])
    .filter((a) => a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.'))
    .map((a) => a.address)
    .sort((a, b) => rank(a) - rank(b));
}

const port = Number(option('port') ?? 8787);
const found = lanAddresses();
const host = option('host') ?? found[0];
const origin = host ? `http://${host}:${port}` : undefined;

const line = '─'.repeat(64);
console.log(`\n${line}`);
if (origin) {
  // Only on localhost may a page keep the screen of the laptop awake.
  console.log(`  Open this on this computer, and start a game:\n\n      http://localhost:${port}\n`);
  console.log(`  Phones on the same Wi-Fi join with the QR code, at ${origin}`);
  if (found.length > 1 && !option('host')) console.log(`  Other addresses of this computer: ${found.slice(1).join(', ')}\n  (choose one with: npm run play -- --host <address>)`);
  console.log('  Phones cannot connect? Guest and company Wi-Fi often block this;\n  then put the game online instead (README, "Option 2: online, with Cloudflare").');
} else {
  console.log(`  No network address found, so phones cannot join.\n  You can still try the game here: http://localhost:${port}`);
}
console.log(`${line}\n`);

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
