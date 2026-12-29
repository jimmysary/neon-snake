// Rebuilds the three showcase screenshots in screenshots/ from the real index.html.
// Run: node qa/capture-screenshots.mjs
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'screenshots');
const edgePath = process.env.EDGE || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const port = 9400 + Math.floor(Math.random() * 300);
const profile = path.join(root, 'qa', '.edge-capture-' + process.pid);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Runs inside the page. Eats nine apples through the debug bridge, then places the
// grown snake into a clean S-shape so the showcase shot is easy to read.
async function stageGameplay() {
  const d = window.__snakeDebug;
  if (!d) return 'NO_DEBUG_BRIDGE';
  d.start();
  d.freeze(true);
  const eat = (x, y, dir) => {
    if (dir) d.press(dir);
    if (!d.setFood(x, y)) return 'setFood failed at ' + x + ',' + y;
    if (!d.step()) return 'step failed';
    return null;
  };
  const seq = [[13, 12, null], [14, 12, null], [14, 13, 'down'], [14, 14, 'down'], [13, 14, 'left'], [12, 14, 'left'], [11, 14, 'left'], [11, 13, 'up'], [12, 13, 'right']];
  for (let i = 0; i < seq.length; i += 1) {
    const error = eat(seq[i][0], seq[i][1], seq[i][2]);
    if (error) return error;
  }
  const sPath = [
    { x: 15, y: 9 }, { x: 14, y: 9 }, { x: 13, y: 9 }, { x: 12, y: 9 }, { x: 11, y: 9 }, { x: 10, y: 9 }, { x: 9, y: 9 },
    { x: 9, y: 10 }, { x: 9, y: 11 }, { x: 9, y: 12 },
    { x: 10, y: 12 }, { x: 11, y: 12 }, { x: 12, y: 12 }
  ];
  if (!d.placeSnake(sPath, 'right')) return 'placeSnake failed';
  if (!d.setFood(18, 9)) return 'final setFood failed';
  d.freeze(true);
  await new Promise((resolve) => setTimeout(resolve, 1150));
  d.snap();
  d.freeze(true);
  await new Promise((resolve) => setTimeout(resolve, 70));
  d.snap();
  const state = d.getState();
  return JSON.stringify({
    score: state.score, length: state.length, food: state.food.name, direction: state.direction,
    overlayVisible: state.overlayVisible, pauseHidden: document.getElementById('pauseToggle').hidden,
    scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth,
    scrollHeight: document.documentElement.scrollHeight, innerHeight: window.innerHeight
  });
}

let browser;
let socket;
let send = null;
try {
  await fs.mkdir(outDir, { recursive: true });
  browser = spawn(edgePath, [
    '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check',
    '--disable-extensions', '--disable-background-networking',
    '--remote-debugging-port=' + port, '--user-data-dir=' + profile, '--window-size=1440,900', 'about:blank'
  ], { stdio: 'ignore' });
  let targets = null;
  for (let i = 0; i < 100; i += 1) {
    try { const res = await fetch('http://127.0.0.1:' + port + '/json/list'); if (res.ok) { targets = await res.json(); break; } } catch (err) {}
    await sleep(150);
  }
  if (!targets) throw new Error('CDP endpoint did not come up');
  const page = targets.find((t) => t.type === 'page');
  socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.addEventListener('open', resolve); socket.addEventListener('error', reject); });
  let seq = 0;
  const pending = new Map();
  socket.addEventListener('message', (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id && pending.has(msg.id)) {
      const item = pending.get(msg.id); pending.delete(msg.id);
      if (msg.error) item.reject(new Error(JSON.stringify(msg.error))); else item.resolve(msg.result);
    }
  });
  send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++seq; pending.set(id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params }));
  });
  await send('Page.enable');
  await send('Runtime.enable');

  async function setViewport(width, height, mobile) {
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
    await send('Emulation.setTouchEmulationEnabled', { enabled: mobile, maxTouchPoints: mobile ? 5 : 1 });
  }
  async function openGame() {
    const url = pathToFileURL(path.join(root, 'index.html')).href + '?debug=1';
    await send('Page.navigate', { url });
    for (let i = 0; i < 120; i += 1) {
      try {
        const r = await send('Runtime.evaluate', { expression: 'document.readyState + ":" + !!window.__snakeDebug', returnByValue: true });
        if (r.result && r.result.value === 'complete:true') break;
      } catch (err) {}
      await sleep(100);
    }
    await sleep(900);
  }
  async function shot(name) {
    const result = await send('Page.captureScreenshot', { format: 'png', fromSurface: true, captureBeyondViewport: false });
    const file = path.join(outDir, name);
    await fs.writeFile(file, Buffer.from(result.data, 'base64'));
    process.stdout.write('WROTE ' + file + '\n');
  }
  async function runStage() {
    const result = await send('Runtime.evaluate', { expression: '(' + stageGameplay.toString() + ')()', awaitPromise: true, returnByValue: true });
    if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails));
    process.stdout.write('STATE ' + result.result.value + '\n');
    if (typeof result.result.value !== 'string' || result.result.value.startsWith('NO_') || result.result.value.includes('failed')) throw new Error(result.result.value);
  }

  // 1. Desktop start screen (nice to have alongside the gameplay shots).
  await setViewport(1440, 900, false);
  await openGame();
  await shot('start.png');
  // 2. Desktop gameplay.
  await runStage();
  await sleep(140);
  await shot('desktop.png');
  // 3. Mobile gameplay.
  await setViewport(390, 844, true);
  await openGame();
  await runStage();
  await sleep(140);
  await shot('mobile.png');

  await Promise.race([send('Browser.close').catch(() => {}), sleep(1200)]);
  process.stdout.write('DONE\n');
} catch (err) {
  process.stderr.write('CAPTURE_FAILED ' + (err && err.stack || err) + '\n');
  process.exitCode = 1;
} finally {
  try { socket?.close(); } catch (err) {}
  await sleep(200);
  try { browser?.kill(); } catch (err) {}
  await sleep(400);
  try { await fs.rm(profile, { recursive: true, force: true }); } catch (err) {}
}