// Browser playtest: boots the real game (no staged scene), starts a run,
// moves the player, ages a placed block, and checks the crystal failure path.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';

const chromePath = [
  process.env.CHROME,
  '/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium'
].filter(Boolean).find((p) => existsSync(p));
if (!chromePath) { console.error('no chrome'); process.exit(2); }

const port = 9800 + Math.floor(Math.random() * 100);
const proc = spawn(chromePath, [
  '--headless=new', '--no-sandbox', '--disable-dev-shm-usage',
  '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader',
  '--hide-scrollbars', '--mute-audio', '--window-size=1280,760',
  '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
  `--user-data-dir=/tmp/fossil-play-${process.pid}`,
  `--remote-debugging-port=${port}`, 'about:blank'
], { stdio: ['ignore', 'ignore', 'pipe'] });
let stderr = '';
proc.stderr.on('data', (d) => { stderr += d; });

async function pageUrl() {
  for (let i = 0; i < 80; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      const page = list.find((t) => t.type === 'page');
      if (page) return page.webSocketDebuggerUrl;
    } catch {}
    await sleep(250);
  }
  throw new Error('no page: ' + stderr.slice(-800));
}

const ws = new WebSocket(await pageUrl());
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let id = 0;
const pending = new Map();
const errors = [];
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) {
    const { resolve, reject } = pending.get(m.id);
    pending.delete(m.id);
    m.error ? reject(new Error(JSON.stringify(m.error))) : resolve(m.result);
  } else if (m.method === 'Runtime.exceptionThrown') {
    errors.push('EXCEPTION ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
  } else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
    errors.push('console.error ' + m.params.args.map((a) => a.value ?? a.description).join(' '));
  }
};
function send(method, params = {}) {
  const msgId = ++id;
  return new Promise((resolve, reject) => {
    pending.set(msgId, { resolve, reject });
    ws.send(JSON.stringify({ id: msgId, method, params }));
    setTimeout(() => { if (pending.has(msgId)) { pending.delete(msgId); reject(new Error('timeout ' + method)); } }, 20000);
  });
}
async function js(expression) {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + ' ' + (r.exceptionDetails.exception?.description || ''));
  return r.result.value;
}

await send('Runtime.enable');
await send('Page.enable');
await send('Page.bringToFront');
await send('Emulation.setFocusEmulationEnabled', { enabled: true });
await sleep(300);
const url = 'file://' + process.cwd() + '/game/index.html?seed=777';
await send('Page.navigate', { url });

let booted = false;
for (let i = 0; i < 100; i++) {
  await sleep(150);
  try { booted = await js("Boolean(window.FC && FC.game && FC.game.world && FC.game.state.mode === 'title')"); } catch {}
  if (booted) break;
}
console.log('booted to title:', booted);
if (!booted) { console.log(errors); process.exit(1); }

await js("document.getElementById('startBtn').click()");
await sleep(500);
console.log('mode after start:', await js('FC.game.state.mode'));
console.log('pointer locked:', await js('Boolean(document.pointerLockElement)'));

const before = await js(`(() => { const p = FC.game.player, w = FC.game.world;
  return {x: p.pos.x, y: p.pos.y, z: p.pos.z, onGround: p.onGround, frame: FC.game.frame,
    collide: p.collides(w, p.pos.x, p.pos.y, p.pos.z),
    below: w.solidAt(Math.floor(p.pos.x), Math.floor(p.pos.y) - 1, Math.floor(p.pos.z)),
    blockHere: w.solidAt(Math.floor(p.pos.x), Math.floor(p.pos.y), Math.floor(p.pos.z))}; })()`);
console.log('player start:', before);
await send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'KeyW', key: 'w', windowsVirtualKeyCode: 87 });
await sleep(1800);
await send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'KeyW', key: 'w', windowsVirtualKeyCode: 87 });
const after = await js('({x: FC.game.player.pos.x, y: FC.game.player.pos.y, z: FC.game.player.pos.z, onGround: FC.game.player.onGround, frame: FC.game.frame})');
console.log('moved distance:', Math.hypot(after.x - before.x, after.z - before.z).toFixed(2), 'frames:', after.frame - before.frame, 'onGround:', after.onGround);

// jump
const y0 = await js('FC.game.player.pos.y');
await send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'Space', key: ' ', windowsVirtualKeyCode: 32 });
await sleep(150);
await send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'Space', key: ' ', windowsVirtualKeyCode: 32 });
const y1 = await js('FC.game.player.pos.y');
console.log('jump rise:', (y1 - y0).toFixed(2));
await sleep(1200);

// deterministic jump physics (headless rAF is ~3fps, so step it by hand)
const jump = await js(`(() => {
  const p = FC.game.player, w = FC.game.world;
  p.pos.y = w.surfaceHeight(Math.floor(p.pos.x), Math.floor(p.pos.z)) + 0.02;
  p.vel.set(0, 0, 0);
  for (let i = 0; i < 20; i++) p.update(1/60, w, {}, true);
  const grounded = p.onGround;
  const y0 = p.pos.y;
  let peak = y0;
  for (let i = 0; i < 45; i++) { p.update(1/60, w, {Space: i < 2}, true); peak = Math.max(peak, p.pos.y); }
  return {grounded, rise: +(peak - y0).toFixed(2), landed: p.onGround};
})()`);
console.log('jump:', jump);

// break a placed block through the real click path
const breakTest = await js(`(() => {
  const g = FC.game, p = g.player, w = g.world;
  const ex = p.pos.x, ey = p.pos.y + FC.PLAYER.eye, ez = p.pos.z;
  const bx = Math.floor(ex), by = Math.floor(ey), bz = Math.floor(ez) - 3;
  w.place(bx, by, bz, 'timber', g.state.elapsed);
  g.state.inv.timber = 5;
  const dx = bx + 0.5 - ex, dy = by + 0.5 - ey, dz = bz + 0.5 - ez;
  p.yaw = Math.atan2(-dx, -dz);
  p.pitch = Math.atan2(dy, Math.hypot(dx, dz));
  return {placedBlock: !!w.get(bx, by, bz), bx, by, bz};
})()`);
await sleep(1400);
await js(`(() => {
  const c = document.querySelector('#viewport canvas');
  c.dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true }));
  window.dispatchEvent(new MouseEvent('mouseup', { button: 0, bubbles: true }));
})()`);
await sleep(400);
const broke = await js(`({gone: !FC.game.world.get(${breakTest.bx}, ${breakTest.by}, ${breakTest.bz}), inv: FC.game.state.inv.timber})`);
console.log('break click:', breakTest.placedBlock, '->', broke);

// place a timber block above the ground and watch it petrify to stone
const aging = await js(`(() => {
  const g = FC.game, w = g.world, p = g.player;
  const x = Math.floor(p.pos.x), z = Math.floor(p.pos.z) + 2;
  let y = 30;
  while (y > 0 && w.solidAt(x, y, z)) y--;
  w.place(x, y, z, 'timber', g.state.elapsed);
  const b0 = w.get(x, y, z);
  if (!b0) return {placed:false};
  g.state.elapsed += 80;
  w.updateAging(g.state.elapsed);
  const b1 = w.get(x, y, z);
  return {placed:true, kind0: b0.kind, kind1: b1 && b1.type, tile1: b1 && b1.tile};
})()`);
console.log('aging timber ->', aging);

// crystal failure
await js('FC.game.state.elapsed = 70; FC.game.state.crystalHealth = 0.01;');
await sleep(1200);
console.log('mode after crystal death:', await js('FC.game.state.mode'));
console.log('fail modal visible:', await js("!document.getElementById('fail').classList.contains('hidden')"));

// restart
await js("document.getElementById('failRestartBtn').click()");
await sleep(600);
console.log('mode after restart:', await js('FC.game.state.mode'));
console.log('player inside world:', await js('FC.game.player.pos.y > 0 && FC.game.player.pos.y < 40'));
console.log(errors.length ? 'ERRORS:\n' + errors.join('\n') : 'no runtime errors');

ws.close();
proc.kill('SIGTERM');
await sleep(200);
