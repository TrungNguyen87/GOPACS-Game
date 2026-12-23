/** What the tools share: a browser, and a small server for pages that were built into a folder. */
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

exports.ROOT = path.join(__dirname, '..');
/** Everything that the tools make goes here. Git ignores it. */
exports.OUT = path.join(__dirname, 'out');

exports.playwright = () => {
  try {
    return require('playwright');
  } catch {
    // In the cloud it is already there.
    console.error('Playwright is missing. Use: npm install --no-save playwright && npx playwright install chromium');
    return process.exit(1);
  }
};

/** Without a proxy: everything that the tools look at is on this computer. */
exports.withoutProxy = () => Object.fromEntries(Object.entries(process.env).filter(([name]) => !/proxy/i.test(name)));

exports.startBrowser = () => exports.playwright().chromium.launch({ env: exports.withoutProxy(), args: ['--no-proxy-server'] });

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg', '.png': 'image/png', '.woff2': 'font/woff2', '.woff': 'font/woff',
};

/** `headers`: what goes with every answer. `extra`: pages that are not in the folder. */
exports.serve = async (folder, { index = 'index.html', headers = {}, extra = {} } = {}) => {
  const server = http.createServer((request, response) => {
    const name = decodeURIComponent(new URL(request.url, 'http://x').pathname);
    if (extra[name]) return void response.writeHead(200, { 'Content-Type': TYPES['.html'] }).end(extra[name]);
    const file = path.join(folder, name.endsWith('/') ? name + index : name);
    if (!file.startsWith(folder) || !fs.existsSync(file)) return void response.writeHead(404).end();
    response.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream', ...headers }).end(fs.readFileSync(file));
  });
  await new Promise((ready) => server.listen(0, '127.0.0.1', ready));
  return { url: `http://127.0.0.1:${server.address().port}`, stop: () => server.close() };
};
