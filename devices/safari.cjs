// A small WebDriver client for the real Safari: 8 is the big screen on the Mac itself, 9 is an iPhone simulator with iOS version $IOS.
const { spawn, execFileSync } = require('child_process'); const fs = require('fs'), http = require('http');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); let kids = [];
const simctl = (...args) => execFileSync('xcrun', ['simctl', ...args], { encoding: 'utf8', timeout: 240000, stdio: ['ignore', 'pipe', 'pipe'] });
async function start(n) {
  const port = 4440 + n, phone = n === 9; let udid, wanted = { browserName: 'Safari' };
  if (phone) {
    const phones = JSON.parse(simctl('list', 'devices', 'available', '-j')).devices[`com.apple.CoreSimulator.SimRuntime.iOS-${process.env.IOS.replace('.', '-')}`]; let it = phones.find((p) => p.name === 'iPhone 17') ?? phones[0]; if (process.env.PHONE_TYPE) try { it = { name: process.env.PHONE_TYPE, udid: simctl('create', 'small phone', `com.apple.CoreSimulator.SimDeviceType.${process.env.PHONE_TYPE}`, `com.apple.CoreSimulator.SimRuntime.iOS-${process.env.IOS.replace('.', '-')}`).trim() }; } catch (e) { console.log('no', process.env.PHONE_TYPE, String(e.stderr || e.message).slice(0, 200)); } udid = it.udid;
    const t = Date.now(); simctl('bootstatus', udid, '-b'); console.log(`${it.name} with iOS ${process.env.IOS} is on after ${Math.round((Date.now() - t) / 1000)} s`);
    wanted = { browserName: 'Safari', platformName: 'iOS', 'safari:useSimulator': true, 'safari:deviceUDID': udid };
  }
  kids.push(spawn('safaridriver', ['-p', String(port)], { stdio: ['ignore', 'inherit', 'inherit'] })); await sleep(1500);
  const call = (method, path, body) => new Promise((resolve, reject) => { const data = body === undefined ? undefined : JSON.stringify(body);
    const req = http.request({ host: 'localhost', port, method, path, headers: data ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(data) } : {} }, (res) => { let s = ''; res.on('data', (d) => (s += d)); res.on('end', () => { let j; try { j = JSON.parse(s); } catch { return reject(new Error(`${method} ${path}: ${s.slice(0, 200)}`)); } if (j.value && j.value.error) reject(new Error(`${j.value.error}: ${String(j.value.message).slice(0, 300)}`)); else resolve(j.value); }); });
    req.on('error', reject); req.end(data); });
  let s; for (let i = 0; ; i++) { try { s = await call('POST', '/session', { capabilities: { alwaysMatch: wanted } }); break; } catch (e) { console.log(`session ${n}, try ${i + 1}: ${e.message}`); if (i >= 4) throw e; await sleep(4000); } }
  console.log(`session ${n}: ${JSON.stringify(s.capabilities).slice(0, 400)}`); const id = `/session/${s.sessionId}`;
  await call('POST', `${id}/timeouts`, { script: 280000, pageLoad: 60000, implicit: 0 }).catch((e) => console.log('timeouts', e.message));
  const key = (el) => Object.values(el)[0]; const find = (css) => call('POST', `${id}/element`, { using: 'css selector', value: css });
  return { version: s.capabilities.browserVersion, sleep, udid,
    size: (width, height) => (phone ? undefined : call('POST', `${id}/window/rect`, { x: 0, y: 0, width, height }).catch((e) => console.log('size', e.message))),
    go: (url) => call('POST', `${id}/url`, { url }),
    exec: (fn, ...args) => call('POST', `${id}/execute/sync`, { script: `return (${fn}).apply(null, arguments)`, args }),
    find, click: async (css) => call('POST', `${id}/element/${key(await find(css))}/click`, {}), type: async (css, text) => call('POST', `${id}/element/${key(await find(css))}/value`, { text }),
    actions: (list) => call('POST', `${id}/actions`, { actions: list }), release: () => call('DELETE', `${id}/actions`),
    // The whole screen of the phone, so with the bars of Safari.
    shot: async (file) => { const jpg = file.replace(/png$/, 'jpg'); if (phone) simctl('io', udid, 'screenshot', '--type=jpeg', jpg); else { fs.writeFileSync(file, Buffer.from(await call('GET', `${id}/screenshot`), 'base64')); execFileSync('sips', ['-s', 'format', 'jpeg', file, '--out', jpg], { stdio: 'ignore' }); fs.unlinkSync(file); } execFileSync('sips', ['-Z', phone ? '1000' : '1000', '-s', 'formatOptions', phone ? '60' : '50', jpg], { stdio: 'ignore' }); },
    end: () => call('DELETE', id).catch(() => undefined) };
}
const stop = () => { for (const k of kids.reverse()) { try { k.kill(); } catch { /* gone */ } } kids = []; };
module.exports = { start, stop, sleep };
