// Capture real renders of FOSSILCRAFT from headless Chrome over the DevTools
// protocol. Usage: node tools/shoot.mjs [shot ...]   (default: all four)
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const CHROME_CANDIDATES = [
  process.env.CHROME,
  '/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser'
].filter(Boolean);

const chrome = CHROME_CANDIDATES.find((p) => existsSync(p));
if (!chrome) {
  console.error('No Chrome binary found');
  process.exit(2);
}

const port = 9300 + Math.floor(Math.random() * 500);
const profile = `/tmp/fossilcraft-chrome-${process.pid}`;
const args = [
  '--headless=new',
  '--no-sandbox',
  '--disable-dev-shm-usage',
  '--enable-unsafe-swiftshader',
  '--use-gl=angle',
  '--use-angle=swiftshader',
  '--hide-scrollbars',
  '--mute-audio',
  '--disable-background-timer-throttling',
  `--user-data-dir=${profile}`,
  `--remote-debugging-port=${port}`,
  '--window-size=1280,760',
  'about:blank'
];

const proc = spawn(chrome, args, { stdio: ['ignore', 'pipe', 'pipe'] });
let stderr = '';
proc.stderr.on('data', (d) => { stderr += d.toString(); });

async function waitForEndpoint() {
  for (let i = 0; i < 80; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/list`);
      const list = await res.json();
      const page = list.find((t) => t.type === 'page');
      if (page) return page.webSocketDebuggerUrl;
    } catch {}
    await sleep(250);
  }
  throw new Error('Chrome did not expose a page target\n' + stderr.slice(-2000));
}

class CDP {
  constructor(url) {
    this.ws = new WebSocket(url);
    this.id = 0;
    this.pending = new Map();
    this.consoleErrors = [];
    this.ready = new Promise((res, rej) => {
      this.ws.onopen = () => res();
      this.ws.onerror = (e) => rej(new Error('ws error ' + (e.message || '')));
    });
    this.ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve: r, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(JSON.stringify(msg.error)));
        else r(msg.result);
      } else if (msg.method === 'Runtime.exceptionThrown') {
        this.consoleErrors.push('EXCEPTION ' + (msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text));
      } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
        this.consoleErrors.push('console.error ' + msg.params.args.map((a) => a.value ?? a.description).join(' '));
      } else if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') {
        this.consoleErrors.push('log ' + msg.params.entry.text);
      }
    };
  }
  async send(method, params = {}) {
    await this.ready;
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
      setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          reject(new Error('timeout ' + method));
        }
      }, 30000);
    });
  }
}

const shots = process.argv.slice(2);
const wanted = shots.length ? shots : ['title', 'aging', 'build', 'fail'];
const gamePath = resolve('game/index.html');
mkdirSync('screenshots', { recursive: true });

const wsUrl = await waitForEndpoint();
const cdp = new CDP(wsUrl);
await cdp.send('Page.enable');
await cdp.send('Runtime.enable');
await cdp.send('Log.enable');
await cdp.send('Emulation.setDeviceMetricsOverride', {
  width: 1280, height: 760, deviceScaleFactor: 1, mobile: false
});

const names = { title: '1-title.jpg', aging: '2-aging.jpg', build: '3-build.jpg', fail: '4-fail.jpg' };

for (const shot of wanted) {
  cdp.consoleErrors.length = 0;
  const url = 'file://' + gamePath + '?shot=' + encodeURIComponent(shot) + '&seed=424242';
  await cdp.send('Page.navigate', { url });
  let ready = false;
  for (let i = 0; i < 120; i++) {
    await sleep(200);
    try {
      const r = await cdp.send('Runtime.evaluate', {
        expression: 'Boolean(window.__shotReady)',
        returnByValue: true
      });
      if (r.result && r.result.value === true) { ready = true; break; }
    } catch {}
  }
  if (!ready) {
    const st = await cdp.send('Runtime.evaluate', { expression: 'document.body.innerText.slice(0,500)', returnByValue: true }).catch(() => null);
    console.warn(`[${shot}] never became ready. page text:`, st?.result?.value);
  }
  await sleep(700);
  const cap = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 90 });
  const out = 'screenshots/' + names[shot];
  writeFileSync(out, Buffer.from(cap.data, 'base64'));
  console.log(`[${shot}] wrote ${out}` + (cdp.consoleErrors.length ? `  ERRORS:\n  ${cdp.consoleErrors.join('\n  ')}` : '  no console errors'));
}

cdp.ws.close();
proc.kill('SIGTERM');
await sleep(300);
