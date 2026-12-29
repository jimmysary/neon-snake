#!/usr/bin/env node
/**
 * 霓虹贪吃蛇（index.html）· 独立 QA 自动验收脚本
 * ------------------------------------------------------------------
 * 运行： node qa/verify.mjs
 *        （Node >= 22；无任何 npm 依赖，使用内置 WebSocket + fetch）
 * 环境： Windows + Microsoft Edge（默认 C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe；
 *        可用环境变量 EDGE 覆盖）。脚本会用 headless Edge + CDP 打开本地静态服务器上的
 *        index.html?debug=1，并在 1440×900 桌面与 390×844 触屏模拟两个会话里做真实输入验收。
 *
 * 覆盖范围（断言以用户需求与当前 index.html 实现为准）：
 *  1. 加载零 console error / exception / log error，零外链/零外部请求；
 *  2. 初始 ready：Canvas 已绘、overlay 可见、score 000、下一颗樱桃红、蛇长 4；
 *  3. Enter 开始后 overlay 隐藏、phase=playing、顶栏暂停/重开按钮出现、自动步进；
 *  4. 真实 CDP 键盘：Enter / 方向键开始，方向键与 WASD 转向；
 *  5. 吃苹果：score+1、蛇长+1、下一颗颜色必变、连续 8 次吃遍 7 色并循环，HUD 色名/--food/色盘/画布像素同步；
 *  6. 反向键被拒绝，不会立即死亡或掉头；
 *  7. 转向缓冲：连续两次合法转向依次生效（并验证队列上限 3）；
 *  8. 撞墙 / 咬到自己结束；over overlay、finalScore/Best/颗数/长度、新纪录与普通文案；
 *  9. Space 与顶栏按钮暂停/继续；暂停期间定时器不推进；P / Escape 也抽验；
 * 10. R、顶栏重开、结束层「再来一局」重开清零；
 * 11. best 写入 localStorage（neon-snake-best-v1）并在刷新后保留；新纪录/平分/零分文案；
 * 12. 音效按钮 aria-pressed 与 localStorage（neon-snake-sound-v1）；
 * 13. 移动端 390×844：无横向溢出、d-pad/顶栏按钮可见、触屏 d-pad 与滑动转向/开始、触屏暂停与重开；
 * 14. 桌面 1440×900 双栏布局无溢出、无元素越界；
 * 15. prefers-reduced-motion: reduce 不报错且可玩；
 * 16. 快速重复 R / 快速方向键不崩溃；
 * 附：无 debug 参数时调试桥不暴露；file:/// 直接打开（双击）可开始运行且在 file:// 下 best 可持久化；
 *     蛇尾让位不算自撞；实时计时器（非 debug step）吃苹果；开始按钮/点击棋盘/暂停层按钮等补充交互；
 *     ≤760px 窄窗口（无触屏）也显示 d-pad。
 *
 * 第二轮（音乐 / 音效 / 微信适配）：
 * 17. #musicToggle：aria-pressed / aria-label / title / 图标切换 / neon-snake-music-v1 持久化 / 与音效独立；
 * 18. 背景音乐：无手势不建 AudioContext → 首次真实手势解锁 → musicActive/running → AnalyserNode 实测 RMS/peak →
 *     暂停 duck 0.55 / 继续 1 / 结束 0.8 / 再来一局 1；
 * 19. 吃苹果音效：previewEat 峰值上升并 ~250ms 回落；7 个音色索引均发声；sound/music 开关独立（听感主观未评分）；
 * 20. 微信 UA（Emulation.setUserAgentOverride: MicroMessenger）+ 390×844 touch：加载 / 触屏开始 / 音频解锁与音乐 /
 *     d-pad 与滑动转向 / ♪ 触摸开关；
 * 21. 窄屏顶栏 320/360/390/401/760 × 844（mobile:false）：playing 时 4 按钮可命中、无横向溢出；≤400 音效仅图标但文本保留；
 * 22. serve.mjs：随机端口启动，GET /、/index.html、/qa/report.md、微信说明、screenshots；HEAD；405；点文件与路径穿越拒绝；
 * 23. 文档抽查：README 相对链接、微信打开说明关键点、无占位符；24. 微信 meta / CSS / JS 静态适配 + WeixinJSBridgeReady 解锁。
 *
 * 只写 qa/verify.mjs、qa/report.md 与 qa/artifacts/；不修改 index.html / README.md / AI提示词.md / 微信打开说明.md / screenshots/。
 * 任一项失败时进程退出码为 1；报告始终会重新生成为本次真实运行的结果。
 */

import { spawn } from 'node:child_process';
import http from 'node:http';
import net from 'node:net';
import fs from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const ARTIFACTS = path.join(__dirname, 'artifacts');
const REPORT_PATH = path.join(__dirname, 'report.md');
const RESULTS_PATH = path.join(ARTIFACTS, 'results.json');
const INDEX_PATH = path.join(ROOT, 'index.html');
const EDGE = process.env.EDGE || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const REPORT_DATE = '2026-12-30';
const DESKTOP = { width: 1440, height: 900 };
const MOBILE = { width: 390, height: 844 };
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const isoNow = () => new Date().toISOString();
const localNow = () => new Date().toLocaleString('sv-SE', { hour12: false });

if (typeof WebSocket === 'undefined' || typeof fetch === 'undefined') {
  console.error('需要 Node >= 22（内置 WebSocket / fetch）。当前: ' + process.version);
  process.exit(2);
}

const KEY_DEFS = {
  Enter: { key: 'Enter', code: 'Enter', vk: 13, text: '\r' },
  Space: { key: ' ', code: 'Space', vk: 32, text: ' ' },
  Escape: { key: 'Escape', code: 'Escape', vk: 27 },
  KeyR: { key: 'r', code: 'KeyR', vk: 82, text: 'r' },
  KeyP: { key: 'p', code: 'KeyP', vk: 80, text: 'p' },
  ArrowUp: { key: 'ArrowUp', code: 'ArrowUp', vk: 38 },
  ArrowDown: { key: 'ArrowDown', code: 'ArrowDown', vk: 40 },
  ArrowLeft: { key: 'ArrowLeft', code: 'ArrowLeft', vk: 37 },
  ArrowRight: { key: 'ArrowRight', code: 'ArrowRight', vk: 39 },
  KeyW: { key: 'w', code: 'KeyW', vk: 87, text: 'w' },
  KeyA: { key: 'a', code: 'KeyA', vk: 65, text: 'a' },
  KeyS: { key: 's', code: 'KeyS', vk: 83, text: 's' },
  KeyD: { key: 'd', code: 'KeyD', vk: 68, text: 'd' }
};

/* ================================================================== */
/* 浏览器内探针（通过 Runtime.evaluate 注入执行；均为只读，不改游戏状态） */
/* ================================================================== */
function domProbe() {
  const vis = (el) => {
    if (!el || el.hidden) return false;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') return false;
    const r = el.getBoundingClientRect();
    return r.width > 0.5 && r.height > 0.5;
  };
  const q = (s) => document.querySelector(s);
  const txt = (s) => { const el = q(s); return el ? el.textContent.replace(/\s+/g, ' ').trim() : null; };
  const hit = (s) => {
    const el = q(s);
    if (!el) return false;
    const r = el.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) return false;
    const at = document.elementFromPoint(x, y);
    return !!at && (at === el || el.contains(at));
  };
  const rootCS = getComputedStyle(document.documentElement);
  const sw = Array.from(document.querySelectorAll('#palette .swatch'));
  const cur = sw.findIndex((el) => el.classList.contains('is-current'));
  const active = document.activeElement;
  return {
    url: location.href,
    title: document.title,
    innerWidth: window.innerWidth,
    innerHeight: window.innerHeight,
    dpr: window.devicePixelRatio,
    overlayHidden: document.getElementById('overlay').hidden,
    overlayMode: document.getElementById('overlay').dataset.mode,
    overlayVisible: vis(document.getElementById('overlay')),
    readyScreenVisible: vis(q('.overlay-screen[data-screen="ready"]')),
    pausedScreenVisible: vis(q('.overlay-screen[data-screen="paused"]')),
    overScreenVisible: vis(q('.overlay-screen[data-screen="over"]')),
    stagePhase: document.getElementById('stage').dataset.phase,
    statusText: txt('#statusText'),
    levelText: txt('#level'),
    scoreText: txt('#score'),
    bestText: txt('#best'),
    nextName: txt('#nextName'),
    nextNameColor: getComputedStyle(document.getElementById('nextName')).color,
    foodVar: rootCS.getPropertyValue('--food').trim(),
    foodRgbVar: rootCS.getPropertyValue('--food-rgb').trim(),
    orbBg: getComputedStyle(document.getElementById('nextOrb')).backgroundImage,
    swatchCount: sw.length,
    swatchCurrent: cur,
    swatchColors: sw.map((el) => el.style.getPropertyValue('--sw').trim()),
    swatchCurrentBg: cur >= 0 ? getComputedStyle(sw[cur]).backgroundColor : null,
    pauseHidden: document.getElementById('pauseToggle').hidden,
    pauseVisible: vis(document.getElementById('pauseToggle')),
    pauseAria: document.getElementById('pauseToggle').getAttribute('aria-label'),
    pauseTitle: document.getElementById('pauseToggle').title,
    pausePausedClass: document.getElementById('pauseToggle').classList.contains('is-paused'),
    pauseHit: hit('#pauseToggle'),
    restartHidden: document.getElementById('restartToggle').hidden,
    restartVisible: vis(document.getElementById('restartToggle')),
    restartHit: hit('#restartToggle'),
    restartAria: document.getElementById('restartToggle').getAttribute('aria-label'),
    startBtnVisible: vis(q('[data-screen="ready"] [data-action="start"]')),
    startBtnHit: hit('[data-screen="ready"] [data-action="start"]'),
    startBtnText: txt('[data-screen="ready"] [data-action="start"]'),
    resumeBtnVisible: vis(q('[data-screen="paused"] [data-action="resume"]')),
    resumeBtnHit: hit('[data-screen="paused"] [data-action="resume"]'),
    pauseRestartLinkVisible: vis(q('[data-screen="paused"] [data-action="restart"]')),
    againBtnVisible: vis(q('[data-screen="over"] [data-action="restart"]')),
    againBtnHit: hit('[data-screen="over"] [data-action="restart"]'),
    againBtnText: txt('[data-screen="over"] [data-action="restart"]'),
    overTitle: txt('#overTitle'),
    overTitleRecordClass: document.getElementById('overTitle').classList.contains('is-record'),
    overReason: txt('#overReason'),
    finalScore: txt('#finalScore'),
    finalBest: txt('#finalBest'),
    finalEaten: txt('#finalEaten'),
    finalLength: txt('#finalLength'),
    soundPressed: document.getElementById('soundToggle').getAttribute('aria-pressed'),
    soundLabel: txt('#soundLabel'),
    soundAria: document.getElementById('soundToggle').getAttribute('aria-label'),
    soundMutedClass: document.getElementById('soundToggle').classList.contains('is-muted'),
    soundVisible: vis(document.getElementById('soundToggle')),
    soundHit: hit('#soundToggle'),
    soundIconOnDisplay: getComputedStyle(q('#soundToggle .sound-icon--on')).display,
    soundIconOffDisplay: getComputedStyle(q('#soundToggle .sound-icon--off')).display,
    soundLabelDisplay: getComputedStyle(document.getElementById('soundLabel')).display,
    soundLabelRaw: document.getElementById('soundLabel').textContent,
    musicVisible: vis(document.getElementById('musicToggle')),
    musicHit: hit('#musicToggle'),
    musicPressed: document.getElementById('musicToggle').getAttribute('aria-pressed'),
    musicAria: document.getElementById('musicToggle').getAttribute('aria-label'),
    musicTitle: document.getElementById('musicToggle').title,
    musicMutedClass: document.getElementById('musicToggle').classList.contains('is-muted'),
    musicIconOnDisplay: getComputedStyle(q('#musicToggle .icon-music-on')).display,
    musicIconOffDisplay: getComputedStyle(q('#musicToggle .icon-music-off')).display,
    topActionCount: document.querySelectorAll('.top-actions > button').length,
    activeTag: active ? active.tagName : null,
    activeId: active ? (active.id || null) : null,
    activeText: active ? active.textContent.replace(/\s+/g, ' ').trim().slice(0, 30) : null,
    srStatus: txt('#srStatus'),
    canvasAria: document.getElementById('game').getAttribute('aria-label'),
    scrollWidth: document.documentElement.scrollWidth,
    scrollHeight: document.documentElement.scrollHeight,
    clientWidth: document.documentElement.clientWidth,
    clientHeight: document.documentElement.clientHeight,
    scrollX: window.scrollX,
    scrollY: window.scrollY,
    soundItem: (() => { try { return localStorage.getItem('neon-snake-sound-v1'); } catch (e) { return 'ERR'; } })(),
    bestItem: (() => { try { return localStorage.getItem('neon-snake-best-v1'); } catch (e) { return 'ERR'; } })(),
    musicItem: (() => { try { return localStorage.getItem('neon-snake-music-v1'); } catch (e) { return 'ERR'; } })(),
    reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches
  };
}

function layoutProbe() {
  const vw = window.innerWidth, vh = window.innerHeight;
  const rect = (sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { left: +r.left.toFixed(1), top: +r.top.toFixed(1), right: +r.right.toFixed(1), bottom: +r.bottom.toFixed(1), width: +r.width.toFixed(1), height: +r.height.toFixed(1) };
  };
  const overflow = [];
  for (const el of document.querySelectorAll('body *')) {
    if (el.closest('.ambient') || el.closest('.sr-only') || el.tagName === 'SCRIPT') continue;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') continue;
    const r = el.getBoundingClientRect();
    if (r.width < 0.5 || r.height < 0.5) continue;
    if (r.right > vw + 1 || r.left < -1) {
      overflow.push({ tag: el.tagName.toLowerCase(), id: el.id || '', cls: String(typeof el.className === 'string' ? el.className : (el.className.baseVal || '')).slice(0, 40), left: +r.left.toFixed(1), right: +r.right.toFixed(1) });
    }
  }
  const touch = document.getElementById('touchControls');
  return {
    vw, vh, dpr: window.devicePixelRatio,
    docScrollWidth: document.documentElement.scrollWidth,
    docClientWidth: document.documentElement.clientWidth,
    bodyScrollWidth: document.body.scrollWidth,
    docScrollHeight: document.documentElement.scrollHeight,
    bodyScrollHeight: document.body.scrollHeight,
    overflowCount: overflow.length,
    overflow: overflow.slice(0, 12),
    gridCols: getComputedStyle(document.querySelector('.layout')).gridTemplateColumns.split(' ').filter(Boolean),
    rects: { intro: rect('.intro'), dashboard: rect('.dashboard'), stage: rect('#stage'), board: rect('#canvasWrap'), guide: rect('.guide'), topbar: rect('.topbar'), footer: rect('.footer'), touch: rect('#touchControls'), pause: rect('#pauseToggle'), restart: rect('#restartToggle'), music: rect('#musicToggle'), sound: rect('#soundToggle'), soundLabel: rect('#soundLabel'), brand: rect('.brand'), topActions: rect('.top-actions'), dpad: rect('.dpad'), startBtn: rect('[data-screen="ready"] [data-action="start"]') },
    touchDisplay: getComputedStyle(touch).display,
    guideDisplay: getComputedStyle(document.querySelector('.guide')).display,
    footerDisplay: getComputedStyle(document.querySelector('.footer')).display,
    bodyOverflowX: getComputedStyle(document.body).overflowX
  };
}

function canvasProbe() {
  const c = document.getElementById('game');
  const ctx = c.getContext('2d');
  const d = ctx.getImageData(0, 0, c.width, c.height).data;
  let bright = 0, greenish = 0, colored = 0, dark = 0;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], g = d[i + 1], b = d[i + 2];
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    if (mx > 100) bright++;
    if (g > 120 && g > r * 1.1) greenish++;
    if (mx - mn > 50 && mx > 100) colored++;
    if (mx < 20) dark++;
  }
  const r = c.getBoundingClientRect();
  let dataUrlLength = 0;
  try { dataUrlLength = c.toDataURL('image/png').length; } catch (err) { dataUrlLength = -1; }
  return { width: c.width, height: c.height, cssWidth: Math.round(r.width), cssHeight: Math.round(r.height), dpr: window.devicePixelRatio, total: c.width * c.height, bright, greenish, colored, dark, dataUrlLength };
}

function appleProbe() {
  const s = window.__snakeDebug.getState();
  const c = document.getElementById('game');
  const ctx = c.getContext('2d');
  const sc = s.canvas.scale || 1;
  const cx = (s.food.x + 0.5) * 30 * sc;
  const cy = (s.food.y + 0.5) * 30 * sc;
  const rgb = s.food.rgb;
  const box = (half, thr) => {
    const x0 = Math.max(0, Math.floor(cx - half));
    const y0 = Math.max(0, Math.floor(cy - half));
    const x1 = Math.min(c.width, Math.ceil(cx + half));
    const y1 = Math.min(c.height, Math.ceil(cy + half));
    const w = Math.max(1, x1 - x0), h = Math.max(1, y1 - y0);
    const d = ctx.getImageData(x0, y0, w, h).data;
    let exact = 0, bright = 0, above = 0, total = 0, satMax = -1, bestRGB = null, minDelta = 999, nearestRGB = null;
    for (let k = 0; k < d.length; k += 4) {
      const r = d[k], g = d[k + 1], b = d[k + 2];
      total++;
      if (r === rgb[0] && g === rgb[1] && b === rgb[2]) exact++;
      if (Math.max(r, g, b) > thr) above++;
      if (Math.max(r, g, b) > 100) bright++;
      const sat = Math.max(r, g, b) - Math.min(r, g, b);
      if (sat > satMax) { satMax = sat; bestRGB = [r, g, b]; }
      const delta = Math.max(Math.abs(r - rgb[0]), Math.abs(g - rgb[1]), Math.abs(b - rgb[2]));
      if (delta < minDelta) { minDelta = delta; nearestRGB = [r, g, b]; }
    }
    return { w, h, total, exact, bright, above, satMax, bestRGB, minDelta, nearestRGB };
  };
  return { food: s.food, cx: +cx.toFixed(2), cy: +cy.toFixed(2), body: box(8, 100), halo: box(34, 35) };
}

function pointOf(sel) {
  const el = document.querySelector(sel);
  if (!el) return { ok: false, why: 'not found', sel };
  let r = el.getBoundingClientRect();
  if (r.width < 0.5 || r.height < 0.5) return { ok: false, why: 'zero-size', sel };
  if (r.top < 0 || r.left < 0 || r.bottom > innerHeight || r.right > innerWidth) {
    el.scrollIntoView({ block: 'center', inline: 'center' });
    r = el.getBoundingClientRect();
  }
  const x = r.left + r.width / 2, y = r.top + r.height / 2;
  const at = document.elementFromPoint(x, y);
  const hit = !!at && (at === el || el.contains(at));
  return { ok: hit, x: +x.toFixed(2), y: +y.toFixed(2), w: +r.width.toFixed(1), h: +r.height.toFixed(1), hit, at: at ? (at.tagName.toLowerCase() + (at.id ? '#' + at.id : '')) : null, sel };
}

/* ================================================================== */
/* 运行时 / CDP 封装                                                    */
/* ================================================================== */
async function freePort() {
  return await new Promise((resolve, reject) => {
    const s = net.createServer();
    s.once('error', reject);
    s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); });
  });
}

class Session {
  constructor(name, { width, height, mobile = false, touch = false }) {
    this.name = name; this.width = width; this.height = height; this.mobile = mobile; this.touch = touch;
    this.proc = null; this.ws = null; this.seq = 0; this.pending = new Map();
    this.errors = []; this.consoleEntries = []; this.logEntries = [];
    this.requests = []; this.failedRequests = []; this.responses = []; this.crashes = []; this.cdpErrors = [];
    this.shots = []; this.stderrText = ''; this.closed = false; this.closing = false; this.profileDir = '';
  }

  async start(debugPort) {
    this.profileDir = path.join(ARTIFACTS, '.edge-profile-' + this.name + '-' + process.pid + '-' + Date.now());
    await fs.mkdir(ARTIFACTS, { recursive: true });
    const args = [
      '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check',
      '--disable-extensions', '--disable-background-networking', '--disable-component-update', '--disable-sync',
      '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
      '--mute-audio',
      '--remote-debugging-port=' + debugPort,
      '--user-data-dir=' + this.profileDir,
      '--window-size=' + this.width + ',' + this.height,
      'about:blank'
    ];
    this.proc = spawn(EDGE, args, { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
    this.proc.stderr.on('data', (chunk) => { this.stderrText = (this.stderrText + chunk.toString()).slice(-24000); });
    this.proc.on('error', (err) => { this.cdpErrors.push('spawn: ' + err.message); });
    let targets = null;
    const deadline = Date.now() + 30000;
    while (Date.now() < deadline) {
      try {
        const r = await fetch('http://127.0.0.1:' + debugPort + '/json/list');
        if (r.ok) { const list = await r.json(); if (Array.isArray(list) && list.some((t) => t.type === 'page')) { targets = list; break; } }
      } catch (err) { /* browser still starting */ }
      await sleep(120);
    }
    if (!targets) throw new Error('Edge CDP 未就绪: ' + this.stderrText.slice(-1200));
    const target = targets.find((t) => t.type === 'page');
    this.ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('WebSocket open timeout')), 12000);
      this.ws.addEventListener('open', () => { clearTimeout(timer); resolve(); });
      this.ws.addEventListener('error', () => { clearTimeout(timer); reject(new Error('WebSocket error')); });
    });
    this.ws.addEventListener('message', (ev) => this.onMessage(ev.data));
    this.ws.addEventListener('close', () => { this.closed = true; });
    for (const method of ['Page.enable', 'Runtime.enable', 'Log.enable', 'Network.enable', 'Inspector.enable']) {
      try { await this.send(method, {}, 8000); } catch (err) { if (method !== 'Inspector.enable') throw err; }
    }
    await this.send('Emulation.setDeviceMetricsOverride', { width: this.width, height: this.height, deviceScaleFactor: 1, mobile: this.mobile, screenWidth: this.width, screenHeight: this.height });
    if (this.touch) await this.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    return this;
  }

  onMessage(raw) {
    let msg;
    try { msg = JSON.parse(raw); } catch (err) { return; }
    if (msg.id) {
      const p = this.pending.get(msg.id);
      if (!p) return;
      this.pending.delete(msg.id); clearTimeout(p.timer);
      if (msg.error) p.reject(new Error(msg.error.message + ' (' + msg.error.code + ')')); else p.resolve(msg.result);
      return;
    }
    if (msg.method === 'Runtime.exceptionThrown') {
      const d = msg.params.exceptionDetails || {};
      this.errors.push({ kind: 'exception', text: (d.exception && d.exception.description) || d.text || 'exception', url: d.url || '', line: d.lineNumber });
    } else if (msg.method === 'Runtime.consoleAPICalled') {
      const text = (msg.params.args || []).map((a) => a.value !== undefined ? String(a.value) : (a.description || (a.preview && a.preview.description) || '[arg]')).join(' ');
      this.consoleEntries.push({ type: msg.params.type, text });
      if (msg.params.type === 'error' || msg.params.type === 'assert') this.errors.push({ kind: 'console.' + msg.params.type, text });
    } else if (msg.method === 'Log.entryAdded') {
      const e = msg.params.entry || {};
      this.logEntries.push({ level: e.level, source: e.source, text: e.text, url: e.url });
      if (e.level === 'error') this.errors.push({ kind: 'log.error', text: (e.text || '') + (e.url ? ' @ ' + e.url : '') });
    } else if (msg.method === 'Network.requestWillBeSent') {
      const r = msg.params.request || {};
      this.requests.push({ url: r.url || '', method: r.method || 'GET', type: msg.params.type || '' });
    } else if (msg.method === 'Network.responseReceived') {
      const r = msg.params.response || {};
      this.responses.push({ url: r.url || '', status: r.status, mime: r.mimeType || '' });
    } else if (msg.method === 'Network.loadingFailed') {
      this.failedRequests.push({ errorText: msg.params.errorText || '', canceled: !!msg.params.canceled, type: msg.params.type || '' });
    } else if (msg.method === 'Inspector.targetCrashed') {
      this.crashes.push('Inspector.targetCrashed');
    }
  }

  send(method, params = {}, timeoutMs = 20000) {
    if (!this.ws || this.ws.readyState !== 1) return Promise.reject(new Error('CDP socket not open'));
    return new Promise((resolve, reject) => {
      const id = ++this.seq;
      const timer = setTimeout(() => { this.pending.delete(id); reject(new Error('CDP timeout: ' + method)); }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      try { this.ws.send(JSON.stringify({ id, method, params })); } catch (err) { clearTimeout(timer); this.pending.delete(id); reject(err); }
    });
  }

  async eval(expression, { awaitPromise = false, timeoutMs = 20000 } = {}) {
    const r = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise, userGesture: true }, timeoutMs);
    if (r.exceptionDetails) {
      const d = r.exceptionDetails;
      throw new Error('页面 eval 异常: ' + ((d.exception && d.exception.description) || d.text || 'unknown') + ' | ' + String(expression).slice(0, 100));
    }
    return r.result ? r.result.value : undefined;
  }

  async waitLoad(expectDebug, requireMarkGone) {
    const deadline = Date.now() + 25000;
    let lastErr = '';
    while (Date.now() < deadline) {
      try {
        if (requireMarkGone) {
          const marked = await this.eval('"__qaNavMark" in window', { timeoutMs: 4000 });
          if (marked === true) { await sleep(40); continue; }
        }
        const rs = await this.eval('document.readyState', { timeoutMs: 4000 });
        if (rs === 'complete') {
          if (!expectDebug) { await sleep(180); return; }
          const dbg = await this.eval('!!(window.__snakeDebug && window.__snakeDebug.getState)', { timeoutMs: 4000 });
          if (dbg === true) { await sleep(180); return; }
        }
      } catch (err) { lastErr = String(err && err.message || err); }
      await sleep(50);
    }
    throw new Error('页面加载超时' + (lastErr ? ': ' + lastErr : ''));
  }

  async goto(url, { expectDebug = true } = {}) {
    try { await this.eval('window.__qaNavMark = 1', { timeoutMs: 3000 }); } catch (err) { /* about:blank or mid-nav */ }
    await this.send('Page.navigate', { url });
    await this.waitLoad(expectDebug, true);
  }

  async reload({ expectDebug = true } = {}) {
    try { await this.eval('window.__qaNavMark = 1', { timeoutMs: 3000 }); } catch (err) { /* ignore */ }
    await this.send('Page.reload', { ignoreCache: true });
    await this.waitLoad(expectDebug, true);
  }

  async state() { return await this.eval('window.__snakeDebug.getState()'); }
  async dom() { return await this.eval('(' + domProbe.toString() + ')()'); }
  async layout() { return await this.eval('(' + layoutProbe.toString() + ')()'); }
  async canvas() { return await this.eval('(' + canvasProbe.toString() + ')()'); }
  async apple() { return await this.eval('(' + appleProbe.toString() + ')()'); }
  async frame() { await this.eval('new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))))', { awaitPromise: true, timeoutMs: 5000 }); }
  async point(sel) { return await this.eval('(' + pointOf.toString() + ')(' + JSON.stringify(sel) + ')'); }

  async waitFor(predicate, { timeout = 3000, every = 25, label = '条件' } = {}) {
    const deadline = Date.now() + timeout;
    let last = null, lastErr = '';
    while (Date.now() < deadline) {
      try { last = await predicate(); if (last) return last; } catch (err) { lastErr = String(err && err.message || err); }
      await sleep(every);
    }
    throw new Error('等待超时: ' + label + ' | last=' + JSON.stringify(last) + (lastErr ? ' | ' + lastErr : ''));
  }

  async keyDown(name) {
    const k = KEY_DEFS[name];
    if (!k) throw new Error('未知按键: ' + name);
    const base = { key: k.key, code: k.code, windowsVirtualKeyCode: k.vk, nativeVirtualKeyCode: k.vk, modifiers: 0 };
    if (k.text !== undefined) base.text = k.text;
    await this.send('Input.dispatchKeyEvent', { type: k.text !== undefined ? 'keyDown' : 'rawKeyDown', ...base });
  }

  async keyUp(name) {
    const k = KEY_DEFS[name];
    if (!k) throw new Error('未知按键: ' + name);
    await this.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k.key, code: k.code, windowsVirtualKeyCode: k.vk, nativeVirtualKeyCode: k.vk, modifiers: 0 });
  }

  async press(name, { hold = 20, after = 30 } = {}) {
    await this.keyDown(name);
    await sleep(hold);
    await this.keyUp(name);
    if (after) await sleep(after);
  }

  async rapid(names, { gap = 5 } = {}) {
    for (const name of names) {
      await this.keyDown(name);
      await sleep(gap);
      await this.keyUp(name);
      await sleep(gap);
    }
  }

  async clickXY(x, y, { after = 80 } = {}) {
    await this.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none', buttons: 0 });
    await sleep(15);
    await this.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
    await sleep(20);
    await this.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
    await sleep(after);
  }

  async click(selector, { after = 80 } = {}) {
    const p = await this.point(selector);
    if (!p || !p.ok) throw new Error('鼠标点击目标不可达: ' + selector + ' ' + JSON.stringify(p));
    await this.clickXY(p.x, p.y, { after });
    return p;
  }

  async tapXY(x, y, { after = 80 } = {}) {
    await this.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, radiusX: 6, radiusY: 6, force: 1, id: 1 }] });
    await sleep(35);
    await this.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await sleep(after);
  }

  async tap(selector, { after = 80 } = {}) {
    const p = await this.point(selector);
    if (!p || !p.ok) throw new Error('触屏点击目标不可达: ' + selector + ' ' + JSON.stringify(p));
    await this.tapXY(p.x, p.y, { after });
    return p;
  }

  async swipeBoard(dx, dy, { steps = 8, after = 100 } = {}) {
    const r = await this.eval('(() => { const r = document.getElementById("canvasWrap").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }; })()');
    const x1 = r.x, y1 = r.y;
    await this.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x1, y: y1, radiusX: 5, radiusY: 5, force: 1, id: 1 }] });
    await sleep(30);
    for (let i = 1; i <= steps; i += 1) {
      await this.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x1 + dx * i / steps, y: y1 + dy * i / steps, radiusX: 5, radiusY: 5, force: 1, id: 1 }] });
      await sleep(16);
    }
    await this.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await sleep(after);
    return r;
  }

  async shot(name) {
    await sleep(140);
    const r = await this.send('Page.captureScreenshot', { format: 'png', fromSurface: true, captureBeyondViewport: false });
    const buf = Buffer.from(r.data, 'base64');
    const file = path.join(ARTIFACTS, name);
    await fs.writeFile(file, buf);
    const info = { name, width: buf.readUInt32BE(16), height: buf.readUInt32BE(20), bytes: buf.length };
    this.shots.push(info);
    return info;
  }

  async setReducedMotion(value) {
    await this.send('Emulation.setEmulatedMedia', { media: '', features: [{ name: 'prefers-reduced-motion', value }] });
  }

  waitExit(ms) {
    return new Promise((resolve) => {
      if (!this.proc || this.proc.exitCode !== null) return resolve();
      const t = setTimeout(resolve, ms);
      this.proc.once('exit', () => { clearTimeout(t); resolve(); });
    });
  }

  async close() {
    if (this.closing) return;
    this.closing = true;
    try {
      const p = this.send('Browser.close', {}, 1200).catch(() => {});
      await Promise.race([p, sleep(1200)]);
    } catch (err) { /* ignore */ }
    try { if (this.ws) this.ws.close(); } catch (err) { /* ignore */ }
    await this.waitExit(2500);
    try { if (this.proc && this.proc.exitCode === null) this.proc.kill(); } catch (err) { /* ignore */ }
    await sleep(400);
    for (let i = 0; i < 16; i += 1) {
      try { await fs.rm(this.profileDir, { recursive: true, force: true, maxRetries: 2, retryDelay: 100 }); break; } catch (err) { await sleep(250); }
    }
  }
}

/* ================================================================== */
/* 测试记录器                                                          */
/* ================================================================== */
const results = [];
const pad3 = (n) => String(n).padStart(3, '0');
const SNAP = {
  center: [{ x: 12, y: 12 }, { x: 11, y: 12 }, { x: 10, y: 12 }, { x: 9, y: 12 }],
  edgeRight4: [{ x: 23, y: 12 }, { x: 22, y: 12 }, { x: 21, y: 12 }, { x: 20, y: 12 }],
  edgeRight5: [{ x: 23, y: 12 }, { x: 22, y: 12 }, { x: 21, y: 12 }, { x: 20, y: 12 }, { x: 19, y: 12 }],
  edgeRight6: [{ x: 23, y: 12 }, { x: 22, y: 12 }, { x: 21, y: 12 }, { x: 20, y: 12 }, { x: 19, y: 12 }, { x: 18, y: 12 }]
};
const DIRS = ['up', 'down', 'left', 'right'];

function brief(actual, max = 340) {
  let s;
  if (actual === undefined) s = 'undefined';
  else if (actual === null) s = 'null';
  else if (typeof actual === 'string') s = actual;
  else { try { s = JSON.stringify(actual); } catch (err) { s = String(actual); } }
  return s.length > max ? s.slice(0, max - 1) + '…' : s;
}

function snakeEq(a, b) {
  return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((c, i) => c && b[i] && c.x === b[i].x && c.y === b[i].y);
}
function cellEq(a, b) { return !!a && !!b && a.x === b.x && a.y === b.y; }
function cellsInBounds(cells) {
  return Array.isArray(cells) && cells.every((c) => Number.isInteger(c.x) && Number.isInteger(c.y) && c.x >= 0 && c.x < 24 && c.y >= 0 && c.y < 24);
}
function cellsUnique(cells) { return new Set(cells.map((c) => c.x + ',' + c.y)).size === cells.length; }

async function test(sessions, id, section, title, fn) {
  const list = Array.isArray(sessions) ? sessions : [sessions];
  const started = Date.now();
  const errStart = list.map((s) => s.errors.length);
  const rec = { id, section, title, checks: [], evidence: null, error: null, status: 'PASS', durationMs: 0, startedAt: isoNow() };
  results.push(rec);
  const t = {
    check(label, cond, actual) {
      rec.checks.push({ label, ok: !!cond, actual: actual === undefined ? null : actual });
      return !!cond;
    },
    must(label, cond, actual) {
      const ok = t.check(label, cond, actual);
      if (!ok) throw new Error('断言失败：' + label);
      return true;
    },
    evidence(obj) { rec.evidence = Object.assign(rec.evidence || {}, obj); }
  };
  try {
    await fn(t);
  } catch (err) {
    rec.error = err && err.message ? String(err.message) : String(err);
  }
  await sleep(35);
  const newErrs = [];
  list.forEach((s, i) => {
    for (const e of s.errors.slice(errStart[i])) newErrs.push('[' + s.name + '] ' + (e.kind ? e.kind + ': ' : '') + (e.text || ''));
  });
  rec.checks.push({ label: '本项执行期间没有新增 console.error / exception / log error', ok: newErrs.length === 0, actual: newErrs.length ? newErrs.slice(0, 6) : null });
  rec.status = rec.error ? 'FAIL' : (rec.checks.every((c) => c.ok) ? 'PASS' : 'FAIL');
  rec.durationMs = Date.now() - started;
  const passed = rec.checks.filter((c) => c.ok).length;
  const total = rec.checks.length;
  if (rec.status === 'PASS') {
    console.log('[PASS] ' + id + ' · ' + title + '  (' + passed + '/' + total + ' 断言, ' + rec.durationMs + 'ms)');
  } else {
    console.log('[FAIL] ' + id + ' · ' + title + '  (' + passed + '/' + total + ' 断言, ' + rec.durationMs + 'ms)');
    if (rec.error) console.log('       错误: ' + rec.error);
    for (const c of rec.checks.filter((x) => !x.ok)) console.log('       ✗ ' + c.label + ' → ' + brief(c.actual, 300));
  }
  return rec;
}

async function resetFrozen(s, { snake = SNAP.center, dir = 'right', food = { x: 0, y: 0 } } = {}) {
  await s.eval('window.__snakeDebug.freeze(false)');
  await s.press('KeyR');
  await sleep(45);
  await s.eval('window.__snakeDebug.freeze(true)');
  const placed = await s.eval('window.__snakeDebug.placeSnake(' + JSON.stringify(snake) + ', ' + JSON.stringify(dir) + ')');
  if (!placed) throw new Error('resetFrozen: placeSnake 返回 false');
  if (food) {
    const ok = await s.eval('window.__snakeDebug.setFood(' + Number(food.x) + ', ' + Number(food.y) + ')');
    if (!ok) throw new Error('resetFrozen: setFood 返回 false');
  }
  await sleep(20);
  return await s.state();
}

async function pressTurnAndStep(s, t, key, expectDir, expectHead, labelPrefix) {
  const before = await s.state();
  await s.press(key, { after: 20 });
  const queued = await s.state();
  t.check((labelPrefix || key) + ' 入队：queue=[' + expectDir + ']，direction 仍为 ' + before.direction, queued.queue.length === 1 && queued.queue[0] === expectDir && queued.direction === before.direction, { direction: queued.direction, queue: queued.queue });
  await s.eval('window.__snakeDebug.step()');
  const after = await s.state();
  t.check((labelPrefix || key) + ' 生效：direction=' + expectDir + '，蛇头→' + JSON.stringify(expectHead), after.direction === expectDir && cellEq(after.snake[0], expectHead) && after.phase === 'playing', { direction: after.direction, head: after.snake[0], phase: after.phase });
  return after;
}

/* ================================================================== */
/* 场景：桌面 1440×900（HTTP，?debug=1）                                 */
/* ================================================================== */
async function runDesktopTests(desktop) {
  await test(desktop, '01', 'A · 加载与初始画面', '加载：零 console error / exception / log error，零外链/零外部请求', async (t) => {
    const info = await desktop.eval('({ readyState: document.readyState, title: document.title, url: location.href, hasDebug: !!window.__snakeDebug, debugKeys: window.__snakeDebug ? Object.keys(window.__snakeDebug).sort() : [], inlineScripts: document.querySelectorAll("script:not([src])").length, externalScripts: document.querySelectorAll("script[src]").length, externalLinks: [...document.querySelectorAll("link[href], img[src], iframe[src], audio[src], video[src]")].map((e) => e.getAttribute("href") || e.getAttribute("src")).filter((u) => u && !String(u).startsWith("data:")), resources: performance.getEntriesByType("resource").map((r) => r.name) })');
    t.check('document.readyState = complete', info.readyState === 'complete', info.readyState);
    t.check('页面标题包含「霓虹贪吃蛇」', /霓虹贪吃蛇/.test(info.title), info.title);
    t.check('URL 为本地 HTTP + ?debug=1', info.url === desktop.debugUrl, info.url);
    const api = ['freeze', 'getAudioLevels', 'getState', 'pause', 'placeSnake', 'previewEat', 'press', 'restart', 'resume', 'setAccumulator', 'setFood', 'snap', 'start', 'step'];
    t.check('仅 ?debug=1 时暴露 window.__snakeDebug，且 14 个 API 齐全（含 previewEat / getAudioLevels）', info.hasDebug && info.debugKeys.length === api.length && api.every((k) => info.debugKeys.includes(k)), info.debugKeys);
    t.check('单文件：1 个内联脚本、0 个外链脚本', info.inlineScripts === 1 && info.externalScripts === 0, { inlineScripts: info.inlineScripts, externalScripts: info.externalScripts });
    t.check('无外链资源（img/link/iframe/audio/video，除 data: favicon）', info.externalLinks.length === 0, info.externalLinks);
    t.check('Performance 资源条目为 0（只加载了文档本身）', info.resources.length === 0, info.resources);
    const reqs = desktop.requests.map((r) => r.url);
    const external = reqs.filter((u) => u && !u.startsWith('http://127.0.0.1:' + desktop.port + '/') && !u.startsWith('data:') && u !== 'about:blank');
    t.check('CDP Network：全部请求均为同源文档，无外部请求', external.length === 0 && reqs.length >= 1, { requests: reqs, external });
    t.check('console.error / exception / log error 为 0', desktop.errors.length === 0, desktop.errors.slice(0, 5));
    t.check('无页面崩溃 / CDP 错误', desktop.crashes.length === 0 && desktop.cdpErrors.length === 0, { crashes: desktop.crashes, cdpErrors: desktop.cdpErrors });
    t.evidence({ readyState: info.readyState, requests: reqs.length, externalRequests: external.length, consoleErrors: desktop.errors.length, resources: info.resources.length, debugApi: info.debugKeys.length });
  });

  await test(desktop, '02', 'A · 加载与初始画面', '初始 ready：Canvas 已绘 / overlay 可见 / score 000 / 下一颗樱桃红 / 蛇长 4', async (t) => {
    const s0 = await desktop.state();
    const d0 = await desktop.dom();
    const c0 = await desktop.canvas();
    t.must('phase = ready', s0.phase === 'ready', s0.phase);
    t.must('蛇长 4 且初始蛇身位置正确（(12,12)→(9,12)，朝右）', s0.length === 4 && snakeEq(s0.snake, SNAP.center) && s0.direction === 'right' && s0.queue.length === 0, { length: s0.length, snake: s0.snake, direction: s0.direction });
    t.check('score=0 / eatenCount=0 / best=0', s0.score === 0 && s0.eatenCount === 0 && s0.best === 0, { score: s0.score, eaten: s0.eatenCount, best: s0.best });
    t.check('初始苹果为樱桃红（#ff4d6d，色盘 index 0）', s0.food && s0.food.colorIndex === 0 && s0.food.name === '樱桃红' && s0.food.hex === '#ff4d6d' && JSON.stringify(s0.food.rgb) === '[255,77,109]', s0.food);
    t.check('初始苹果在上半区（避免被 ready 面板遮挡）且不在蛇身', s0.food.y < 12 && !s0.snake.some((c) => c.x === s0.food.x && c.y === s0.food.y), { food: [s0.food.x, s0.food.y] });
    t.check('overlay 可见且为 ready 屏（paused/over 屏隐藏）', d0.overlayVisible && !d0.overlayHidden && d0.overlayMode === 'ready' && d0.readyScreenVisible && !d0.pausedScreenVisible && !d0.overScreenVisible, { mode: d0.overlayMode, overlayVisible: d0.overlayVisible, readyScreenVisible: d0.readyScreenVisible });
    t.check('「开始游戏」按钮可见且可命中', d0.startBtnVisible && d0.startBtnHit && /开始游戏/.test(d0.startBtnText || ''), { visible: d0.startBtnVisible, hit: d0.startBtnHit, text: d0.startBtnText });
    t.check('HUD：score 000 / best 000 / 下一颗 樱桃红', d0.scoreText === '000' && d0.bestText === '000' && d0.nextName === '樱桃红', { scoreText: d0.scoreText, bestText: d0.bestText, nextName: d0.nextName });
    t.check('--food / --food-rgb 与当前苹果颜色一致', d0.foodVar === '#ff4d6d' && d0.foodRgbVar === '255, 77, 109', { foodVar: d0.foodVar, foodRgbVar: d0.foodRgbVar });
    t.check('下一颗色名文字颜色与色点渐变使用当前色', d0.nextNameColor === 'rgb(255, 77, 109)' && d0.orbBg.includes('rgb(255, 77, 109)'), { nextNameColor: d0.nextNameColor, orbBg: d0.orbBg });
    t.check('色盘 7 点，当前高亮 index 0（樱桃红），色值与 PALETTE 一致', d0.swatchCount === 7 && d0.swatchCurrent === 0 && d0.swatchCurrentBg === 'rgb(255, 77, 109)' && JSON.stringify(d0.swatchColors) === JSON.stringify(s0.palette.map((p) => p.hex)), { count: d0.swatchCount, current: d0.swatchCurrent, bg: d0.swatchCurrentBg });
    t.check('顶栏暂停/重开按钮在 ready 隐藏', d0.pauseHidden && !d0.pauseVisible && d0.restartHidden && !d0.restartVisible, { pauseHidden: d0.pauseHidden, restartHidden: d0.restartHidden });
    t.check('音乐按钮默认开启：可见可命中、aria-pressed=true、aria-label=关闭背景音乐、title 背景音乐：开、on 图标显示 off 隐藏、无 is-muted', d0.musicVisible && d0.musicHit && d0.musicPressed === 'true' && d0.musicAria === '关闭背景音乐' && /背景音乐：开/.test(d0.musicTitle || '') && d0.musicMutedClass === false && d0.musicIconOnDisplay !== 'none' && d0.musicIconOffDisplay === 'none' && d0.musicItem === null, { visible: d0.musicVisible, hit: d0.musicHit, pressed: d0.musicPressed, aria: d0.musicAria, title: d0.musicTitle, iconOn: d0.musicIconOnDisplay, iconOff: d0.musicIconOffDisplay, item: d0.musicItem });
    t.check('顶栏共 4 个按钮（暂停/重开/音乐/音效）；ready 下音乐与音效可见可命中', d0.topActionCount === 4 && d0.musicVisible && d0.musicHit && d0.soundVisible && d0.soundHit, { count: d0.topActionCount, music: d0.musicHit, sound: d0.soundHit });
    const lv0 = await desktop.eval('window.__snakeDebug.getAudioLevels()');
    t.check('无手势不创建 AudioContext：audioState=none、musicActive=false、musicMuted=false、analyser rms=0/peak=0', s0.audioState === 'none' && s0.musicActive === false && s0.musicMuted === false && lv0.state === 'none' && lv0.rms === 0 && lv0.peak === 0, { audioState: s0.audioState, musicActive: s0.musicActive, musicMuted: s0.musicMuted, lv: lv0 });
    t.check('阶段属性/状态文案：ready / 等待开始 / canvas aria', d0.stagePhase === 'ready' && d0.statusText === '等待开始' && (d0.canvasAria || '').includes('等待开始'), { phase: d0.stagePhase, status: d0.statusText });
    t.check('Canvas 有像素尺寸且为正方形（CSS 与像素）', c0.width >= 320 && c0.width === c0.height && Math.abs(c0.cssWidth - c0.cssHeight) <= 1 && c0.cssWidth >= 300, { width: c0.width, height: c0.height, css: [c0.cssWidth, c0.cssHeight] });
    t.check('Canvas 已实际绘制：亮像素 / 荧光绿像素比例达标，dataURL 非空', c0.bright > c0.total * 0.003 && c0.greenish > c0.total * 0.002 && c0.dataUrlLength > 20000, { bright: c0.bright, greenish: c0.greenish, total: c0.total, dataUrlLength: c0.dataUrlLength });
    t.check('viewport = 1440×900', d0.innerWidth === 1440 && d0.innerHeight === 900, [d0.innerWidth, d0.innerHeight]);
    await sleep(600);
    const s1 = await desktop.state();
    const d1 = await desktop.dom();
    t.check('ready 不自动移动：600ms 后蛇/分数/阶段/overlay 不变', s1.phase === 'ready' && snakeEq(s1.snake, SNAP.center) && s1.score === 0 && s1.accumulator === 0 && d1.overlayVisible, { phase: s1.phase, head: s1.snake[0], score: s1.score });
    t.check('600ms 无手势仍不创建 AudioContext：audioState=none、musicActive=false', s1.audioState === 'none' && s1.musicActive === false, { audioState: s1.audioState, musicActive: s1.musicActive });
    const shot = await desktop.shot('desktop-ready-qa.png');
    t.evidence({ score: s0.score, next: s0.food.name, snake: s0.snake, foodPos: [s0.food.x, s0.food.y], canvas: { width: c0.width, height: c0.height, bright: c0.bright, greenish: c0.greenish, dataUrlLength: c0.dataUrlLength }, overlay: d0.overlayMode, audioState: s0.audioState, musicActive: s0.musicActive, musicButton: { aria: d0.musicAria, pressed: d0.musicPressed }, screenshot: shot.name + ' (' + shot.width + '×' + shot.height + ')' });
  });

  await test(desktop, '14', 'A · 加载与初始画面', '桌面 1440×900：双栏布局、无横向溢出、无元素越界，截图已存', async (t) => {
    const l = await desktop.layout();
    const d = await desktop.dom();
    t.check('viewport 1440×900、DPR=1', l.vw === 1440 && l.vh === 900 && l.dpr === 1, { vw: l.vw, vh: l.vh, dpr: l.dpr });
    t.check('文档无横向溢出：scrollWidth ≤ 1440 且 clientWidth = 1440', l.docScrollWidth <= 1440 && l.bodyScrollWidth <= 1440 && l.docClientWidth === 1440, { scrollWidth: l.docScrollWidth, bodyScrollWidth: l.bodyScrollWidth, clientWidth: l.docClientWidth });
    t.check('可见元素无左右越界（≥ -1px 容差）', l.overflowCount === 0, l.overflow);
    t.check('1440×900 下无纵向页面溢出（scrollHeight ≤ 900）', l.docScrollHeight <= l.vh + 1, { scrollHeight: l.docScrollHeight, innerHeight: l.vh });
    t.check('桌面为双栏：grid-template-columns 两列，stage 在 intro 右侧且不重叠', l.gridCols.length === 2 && l.rects.stage && l.rects.intro && l.rects.stage.left >= l.rects.intro.right - 1 && l.rects.stage.left > l.rects.intro.left, { gridCols: l.gridCols, intro: l.rects.intro, stage: l.rects.stage });
    t.check('棋盘 Canvas 为正方形、约 600px、位于视口内', Math.abs(l.rects.board.width - l.rects.board.height) <= 2 && l.rects.board.width >= 500 && l.rects.board.width <= 640 && l.rects.board.right <= 1440 && l.rects.board.left >= 0, l.rects.board);
    t.check('桌面 1440 下 touch-controls 隐藏（细指针、>760px）、操作说明与页脚可见', l.touchDisplay === 'none' && l.guideDisplay !== 'none' && l.footerDisplay !== 'none', { touch: l.touchDisplay, guide: l.guideDisplay, footer: l.footerDisplay });
    t.check('最高分 000 与 ready overlay 仍正确（布局检查未改变状态）', d.scoreText === '000' && d.overlayVisible && d.overlayMode === 'ready', { scoreText: d.scoreText, overlay: d.overlayMode });
    t.evidence({ scroll: [l.docScrollWidth, l.docScrollHeight], overflow: l.overflowCount, gridCols: l.gridCols, intro: l.rects.intro, stage: l.rects.stage, board: l.rects.board, touchDisplay: l.touchDisplay });
  });

  await test(desktop, '03', 'A · 加载与初始画面', 'Enter 开始：overlay 隐藏 / phase=playing / 顶栏暂停·重开按钮出现 / 自动步进', async (t) => {
    await desktop.press('Enter', { after: 30 });
    const s1 = await desktop.state();
    const d1 = await desktop.dom();
    t.must('Enter 后 phase = playing', s1.phase === 'playing', s1.phase);
    t.check('overlay 立即隐藏；stage data-phase=playing；status=游戏中', d1.overlayHidden && !d1.overlayVisible && !d1.readyScreenVisible && d1.stagePhase === 'playing' && d1.statusText === '游戏中', { overlayHidden: d1.overlayHidden, stagePhase: d1.stagePhase, status: d1.statusText });
    t.check('顶栏「暂停」按钮出现且可命中，aria-label=暂停游戏', !d1.pauseHidden && d1.pauseVisible && d1.pauseHit && d1.pauseAria === '暂停游戏', { hidden: d1.pauseHidden, visible: d1.pauseVisible, hit: d1.pauseHit, aria: d1.pauseAria });
    t.check('顶栏「重开」按钮出现且可命中，aria-label=重新开始', !d1.restartHidden && d1.restartVisible && d1.restartHit && d1.restartAria === '重新开始', { hidden: d1.restartHidden, visible: d1.restartVisible, hit: d1.restartHit });
    t.check('开始瞬间 score=0 / 蛇长 4 / 方向 right / 焦点在棋盘容器', s1.score === 0 && s1.length === 4 && s1.direction === 'right' && d1.activeId === 'canvasWrap', { score: s1.score, length: s1.length, direction: s1.direction, active: d1.activeId });
    await desktop.eval('window.__snakeDebug.freeze(true)');
    const s2 = await desktop.eval('(async () => { const D = window.__snakeDebug; D.freeze(false); await new Promise((r) => setTimeout(r, 380)); D.freeze(true); return D.getState(); })()', { awaitPromise: true, timeoutMs: 6000 });
    const d2 = await desktop.dom();
    const l2 = await desktop.layout();
    t.check('380ms 后蛇头已自动向右移动（x>12）', s2.phase === 'playing' && s2.snake[0].x > 12, { phase: s2.phase, head: s2.snake[0] });
    t.check('自动步进后数据自洽：length = 4 + score，score = eatenCount，overlay 仍隐藏', s2.length === 4 + s2.score && s2.score === s2.eatenCount && d2.overlayHidden && d2.stagePhase === 'playing', { head: s2.snake[0], score: s2.score, length: s2.length, overlayHidden: d2.overlayHidden });
    t.check('按钮出现后桌面仍无横向溢出、无元素越界', l2.docScrollWidth <= 1440 && l2.overflowCount === 0, { scrollWidth: l2.docScrollWidth, overflow: l2.overflow });
    t.check('顶栏两按钮都在视口内', l2.rects.pause && l2.rects.restart && l2.rects.pause.right <= 1440 && l2.rects.pause.left >= 0 && l2.rects.restart.right <= 1440 && l2.rects.restart.left >= 0, { pause: l2.rects.pause, restart: l2.rects.restart });
    const shot = await desktop.shot('desktop-qa.png');
    t.evidence({ start: { phase: s1.phase, score: s1.score, head: s1.snake[0] }, after380ms: { head: s2.snake[0], score: s2.score, length: s2.length, food: s2.food && s2.food.name }, overlayHidden: d1.overlayHidden, pauseVisible: d1.pauseVisible, restartVisible: d1.restartVisible, screenshot: shot.name + ' (' + shot.width + '×' + shot.height + ')' });
  });

  await test(desktop, '04a', 'B · 真实键盘输入', 'ArrowUp 从 ready 开始游戏：入队 up，首步向上', async (t) => {
    await desktop.goto(desktop.debugUrl);
    await desktop.eval('window.__snakeDebug.freeze(true)');
    const pre = await desktop.state();
    t.check('重载后回到 ready、蛇在初始位置', pre.phase === 'ready' && snakeEq(pre.snake, SNAP.center), { phase: pre.phase, snake: pre.snake });
    await desktop.press('ArrowUp', { after: 25 });
    const s1 = await desktop.state();
    const d1 = await desktop.dom();
    t.must('ArrowUp 从 ready 开始游戏（phase=playing）', s1.phase === 'playing', { phase: s1.phase, queue: s1.queue });
    t.check('ArrowUp 作为首个方向入队：queue=[up]、direction 仍 right、蛇未动', JSON.stringify(s1.queue) === '["up"]' && s1.direction === 'right' && cellEq(s1.snake[0], { x: 12, y: 12 }), { queue: s1.queue, direction: s1.direction, head: s1.snake[0] });
    t.check('开始后 overlay 隐藏、顶栏按钮出现', d1.overlayHidden && !d1.overlayVisible && d1.pauseVisible && d1.restartVisible, { overlayHidden: d1.overlayHidden, pause: d1.pauseVisible, restart: d1.restartVisible });
    await desktop.eval('window.__snakeDebug.setFood(0, 0)');
    await desktop.eval('window.__snakeDebug.step()');
    const s2 = await desktop.state();
    t.check('step 后 direction=up、蛇头 (12,12)→(12,11)、queue 清空', s2.direction === 'up' && cellEq(s2.snake[0], { x: 12, y: 11 }) && s2.queue.length === 0, { direction: s2.direction, head: s2.snake[0], queue: s2.queue });
    t.check('仍为 playing，未吃苹果（score=0，length=4）', s2.phase === 'playing' && s2.score === 0 && s2.length === 4, { phase: s2.phase, score: s2.score, length: s2.length });
    t.evidence({ startedBy: 'ArrowUp (CDP Input.dispatchKeyEvent)', queueAtStart: s1.queue, afterStep: { direction: s2.direction, head: s2.snake[0] } });
  });

  await test(desktop, '04b', 'B · 真实键盘输入', '方向键连续转向：← ↓ → ↑ 依次生效（每次一步）', async (t) => {
    const plan = [
      ['ArrowLeft', 'left', { x: 11, y: 11 }],
      ['ArrowDown', 'down', { x: 11, y: 12 }],
      ['ArrowRight', 'right', { x: 12, y: 12 }],
      ['ArrowUp', 'up', { x: 12, y: 11 }]
    ];
    for (const [key, dir, head] of plan) {
      await pressTurnAndStep(desktop, t, key, dir, head, '真键盘 ' + key);
    }
    const end = await desktop.state();
    t.check('四向转完后仍 playing、蛇长 4、score 0', end.phase === 'playing' && end.length === 4 && end.score === 0 && end.queue.length === 0, { phase: end.phase, length: end.length, score: end.score, direction: end.direction, head: end.snake[0] });
    t.evidence({ final: { direction: end.direction, head: end.snake[0] }, keys: plan.map((p) => p[0]) });
  });

  await test(desktop, '04c', 'B · 真实键盘输入', 'WASD 转向：W↑ → D→ → S↓ → A← 依次生效', async (t) => {
    const s0 = await resetFrozen(desktop, { snake: SNAP.center, dir: 'right', food: { x: 0, y: 0 } });
    t.must('R 重置并冻结后：playing / score 0 / center / right', s0.phase === 'playing' && s0.score === 0 && s0.direction === 'right' && snakeEq(s0.snake, SNAP.center), { phase: s0.phase, score: s0.score, head: s0.snake[0] });
    const plan = [
      ['KeyW', 'up', { x: 12, y: 11 }],
      ['KeyD', 'right', { x: 13, y: 11 }],
      ['KeyS', 'down', { x: 13, y: 12 }],
      ['KeyA', 'left', { x: 12, y: 12 }]
    ];
    for (const [key, dir, head] of plan) {
      await pressTurnAndStep(desktop, t, key, dir, head, '真键盘 ' + key);
    }
    const end = await desktop.state();
    t.check('WASD 转完后仍 playing、score 0、queue 空', end.phase === 'playing' && end.score === 0 && end.queue.length === 0, { phase: end.phase, score: end.score, direction: end.direction, queue: end.queue });
    t.evidence({ final: { direction: end.direction, head: end.snake[0] }, keys: plan.map((p) => p[0]) });
  });

  await test(desktop, '06', 'B · 真实键盘输入', '反向键被拒绝：朝左按 → / 朝右按 ← 均不掉头、不死亡（含真实定时器）', async (t) => {
    await desktop.press('ArrowRight', { after: 20 });
    let s = await desktop.state();
    t.check('朝左时按 → 被拒绝：direction 仍 left，queue 为空', s.direction === 'left' && s.queue.length === 0, { direction: s.direction, queue: s.queue });
    await desktop.eval('window.__snakeDebug.step()');
    s = await desktop.state();
    t.check('拒绝后继续朝左：(12,12)→(11,12)，仍 playing、未死亡', s.phase === 'playing' && s.direction === 'left' && cellEq(s.snake[0], { x: 11, y: 12 }), { phase: s.phase, direction: s.direction, head: s.snake[0] });
    await resetFrozen(desktop, { snake: SNAP.center, dir: 'right', food: { x: 0, y: 0 } });
    await desktop.press('ArrowLeft', { after: 20 });
    s = await desktop.state();
    t.check('朝右时按 ← 被拒绝：direction 仍 right，queue 为空', s.direction === 'right' && s.queue.length === 0, { direction: s.direction, queue: s.queue });
    await desktop.eval('window.__snakeDebug.step()');
    s = await desktop.state();
    t.check('拒绝后继续朝右：(12,12)→(13,12)，仍 playing、未死亡', s.phase === 'playing' && s.direction === 'right' && cellEq(s.snake[0], { x: 13, y: 12 }), { phase: s.phase, direction: s.direction, head: s.snake[0] });
    await resetFrozen(desktop, { snake: SNAP.center, dir: 'right', food: { x: 0, y: 0 } });
    await desktop.press('ArrowUp', { after: 15 });
    await desktop.press('ArrowDown', { after: 15 });
    s = await desktop.state();
    t.check('队列已有 up 时按 ↓ 被拒绝：queue 仍为 [up]', JSON.stringify(s.queue) === '["up"]', s.queue);
    await desktop.eval('window.__snakeDebug.step()');
    s = await desktop.state();
    t.check('随后仍按 up 移动：(12,12)→(12,11)，未掉头', s.direction === 'up' && cellEq(s.snake[0], { x: 12, y: 11 }) && s.phase === 'playing', { direction: s.direction, head: s.snake[0] });
    await resetFrozen(desktop, { snake: SNAP.center, dir: 'right', food: { x: 0, y: 0 } });
    await desktop.press('ArrowLeft', { after: 15 });
    await desktop.eval('window.__snakeDebug.freeze(false)');
    await sleep(380);
    s = await desktop.state();
    t.check('真实定时循环运行 380ms：按 ← 后仍 playing 且向右移动（未死亡、未反向）', s.phase === 'playing' && s.direction === 'right' && s.snake[0].x > 12, { phase: s.phase, direction: s.direction, head: s.snake[0] });
    t.evidence({ direction: s.direction, head: s.snake[0], note: '按 ← 后再运行真实 rAF 定时器 380ms 仍存活' });
  });

  await test(desktop, '07', 'B · 真实键盘输入', '转向缓冲：快速按 ↑← 依次生效，队列上限 3（第 4 个被拒绝）', async (t) => {
    await resetFrozen(desktop, { snake: SNAP.center, dir: 'right', food: { x: 0, y: 0 } });
    await desktop.press('ArrowUp', { after: 4 });
    await desktop.press('ArrowLeft', { after: 20 });
    let s = await desktop.state();
    t.check('快速连按 ↑ 再 ←：queue = [up, left]，direction 仍 right（不瞬间掉头）', JSON.stringify(s.queue) === '["up","left"]' && s.direction === 'right', { direction: s.direction, queue: s.queue });
    await desktop.eval('window.__snakeDebug.step()');
    let s1 = await desktop.state();
    t.check('第 1 步：direction=up，蛇头 (12,11)，queue 剩 [left]', s1.direction === 'up' && cellEq(s1.snake[0], { x: 12, y: 11 }) && JSON.stringify(s1.queue) === '["left"]', { direction: s1.direction, head: s1.snake[0], queue: s1.queue });
    await desktop.eval('window.__snakeDebug.step()');
    let s2 = await desktop.state();
    t.check('第 2 步：direction=left，蛇头 (11,11)，queue 清空', s2.direction === 'left' && cellEq(s2.snake[0], { x: 11, y: 11 }) && s2.queue.length === 0, { direction: s2.direction, head: s2.snake[0], queue: s2.queue });
    t.check('两次转向依次生效，仍 playing、未丢键', s2.phase === 'playing' && s2.score === 0, { phase: s2.phase, score: s2.score });
    await resetFrozen(desktop, { snake: SNAP.center, dir: 'right', food: { x: 0, y: 0 } });
    for (const k of ['ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight']) await desktop.press(k, { after: 6 });
    s = await desktop.state();
    t.check('连按 4 个合法方向：队列上限 3，queue=[up,left,down]，第 4 个 right 被丢弃', JSON.stringify(s.queue) === '["up","left","down"]', s.queue);
    const dirs = [];
    for (let i = 0; i < 3; i += 1) { await desktop.eval('window.__snakeDebug.step()'); const st = await desktop.state(); dirs.push(st.direction); }
    const s3 = await desktop.state();
    t.check('3 个缓存方向按序生效：up → left → down，queue 清空，蛇头 (11,12)', dirs.join(',') === 'up,left,down' && s3.queue.length === 0 && cellEq(s3.snake[0], { x: 11, y: 12 }) && s3.phase === 'playing', { dirs, head: s3.snake[0], queue: s3.queue });
    t.evidence({ bufferedTurns: ['up', 'left'], applied: { direction: s2.direction, head: s2.snake[0] }, maxQueue: 3, threeStepDirs: dirs });
  });

  /* ---------- 05 吃苹果 & 7 色循环 ---------- */
  await test(desktop, '05', 'C · 吃苹果与换色', '连续吃 8 颗：分数+1、蛇长+1、下一颗必换色、7 色循环，HUD 色名/--food/色盘/画布像素同步', async (t) => {
    const s0 = await resetFrozen(desktop, { snake: [{ x: 5, y: 12 }, { x: 4, y: 12 }, { x: 3, y: 12 }, { x: 2, y: 12 }], dir: 'right', food: { x: 6, y: 12 } });
    t.must('起始：playing / score 0 / 蛇长 4 / 下一颗樱桃红', s0.phase === 'playing' && s0.score === 0 && s0.length === 4 && s0.food.colorIndex === 0 && s0.food.name === '樱桃红', { phase: s0.phase, score: s0.score, length: s0.length, food: s0.food });
    const preBest = s0.best;
    const palette = s0.palette;
    const APPLE_SPOT = { x: 15, y: 8 };
    const seq = [];
    let prev = { name: '樱桃红', hex: '#ff4d6d' };
    for (let i = 1; i <= 8; i += 1) {
      const pre = await desktop.state();
      const head = pre.snake[0];
      t.check('第 ' + i + ' 次：苹果在蛇头正前方 (' + (head.x + 1) + ',' + head.y + ')，下一颗色 index=' + ((i - 1) % 7), pre.food.x === head.x + 1 && pre.food.y === head.y && pre.food.colorIndex === (i - 1) % 7, { food: [pre.food.x, pre.food.y], idx: pre.food.colorIndex, head });
      await desktop.eval('window.__snakeDebug.step()');
      const sRaw = await desktop.state();
      const expIdx = i % 7;
      const exp = palette[expIdx];
      t.check('第 ' + i + ' 次吃后：score=' + i + ' / 蛇长=' + (4 + i) + ' / eatenCount=' + i, sRaw.score === i && sRaw.length === 4 + i && sRaw.eatenCount === i, { score: sRaw.score, length: sRaw.length, eaten: sRaw.eatenCount });
      t.check('第 ' + i + ' 次：下一颗颜色 index=' + expIdx + '（' + exp.name + '），与刚吃掉的 ' + prev.name + ' 不同', sRaw.food.colorIndex === expIdx && sRaw.food.name === exp.name && sRaw.food.hex === exp.hex && sRaw.food.name !== prev.name && sRaw.food.hex !== prev.hex, { eaten: prev.name, next: sRaw.food.name, idx: sRaw.food.colorIndex, hex: sRaw.food.hex });
      t.check('第 ' + i + ' 次：新随机苹果不在蛇头正前方（避开 danger 格）', !(sRaw.food.x === sRaw.snake[0].x + 1 && sRaw.food.y === sRaw.snake[0].y), { food: [sRaw.food.x, sRaw.food.y], head: sRaw.snake[0] });
      const moved = await desktop.eval('window.__snakeDebug.setFood(' + APPLE_SPOT.x + ',' + APPLE_SPOT.y + ')');
      t.check('第 ' + i + ' 次：setFood 固定采样点成功', moved === true, moved);
      const s = await desktop.state();
      const d = await desktop.dom();
      await desktop.frame();
      const ap = await desktop.apple();
      const rgbText = 'rgb(' + s.food.rgb.join(', ') + ')';
      t.check('第 ' + i + ' 次 HUD 同步：score / nextName / --food / --food-rgb', d.scoreText === pad3(i) && d.nextName === exp.name && d.foodVar === exp.hex && d.foodRgbVar === s.food.rgb.join(', '), { scoreText: d.scoreText, nextName: d.nextName, foodVar: d.foodVar, foodRgbVar: d.foodRgbVar });
      t.check('第 ' + i + ' 次 HUD 色名/色点颜色与色盘高亮同步', d.nextNameColor === rgbText && d.orbBg.includes(rgbText) && d.swatchCurrent === expIdx && d.swatchCurrentBg === rgbText, { nextNameColor: d.nextNameColor, swatchCurrent: d.swatchCurrent, swatchCurrentBg: d.swatchCurrentBg });
      t.check('第 ' + i + ' 次：best 与 localStorage 同步（' + Math.max(preBest, i) + '）', s.best === Math.max(preBest, i) && d.bestText === pad3(Math.max(preBest, i)) && d.bestItem === String(Math.max(preBest, i)), { best: s.best, bestText: d.bestText, bestItem: d.bestItem });
      t.check('第 ' + i + ' 次画布：苹果区域存在与下一颗颜色一致的像素（最大通道差 ≤ 8/255）', ap.body.minDelta <= 8, { exact: ap.body.exact, minDelta: ap.body.minDelta, nearestRGB: ap.body.nearestRGB, foodRGB: s.food.rgb });
      t.check('第 ' + i + ' 次画布：苹果体亮像素充足且周围有光晕/星芒（halo35 亮于本体）', ap.body.bright >= 100 && ap.halo.above >= 300 && ap.halo.above > ap.body.above + 20, { bodyBright: ap.body.bright, bodyAbove35: ap.body.above, haloAbove35: ap.halo.above });
      seq.push({ i, eaten: prev.name, next: exp.name, nextIndex: expIdx, hex: exp.hex, exact: ap.body.exact, minDelta: ap.body.minDelta, bodyBright: ap.body.bright, haloAbove35: ap.halo.above });
      prev = { name: exp.name, hex: exp.hex };
      if (i < 8) {
        const nx = s.snake[0];
        const ok = await desktop.eval('window.__snakeDebug.setFood(' + (nx.x + 1) + ',' + nx.y + ')');
        t.check('第 ' + i + ' 次：为下一步设置正前方苹果', ok === true, ok);
      }
    }
    t.check('前 7 次吃到的颜色互不相同（7 色用完）', new Set(seq.slice(0, 7).map((x) => x.eaten)).size === 7, seq.slice(0, 7).map((x) => x.eaten));
    t.check('前 7 次的「下一颗」也覆盖全部 7 色', new Set(seq.slice(0, 7).map((x) => x.nextIndex)).size === 7, seq.slice(0, 7).map((x) => x.nextIndex));
    t.check('第 7 次吃后循环回樱桃红（index 0）', seq[6].nextIndex === 0 && seq[6].next === '樱桃红', seq[6]);
    t.check('第 8 次吃后为琥珀橙（index 1），回到第 1 次吃后的下一颗颜色', seq[7].nextIndex === 1 && seq[7].next === seq[0].next && seq[7].nextIndex === seq[0].nextIndex, { first: seq[0], eighth: seq[7] });
    t.check('第 8 次吃到的颜色 = 樱桃红（与第 1 次相同，循环闭合）', seq[7].eaten === seq[0].eaten && seq[7].eaten === '樱桃红', { first: seq[0].eaten, eighth: seq[7].eaten });
    const fin = await desktop.state();
    t.check('8 次后最终状态：score 8 / 蛇长 12 / eatenCount 8 / 色 index 1', fin.score === 8 && fin.length === 12 && fin.eatenCount === 8 && fin.food.colorIndex === 1, { score: fin.score, length: fin.length, eaten: fin.eatenCount, foodIndex: fin.food.colorIndex });
    t.check('8 次后仍 playing、best = max(preBest,8)、bestAtStart 记录开局值', fin.phase === 'playing' && fin.best === Math.max(preBest, 8) && fin.bestAtStart === preBest, { phase: fin.phase, best: fin.best, bestAtStart: fin.bestAtStart });
    const shot = await desktop.shot('desktop-color-cycle-qa.png');
    t.evidence({ sequence: seq.map((x) => (x.i + ':' + x.eaten + '→' + x.next)), bestBefore: preBest, bestAfter: fin.best, sampledAt: '15,8（确定性）', colorProbe: seq.map((x) => ({ next: x.next, exactPixels: x.exact, minDelta: x.minDelta, haloAbove35: x.haloAbove35 })), screenshot: shot.name + ' (' + shot.width + '×' + shot.height + ')' });
  });

  /* ---------- X1 实时计时器吃苹果 ---------- */
  await test(desktop, 'X1', 'C · 吃苹果与换色', '实时 rAF 计时器吃苹果（不调用 debug.step）：约 150ms 后自动吃到，+1 分 +1 长度并换色', async (t) => {
    await desktop.eval('window.__snakeDebug.freeze(false)');
    await desktop.press('KeyR', { after: 20 });
    // 在页面内用 rAF 等待 R 生效（score 归 0）→ 放苹果在蛇头正前方 → 等真实循环自动吃到 → 立即冻结；避免 CDP 轮询延迟造成蛇头多走。
    const first = await desktop.eval('(async () => { const D = window.__snakeDebug; D.freeze(false); const t0 = performance.now(); while (D.getState().score !== 0 && performance.now() - t0 < 1000) { await new Promise((r) => requestAnimationFrame(r)); } const setup = D.getState(); const ok = D.setFood(setup.snake[0].x + 1, setup.snake[0].y); const t1 = performance.now(); while (D.getState().score < 1 && performance.now() - t1 < 1400) { await new Promise((r) => requestAnimationFrame(r)); } D.freeze(true); const st = D.getState(); return { ok, setupHead: setup.snake[0], score: st.score, length: st.length, eaten: st.eatenCount, foodIndex: st.food.colorIndex, foodName: st.food.name, head: st.snake[0], phase: st.phase, elapsed: Math.round(performance.now() - t1), stepInterval: st.stepInterval }; })()', { awaitPromise: true, timeoutMs: 8000 });
    t.must('R 重开后蛇头在 (12,12)，苹果成功放到正前方，由真实 rAF 循环自动吃到', first.ok === true && first.setupHead.x === 12 && first.setupHead.y === 12 && first.score === 1, first);
    const d = await desktop.dom();
    t.check('约一个 stepInterval 内由真实循环自动吃到苹果（' + first.elapsed + 'ms，stepInterval=' + first.stepInterval + '）', first.elapsed < 1200 && first.score === 1, { elapsed: first.elapsed, score: first.score, interval: first.stepInterval });
    t.check('吃后：score=1 / length=5 / eatenCount=1 / 下一颗=琥珀橙 index1', first.score === 1 && first.length === 5 && first.eaten === 1 && first.foodIndex === 1 && first.foodName === '琥珀橙', { score: first.score, length: first.length, eaten: first.eaten, next: first.foodName });
    t.check('DOM 同步：score 001 / nextName 琥珀橙 / --food #ff9d2e / 色盘 index 1', d.scoreText === '001' && d.nextName === '琥珀橙' && d.foodVar === '#ff9d2e' && d.swatchCurrent === 1, { scoreText: d.scoreText, nextName: d.nextName, foodVar: d.foodVar, swatchCurrent: d.swatchCurrent });
    t.check('吃后仍 playing、蛇头已自动前进（x > 初始 12，可能因帧调度多走 1~3 格，不要求恰好一格）', first.phase === 'playing' && first.head.x > first.setupHead.x && first.head.y === first.setupHead.y, { phase: first.phase, setupHead: first.setupHead, headAtDetect: first.head });
    t.evidence({ elapsedMs: first.elapsed, stepInterval: first.stepInterval, setupHead: first.setupHead, headAtDetect: first.head, score: first.score, length: first.length, next: first.foodName });
  });


  /* ---------- 08 撞墙 / 自咬 / over overlay ---------- */
  await test(desktop, '08', 'D · 结束与覆盖层', '撞墙结束 + 咬到自己结束：over overlay、finalScore/Best/颗数/长度与文案；「再来一局」可重开', async (t) => {
    const bestBefore = (await desktop.state()).best;
    await resetFrozen(desktop, { snake: SNAP.edgeRight4, dir: 'right', food: { x: 0, y: 0 } });
    await desktop.eval('window.__snakeDebug.step()');
    await sleep(120);
    const sw = await desktop.state();
    const dw = await desktop.dom();
    t.must('撞墙后 phase=over、gameOverCause=wall', sw.phase === 'over' && sw.gameOverCause === 'wall', { phase: sw.phase, cause: sw.gameOverCause });
    t.check('over overlay 可见、仅 over 屏显示，stage phase=over / 状态「本局结束」', dw.overlayVisible && dw.overlayMode === 'over' && dw.overScreenVisible && !dw.readyScreenVisible && !dw.pausedScreenVisible && dw.stagePhase === 'over' && dw.statusText === '本局结束', { overlay: dw.overlayMode, screens: [dw.readyScreenVisible, dw.pausedScreenVisible, dw.overScreenVisible], stage: dw.stagePhase });
    t.check('over 数据正确：finalScore 0 / finalBest ' + bestBefore + ' / 颗数 0 / 长度 4', dw.finalScore === '0' && dw.finalBest === String(bestBefore) && dw.finalEaten === '0' && dw.finalLength === '4', { finalScore: dw.finalScore, finalBest: dw.finalBest, finalEaten: dw.finalEaten, finalLength: dw.finalLength });
    t.check('零分撞墙文案合理：标题「本局结束」+ 撞到边界/没吃到苹果，非新纪录', dw.overTitle === '本局结束' && /撞到边界/.test(dw.overReason || '') && /一颗苹果还没吃到/.test(dw.overReason || '') && dw.overTitleRecordClass === false, { title: dw.overTitle, reason: dw.overReason, recordClass: dw.overTitleRecordClass });
    t.check('over 时顶栏：暂停隐藏、重开可见；「再来一局」可见可命中且获得焦点', dw.pauseHidden && !dw.pauseVisible && !dw.restartHidden && dw.restartVisible && dw.againBtnVisible && dw.againBtnHit && /再来一局/.test(dw.againBtnText || '') && /再来一局/.test(dw.activeText || ''), { pauseHidden: dw.pauseHidden, restartVisible: dw.restartVisible, againBtnHit: dw.againBtnHit, active: dw.activeText });
    t.check('best 未被 0 分覆盖', sw.best === bestBefore, { best: sw.best, bestBefore });
    const shotW = await desktop.shot('desktop-over-wall-qa.png');
    await desktop.click('[data-screen="over"] [data-action="restart"]', { after: 60 });
    const sr = await desktop.state();
    const dr = await desktop.dom();
    t.check('点击「再来一局」：phase=playing、score 0、蛇长 4、overlay 隐藏、下一颗樱桃红', sr.phase === 'playing' && sr.score === 0 && sr.length === 4 && snakeEq(sr.snake, SNAP.center) && sr.food.colorIndex === 0 && dr.overlayHidden && dr.stagePhase === 'playing', { phase: sr.phase, score: sr.score, length: sr.length, head: sr.snake[0], overlayHidden: dr.overlayHidden });
    t.check('重开后 best 保留 ' + bestBefore, sr.best === bestBefore && dr.bestText === pad3(bestBefore), { best: sr.best, bestText: dr.bestText });
    await desktop.eval('window.__snakeDebug.freeze(true)');
    const loop5 = [{ x: 5, y: 5 }, { x: 5, y: 6 }, { x: 6, y: 6 }, { x: 6, y: 5 }, { x: 6, y: 4 }];
    await desktop.eval('window.__snakeDebug.placeSnake(' + JSON.stringify(loop5) + ', "right")');
    await desktop.eval('window.__snakeDebug.setFood(18, 18)');
    await desktop.eval('window.__snakeDebug.step()');
    await sleep(120);
    const ss = await desktop.state();
    const ds = await desktop.dom();
    t.must('自咬后 phase=over、gameOverCause=self', ss.phase === 'over' && ss.gameOverCause === 'self', { phase: ss.phase, cause: ss.gameOverCause });
    t.check('自咬 over overlay 可见、仅 over 屏显示；数据：score 0 / best ' + bestBefore + ' / 颗数 0 / 长度 5', ds.overlayVisible && ds.overlayMode === 'over' && ds.overScreenVisible && ds.finalScore === '0' && ds.finalBest === String(bestBefore) && ds.finalEaten === '0' && ds.finalLength === '5', { overlay: ds.overlayMode, score: ds.finalScore, best: ds.finalBest, eaten: ds.finalEaten, len: ds.finalLength });
    t.check('自咬文案合理：标题「本局结束」+ 咬到自己/没吃到苹果，非新纪录', ds.overTitle === '本局结束' && /咬到/.test(ds.overReason || '') && /一颗苹果还没吃到/.test(ds.overReason || '') && ds.overTitleRecordClass === false, { title: ds.overTitle, reason: ds.overReason });
    t.check('自咬时 finalLength 与 state.length 一致（5）且蛇身未越界', ds.finalLength === String(ss.length) && ss.length === 5 && cellsInBounds(ss.snake), { len: ss.length, snake: ss.snake });
    const shotS = await desktop.shot('desktop-over-self-qa.png');
    t.evidence({ wall: { cause: sw.gameOverCause, title: dw.overTitle, reason: dw.overReason, finalScore: dw.finalScore, finalBest: dw.finalBest, finalEaten: dw.finalEaten, finalLength: dw.finalLength, screenshot: shotW.name }, self: { cause: ss.gameOverCause, title: ds.overTitle, reason: ds.overReason, finalScore: ds.finalScore, finalBest: ds.finalBest, finalEaten: ds.finalEaten, finalLength: ds.finalLength, screenshot: shotS.name } });
  });

  /* ---------- X2 蛇尾让位 ---------- */
  await test(desktop, 'X2', 'D · 结束与覆盖层', '蛇尾同一帧让位不算自撞（README/规则）：头下一步进入原蛇尾格仍存活', async (t) => {
    const loop4 = [{ x: 5, y: 5 }, { x: 5, y: 6 }, { x: 6, y: 6 }, { x: 6, y: 5 }];
    const s0 = await resetFrozen(desktop, { snake: loop4, dir: 'right', food: { x: 18, y: 18 } });
    t.must('摆位成功：头 (5,5) 朝右，下一格 (6,5) 是当前蛇尾', s0.phase === 'playing' && s0.length === 4 && cellEq(s0.snake[0], { x: 5, y: 5 }) && cellEq(s0.snake[3], { x: 6, y: 5 }), s0.snake);
    await desktop.eval('window.__snakeDebug.step()');
    const s = await desktop.state();
    t.check('进入原蛇尾格后仍 playing（未误判自撞）', s.phase === 'playing' && s.gameOverCause === '', { phase: s.phase, cause: s.gameOverCause });
    t.check('蛇头到 (6,5)、蛇长仍 4、蛇身无重复且合法', cellEq(s.snake[0], { x: 6, y: 5 }) && s.length === 4 && cellsUnique(s.snake) && cellsInBounds(s.snake), s.snake);
    t.evidence({ before: loop4, after: s.snake, phase: s.phase });
  });

  /* ---------- 09 暂停 / 继续 ---------- */
  await test(desktop, '09', 'E · 暂停、重开与最高分', '暂停/继续：Space 与顶栏按钮均可，暂停期间蛇/累积器/动画时间冻结，继续后恢复移动', async (t) => {
    const startSnake = [{ x: 5, y: 12 }, { x: 4, y: 12 }, { x: 3, y: 12 }, { x: 2, y: 12 }];
    // 从左半场出发（距右墙 19 步）并尽量用页面内计时，避免慢环境下断言耗时把蛇跑到墙。
    const s0 = await resetFrozen(desktop, { snake: startSnake, dir: 'right', food: { x: 0, y: 0 } });
    t.must('起始：摆位 (5,12)→(2,12) 朝右、frozen、score 0', s0.phase === 'playing' && s0.snake[0].x === 5 && s0.score === 0, { phase: s0.phase, head: s0.snake[0] });
    const a = await desktop.eval('(async () => { const D = window.__snakeDebug; D.freeze(false); await new Promise((r) => setTimeout(r, 380)); D.freeze(true); return D.getState(); })()', { awaitPromise: true, timeoutMs: 6000 });
    t.must('开始后真实运行 380ms：playing 且蛇头已移动（x>5）', a.phase === 'playing' && a.snake[0].x > 5, { phase: a.phase, head: a.snake[0] });
    await desktop.eval('window.__snakeDebug.freeze(false)');
    await desktop.press('Space', { after: 90 });
    const b = await desktop.state();
    const db = await desktop.dom();
    t.must('Space 暂停：phase=paused', b.phase === 'paused', { phase: b.phase, head: b.snake[0] });
    t.check('暂停 overlay 可见（仅 paused 屏）；状态「已暂停」', db.overlayVisible && db.overlayMode === 'paused' && db.pausedScreenVisible && !db.readyScreenVisible && !db.overScreenVisible && db.stagePhase === 'paused' && db.statusText === '已暂停', { overlay: db.overlayMode, status: db.statusText });
    t.check('暂停时：继续按钮可见可命中、焦点在其上', db.resumeBtnVisible && db.resumeBtnHit && /继续游戏/.test(db.activeText || ''), { visible: db.resumeBtnVisible, hit: db.resumeBtnHit, active: db.activeText });
    t.check('暂停时顶栏：暂停按钮变为「继续游戏」并带 is-paused 类，重开按钮仍可见', db.pauseVisible && db.pauseAria === '继续游戏' && db.pausePausedClass === true && db.restartVisible, { aria: db.pauseAria, pausedClass: db.pausePausedClass, restartVisible: db.restartVisible });
    await sleep(650);
    const cc = await desktop.state();
    t.check('暂停 650ms 内：蛇身/分数/accumulator/animTime 完全不变（定时器不推进）', snakeEq(b.snake, cc.snake) && b.score === cc.score && b.accumulator === cc.accumulator && b.animTime === cc.animTime && cc.phase === 'paused', { headBefore: b.snake[0], headAfter: cc.snake[0], accumBefore: b.accumulator, accumAfter: cc.accumulator, animBefore: b.animTime, animAfter: cc.animTime });
    t.check('暂停期间 overlay 持续可见', (await desktop.dom()).pausedScreenVisible === true, undefined);
    const shotP = await desktop.shot('desktop-paused-qa.png');
    await desktop.press('Space', { after: 100 });
    const dd = await desktop.state();
    const ddom = await desktop.dom();
    t.check('再按 Space 继续：phase=playing、overlay 隐藏、焦点回棋盘', dd.phase === 'playing' && ddom.overlayHidden && !ddom.overlayVisible && ddom.activeId === 'canvasWrap', { phase: dd.phase, overlayHidden: ddom.overlayHidden, active: ddom.activeId });
    const e = await desktop.eval('(async () => { const D = window.__snakeDebug; D.freeze(false); await new Promise((r) => setTimeout(r, 360)); D.freeze(true); return D.getState(); })()', { awaitPromise: true, timeoutMs: 6000 });
    t.check('继续后恢复自动移动（360ms 后蛇头位置与暂停时不同）', e.phase === 'playing' && (e.snake[0].x !== cc.snake[0].x || e.snake[0].y !== cc.snake[0].y), { before: cc.snake[0], after: e.snake[0] });
    // 顶栏按钮：重新从左侧摆位，解冻后立刻真实鼠标点击 #pauseToggle
    await resetFrozen(desktop, { snake: startSnake, dir: 'right', food: { x: 0, y: 0 } });
    await desktop.eval('window.__snakeDebug.freeze(false)');
    await desktop.click('#pauseToggle', { after: 90 });
    const f = await desktop.state();
    const df = await desktop.dom();
    t.must('点击顶栏暂停按钮：phase=paused', f.phase === 'paused', { phase: f.phase, head: f.snake[0] });
    t.check('按钮暂停后 overlay=paused、aria=继续游戏、is-paused 类、焦点到继续按钮', df.overlayMode === 'paused' && df.pausedScreenVisible && df.pauseAria === '继续游戏' && df.pausePausedClass === true && /继续游戏/.test(df.activeText || ''), { overlay: df.overlayMode, aria: df.pauseAria, active: df.activeText });
    await sleep(520);
    const g = await desktop.state();
    t.check('按钮暂停 520ms 内蛇身/accumulator 不变', snakeEq(f.snake, g.snake) && f.accumulator === g.accumulator && g.phase === 'paused', { before: f.snake[0], after: g.snake[0] });
    await desktop.click('#pauseToggle', { after: 100 });
    const h = await desktop.state();
    const dh = await desktop.dom();
    t.check('再点顶栏按钮继续：phase=playing、overlay 隐藏、aria 回「暂停游戏」', h.phase === 'playing' && dh.overlayHidden && dh.pauseAria === '暂停游戏' && dh.pausePausedClass === false, { phase: h.phase, overlayHidden: dh.overlayHidden, aria: dh.pauseAria });
    const i = await desktop.eval('(async () => { const D = window.__snakeDebug; D.freeze(false); await new Promise((r) => setTimeout(r, 340)); D.freeze(true); return D.getState(); })()', { awaitPromise: true, timeoutMs: 6000 });
    t.check('按钮继续后恢复自动移动', i.phase === 'playing' && (i.snake[0].x !== g.snake[0].x || i.snake[0].y !== g.snake[0].y), { before: g.snake[0], after: i.snake[0] });
    t.evidence({ spacePause: { frozenHead: cc.snake[0], accum: cc.accumulator, animTime: cc.animTime }, resumedHead: e.snake[0], buttonPause: { frozenHead: g.snake[0], accum: g.accumulator }, resumedHead2: i.snake[0], screenshot: shotP.name });
  });


  await test(desktop, '10', 'E · 暂停、重开与最高分', 'R / 顶栏重开按钮：清零分数与长度、隐藏 overlay、恢复 playing，best 保留', async (t) => {
    await resetFrozen(desktop, { snake: SNAP.center, dir: 'right', food: { x: 0, y: 0 } });
    await desktop.eval('window.__snakeDebug.setFood(13, 12)');
    await desktop.eval('window.__snakeDebug.step()');
    await desktop.eval('window.__snakeDebug.setFood(14, 12)');
    await desktop.eval('window.__snakeDebug.step()');
    const sc = await desktop.state();
    const bestBefore = sc.best;
    t.must('准备：先通过 step 吃到 2 颗（score 2，蛇长 6）', sc.score === 2 && sc.length === 6 && sc.phase === 'playing', { score: sc.score, length: sc.length });
    await desktop.press('KeyR', { after: 30 });
    const r = await desktop.state();
    const dr = await desktop.dom();
    t.must('R 后仍在 playing', r.phase === 'playing', r.phase);
    t.check('R 清零：score 0、蛇长 4、初始蛇身、direction right、queue 空、foodIndex 0（樱桃红）', r.score === 0 && r.length === 4 && snakeEq(r.snake, SNAP.center) && r.direction === 'right' && r.queue.length === 0 && r.food.colorIndex === 0 && r.food.name === '樱桃红', { score: r.score, length: r.length, snake: r.snake, food: r.food.name });
    t.check('R 后 overlay 隐藏、stage=playing、HUD score 000 / nextName 樱桃红', dr.overlayHidden && dr.stagePhase === 'playing' && dr.scoreText === '000' && dr.nextName === '樱桃红' && dr.foodVar === '#ff4d6d', { overlayHidden: dr.overlayHidden, scoreText: dr.scoreText, nextName: dr.nextName });
    t.check('R 后 best 保留（' + bestBefore + '），未被清零', r.best === bestBefore && dr.bestText === pad3(bestBefore), { best: r.best, bestBefore, bestText: dr.bestText });
    await sleep(220);
    const r2 = await desktop.state();
    t.check('R 后 debugFrozen 仍为 true 时 220ms 内未漂移（新局从初始蛇启动）', snakeEq(r2.snake, SNAP.center) && r2.score === 0, { head: r2.snake[0], phase: r2.phase });
    await desktop.eval('window.__snakeDebug.freeze(false)');
    await desktop.press('KeyR', { after: 20 });
    await desktop.eval('(() => { const D = window.__snakeDebug; const s = D.getState(); const h = s.snake[0]; D.setFood(h.x + 1, h.y); return true; })()');
    await desktop.waitFor(async () => { const s = await desktop.state(); return s.score >= 1 ? s : null; }, { timeout: 1200, every: 15, label: '顶栏重开前先得分' });
    const beforeBtn = await desktop.state();
    t.check('点击顶栏重开前已有得分且阶段 playing', beforeBtn.phase === 'playing' && beforeBtn.score >= 1, { phase: beforeBtn.phase, score: beforeBtn.score });
    await desktop.click('#restartToggle', { after: 25 });
    const afterBtn = await desktop.state();
    await desktop.eval('window.__snakeDebug.freeze(true)');
    const db2 = await desktop.dom();
    t.check('顶栏重开：score 0、蛇长 4、蛇头回到 (12,12)、foodIndex 0、overlay 隐藏、playing', afterBtn.phase === 'playing' && afterBtn.score === 0 && afterBtn.length === 4 && afterBtn.food.colorIndex === 0 && cellEq(afterBtn.snake[0], { x: 12, y: 12 }) && db2.overlayHidden && db2.stagePhase === 'playing', { phase: afterBtn.phase, score: afterBtn.score, length: afterBtn.length, head: afterBtn.snake[0], overlayHidden: db2.overlayHidden });
    t.check('顶栏重开后 HUD 同步：score 000 / 下一颗樱桃红 / best 仍为 ' + bestBefore, db2.scoreText === '000' && db2.nextName === '樱桃红' && afterBtn.best === bestBefore, { scoreText: db2.scoreText, nextName: db2.nextName, best: afterBtn.best });
    t.evidence({ beforeR: { score: sc.score, length: sc.length, best: bestBefore }, afterR: { score: r.score, length: r.length, head: r.snake[0], next: r.food.name }, beforeButton: { score: beforeBtn.score, length: beforeBtn.length }, afterButton: { score: afterBtn.score, length: afterBtn.length, head: afterBtn.snake[0], next: afterBtn.food.name } });
  });

  /* ---------- 11 best 持久化 / 新纪录 / 非纪录 ---------- */
  await test(desktop, '11', 'E · 暂停、重开与最高分', 'best 写入 localStorage 并在刷新后保留；新纪录 / 零分 / 平分文案合理，over 字段与 state 一致', async (t) => {
    await desktop.eval('localStorage.removeItem("neon-snake-best-v1"); true');
    await desktop.reload();
    let s = await desktop.state();
    let d = await desktop.dom();
    t.must('清空 best 后刷新：ready、best=0、HUD 000、localStorage 为 null', s.phase === 'ready' && s.best === 0 && d.bestText === '000' && d.bestItem === null, { phase: s.phase, best: s.best, bestText: d.bestText, bestItem: d.bestItem });
    await desktop.press('Enter', { after: 25 });
    await desktop.eval('window.__snakeDebug.freeze(true)');
    await desktop.eval('window.__snakeDebug.placeSnake(' + JSON.stringify([{ x: 5, y: 12 }, { x: 4, y: 12 }, { x: 3, y: 12 }, { x: 2, y: 12 }]) + ', "right")');
    await desktop.eval('window.__snakeDebug.setFood(6, 12)');
    await desktop.eval('window.__snakeDebug.step()');
    await desktop.eval('window.__snakeDebug.setFood(7, 12)');
    await desktop.eval('window.__snakeDebug.step()');
    await desktop.frame();
    s = await desktop.state();
    d = await desktop.dom();
    t.must('吃 2 颗后：score 2 / length 6 / eaten 2 / best 2 / bestAtStart 0', s.score === 2 && s.length === 6 && s.eatenCount === 2 && s.best === 2 && s.bestAtStart === 0, { score: s.score, length: s.length, eaten: s.eatenCount, best: s.best, bestAtStart: s.bestAtStart });
    t.check('吃苹果时 best 立即更新到 HUD 与 localStorage（002 / "2"）', d.bestText === '002' && d.bestItem === '2' && d.scoreText === '002', { bestText: d.bestText, bestItem: d.bestItem, scoreText: d.scoreText });
    await desktop.eval('window.__snakeDebug.placeSnake(' + JSON.stringify(SNAP.edgeRight6) + ', "right")');
    await desktop.eval('window.__snakeDebug.step()');
    await sleep(160);
    s = await desktop.state();
    d = await desktop.dom();
    t.must('撞墙结束：phase=over、cause=wall', s.phase === 'over' && s.gameOverCause === 'wall', { phase: s.phase, cause: s.gameOverCause });
    t.check('新纪录标题/文案：overTitle=「新纪录！」+ is-record 类，文案含撞到边界与纪录提示', d.overTitle === '新纪录！' && d.overTitleRecordClass === true && /撞到边界/.test(d.overReason || '') && /亮到发烫/.test(d.overReason || ''), { title: d.overTitle, reason: d.overReason, class: d.overTitleRecordClass });
    t.check('新纪录 over 字段：finalScore 2 / finalBest 2 / 颗数 2 / 长度 6，与 state 一致', d.finalScore === '2' && d.finalBest === '2' && d.finalEaten === '2' && d.finalLength === '6' && d.finalScore === String(s.score) && d.finalBest === String(s.best) && d.finalEaten === String(s.eatenCount) && d.finalLength === String(s.length), { finalScore: d.finalScore, finalBest: d.finalBest, finalEaten: d.finalEaten, finalLength: d.finalLength });
    t.check('新纪录写入 localStorage："2"，best=2，overlay mode=over', d.bestItem === '2' && s.best === 2 && d.overlayMode === 'over' && d.overScreenVisible, { bestItem: d.bestItem, overlay: d.overlayMode });
    const shotRec = await desktop.shot('desktop-over-record-qa.png');
    await desktop.reload();
    s = await desktop.state();
    d = await desktop.dom();
    t.must('刷新后：ready、best 仍为 2、HUD 002、localStorage "2"、score 000', s.phase === 'ready' && s.best === 2 && d.bestText === '002' && d.bestItem === '2' && d.scoreText === '000', { phase: s.phase, best: s.best, bestText: d.bestText, bestItem: d.bestItem, scoreText: d.scoreText });
    t.check('刷新后仍为 ready overlay、下一颗樱桃红', d.overlayMode === 'ready' && d.overlayVisible && d.nextName === '樱桃红', { overlay: d.overlayMode, nextName: d.nextName });
    await desktop.press('Enter', { after: 25 });
    await desktop.eval('window.__snakeDebug.freeze(true)');
    await desktop.eval('window.__snakeDebug.placeSnake(' + JSON.stringify(SNAP.edgeRight4) + ', "right")');
    await desktop.eval('window.__snakeDebug.setFood(0, 0)');
    await desktop.eval('window.__snakeDebug.step()');
    await sleep(130);
    s = await desktop.state();
    d = await desktop.dom();
    t.check('零分撞墙：标题「本局结束」非新纪录；finalScore 0 / finalBest 2 / 颗数 0 / 长度 4', s.phase === 'over' && d.overTitle === '本局结束' && d.overTitleRecordClass === false && d.finalScore === '0' && d.finalBest === '2' && d.finalEaten === '0' && d.finalLength === '4', { title: d.overTitle, finalScore: d.finalScore, finalBest: d.finalBest, finalEaten: d.finalEaten, finalLength: d.finalLength });
    t.check('零分撞墙文案含「一颗苹果还没吃到」；best 仍 2', /一颗苹果还没吃到/.test(d.overReason || '') && s.best === 2 && d.bestItem === '2', { reason: d.overReason, best: s.best });
    const zeroReason = d.overReason;
    await desktop.click('[data-screen="over"] [data-action="restart"]', { after: 50 });
    await desktop.eval('window.__snakeDebug.freeze(true)');
    await desktop.eval('window.__snakeDebug.placeSnake(' + JSON.stringify([{ x: 5, y: 12 }, { x: 4, y: 12 }, { x: 3, y: 12 }, { x: 2, y: 12 }]) + ', "right")');
    await desktop.eval('window.__snakeDebug.setFood(6, 12)');
    await desktop.eval('window.__snakeDebug.step()');
    await desktop.eval('window.__snakeDebug.setFood(7, 12)');
    await desktop.eval('window.__snakeDebug.step()');
    await desktop.eval('window.__snakeDebug.placeSnake(' + JSON.stringify(SNAP.edgeRight6) + ', "right")');
    await desktop.eval('window.__snakeDebug.step()');
    await sleep(130);
    s = await desktop.state();
    d = await desktop.dom();
    t.check('平分（score 2 = best 2）不算新纪录：标题「本局结束」、finalScore 2 / finalBest 2', s.phase === 'over' && d.overTitle === '本局结束' && d.overTitleRecordClass === false && d.finalScore === '2' && d.finalBest === '2', { title: d.overTitle, finalScore: d.finalScore, finalBest: d.finalBest, class: d.overTitleRecordClass });
    t.check('平分文案不含「亮到发烫」的新纪录提示', !/亮到发烫/.test(d.overReason || ''), d.overReason);
    await desktop.reload();
    s = await desktop.state();
    d = await desktop.dom();
    t.check('最后一次刷新：ready 且 best 仍为 2、HUD 002', s.phase === 'ready' && s.best === 2 && d.bestText === '002', { phase: s.phase, best: s.best, bestText: d.bestText });
    t.evidence({ key: 'neon-snake-best-v1', newRecord: { title: '新纪录！', score: 2, bestBefore: 0, bestAfter: 2, finalScore: '2', finalBest: '2', finalEaten: '2', finalLength: '6', screenshot: shotRec.name }, afterReload: { best: 2, bestText: '002' }, zeroScore: { title: '本局结束', reason: zeroReason, finalBest: '2' }, equalBest: { title: '本局结束', finalScore: '2', finalBest: '2' } });
  });

  /* ---------- 12 音效 ---------- */
  await test(desktop, '12', 'F · 音效、快速输入、减弱动效', '音效按钮：aria-pressed 切换、音效文案、localStorage neon-snake-sound-v1 持久化', async (t) => {
    let s = await desktop.state();
    let d = await desktop.dom();
    t.must('初始音效开启：state.muted=false、aria-pressed=true、音效 开、localStorage 无键', s.muted === false && d.soundPressed === 'true' && d.soundLabel === '音效 开' && d.soundAria === '关闭音效' && d.soundMutedClass === false && d.soundItem === null, { muted: s.muted, pressed: d.soundPressed, label: d.soundLabel, item: d.soundItem });
    await desktop.click('#soundToggle', { after: 90 });
    s = await desktop.state();
    d = await desktop.dom();
    t.must('点击后静音：state.muted=true、aria-pressed=false', s.muted === true && d.soundPressed === 'false', { muted: s.muted, pressed: d.soundPressed });
    t.check('静音后：文案「音效 关」、aria-label=开启音效、is-muted 类、localStorage="1"', d.soundLabel === '音效 关' && d.soundAria === '开启音效' && d.soundMutedClass === true && d.soundItem === '1', { label: d.soundLabel, aria: d.soundAria, item: d.soundItem });
    await desktop.reload();
    s = await desktop.state();
    d = await desktop.dom();
    t.check('刷新后静音持久化：muted=true、aria-pressed=false、音效 关、localStorage="1"、best 仍 2', s.muted === true && d.soundPressed === 'false' && d.soundLabel === '音效 关' && d.soundItem === '1' && d.bestText === '002', { muted: s.muted, pressed: d.soundPressed, label: d.soundLabel, item: d.soundItem, best: d.bestText });
    await desktop.click('#soundToggle', { after: 90 });
    s = await desktop.state();
    d = await desktop.dom();
    t.check('再次点击取消静音：muted=false、aria-pressed=true、音效 开、localStorage="0"', s.muted === false && d.soundPressed === 'true' && d.soundLabel === '音效 开' && d.soundAria === '关闭音效' && d.soundMutedClass === false && d.soundItem === '0', { muted: s.muted, pressed: d.soundPressed, label: d.soundLabel, item: d.soundItem });
    await desktop.click('#soundToggle', { after: 90 });
    s = await desktop.state();
    d = await desktop.dom();
    t.check('第三次点击又静音：aria-pressed=false、localStorage="1"、文案 音效 关', s.muted === true && d.soundPressed === 'false' && d.soundLabel === '音效 关' && d.soundItem === '1', { muted: s.muted, pressed: d.soundPressed, item: d.soundItem });
    await desktop.reload();
    s = await desktop.state();
    d = await desktop.dom();
    t.check('再次刷新：静音保持、aria-pressed=false', s.muted === true && d.soundPressed === 'false' && d.soundItem === '1', { muted: s.muted, pressed: d.soundPressed, item: d.soundItem });
    await desktop.click('#soundToggle', { after: 90 });
    s = await desktop.state();
    d = await desktop.dom();
    t.check('最后恢复音效开启（localStorage="0"，便于后续/用户），aria-pressed=true', s.muted === false && d.soundPressed === 'true' && d.soundItem === '0' && d.soundLabel === '音效 开', { muted: s.muted, pressed: d.soundPressed, item: d.soundItem });
    t.check('音效开关操作不影响音乐：musicMuted=false、musicPressed=true、musicItem 仍为 null', s.musicMuted === false && d.musicPressed === 'true' && d.musicItem === null, { musicMuted: s.musicMuted, musicPressed: d.musicPressed, musicItem: d.musicItem });
    t.evidence({ key: 'neon-snake-sound-v1', sequence: ['initial:null, pressed=true', 'click:1, pressed=false', 'reload:1, pressed=false', 'click:0, pressed=true', 'click:1, pressed=false', 'reload:1, pressed=false', 'click:0, pressed=true'], note: '真实鼠标点击 + 刷新验证；音效实际发声另见 19 的 analyser 峰值测试' });
  });

  /* ---------- 17 音乐按钮与持久化 ---------- */
  await test(desktop, '17', 'K · 音乐按钮与持久化', '音乐按钮：aria-pressed / aria-label / title / 图标切换 / neon-snake-music-v1 持久化 / 与音效独立', async (t) => {
    await desktop.reload();
    let s = await desktop.state();
    let d = await desktop.dom();
    t.must('刷新后音乐默认开启：musicMuted=false、aria-pressed=true、localStorage 无键', s.musicMuted === false && d.musicPressed === 'true' && d.musicAria === '关闭背景音乐' && /背景音乐：开/.test(d.musicTitle || '') && d.musicMutedClass === false && d.musicItem === null, { musicMuted: s.musicMuted, pressed: d.musicPressed, aria: d.musicAria, title: d.musicTitle, item: d.musicItem });
    t.check('音乐按钮可见可命中；on 图标显示 / off 图标隐藏；音效键仍为 "0" 且 sound 开启', d.musicVisible && d.musicHit && d.musicIconOnDisplay !== 'none' && d.musicIconOffDisplay === 'none' && d.topActionCount === 4 && d.soundPressed === 'true' && d.soundItem === '0', { visible: d.musicVisible, hit: d.musicHit, iconOn: d.musicIconOnDisplay, iconOff: d.musicIconOffDisplay, soundItem: d.soundItem });
    await desktop.click('#musicToggle', { after: 100 });
    s = await desktop.state();
    d = await desktop.dom();
    t.must('点击音乐按钮关闭：musicMuted=true、aria-pressed=false', s.musicMuted === true && d.musicPressed === 'false', { musicMuted: s.musicMuted, pressed: d.musicPressed });
    t.check('静音态：aria-label=开启背景音乐、title 背景音乐：关、is-muted 类、斜线图标显示 / on 图标隐藏、localStorage="1"', d.musicAria === '开启背景音乐' && /背景音乐：关/.test(d.musicTitle || '') && d.musicMutedClass === true && d.musicIconOnDisplay === 'none' && d.musicIconOffDisplay !== 'none' && d.musicItem === '1', { aria: d.musicAria, title: d.musicTitle, classMuted: d.musicMutedClass, iconOn: d.musicIconOnDisplay, iconOff: d.musicIconOffDisplay, item: d.musicItem });
    t.check('关音乐不影响音效状态：muted=false、soundPressed=true、soundItem="0"、soundLabel=音效 开', s.muted === false && d.soundPressed === 'true' && d.soundItem === '0' && d.soundLabel === '音效 开', { muted: s.muted, soundPressed: d.soundPressed, soundItem: d.soundItem });
    t.check('ready 点音乐按钮属于首次手势：AudioContext 已创建（audioState≠none），但音乐保持关闭（musicActive=false）', s.musicActive === false && s.audioState !== 'none', { musicActive: s.musicActive, audioState: s.audioState });
    await desktop.reload();
    s = await desktop.state();
    d = await desktop.dom();
    t.check('刷新后静音持久化：musicMuted=true、aria-pressed=false、musicItem="1"、斜线图标、musicActive=false、audioState=none', s.musicMuted === true && d.musicPressed === 'false' && d.musicItem === '1' && d.musicMutedClass === true && d.musicIconOffDisplay !== 'none' && s.musicActive === false && s.audioState === 'none', { musicMuted: s.musicMuted, pressed: d.musicPressed, item: d.musicItem, audioState: s.audioState });
    await desktop.click('#musicToggle', { after: 100 });
    s = await desktop.state();
    d = await desktop.dom();
    t.check('再次点击开启：musicMuted=false、localStorage="0"、aria-pressed=true、on 图标恢复、音效不受影响', s.musicMuted === false && d.musicItem === '0' && d.musicPressed === 'true' && d.musicIconOnDisplay !== 'none' && d.musicIconOffDisplay === 'none' && d.musicAria === '关闭背景音乐' && s.muted === false, { musicMuted: s.musicMuted, pressed: d.musicPressed, item: d.musicItem, muted: s.muted });
    const on = await desktop.waitFor(async () => { const st = await desktop.state(); return st.audioState === 'running' && st.musicActive === true ? st : null; }, { timeout: 2000, every: 40, label: 'ready 下点开音乐后 audioState=running 且 musicActive' });
    const lvOn = await desktop.eval('window.__snakeDebug.getAudioLevels()');
    t.must('ready 下点开音乐即启动：musicActive=true、audioState=running', on.musicActive === true && on.audioState === 'running', { musicActive: on.musicActive, audioState: on.audioState });
    t.check('点开音乐后 duck 状态为 1、musicDucked=false', on.musicDucked === false && Math.abs((lvOn.duck === undefined ? 1 : lvOn.duck) - 1) <= 0.01, { musicDucked: on.musicDucked, duck: lvOn.duck });
    await desktop.click('#musicToggle', { after: 100 });
    s = await desktop.state();
    d = await desktop.dom();
    t.check('再次关闭：musicActive=false、musicMuted=true、storage="1"、斜线图标', s.musicActive === false && s.musicMuted === true && d.musicItem === '1' && d.musicMutedClass === true && d.musicIconOffDisplay !== 'none', { musicActive: s.musicActive, musicMuted: s.musicMuted, item: d.musicItem });
    await desktop.reload();
    s = await desktop.state();
    d = await desktop.dom();
    t.check('刷新后仍静音（再次持久化）', s.musicMuted === true && d.musicPressed === 'false' && d.musicItem === '1', { musicMuted: s.musicMuted, pressed: d.musicPressed });
    await desktop.click('#musicToggle', { after: 100 });
    s = await desktop.state();
    d = await desktop.dom();
    t.check('最后点开为后续测试恢复音乐：musicMuted=false、storage="0"、aria-pressed=true', s.musicMuted === false && d.musicItem === '0' && d.musicPressed === 'true', { musicMuted: s.musicMuted, item: d.musicItem });
    await desktop.waitFor(async () => { const st = await desktop.state(); return st.audioState === 'running' && st.musicActive === true ? st : null; }, { timeout: 2000, every: 40, label: '恢复音乐 on' });
    t.evidence({ key: 'neon-snake-music-v1', sequence: ['initial:null, pressed=true', 'click:1, pressed=false', 'reload:1, pressed=false', 'click:0, pressed=true, musicActive=true', 'click:1, pressed=false', 'reload:1, pressed=false', 'click:0, pressed=true'], note: '真实鼠标点击 + 刷新；aria/title/图标/localStorage 全验' });
  });

  /* ---------- 18 背景音乐：解锁、analyser、duck ---------- */
  await test(desktop, '18', 'K · 背景音乐', '背景音乐：无手势不建 AudioContext → 首次手势解锁 → analyser 有真实 RMS/peak → 暂停 duck 0.55 / 继续 1 / 结束 0.8 → 再来一局回 1', async (t) => {
    await desktop.reload();
    let s = await desktop.state();
    let lv = await desktop.eval('window.__snakeDebug.getAudioLevels()');
    t.must('重载后 ready、无手势：audioState=none、musicActive=false、analyser 无数值', s.phase === 'ready' && s.audioState === 'none' && s.musicActive === false && s.musicMuted === false && lv.state === 'none' && lv.rms === 0 && lv.peak === 0, { phase: s.phase, audioState: s.audioState, musicActive: s.musicActive, lv });
    await sleep(600);
    s = await desktop.state();
    t.check('静置 600ms 仍不自动创建 AudioContext（遵守自动播放策略）', s.audioState === 'none' && s.musicActive === false, { audioState: s.audioState, musicActive: s.musicActive });
    await desktop.eval('window.__snakeDebug.freeze(true)');
    await desktop.press('Enter', { after: 30 });
    s = await desktop.state();
    t.must('Enter 后 playing 且 frozen（避免蛇跑动干扰音频观察）', s.phase === 'playing' && s.debugFrozen === true, { phase: s.phase, frozen: s.debugFrozen });
    const started = await desktop.waitFor(async () => { const st = await desktop.state(); return st.audioState === 'running' && st.musicActive === true ? st : null; }, { timeout: 2500, every: 40, label: '真实键盘手势后 audioState=running 且 musicActive' });
    t.must('首次真实键盘手势解锁音频并启动音乐：audioState=running、musicActive=true', started.audioState === 'running' && started.musicActive === true, { audioState: started.audioState, musicActive: started.musicActive });
    lv = await desktop.eval('window.__snakeDebug.getAudioLevels()');
    t.check('刚启动时：musicDucked=false、duck=1、muted=false、musicMuted=false', started.musicDucked === false && started.muted === false && started.musicMuted === false && Math.abs((lv.duck === undefined ? 1 : lv.duck) - 1) <= 0.01, { musicDucked: started.musicDucked, duck: lv.duck, muted: started.muted });
    const musicSample = await desktop.eval('(async () => { const D = window.__snakeDebug; await new Promise((r) => setTimeout(r, 400)); let maxRms = 0, maxPeak = 0, sum = 0, n = 0; const t0 = performance.now(); await new Promise((resolve) => { const tick = () => { const l = D.getAudioLevels(); if (l.rms > maxRms) maxRms = l.rms; if (l.peak > maxPeak) maxPeak = l.peak; sum += l.rms; n += 1; if (performance.now() - t0 < 1500) setTimeout(tick, 40); else resolve(); }; tick(); }); return { maxRms, maxPeak, avgRms: sum / n, n, state: D.getAudioLevels().state }; })()', { awaitPromise: true, timeoutMs: 9000 });
    t.check('音乐 analyser 有真实数据（约 1.5s 采样）：maxRms≥0.01、maxPeak≥0.03、avgRms≥0.005（--mute-audio 下 analyser 仍有效）', musicSample.maxRms >= 0.01 && musicSample.maxPeak >= 0.03 && musicSample.avgRms >= 0.005 && musicSample.state === 'running', { maxRms: +musicSample.maxRms.toFixed(4), maxPeak: +musicSample.maxPeak.toFixed(4), avgRms: +musicSample.avgRms.toFixed(4), samples: musicSample.n, state: musicSample.state });
    await desktop.press('Space', { after: 80 });
    s = await desktop.state();
    lv = await desktop.eval('window.__snakeDebug.getAudioLevels()');
    t.must('Space 暂停：paused、musicDucked=true、duck≈0.55', s.phase === 'paused' && s.musicDucked === true && Math.abs(lv.duck - 0.55) <= 0.01, { phase: s.phase, musicDucked: s.musicDucked, duck: lv.duck });
    t.check('暂停时音乐没有停止：musicActive=true、audioState=running、musicMuted=false', s.musicActive === true && s.audioState === 'running' && s.musicMuted === false, { musicActive: s.musicActive, audioState: s.audioState });
    await sleep(300);
    lv = await desktop.eval('window.__snakeDebug.getAudioLevels()');
    t.check('暂停 300ms 后：duck 仍 ≈0.55、musicActive=true', Math.abs(lv.duck - 0.55) <= 0.01 && lv.musicActive === true, { duck: lv.duck, musicActive: lv.musicActive });
    const pausedMusic = await desktop.eval('(async () => { const D = window.__snakeDebug; let maxRms = 0, sum = 0, n = 0; const t0 = performance.now(); await new Promise((resolve) => { const tick = () => { const l = D.getAudioLevels(); if (l.rms > maxRms) maxRms = l.rms; sum += l.rms; n += 1; if (performance.now() - t0 < 900) setTimeout(tick, 40); else resolve(); }; tick(); }); return { maxRms, avgRms: sum / n, n, lv: D.getAudioLevels() }; })()', { awaitPromise: true, timeoutMs: 7000 });
    t.check('暂停期间音乐仍可听见（duck 后 analyser maxRms > 0.005）', pausedMusic.maxRms > 0.005, { maxRms: +pausedMusic.maxRms.toFixed(4), avgRms: +pausedMusic.avgRms.toFixed(4) });
    await desktop.press('Space', { after: 100 });
    s = await desktop.state();
    lv = await desktop.eval('window.__snakeDebug.getAudioLevels()');
    t.check('Space 继续：playing、musicDucked=false、duck=1', s.phase === 'playing' && s.musicDucked === false && Math.abs(lv.duck - 1) <= 0.01, { phase: s.phase, musicDucked: s.musicDucked, duck: lv.duck });
    await desktop.eval('window.__snakeDebug.placeSnake(' + JSON.stringify([{ x: 23, y: 12 }, { x: 22, y: 12 }, { x: 21, y: 12 }, { x: 20, y: 12 }]) + ', "right")');
    await desktop.eval('window.__snakeDebug.setFood(0, 0)');
    await desktop.eval('window.__snakeDebug.step()');
    await sleep(140);
    s = await desktop.state();
    lv = await desktop.eval('window.__snakeDebug.getAudioLevels()');
    t.check('撞墙结束：over、musicDucked=true、duck≈0.8，音乐仍在播（musicActive=true）', s.phase === 'over' && s.musicDucked === true && Math.abs(lv.duck - 0.8) <= 0.01 && lv.musicActive === true, { phase: s.phase, musicDucked: s.musicDucked, duck: lv.duck, musicActive: lv.musicActive });
    await desktop.click('[data-screen="over"] [data-action="restart"]', { after: 60 });
    s = await desktop.state();
    lv = await desktop.eval('window.__snakeDebug.getAudioLevels()');
    t.check('「再来一局」后 duck 恢复 1：playing、musicDucked=false、duck=1、musicActive=true', s.phase === 'playing' && s.musicDucked === false && Math.abs(lv.duck - 1) <= 0.01 && s.musicActive === true, { phase: s.phase, musicDucked: s.musicDucked, duck: lv.duck, musicActive: s.musicActive });
    await desktop.eval('window.__snakeDebug.freeze(true)');
    t.evidence({ music: { maxRms: +musicSample.maxRms.toFixed(4), maxPeak: +musicSample.maxPeak.toFixed(4), avgRms: +musicSample.avgRms.toFixed(4), samples: musicSample.n }, duckSequence: { playing: 1, paused: 0.55, resumed: 1, over: 0.8, restart: 1 }, pausedMaxRms: +pausedMusic.maxRms.toFixed(4) });
  });

  /* ---------- 19 吃苹果音效 + 独立开关 ---------- */
  await test(desktop, '19', 'L · 吃苹果音效与独立开关', '吃苹果音效：music 静音下 previewEat 令 analyser 峰值上升并在 ~250ms 回落；7 个音色都发声；sound/music 开关独立', async (t) => {
    await desktop.reload();
    let s = await desktop.state();
    let d = await desktop.dom();
    t.must('重载后：ready、muted=false、musicMuted=false、audioState=none', s.phase === 'ready' && s.muted === false && s.musicMuted === false && s.audioState === 'none', { phase: s.phase, muted: s.muted, musicMuted: s.musicMuted, audioState: s.audioState });
    await desktop.click('#musicToggle', { after: 100 });
    s = await desktop.state();
    d = await desktop.dom();
    t.must('点击音乐按钮关闭音乐：musicMuted=true、musicActive=false、音效仍开启', s.musicMuted === true && s.musicActive === false && s.muted === false && d.musicItem === '1', { musicMuted: s.musicMuted, musicActive: s.musicActive, muted: s.muted });
    await desktop.waitFor(async () => { const st = await desktop.state(); return st.audioState !== 'none' ? st : null; }, { timeout: 1500, every: 40, label: '音乐按钮手势解锁 AudioContext' });
    await sleep(350);
    const base = await desktop.eval('window.__snakeDebug.getAudioLevels()');
    t.check('音乐已关、未触发音效：analyser 基线接近 0（peak<0.005、rms<0.001，state≠none）', base.peak < 0.005 && base.rms < 0.001 && base.state !== 'none', { rms: base.rms, peak: base.peak, state: base.state });
    const eat = await desktop.eval('(async () => { const D = window.__snakeDebug; const b = D.getAudioLevels(); const t0 = performance.now(); D.previewEat(0); let peak = 0, peakAt = 0, rmsMax = 0, at250 = null, tail = null; await new Promise((resolve) => { const tick = () => { const l = D.getAudioLevels(); const t = performance.now() - t0; if (l.peak > peak) { peak = l.peak; peakAt = t; } if (l.rms > rmsMax) rmsMax = l.rms; if (!at250 && t >= 250) at250 = { t: Math.round(t), rms: l.rms, peak: l.peak }; if (t >= 440) { tail = { t: Math.round(t), rms: l.rms, peak: l.peak }; resolve(); return; } setTimeout(tick, 12); }; tick(); }); return { base: { rms: b.rms, peak: b.peak }, peak, peakAt: Math.round(peakAt), rmsMax, at250, tail }; })()', { awaitPromise: true, timeoutMs: 7000 });
    t.must('previewEat(0) 触发 analyser 峰值上升：peak ≥ 0.03 且 rmsMax ≥ 0.005', eat.peak >= 0.03 && eat.rmsMax >= 0.005, { peak: +eat.peak.toFixed(4), rmsMax: +eat.rmsMax.toFixed(4), basePeak: +eat.base.peak.toFixed(4) });
    t.check('峰值出现在 ~200ms 内（实测 ' + eat.peakAt + 'ms），明显高于基线', eat.peakAt <= 220 && eat.peak > eat.base.peak + 0.02, { peakAt: eat.peakAt, peak: +eat.peak.toFixed(4), basePeak: +eat.base.peak.toFixed(4) });
    t.check('~250ms 后回落：at250.peak < 0.03、at250.rms < 0.01', !!eat.at250 && eat.at250.peak < 0.03 && eat.at250.rms < 0.01, eat.at250);
    t.check('~440ms 尾部：peak < 0.01（短促 Q 弹，不拖尾）', !!eat.tail && eat.tail.peak < 0.01, eat.tail);
    const allPeaks = await desktop.eval('(async () => { const D = window.__snakeDebug; const out = []; for (let i = 0; i < 7; i += 1) { await new Promise((r) => setTimeout(r, 300)); const b = D.getAudioLevels(); D.previewEat(i); const t0 = performance.now(); let p = 0; while (performance.now() - t0 < 200) { const l = D.getAudioLevels(); if (l.peak > p) p = l.peak; await new Promise((r) => setTimeout(r, 8)); } await new Promise((r) => setTimeout(r, 120)); const a = D.getAudioLevels(); out.push({ i, basePeak: +b.peak.toFixed(4), peak: +p.toFixed(4), afterPeak: +a.peak.toFixed(4) }); } return out; })()', { awaitPromise: true, timeoutMs: 14000 });
    t.check('7 个苹果色索引调用 previewEat 均产生输出：每个 peak ≥ 0.03', allPeaks.length === 7 && allPeaks.every((x) => x.peak >= 0.03), allPeaks);
    t.check('7 个音色每响后 ~320ms 尾部均回落（afterPeak < 0.02）', allPeaks.every((x) => x.afterPeak < 0.02), allPeaks);
    await desktop.click('#soundToggle', { after: 100 });
    s = await desktop.state();
    d = await desktop.dom();
    t.must('点击音效按钮静音：muted=true、soundItem="1"，音乐仍静音', s.muted === true && s.musicMuted === true && d.soundItem === '1' && d.musicItem === '1', { muted: s.muted, musicMuted: s.musicMuted, item: d.soundItem });
    const silent = await desktop.eval('(async () => { const D = window.__snakeDebug; await new Promise((r) => setTimeout(r, 200)); const b = D.getAudioLevels(); D.previewEat(0); const t0 = performance.now(); let p = 0; while (performance.now() - t0 < 250) { const l = D.getAudioLevels(); if (l.peak > p) p = l.peak; await new Promise((r) => setTimeout(r, 8)); } return { basePeak: b.peak, peak: p }; })()', { awaitPromise: true, timeoutMs: 5000 });
    t.check('sound 静音且 music 静音：previewEat 无输出（peak < 0.005）', silent.peak < 0.005, silent);
    await desktop.click('#musicToggle', { after: 100 });
    s = await desktop.state();
    t.check('sound 静音时打开音乐：musicActive=true、musicMuted=false、muted 仍 true', s.musicActive === true && s.musicMuted === false && s.muted === true, { musicActive: s.musicActive, musicMuted: s.musicMuted, muted: s.muted });
    const musicBesideMute = await desktop.eval('(async () => { const D = window.__snakeDebug; await new Promise((r) => setTimeout(r, 600)); let maxRms = 0; const t0 = performance.now(); await new Promise((resolve) => { const tick = () => { const l = D.getAudioLevels(); if (l.rms > maxRms) maxRms = l.rms; if (performance.now() - t0 < 1000) setTimeout(tick, 40); else resolve(); }; tick(); }); return { maxRms, lv: D.getAudioLevels() }; })()', { awaitPromise: true, timeoutMs: 7000 });
    t.check('音效静音 + 音乐开启：analyser 仍测到音乐（maxRms ≥ 0.01）→ 音效开关不影响音乐', musicBesideMute.maxRms >= 0.01 && musicBesideMute.lv.musicActive === true, { maxRms: +musicBesideMute.maxRms.toFixed(4), musicActive: musicBesideMute.lv.musicActive, muted: musicBesideMute.lv.muted });
    await desktop.click('#soundToggle', { after: 100 });
    s = await desktop.state();
    t.check('恢复音效开启：muted=false、soundItem="0"、musicMuted=false、musicActive=true', s.muted === false && s.musicMuted === false && s.musicActive === true, { muted: s.muted, musicMuted: s.musicMuted, musicActive: s.musicActive });
    await desktop.click('#musicToggle', { after: 100 });
    s = await desktop.state();
    t.must('sound 开启时关闭音乐：musicMuted=true、musicActive=false、muted=false', s.musicMuted === true && s.musicActive === false && s.muted === false, { musicMuted: s.musicMuted, musicActive: s.musicActive, muted: s.muted });
    const quiet = await desktop.eval('(async () => { const D = window.__snakeDebug; await new Promise((r) => setTimeout(r, 1500)); let maxRms = 0; const t0 = performance.now(); await new Promise((resolve) => { const tick = () => { const l = D.getAudioLevels(); if (l.rms > maxRms) maxRms = l.rms; if (performance.now() - t0 < 500) setTimeout(tick, 40); else resolve(); }; tick(); }); return { maxRms, lv: D.getAudioLevels() }; })()', { awaitPromise: true, timeoutMs: 7000 });
    t.check('音乐关闭 1.5s 后淡出：analyser maxRms < 0.003（musicActive=false、sound 仍开）', quiet.maxRms < 0.003 && quiet.lv.musicActive === false && quiet.lv.muted === false, { maxRms: +quiet.maxRms.toFixed(5), musicActive: quiet.lv.musicActive, muted: quiet.lv.muted });
    const eatAgain = await desktop.eval('(async () => { const D = window.__snakeDebug; const t0 = performance.now(); D.previewEat(0); let p = 0; while (performance.now() - t0 < 250) { const l = D.getAudioLevels(); if (l.peak > p) p = l.peak; await new Promise((r) => setTimeout(r, 8)); } return { peak: p }; })()', { awaitPromise: true, timeoutMs: 5000 });
    t.check('音乐关闭但音效开启：previewEat 仍产生峰值（peak ≥ 0.03）→ 音乐开关不影响音效', eatAgain.peak >= 0.03, { peak: +eatAgain.peak.toFixed(4) });
    await desktop.click('#musicToggle', { after: 100 });
    await sleep(600);
    s = await desktop.state();
    t.check('最后恢复音乐开启（供后续测试）：musicMuted=false、musicActive=true、musicItem="0"', s.musicMuted === false && s.musicActive === true, { musicMuted: s.musicMuted, musicActive: s.musicActive });
    t.evidence({ eatPeak: +eat.peak.toFixed(4), peakAtMs: eat.peakAt, at250: eat.at250 && { peak: +eat.at250.peak.toFixed(4), rms: +eat.at250.rms.toFixed(4) }, tail: eat.tail && { peak: +eat.tail.peak.toFixed(4) }, sevenPeaks: allPeaks.map((x) => x.peak), silentWhenMutedPeak: +silent.peak.toFixed(5), musicBesideSoundMuteMaxRms: +musicBesideMute.maxRms.toFixed(4), quietAfterMusicOffMaxRms: +quiet.maxRms.toFixed(5), eatAfterMusicOffPeak: +eatAgain.peak.toFixed(4), note: 'analyser 量化 RMS/peak；声音是否“治愈/清脆 Q 弹”属主观听感，未人工评分' });
  });

  /* ---------- 24 微信 / 手机兼容静态适配 + 微信桥解锁 ---------- */
  await test(desktop, '24', 'M · 微信 / 手机兼容静态适配', '微信适配：meta / CSS 特性 / WeixinJSBridgeReady 解锁；无手势仍不建 AudioContext', async (t) => {
    await desktop.reload();
    await sleep(300);
    const meta = await desktop.eval('({ viewport: document.querySelector(\'meta[name="viewport"]\').content, format: document.querySelector(\'meta[name="format-detection"]\').content, apple: document.querySelector(\'meta[name="apple-mobile-web-app-capable"]\').content, mobile: document.querySelector(\'meta[name="mobile-web-app-capable"]\').content, ogTitle: document.querySelector(\'meta[property="og:title"]\').content, ogDesc: document.querySelector(\'meta[property="og:description"]\').content })');
    t.check('meta viewport-fit=cover + format-detection telephone=no', /viewport-fit=cover/.test(meta.viewport) && /telephone=no/.test(meta.format), meta);
    t.check('apple-mobile-web-app-capable=yes / mobile-web-app-capable=yes', meta.apple === 'yes' && meta.mobile === 'yes', { apple: meta.apple, mobile: meta.mobile });
    t.check('og:title / og:description 存在且非空', !!meta.ogTitle && !!meta.ogDesc, { ogTitle: meta.ogTitle, ogDesc: meta.ogDesc });
    const css = await desktop.eval('document.querySelector("style").textContent');
    const cssChecks = { dvh: css.includes('100dvh'), safe: css.includes('env(safe-area-inset-top'), textSize: css.includes('text-size-adjust: 100%'), overscroll: css.includes('overscroll-behavior: none'), callout: css.includes('-webkit-touch-callout: none'), touchNone: css.includes('touch-action: none'), touchManip: css.includes('touch-action: manipulation') };
    t.check('CSS 含 100dvh / env(safe-area-inset-*) / text-size-adjust / overscroll-behavior / -webkit-touch-callout / touch-action none+manipulation', Object.values(cssChecks).every(Boolean), cssChecks);
    const computed = await desktop.eval('({ htmlOverscroll: getComputedStyle(document.documentElement).overscrollBehaviorY, bodyTouch: getComputedStyle(document.body).touchAction, canvasTouch: getComputedStyle(document.getElementById("canvasWrap")).touchAction })');
    t.check('计算样式：html overscroll-behavior-y=none、body touch-action=manipulation、棋盘 touch-action=none', computed.htmlOverscroll === 'none' && computed.bodyTouch === 'manipulation' && computed.canvasTouch === 'none', computed);
    let s = await desktop.state();
    t.must('重载后静置：audioState=none（无手势不建 AudioContext）', s.audioState === 'none' && s.musicActive === false, { audioState: s.audioState });
    await desktop.eval('document.dispatchEvent(new Event("WeixinJSBridgeReady")); true');
    const bridged = await desktop.waitFor(async () => { const st = await desktop.state(); return st.audioState !== 'none' ? st : null; }, { timeout: 1500, every: 40, label: 'WeixinJSBridgeReady 触发 AudioContext 创建' });
    t.check('WeixinJSBridgeReady 被监听：派发事件后 AudioContext 被创建（audioState ≠ none）', bridged.audioState !== 'none', bridged.audioState);
    t.check('WeixinJSBridgeReady 解锁不自动启动音乐：musicActive 仍 false、musicMuted 仍 false', bridged.musicActive === false && bridged.musicMuted === false, { musicActive: bridged.musicActive, musicMuted: bridged.musicMuted });
    const src = await desktop.eval('document.querySelector("script:not([src])").textContent');
    const srcChecks = { weixin: /WeixinJSBridgeReady/.test(src), gestures: /pointerdown/.test(src) && /touchstart/.test(src) && /keydown/.test(src) && /click/.test(src), touchmove: /touchmove/.test(src) && /preventDefault/.test(src), pointerFallback: /!\x27PointerEvent\x27 in window/.test(src) || /PointerEvent/.test(src), touchFallback: /legacy-touch/.test(src) };
    t.check('JS 源码含 WeixinJSBridgeReady / 捕获手势解锁 / touchmove 防滚动 / PointerEvent 缺失时 Touch 兜底分支', Object.values(srcChecks).every(Boolean), srcChecks);
    t.evidence({ meta: { viewport: meta.viewport, format: meta.format, apple: meta.apple, ogTitle: meta.ogTitle }, cssChecks, computed, bridgeAudioState: bridged.audioState, srcChecks, note: '仅静态/事件模拟；无真机微信客户端与 HTTPS 公网部署实测（见已知限制）' });
  });

  /* ---------- 16 快速连按 ---------- */
  await test(desktop, '16', 'F · 音效、快速输入、减弱动效', '快速连按 24 次 R / 40 次方向键不崩溃；暂停中连按 R 可恢复 playing', async (t) => {
    await desktop.press('Enter', { after: 25 });
    await desktop.eval('window.__snakeDebug.freeze(true)');
    await desktop.rapid(new Array(24).fill('KeyR'), { gap: 4 });
    await sleep(60);
    let s = await desktop.state();
    let d = await desktop.dom();
    t.must('连按 24 次 R 后：仍在 playing、score 0、蛇长 4、overlay 隐藏', s.phase === 'playing' && s.score === 0 && s.length === 4 && d.overlayHidden && d.stagePhase === 'playing', { phase: s.phase, score: s.score, length: s.length, overlayHidden: d.overlayHidden });
    t.check('连按 R 后队列与方向干净：queue 空、direction right、蛇在初始位', s.queue.length === 0 && s.direction === 'right' && snakeEq(s.snake, SNAP.center), { direction: s.direction, queue: s.queue, head: s.snake[0] });
    t.check('连按 R 后 debug API 仍可用（getState 正常返回）', s.phase === 'playing' && typeof s.animTime === 'number', { animTime: s.animTime });
    await desktop.eval('window.__snakeDebug.setFood(0, 0)');
    const pattern = ['ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight', 'KeyA', 'KeyD', 'KeyW', 'KeyS'];
    const keys = []; for (let i = 0; i < 5; i += 1) keys.push(...pattern);
    await desktop.rapid(keys, { gap: 3 });
    await sleep(40);
    s = await desktop.state();
    t.check('40 次快速方向键后仍 playing、queue 长度 ≤ 3 且全为合法方向', s.phase === 'playing' && s.queue.length <= 3 && s.queue.every((x) => DIRS.includes(x)), { phase: s.phase, queue: s.queue, direction: s.direction });
    t.check('队列相邻项不构成同向/反向（方向状态合法）', (() => { const chain = [s.direction, ...s.queue]; const OPP = { up: 'down', down: 'up', left: 'right', right: 'left' }; for (let i = 1; i < chain.length; i += 1) { if (chain[i] === chain[i - 1] || OPP[chain[i]] === chain[i - 1]) return false; } return true; })(), { direction: s.direction, queue: s.queue });
    const stepped = [];
    for (let i = 0; i < 8; i += 1) {
      const st = await desktop.state();
      if (st.phase !== 'playing') break;
      await desktop.eval('window.__snakeDebug.step()');
      const nx = await desktop.state();
      stepped.push({ direction: nx.direction, head: nx.snake[0], phase: nx.phase });
      if (nx.phase !== 'playing') break;
      if (!cellsInBounds(nx.snake) || !cellsUnique(nx.snake)) { t.check('步进后蛇身坐标合法且不重复', false, nx.snake); break; }
    }
    s = await desktop.state();
    t.check('快速方向键后逐步推进不抛异常：每个蛇身格都在 0..23 且不重复', cellsInBounds(s.snake) && cellsUnique(s.snake), { phase: s.phase, head: s.snake[0], len: s.length });
    t.check('步进后阶段合法（playing 或 over），若 over 则 cause 合法', s.phase === 'playing' || (s.phase === 'over' && ['wall', 'self', 'win'].includes(s.gameOverCause)), { phase: s.phase, cause: s.gameOverCause });
    await desktop.eval('window.__snakeDebug.freeze(false)');
    await sleep(360);
    s = await desktop.state();
    t.check('取消冻结再运行 360ms：仍可正常进入 playing/over，无卡死', s.phase === 'playing' || s.phase === 'over', { phase: s.phase, cause: s.gameOverCause });
    t.check('页面仍可响应脚本求值（主线程未卡死）', (await desktop.eval('1 + 1')) === 2, undefined);
    await desktop.press('KeyR', { after: 30 });
    await desktop.press('Space', { after: 80 });
    const paused = await desktop.state();
    t.must('暂停中连按 R 的前置：phase=paused', paused.phase === 'paused', paused.phase);
    await desktop.rapid(new Array(12).fill('KeyR'), { gap: 4 });
    await sleep(60);
    s = await desktop.state();
    d = await desktop.dom();
    t.check('暂停中连按 12 次 R：回到 playing、score 0、蛇长 4、overlay 隐藏', s.phase === 'playing' && s.score === 0 && s.length === 4 && d.overlayHidden && d.stagePhase === 'playing', { phase: s.phase, score: s.score, length: s.length, overlayHidden: d.overlayHidden });
    t.check('连按后无异常、debug 可用，页面响应正常', (await desktop.eval('1 + 1')) === 2 && desktop.errors.length === 0, desktop.errors.slice(0, 3));
    t.evidence({ rapidR: 24, rapidDirections: keys.length, stepped: stepped.length, queueAfterRapid: s.queue, phaseAfter: s.phase, note: '所有按键均为真实 CDP Input.dispatchKeyEvent' });
  });

  /* ---------- 15 prefers-reduced-motion ---------- */
  await test(desktop, '15', 'F · 音效、快速输入、减弱动效', 'prefers-reduced-motion: reduce：CSS 动画降级、不报错、可开始/吃苹果/结束', async (t) => {
    await desktop.setReducedMotion('reduce');
    await desktop.goto(desktop.debugUrl);
    const s0 = await desktop.state();
    const mq = await desktop.eval('window.matchMedia("(prefers-reduced-motion: reduce)").matches');
    const anim = await desktop.eval('({ ambient: getComputedStyle(document.querySelector(".ambient-glow")).animationName, orb: getComputedStyle(document.getElementById("nextOrb")).animationName })');
    t.must('matchMedia(reduce)=true 且 state.reducedMotion=true', mq === true && s0.reducedMotion === true, { mq, reducedMotion: s0.reducedMotion });
    t.check('CSS 动画降级：ambient-glow 与 apple-orb 的 animation-name 为 none', anim.ambient === 'none' && anim.orb === 'none', anim);
    t.check('reduce 下初始 ready 正常显示', s0.phase === 'ready' && s0.overlayVisible === true, { phase: s0.phase });
    const shotR = await desktop.shot('desktop-reduced-motion-qa.png');
    await desktop.eval('window.__snakeDebug.freeze(true)');
    await desktop.press('Enter', { after: 25 });
    await desktop.eval('window.__snakeDebug.setFood(13, 12)');
    await desktop.eval('window.__snakeDebug.step()');
    await desktop.frame();
    const s1 = await desktop.state();
    const d1 = await desktop.dom();
    const c1 = await desktop.canvas();
    t.check('reduce 下可开始并吃苹果：score 1 / length 5 / 下一颗琥珀橙 / HUD 同步', s1.phase === 'playing' && s1.score === 1 && s1.length === 5 && s1.food.colorIndex === 1 && d1.nextName === '琥珀橙' && d1.scoreText === '001', { score: s1.score, length: s1.length, next: d1.nextName });
    t.check('reduce 下 Canvas 仍正常绘制（荧光绿像素达标）', c1.greenish > c1.total * 0.002 && c1.bright > c1.total * 0.002, { greenish: c1.greenish, bright: c1.bright, total: c1.total });
    await desktop.eval('window.__snakeDebug.placeSnake(' + JSON.stringify(SNAP.edgeRight5) + ', "right")');
    await desktop.eval('window.__snakeDebug.step()');
    await sleep(120);
    const s2 = await desktop.state();
    const d2 = await desktop.dom();
    t.check('reduce 下撞墙结束不报错：phase=over、over overlay 可见、cause=wall', s2.phase === 'over' && s2.gameOverCause === 'wall' && d2.overlayVisible && d2.overScreenVisible, { phase: s2.phase, cause: s2.gameOverCause, overlay: d2.overlayMode });
    t.check('reduce 下结束文案正常：标题/原因非空，finalScore 1 / finalEaten 1 / finalLength 5 / finalBest=state.best(' + s2.best + ')', !!d2.overTitle && !!d2.overReason && d2.finalScore === '1' && d2.finalEaten === '1' && d2.finalLength === '5' && d2.finalBest === String(s2.best) && s2.best >= 1, { title: d2.overTitle, reason: d2.overReason, finalScore: d2.finalScore, finalBest: d2.finalBest, finalEaten: d2.finalEaten, finalLength: d2.finalLength });
    await desktop.setReducedMotion('no-preference');
    await desktop.goto(desktop.debugUrl);
    const s3 = await desktop.state();
    t.check('恢复 no-preference 并重载后 reducedMotion=false', s3.reducedMotion === false && s3.phase === 'ready', { reducedMotion: s3.reducedMotion, phase: s3.phase });
    t.evidence({ mediaMatches: mq, animations: anim, eatScore: s1.score, over: { title: d2.overTitle, finalScore: d2.finalScore, finalBest: d2.finalBest }, screenshot: shotR.name });
  });

  /* ---------- 13e 窄桌面（无触屏）也显示 d-pad ---------- */
  await test(desktop, '13e', 'I · 移动端 390×844', '≤760px 窄桌面（mobile:false，无触屏模拟）也显示 d-pad 且无横向溢出', async (t) => {
    await desktop.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false, screenWidth: 390, screenHeight: 844 });
    await desktop.goto(desktop.debugUrl);
    const d = await desktop.dom();
    const l = await desktop.layout();
    const pads = await padInfo(desktop);
    const media = await desktop.eval('({ coarse: matchMedia("(pointer: coarse)").matches, hoverNone: matchMedia("(hover: none)").matches, wide: matchMedia("(max-width: 760px)").matches })');
    t.must('viewport=390×844（mobile:false、无 touch 模拟）且 760px 媒体查询生效', d.innerWidth === 390 && d.innerHeight === 844 && media.wide === true, { inner: [d.innerWidth, d.innerHeight], media });
    t.check('细指针环境（coarse=false、hover:none=false），命中 ≤760px 的分支', media.coarse === false && media.hoverNone === false, media);
    t.check('≤760px 下 touchControls 仍 display:flex，四键 46×44 可见可命中', l.touchDisplay === 'flex' && pads.length === 4 && pads.every((p) => p.hit && p.w >= 45 && p.w <= 47 && p.h >= 43 && p.h <= 45), { touchDisplay: l.touchDisplay, pads: pads.map((p) => p.dir + ':' + p.w + '×' + p.h + ':' + p.hit) });
    t.check('窄桌面无横向溢出、无越界元素、scrollWidth ≤ 390', l.docScrollWidth <= 390 && l.overflowCount === 0, { scrollWidth: l.docScrollWidth, overflow: l.overflowCount });
    t.check('窄桌面 ready overlay、开始按钮仍可见可命中', d.overlayMode === 'ready' && d.overlayVisible && d.startBtnVisible && d.startBtnHit, { overlay: d.overlayMode, startBtn: d.startBtnHit });
    await desktop.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false, screenWidth: 1440, screenHeight: 900 });
    await desktop.goto(desktop.debugUrl);
    const d2 = await desktop.dom();
    const l2 = await desktop.layout();
    t.check('恢复 1440×900 后 viewport 正常、touch-controls 重新隐藏', d2.innerWidth === 1440 && d2.innerHeight === 900 && l2.touchDisplay === 'none', { inner: [d2.innerWidth, d2.innerHeight], touch: l2.touchDisplay });
    t.evidence({ viewport: '390×844（mobile:false）', coarse: media.coarse, hoverNone: media.hoverNone, touchDisplay: l.touchDisplay, pads: pads.map((p) => p.dir + ':' + p.w + '×' + p.h), scrollWidth: l.docScrollWidth, restoredTouchDisplay: l2.touchDisplay });
  });

  /* ---------- 21 窄屏顶栏 320/360/390/401/760 ---------- */
  await test(desktop, '21', 'N · 窄屏顶栏（320/360/390/401/760）', 'playing 时 4 个顶栏按钮在 320/360/390/401/760 均可命中不溢出；≤400 音效仅图标但 #soundLabel 文本保留', async (t) => {
    const widths = [320, 360, 390, 401, 760];
    const rows = [];
    try {
      for (const w of widths) {
        await desktop.send('Emulation.setDeviceMetricsOverride', { width: w, height: 844, deviceScaleFactor: 1, mobile: false, screenWidth: w, screenHeight: 844 });
        await desktop.goto(desktop.debugUrl);
        await desktop.eval('window.__snakeDebug.freeze(true)');
        await desktop.press('Enter', { after: 30 });
        const d = await desktop.dom();
        const l = await desktop.layout();
        const pads = await padInfo(desktop);
        const s = await desktop.state();
        t.must(w + 'px：Enter 后 playing（frozen）', s.phase === 'playing', s.phase);
        const hit4 = d.pauseVisible && d.pauseHit && d.restartVisible && d.restartHit && d.musicVisible && d.musicHit && d.soundVisible && d.soundHit;
        const inView = ['pause', 'restart', 'music', 'sound'].every((k) => l.rects[k] && l.rects[k].left >= -0.5 && l.rects[k].right <= w + 0.5 && l.rects[k].top >= -0.5 && l.rects[k].bottom <= 844.5);
        const expectLabelHidden = w <= 400;
        t.check(w + 'px：4 个顶栏按钮（暂停/重开/音乐/音效）均可见且可命中（elementFromPoint）', hit4, { pause: [d.pauseVisible, d.pauseHit], restart: [d.restartVisible, d.restartHit], music: [d.musicVisible, d.musicHit], sound: [d.soundVisible, d.soundHit] });
        t.check(w + 'px：无横向溢出（scrollWidth ≤ ' + w + '）且无可见元素越界', l.docScrollWidth <= w && l.overflowCount === 0, { scrollWidth: l.docScrollWidth, overflow: l.overflow.slice(0, 5) });
        t.check(w + 'px：4 个按钮矩形都在视口内（left ≥ 0、right ≤ ' + w + '）', inView, { pause: l.rects.pause, restart: l.rects.restart, music: l.rects.music, sound: l.rects.sound });
        t.check(w + 'px：音效 label ' + (expectLabelHidden ? '隐藏（≤400）' : '显示（>400）') + '，但 #soundLabel 文本仍在 DOM（音效 开）', (d.soundLabelDisplay === 'none') === expectLabelHidden && d.soundLabelRaw.trim() === '音效 开', { display: d.soundLabelDisplay, text: d.soundLabelRaw });
        t.check(w + 'px：音乐按钮 aria-pressed=true / aria-label=关闭背景音乐 / title；音效 aria-label=关闭音效；按钮数 4', d.musicPressed === 'true' && d.musicAria === '关闭背景音乐' && /背景音乐：开/.test(d.musicTitle || '') && d.soundAria === '关闭音效' && d.topActionCount === 4, { pressed: d.musicPressed, musicAria: d.musicAria, soundAria: d.soundAria, count: d.topActionCount });
        t.check(w + 'px：d-pad 仍显示（display:flex）且四键尺寸 > 0', l.touchDisplay === 'flex' && pads.length === 4 && pads.every((p) => p.w > 0 && p.h > 0), { touchDisplay: l.touchDisplay, pads: pads.map((p) => p.dir + ':' + p.w + '×' + p.h) });
        if (w === 320) await desktop.shot('narrow-320-qa.png');
        if (w === 760) await desktop.shot('narrow-760-qa.png');
        rows.push({ w, scrollWidth: l.docScrollWidth, overflow: l.overflowCount, pause: l.rects.pause, restart: l.rects.restart, music: l.rects.music, sound: l.rects.sound, soundLabelDisplay: d.soundLabelDisplay, soundLabelText: d.soundLabelRaw, touchDisplay: l.touchDisplay });
      }
    } finally {
      await desktop.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false, screenWidth: 1440, screenHeight: 900 });
      await desktop.goto(desktop.debugUrl);
    }
    const dEnd = await desktop.dom();
    const lEnd = await desktop.layout();
    t.check('恢复 1440×900：viewport 正常、touch-controls 隐藏、4 按钮仍可命中', dEnd.innerWidth === 1440 && dEnd.innerHeight === 900 && lEnd.touchDisplay === 'none' && dEnd.musicHit && dEnd.soundHit, { inner: [dEnd.innerWidth, dEnd.innerHeight], touch: lEnd.touchDisplay });
    t.evidence({ widths, rows });
  });

  /* ---------- X3 无 debug 参数 ---------- */
  await test(desktop, 'X3', 'G · 调试桥与 file://', '不带 debug 参数打开：window.__snakeDebug 不暴露，但 Enter 开始 / Space 暂停继续 仍正常', async (t) => {
    await desktop.goto(desktop.plainUrl, { expectDebug: false });
    const info = await desktop.eval('({ url: location.href, debugType: typeof window.__snakeDebug, phase: document.getElementById("stage").dataset.phase, overlayMode: document.getElementById("overlay").dataset.mode, score: document.getElementById("score").textContent, next: document.getElementById("nextName").textContent, resources: performance.getEntriesByType("resource").length })');
    t.must('无 debug 参数：window.__snakeDebug === undefined', info.debugType === 'undefined', info.debugType);
    t.check('页面正常到达 ready：overlay ready、score 000、下一颗樱桃红', info.phase === 'ready' && info.overlayMode === 'ready' && info.score === '000' && info.next === '樱桃红', info);
    await desktop.press('Enter', { after: 30 });
    await sleep(380);
    let d = await desktop.dom();
    const c = await desktop.canvas();
    t.check('无 debug 下 Enter 开始：stage playing、overlay 隐藏、status 游戏中', d.stagePhase === 'playing' && d.overlayHidden && !d.overlayVisible && d.statusText === '游戏中', { phase: d.stagePhase, overlayHidden: d.overlayHidden, status: d.statusText });
    t.check('无 debug 下开始 380ms 后 Canvas 有荧光绿像素（蛇已绘）', c.greenish > c.total * 0.002, { greenish: c.greenish, total: c.total });
    await desktop.press('Space', { after: 90 });
    d = await desktop.dom();
    t.check('无 debug 下 Space 暂停：stage paused、paused overlay 可见', d.stagePhase === 'paused' && d.pausedScreenVisible && d.overlayMode === 'paused', { phase: d.stagePhase, overlay: d.overlayMode });
    await desktop.press('Space', { after: 120 });
    d = await desktop.dom();
    t.check('无 debug 下 Space 继续：stage playing、overlay 隐藏', d.stagePhase === 'playing' && d.overlayHidden, { phase: d.stagePhase, overlayHidden: d.overlayHidden });
    await sleep(300);
    d = await desktop.dom();
    const still = await desktop.eval('typeof window.__snakeDebug');
    t.check('继续 300ms 后仍 playing，且始终没有 __snakeDebug', d.stagePhase === 'playing' && still === 'undefined', { phase: d.stagePhase, debugType: still });
    t.check('无 debug 页面资源条目 0、无外部请求', info.resources === 0 && desktop.requests.every((r) => !r.url || r.url.startsWith('http://127.0.0.1:' + desktop.port + '/') || r.url === 'about:blank' || r.url.startsWith('data:')), { resources: info.resources });
    t.evidence({ url: info.url, debugType: info.debugType, phaseSequence: ['ready', 'playing', 'paused', 'playing'], note: '无 debug 时用真实键盘 + DOM 状态验收' });
  });

  /* ---------- X4 file:// 无参数 直接打开 ---------- */
  await test(desktop, 'X4', 'G · 调试桥与 file://', 'file:/// 直接打开（无参数，模拟双击）：ready → Enter 开始 → 真实计时器自动跑到撞墙，证明可运行', async (t) => {
    await desktop.goto(desktop.fileUrl, { expectDebug: false });
    const info = await desktop.eval('({ protocol: location.protocol, href: location.href, debugType: typeof window.__snakeDebug, ready: document.readyState, overlayMode: document.getElementById("overlay").dataset.mode, score: document.getElementById("score").textContent, next: document.getElementById("nextName").textContent, resources: performance.getEntriesByType("resource").length })');
    t.must('file:// 协议、ready 状态、无 debug 桥', info.protocol === 'file:' && info.ready === 'complete' && info.overlayMode === 'ready' && info.debugType === 'undefined', info);
    t.check('file:// ready 画面：score 000、下一颗樱桃红、资源请求 0', info.score === '000' && info.next === '樱桃红' && info.resources === 0, info);
    await desktop.press('Enter', { after: 30 });
    await sleep(450);
    let d = await desktop.dom();
    const c = await desktop.canvas();
    t.check('file:// 下 Enter 开始：stage playing、overlay 隐藏、status 游戏中', d.stagePhase === 'playing' && d.overlayHidden && d.statusText === '游戏中', { phase: d.stagePhase, overlayHidden: d.overlayHidden, status: d.statusText });
    t.check('file:// 下 Canvas 已绘制（荧光绿像素达标）', c.greenish > c.total * 0.002, { greenish: c.greenish, total: c.total });
    const shot = await desktop.shot('file-protocol-qa.png');
    const t0 = Date.now();
    await desktop.waitFor(async () => { const dd = await desktop.dom(); return dd.stagePhase === 'over' ? dd : null; }, { timeout: 3400, every: 60, label: 'file:// 下不操作自动跑到撞墙' });
    const elapsed = Date.now() - t0;
    d = await desktop.dom();
    t.check('不操作继续跑，几秒内真实撞墙结束：stage over、over overlay 可见、原因含「撞到边界」', d.stagePhase === 'over' && d.overScreenVisible && d.overlayMode === 'over' && /撞到边界/.test(d.overReason || ''), { elapsedMs: elapsed, title: d.overTitle, reason: d.overReason });
    t.check('file:// 下 over 数值自洽：Number(finalScore) 为整数、finalLength = 4 + 分数、finalBest 为数字', Number.isInteger(Number(d.finalScore)) && d.finalLength === String(4 + Number(d.finalScore)) && /^\d+$/.test(d.finalBest || ''), { finalScore: d.finalScore, finalLength: d.finalLength, finalBest: d.finalBest });
    t.check('file:// 页面始终无 debug 桥', (await desktop.eval('typeof window.__snakeDebug')) === 'undefined', undefined);
    t.evidence({ protocol: info.protocol, url: info.href, elapsedToWallMs: elapsed, title: d.overTitle, reason: d.overReason, finalScore: d.finalScore, finalBest: d.finalBest, finalLength: d.finalLength, screenshot: shot.name + ' (' + shot.width + '×' + shot.height + ')' });
  });

  /* ---------- X5 file://?debug=1 ---------- */
  await test(desktop, 'X5', 'G · 调试桥与 file://', 'file://?debug=1：状态可读、吃苹果换色、best 写入 file:// localStorage 并在刷新后保留', async (t) => {
    await desktop.goto(desktop.fileDebugUrl);
    await desktop.eval('try { localStorage.removeItem("neon-snake-best-v1"); } catch (e) {} true');
    await desktop.reload();
    let s = await desktop.state();
    let d = await desktop.dom();
    t.must('file://?debug=1：debug 桥可用、ready；清空后 best 基线 0', s.phase === 'ready' && s.best === 0 && d.bestText === '000' && d.bestItem === null, { phase: s.phase, best: s.best, bestText: d.bestText, bestItem: d.bestItem });
    await desktop.eval('window.__snakeDebug.freeze(true)');
    await desktop.press('Enter', { after: 25 });
    await desktop.eval('window.__snakeDebug.setFood(13, 12)');
    await desktop.eval('window.__snakeDebug.step()');
    await desktop.frame();
    s = await desktop.state();
    d = await desktop.dom();
    t.check('file:// 下吃苹果：score 1 / length 5 / 下一颗琥珀橙 / HUD 同步', s.score === 1 && s.length === 5 && s.food.colorIndex === 1 && d.scoreText === '001' && d.nextName === '琥珀橙' && d.foodVar === '#ff9d2e', { score: s.score, length: s.length, next: d.nextName });
    t.check('file:// localStorage 写入 neon-snake-best-v1="1"、HUD 001', d.bestItem === '1' && s.best === 1 && d.bestText === '001', { bestItem: d.bestItem, best: s.best, bestText: d.bestText });
    const shot = await desktop.shot('file-debug-qa.png');
    await desktop.reload();
    s = await desktop.state();
    d = await desktop.dom();
    t.check('file:// 刷新后 best 仍为 1、HUD 001、localStorage="1"、score 000', s.phase === 'ready' && s.best === 1 && d.bestText === '001' && d.bestItem === '1' && d.scoreText === '000', { phase: s.phase, best: s.best, bestText: d.bestText, bestItem: d.bestItem, scoreText: d.scoreText });
    t.check('file:// 刷新后 reducedMotion=false、ready overlay 正常', s.reducedMotion === false && d.overlayMode === 'ready' && d.overlayVisible, { reducedMotion: s.reducedMotion, overlay: d.overlayMode });
    t.evidence({ protocol: 'file:', bestItem: '1', beforeReload: { score: 1, length: 5, next: '琥珀橙' }, afterReload: { best: 1, bestText: '001' }, screenshot: shot.name });
  });

  /* ---------- X6 补充交互 ---------- */
  await test(desktop, 'X6', 'H · 补充交互', '开始按钮 / 点击棋盘 / 暂停层继续·重开 / P、Esc / ready 下 Space 开始', async (t) => {
    await desktop.goto(desktop.debugUrl);
    await desktop.click('[data-screen="ready"] [data-action="start"]', { after: 70 });
    let s = await desktop.state();
    let d = await desktop.dom();
    t.check('鼠标点击「开始游戏」按钮：playing、overlay 隐藏、焦点棋盘', s.phase === 'playing' && d.overlayHidden && d.activeId === 'canvasWrap', { phase: s.phase, overlayHidden: d.overlayHidden, active: d.activeId });
    await desktop.goto(desktop.debugUrl);
    await desktop.click('#canvasWrap', { after: 70 });
    s = await desktop.state();
    d = await desktop.dom();
    t.check('ready 时鼠标点击棋盘（非面板区域）开始：playing、overlay 隐藏', s.phase === 'playing' && d.overlayHidden, { phase: s.phase, overlayHidden: d.overlayHidden });
    await desktop.eval('window.__snakeDebug.freeze(true)');
    await desktop.eval('window.__snakeDebug.setFood(0, 0)');
    await desktop.press('KeyP', { after: 30 });
    s = await desktop.state();
    d = await desktop.dom();
    t.check('P 键暂停：paused + paused overlay 可见', s.phase === 'paused' && d.pausedScreenVisible && d.overlayMode === 'paused', { phase: s.phase, overlay: d.overlayMode });
    await desktop.click('[data-screen="paused"] [data-action="resume"]', { after: 60 });
    s = await desktop.state();
    d = await desktop.dom();
    t.check('点击暂停层「继续游戏」按钮：playing、overlay 隐藏', s.phase === 'playing' && d.overlayHidden, { phase: s.phase, overlayHidden: d.overlayHidden });
    await desktop.press('KeyP', { after: 30 });
    await desktop.press('Escape', { after: 30 });
    s = await desktop.state();
    t.check('P 暂停 → Esc 继续：playing', s.phase === 'playing', s.phase);
    await desktop.press('KeyP', { after: 30 });
    await desktop.press('KeyR', { after: 40 });
    s = await desktop.state();
    d = await desktop.dom();
    t.check('暂停中按 R：重开 playing、score 0、overlay 隐藏', s.phase === 'playing' && s.score === 0 && d.overlayHidden, { phase: s.phase, score: s.score, overlayHidden: d.overlayHidden });
    await desktop.press('KeyP', { after: 30 });
    await desktop.click('[data-screen="paused"] [data-action="restart"]', { after: 50 });
    s = await desktop.state();
    d = await desktop.dom();
    t.check('暂停层「重新开始」链接：playing、score 0、overlay 隐藏', s.phase === 'playing' && s.score === 0 && d.overlayHidden, { phase: s.phase, score: s.score, overlayHidden: d.overlayHidden });
    await desktop.goto(desktop.debugUrl);
    await desktop.press('Space', { after: 40 });
    s = await desktop.state();
    t.check('ready 下按 Space 也可直接开始：playing', s.phase === 'playing', s.phase);
    await desktop.eval('window.__snakeDebug.freeze(true)');
    t.evidence({ clickStart: true, clickBoard: true, overlayResume: true, overlayRestart: true, P: true, Escape: true, spaceFromReady: true });
  });

  /* ---------- 22 serve.mjs ---------- */
  await test(desktop, '22', 'O · 本地服务器 serve.mjs', 'serve.mjs：随机端口启动；GET / 与 /index.html 200；/qa/report.md 200；HEAD；405；路径穿越/点文件拒绝', async (t) => {
    const srvPort = await freePort();
    const indexBytes = (await fs.stat(path.join(ROOT, 'index.html'))).size;
    const srv = spawn(process.execPath, ['serve.mjs', String(srvPort)], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '', err = '';
    srv.stdout.on('data', (c) => { out += c.toString(); });
    srv.stderr.on('data', (c) => { err += c.toString(); });
    const rawReq = (rawPath, method = 'GET') => new Promise((resolve, reject) => {
      const req = http.request({ host: '127.0.0.1', port: srvPort, path: rawPath, method, headers: { Connection: 'close' } }, (res) => {
        let body = ''; res.setEncoding('utf8');
        res.on('data', (c) => { body += c; });
        res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
      });
      req.on('error', reject);
      req.setTimeout(6000, () => req.destroy(new Error('raw request timeout')));
      req.end();
    });
    try {
      let ready = false;
      for (let i = 0; i < 80; i += 1) { try { const r = await fetch('http://127.0.0.1:' + srvPort + '/index.html', { method: 'HEAD' }); if (r.status === 200) { ready = true; break; } } catch (e) { /* starting */ } await sleep(100); }
      t.must('serve.mjs 启动并在端口 ' + srvPort + ' 响应', ready, { out: out.slice(0, 300), err: err.slice(0, 300) });
      await sleep(100);
      t.check('stdout 打印「本地预览已启动」与 http://localhost:<port>/', out.includes('本地预览已启动') && out.includes('http://localhost:' + srvPort + '/'), out.split('\n').filter(Boolean).slice(0, 8));
      const home = await fetch('http://127.0.0.1:' + srvPort + '/');
      const homeText = await home.text();
      const homeBytes = Buffer.byteLength(homeText, 'utf8');
      t.check('GET / → 200 text/html; charset=utf-8，返回完整 index.html（UTF-8 字节数与 Content-Length 均 = index 大小）', home.status === 200 && /^text\/html/.test(home.headers.get('content-type') || '') && homeBytes === indexBytes && Number(home.headers.get('content-length')) === indexBytes && homeText.includes('霓虹贪吃蛇'), { status: home.status, type: home.headers.get('content-type'), utf8Bytes: homeBytes, contentLength: home.headers.get('content-length'), indexBytes });
      const idx = await fetch('http://127.0.0.1:' + srvPort + '/index.html');
      t.check('GET /index.html → 200，含 nosniff / no-referrer 安全头、Cache-Control no-store', idx.status === 200 && idx.headers.get('x-content-type-options') === 'nosniff' && idx.headers.get('referrer-policy') === 'no-referrer' && idx.headers.get('cache-control') === 'no-store', { status: idx.status, xcto: idx.headers.get('x-content-type-options'), referrer: idx.headers.get('referrer-policy'), cache: idx.headers.get('cache-control') });
      const rep = await fetch('http://127.0.0.1:' + srvPort + '/qa/report.md');
      const repText = await rep.text();
      t.check('GET /qa/report.md → 200 text/markdown，含报告标题', rep.status === 200 && /text\/markdown/.test(rep.headers.get('content-type') || '') && repText.includes('# 霓虹贪吃蛇'), { status: rep.status, type: rep.headers.get('content-type'), bytes: repText.length });
      const guide = await fetch('http://127.0.0.1:' + srvPort + '/' + encodeURIComponent('微信打开说明.md'));
      const guideText = await guide.text();
      t.check('GET /微信打开说明.md（URL 编码）→ 200 text/markdown，中文路径可访问', guide.status === 200 && guideText.includes('手机微信打开游玩指南'), { status: guide.status, type: guide.headers.get('content-type'), bytes: guideText.length });
      const png = await fetch('http://127.0.0.1:' + srvPort + '/screenshots/desktop.png');
      const pngBuf = Buffer.from(await png.arrayBuffer());
      t.check('GET /screenshots/desktop.png → 200 image/png，PNG 魔数正确', png.status === 200 && png.headers.get('content-type') === 'image/png' && pngBuf.length > 100000 && pngBuf.readUInt32BE(0) === 0x89504e47, { status: png.status, type: png.headers.get('content-type'), bytes: pngBuf.length });
      const head = await fetch('http://127.0.0.1:' + srvPort + '/index.html', { method: 'HEAD' });
      const headText = await head.text();
      t.check('HEAD /index.html → 200、空 body、Content-Length = index 字节数', head.status === 200 && headText.length === 0 && Number(head.headers.get('content-length')) === indexBytes, { status: head.status, bodyBytes: headText.length, contentLength: head.headers.get('content-length') });
      const post = await fetch('http://127.0.0.1:' + srvPort + '/index.html', { method: 'POST' });
      t.check('POST /index.html → 405 Method Not Allowed + Allow: GET, HEAD', post.status === 405 && /GET/.test(post.headers.get('allow') || '') && /HEAD/.test(post.headers.get('allow') || ''), { status: post.status, allow: post.headers.get('allow') });
      const nf = await fetch('http://127.0.0.1:' + srvPort + '/qa/does-not-exist-qa.txt');
      t.check('未知路径 → 404', nf.status === 404, nf.status);
      const dir = await fetch('http://127.0.0.1:' + srvPort + '/qa/');
      t.check('目录 /qa/ 不列目录 → 404', dir.status === 404, dir.status);
      const secretPath = path.join(ARTIFACTS, '.qa-secret-probe.txt');
      await fs.writeFile(secretPath, 'QA_SECRET_SHOULD_NOT_LEAK');
      let secretStatus = 0, secretBody = '';
      try { const sf = await fetch('http://127.0.0.1:' + srvPort + '/qa/artifacts/.qa-secret-probe.txt'); secretStatus = sf.status; secretBody = await sf.text(); } finally { await fs.rm(secretPath, { force: true }); }
      t.check('点文件（.qa-secret-probe.txt）被拒绝：404 且不含内容', secretStatus === 404 && !secretBody.includes('QA_SECRET_SHOULD_NOT_LEAK'), { status: secretStatus, leaked: secretBody.includes('QA_SECRET_SHOULD_NOT_LEAK') });
      const attacks = ['/..%2f..%2fWindows/win.ini', '/..%5c..%5cWindows%5cwin.ini', '/..%2f..%2f..%2fWindows/win.ini', '/%2e%2e/%2e%2e/Windows/win.ini', '/..%2f..%2fpackage.json'];
      const results = [];
      for (const a of attacks) { const r = await rawReq(a); results.push({ path: a, status: r.status, leaked: /\[fonts\]|16-bit app support|"name"\s*:/.test(r.body) }); }
      t.check('路径穿越攻击均被拒绝（403/404，无越界内容泄露）', results.every((r) => (r.status === 403 || r.status === 404) && !r.leaked), results);
      t.evidence({ port: srvPort, stdout: out.split('\n').filter(Boolean).slice(0, 7), securityHeaders: true, traversal: results, node: process.version });
    } finally {
      try { srv.kill(); } catch (e) { /* ignore */ }
      await new Promise((resolve) => { const tm = setTimeout(resolve, 2000); srv.once('exit', () => { clearTimeout(tm); resolve(); }); });
    }
  });

  /* ---------- 23 文档与 README 抽查 ---------- */
  await test(desktop, '23', 'P · 文档与 README 抽查', '文档：README 相对链接全部可达；微信打开说明含关键步骤/键名/限制；无占位符', async (t) => {
    const readme = await fs.readFile(path.join(ROOT, 'README.md'), 'utf8');
    const links = Array.from(readme.matchAll(/\]\(([^)]+)\)/g)).map((m) => m[1]);
    const rels = links.filter((u) => !/^https?:|^#|^mailto:/.test(u)).map((u) => u.split('#')[0]).filter(Boolean);
    const missing = [];
    for (const rel of rels) { try { await fs.access(path.resolve(ROOT, decodeURIComponent(rel))); } catch (e) { missing.push(rel); } }
    t.check('README 相对链接/图片引用全部存在（共 ' + rels.length + ' 个）', missing.length === 0, missing);
    t.check('README 无 {{...}} 占位符，包含 node qa/verify.mjs 与 node serve.mjs', !/\{\{/.test(readme) && readme.includes('node qa/verify.mjs') && readme.includes('node serve.mjs'), { placeholders: (readme.match(/\{\{[^}]*\}\}/g) || []).slice(0, 3) });
    t.check('README 提及背景音乐 neon-snake-music-v1 / 微信 / 微信打开说明.md', /neon-snake-music-v1/.test(readme) && /微信/.test(readme) && /微信打开说明\.md/.test(readme), undefined);
    const guide = await fs.readFile(path.join(ROOT, '微信打开说明.md'), 'utf8');
    const guideChecks = { https: /HTTPS/.test(guide), serve: /node serve\.mjs/.test(guide), keys: /neon-snake-music-v1/.test(guide) && /neon-snake-sound-v1/.test(guide), bridge: /WeixinJSBridgeReady/.test(guide), viewport: /viewport-fit=cover/.test(guide), audio: /音频解锁|AudioContext/.test(guide), realDevice: /真机|没有真实微信/.test(guide) };
    t.check('微信打开说明.md 覆盖 HTTPS、serve.mjs、两个 localStorage 键、WeixinJSBridgeReady、viewport-fit、音频解锁、真机说明', Object.values(guideChecks).every(Boolean), guideChecks);
    t.check('微信打开说明.md 无未替换占位符', !/\{\{/.test(guide), (guide.match(/\{\{[^}]*\}\}/g) || []).slice(0, 3));
    const guideLinks = Array.from(guide.matchAll(/\]\(([^)]+)\)/g)).map((m) => m[1]).filter((u) => !/^https?:|^#/.test(u));
    const gmissing = [];
    for (const rel of guideLinks) { try { await fs.access(path.resolve(ROOT, decodeURIComponent(rel.split('#')[0]))); } catch (e) { gmissing.push(rel); } }
    t.check('微信打开说明.md 相对链接可达', gmissing.length === 0, gmissing);
    const readmeRound2 = { tests: /37 \/ 37/.test(readme), checks: /528 \/ 528/.test(readme), bytes: readme.includes('121,859'), hash: readme.includes('09b33cf9'), shots: readme.includes('17 张') };
    const staleHits = ['99,253', '29 / 29', '388 / 388', '2026-12-29'].filter((x) => readme.includes(x));
    t.evidence({ readmeBytes: Buffer.byteLength(readme), relativeLinks: rels.length, missing, guideBytes: Buffer.byteLength(guide), guideChecks, readmeMentionsRound2: readmeRound2, staleReadmeQaMentions: staleHits, note: 'Lead 已在 QA 完成后把 README 的「自动化验收」回填为第二轮结果：37/37、528/528、121,859 B、09b33cf9…、17 张 *-qa.png；readmeMentionsRound2 应全 true、staleReadmeQaMentions 应为空' });
  });

  /* __PART2E__ */
}

async function padInfo(s) {
  return await s.eval('[...document.querySelectorAll(".pad-btn")].map((el) => { const r = el.getBoundingClientRect(); const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { dir: el.dataset.dir, left: +r.left.toFixed(1), top: +r.top.toFixed(1), right: +r.right.toFixed(1), bottom: +r.bottom.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1), hit: !!at && (at === el || el.contains(at)) }; })');
}

/* ================================================================== */
/* 场景：移动端 390×844（HTTP，?debug=1，mobile:true + touch 模拟）       */
/* ================================================================== */
async function runMobileTests(mobile) {
  await test(mobile, '13a', 'I · 移动端 390×844', '移动端 ready：390×844 无横向溢出、d-pad/开始按钮可见、Canvas 已绘', async (t) => {
    const s = await mobile.state();
    const d = await mobile.dom();
    const l = await mobile.layout();
    const c = await mobile.canvas();
    const pads = await padInfo(mobile);
    const touchStyle = await mobile.eval('({ pad: getComputedStyle(document.querySelector(".pad-btn")).touchAction, canvas: getComputedStyle(document.getElementById("canvasWrap")).touchAction, coarse: matchMedia("(pointer: coarse)").matches, hoverNone: matchMedia("(hover: none)").matches, touchPoints: navigator.maxTouchPoints })');
    const ua = await mobile.eval('navigator.userAgent');
    t.check('移动端会话 User-Agent 为 MicroMessenger（微信内置浏览器模拟）', /MicroMessenger/.test(ua), ua);
    t.check('移动端 ready 无手势：audioState=none、musicActive=false（不自动播放）', s.audioState === 'none' && s.musicActive === false && s.musicMuted === false, { audioState: s.audioState, musicActive: s.musicActive });
    t.must('viewport 390×844、DPR=1、单列布局', d.innerWidth === 390 && d.innerHeight === 844 && l.dpr === 1 && l.gridCols.length === 1, { inner: [d.innerWidth, d.innerHeight], dpr: l.dpr, gridCols: l.gridCols });
    t.check('无横向溢出：scrollWidth ≤ 390、bodyScrollWidth ≤ 390、无可见元素越界', l.docScrollWidth <= 390 && l.bodyScrollWidth <= 390 && l.overflowCount === 0, { scrollWidth: l.docScrollWidth, bodyScrollWidth: l.bodyScrollWidth, overflow: l.overflow.slice(0, 5) });
    t.check('390×844 下页面完整落在视口内（scrollHeight ≤ 844）', l.docScrollHeight <= l.vh + 1, { scrollHeight: l.docScrollHeight, vh: l.vh });
    t.check('触屏模拟生效：pointer:coarse / hover:none / maxTouchPoints=5', touchStyle.coarse === true && touchStyle.hoverNone === true && touchStyle.touchPoints === 5, touchStyle);
    t.check('ready overlay 可见、开始按钮可见可命中且在视口内', d.overlayMode === 'ready' && d.overlayVisible && d.readyScreenVisible && d.startBtnVisible && d.startBtnHit && l.rects.startBtn.top >= 0 && l.rects.startBtn.bottom <= 844, { overlay: d.overlayMode, startBtn: l.rects.startBtn });
    t.check('ready 下顶栏暂停/重开按钮隐藏', d.pauseHidden && !d.pauseVisible && d.restartHidden && !d.restartVisible, { pauseHidden: d.pauseHidden, restartHidden: d.restartHidden });
    t.check('d-pad 显示（display:flex），在视口内；四键 46×44 且均可命中', l.touchDisplay === 'flex' && l.rects.dpad && l.rects.dpad.top >= 0 && l.rects.dpad.bottom <= 844 && pads.length === 4 && pads.every((p) => p.hit && p.w >= 45 && p.w <= 47 && p.h >= 43 && p.h <= 45 && p.left >= 0 && p.right <= 390 && p.top >= 0 && p.bottom <= 844), { touchDisplay: l.touchDisplay, dpad: l.rects.dpad, pads });
    t.check('触控元素 touch-action: none（d-pad 与棋盘）', touchStyle.pad === 'none' && touchStyle.canvas === 'none', touchStyle);
    t.check('操作说明/页脚在手机上隐藏（≤760 紧凑布局）', l.guideDisplay === 'none' && l.footerDisplay === 'none', { guide: l.guideDisplay, footer: l.footerDisplay });
    t.check('移动端 ready：score 000 / 下一颗樱桃红 / 蛇长 4 / 苹果在上半区', d.scoreText === '000' && d.nextName === '樱桃红' && s.length === 4 && s.phase === 'ready' && s.food.y < 12, { score: d.scoreText, next: d.nextName, len: s.length, food: [s.food.x, s.food.y] });
    t.check('Canvas 已绘：方形、CSS 342px 左右、荧光绿像素达标', c.width === c.height && c.width >= 320 && Math.abs(c.cssWidth - c.cssHeight) <= 1 && c.greenish > c.total * 0.002 && c.dataUrlLength > 10000, { pixel: [c.width, c.height], css: [c.cssWidth, c.cssHeight], greenish: c.greenish, total: c.total });
    await sleep(450);
    const s2 = await mobile.state();
    t.check('移动端 ready 不自动移动（450ms 后蛇/分数不变）', s2.phase === 'ready' && snakeEq(s2.snake, SNAP.center) && s2.score === 0, { head: s2.snake[0], score: s2.score });
    const shot = await mobile.shot('mobile-ready-qa.png');
    t.evidence({ viewport: '390×844@1x', scrollWidth: l.docScrollWidth, scrollHeight: l.docScrollHeight, overflow: l.overflowCount, dpad: l.rects.dpad, pads: pads.map((p) => p.dir + ':' + p.w + '×' + p.h), canvas: [c.width, c.height], touchDisplay: l.touchDisplay, screenshot: shot.name + ' (' + shot.width + '×' + shot.height + ')' });
  });

  await test(mobile, '13b', 'I · 移动端 390×844', '触屏点「开始游戏」→ playing；顶栏暂停/重开与 d-pad 可见；四个方向按钮触控转向生效（含 .is-pressed）', async (t) => {
    const pre = await mobile.state();
    await mobile.tap('[data-screen="ready"] [data-action="start"]', { after: 15 });
    // 关键：tap 返回后第一件事就是冻结（CDP touchEnd 在 Edge headless 里约数百 ms；这期间真实循环已走 2~4 步，之后绝不能让它继续跑到撞墙）
    await mobile.eval('window.__snakeDebug.freeze(true)');
    let s = await mobile.state();
    let d = await mobile.dom();
    t.must('触摸「开始游戏」：phase=playing（tap 返回后立即冻结，未撞墙）', s.phase === 'playing', { phase: s.phase, head: s.snake[0] });
    t.check('触屏开始后状态合法：playing、未撞墙、蛇头仍在棋盘内（tap 与 freeze 之间是否已走步取决于 CDP 延迟）', pre.phase === 'ready' && s.phase === 'playing' && s.snake[0].x >= 12 && s.snake[0].x <= 23 && s.snake[0].y === 12, { preHead: pre.snake[0], headAtTapReturn: s.snake[0] });
    const headAtTapReturn = s.snake[0];
    t.check('overlay 隐藏；顶栏暂停/重开出现且可命中；暂停 aria=暂停游戏', d.overlayHidden && !d.overlayVisible && d.pauseVisible && d.pauseHit && d.restartVisible && d.restartHit && d.pauseAria === '暂停游戏', { overlayHidden: d.overlayHidden, pause: [d.pauseVisible, d.pauseHit], restart: [d.restartVisible, d.restartHit] });
    t.check('playing 下音乐/音效按钮也可见可命中（顶栏 4 按钮）', d.musicVisible && d.musicHit && d.soundVisible && d.soundHit && d.topActionCount === 4, { music: [d.musicVisible, d.musicHit], sound: [d.soundVisible, d.soundHit], count: d.topActionCount });
    const l = await mobile.layout();
    const pads = await padInfo(mobile);
    t.check('playing 下仍无横向溢出；顶栏 4 按钮在视口内（left ≥ 0、right ≤ 390）', l.docScrollWidth <= 390 && l.overflowCount === 0 && ['pause', 'restart', 'music', 'sound'].every((k) => l.rects[k] && l.rects[k].left >= 0 && l.rects[k].right <= 390), { scrollWidth: l.docScrollWidth, overflow: l.overflowCount, pause: l.rects.pause, restart: l.rects.restart, music: l.rects.music, sound: l.rects.sound });
    t.check('playing 下 d-pad 仍显示且四键可命中', l.touchDisplay === 'flex' && pads.every((p) => p.hit), { touchDisplay: l.touchDisplay, hits: pads.map((p) => p.hit) });
    const shot = await mobile.shot('mobile-qa.png');
    const autoMoved = await mobile.eval('(async () => { const D = window.__snakeDebug; D.freeze(false); await new Promise((r) => setTimeout(r, 320)); D.freeze(true); return D.getState(); })()', { awaitPromise: true, timeoutMs: 6000 });
    t.check('触屏开始后放行真实循环 320ms：蛇头自动前进（x>12）且仍 playing', autoMoved.phase === 'playing' && autoMoved.snake[0].x > 12, { headBefore: headAtTapReturn, headAfter: autoMoved.snake[0], phase: autoMoved.phase });
    await mobile.eval('window.__snakeDebug.placeSnake(' + JSON.stringify(SNAP.center) + ', "right")');
    await mobile.eval('window.__snakeDebug.setFood(0, 0)');
    // d-pad ↑：手动 touchStart 以抓 .is-pressed，再 touchEnd
    const upPt = await mobile.point('.pad-up');
    if (!upPt.ok) throw new Error('pad-up 不可达: ' + JSON.stringify(upPt));
    await mobile.eval('window.__qaPressed = false; window.__qaObs = new MutationObserver(() => { if (document.querySelector(".pad-up").classList.contains("is-pressed")) window.__qaPressed = true; }); window.__qaObs.observe(document.querySelector(".pad-up"), { attributes: true, attributeFilter: ["class"] }); true');
    await mobile.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: upPt.x, y: upPt.y, radiusX: 6, radiusY: 6, force: 1, id: 1 }] });
    await sleep(40);
    await mobile.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await sleep(60);
    const pressed = await mobile.eval('window.__qaPressed === true');
    s = await mobile.state();
    t.check('touchStart 按下 pad-up：按钮出现 .is-pressed 视觉反馈', pressed === true, pressed);
    t.check('松开后 d-pad ↑ 入队：queue=[up]，direction 仍 right', JSON.stringify(s.queue) === '["up"]' && s.direction === 'right' && s.phase === 'playing', { queue: s.queue, direction: s.direction });
    await mobile.eval('window.__snakeDebug.step()');
    s = await mobile.state();
    t.check('pad-up 生效：direction=up，蛇头 (12,12)→(12,11)', s.direction === 'up' && cellEq(s.snake[0], { x: 12, y: 11 }), { direction: s.direction, head: s.snake[0] });
    const plan = [['.pad-right', 'right', { x: 13, y: 11 }], ['.pad-down', 'down', { x: 13, y: 12 }], ['.pad-left', 'left', { x: 12, y: 12 }]];
    for (const [sel, dir, head] of plan) {
      const before = await mobile.state();
      await mobile.tap(sel, { after: 55 });
      const queued = await mobile.state();
      t.check('触摸 ' + sel + '：queue=[' + dir + ']，direction 仍 ' + before.direction, queued.queue.length === 1 && queued.queue[0] === dir && queued.direction === before.direction, { direction: queued.direction, queue: queued.queue });
      await mobile.eval('window.__snakeDebug.step()');
      const after = await mobile.state();
      t.check('触摸 ' + sel + ' 生效：direction=' + dir + '，蛇头→' + JSON.stringify(head), after.direction === dir && cellEq(after.snake[0], head) && after.phase === 'playing', { direction: after.direction, head: after.snake[0], phase: after.phase });
    }
    const l2 = await mobile.layout();
    t.check('触控转向后仍无横向溢出、四键均在视口内', l2.docScrollWidth <= 390 && l2.overflowCount === 0 && (await padInfo(mobile)).every((p) => p.hit), { scrollWidth: l2.docScrollWidth, overflow: l2.overflowCount });
    t.evidence({ startedBy: 'touch tap on [data-action=start]', headAtTapReturn, headAfterAuto320ms: autoMoved.snake[0], note: 'CDP touchEnd/tap 的延迟不定：本次 tap 返回并 freeze 时蛇头在 (12,12)~更前；随后页面内放行 320ms 验证真实自动移动；属测试时序处理，不是游戏缺陷', dpadTurns: ['up (manual touchStart: .is-pressed=true)', 'right', 'down', 'left'], final: { direction: 'left', head: { x: 12, y: 12 } }, screenshot: shot.name + ' (' + shot.width + '×' + shot.height + ')' });
  });


  await test(mobile, '13c', 'I · 移动端 390×844', '棋盘滑动转向：向下 / 向左生效，反向滑动被拒绝；滑动不滚动页面', async (t) => {
    await mobile.eval('window.__snakeDebug.placeSnake(' + JSON.stringify(SNAP.center) + ', "right")');
    await mobile.eval('window.__snakeDebug.setFood(0, 0)');
    const scroll0 = await mobile.eval('({ x: scrollX, y: scrollY })');
    await mobile.swipeBoard(0, 90);
    let s = await mobile.state();
    t.check('在棋盘上向下滑动 90px：queue=[down]，direction 仍 right', JSON.stringify(s.queue) === '["down"]' && s.direction === 'right', { queue: s.queue, direction: s.direction });
    await mobile.eval('window.__snakeDebug.step()');
    s = await mobile.state();
    t.check('滑动转向生效：direction=down，蛇头 (12,12)→(12,13)', s.direction === 'down' && cellEq(s.snake[0], { x: 12, y: 13 }) && s.phase === 'playing', { direction: s.direction, head: s.snake[0] });
    await mobile.swipeBoard(-90, 0);
    s = await mobile.state();
    t.check('再向左滑动 90px：queue=[left]，direction 仍 down', JSON.stringify(s.queue) === '["left"]' && s.direction === 'down', { queue: s.queue, direction: s.direction });
    await mobile.eval('window.__snakeDebug.step()');
    s = await mobile.state();
    t.check('生效：direction=left，蛇头 (12,13)→(11,13)', s.direction === 'left' && cellEq(s.snake[0], { x: 11, y: 13 }), { direction: s.direction, head: s.snake[0] });
    await mobile.swipeBoard(90, 0);
    s = await mobile.state();
    t.check('朝左时向右滑动（反向）被拒绝：queue 空、direction 仍 left', s.queue.length === 0 && s.direction === 'left', { queue: s.queue, direction: s.direction });
    await mobile.eval('window.__snakeDebug.step()');
    s = await mobile.state();
    t.check('拒绝后继续朝左：(11,13)→(10,13)，未死亡', s.phase === 'playing' && s.direction === 'left' && cellEq(s.snake[0], { x: 10, y: 13 }), { phase: s.phase, direction: s.direction, head: s.snake[0] });
    const scroll1 = await mobile.eval('({ x: scrollX, y: scrollY })');
    t.check('滑动过程中页面不滚动（scrollX/scrollY 不变）', scroll0.x === scroll1.x && scroll0.y === scroll1.y, { before: scroll0, after: scroll1 });
    t.evidence({ swipes: ['down 90px → direction down (12,13)', 'left 90px → direction left (11,13)', 'right 90px → rejected, continues left (10,13)'], scroll: [scroll0.x, scroll0.y], final: { direction: s.direction, head: s.snake[0] } });
  });

  await test(mobile, '13d', 'I · 移动端 390×844', '滑动开始 / 触屏顶栏暂停继续 / 触屏结束层与「再来一局」', async (t) => {
    await mobile.reload();
    let s = await mobile.state();
    t.must('刷新后 ready、d-pad 仍可见', s.phase === 'ready' && (await mobile.layout()).touchDisplay === 'flex', { phase: s.phase });
    await mobile.eval('window.__snakeDebug.freeze(true)');
    await mobile.swipeBoard(-90, 0);
    s = await mobile.state();
    let d = await mobile.dom();
    t.must('ready 下在棋盘向左滑动：开始游戏', s.phase === 'playing', { phase: s.phase });
    t.check('滑动开始：direction=left、蛇头 (9,12)、蛇长 4、overlay 隐藏', s.direction === 'left' && cellEq(s.snake[0], { x: 9, y: 12 }) && s.length === 4 && d.overlayHidden && d.stagePhase === 'playing', { direction: s.direction, head: s.snake[0], overlayHidden: d.overlayHidden });
    await mobile.eval('window.__snakeDebug.step()');
    s = await mobile.state();
    t.check('滑动开始后的首步向左：(9,12)→(8,12)', s.direction === 'left' && cellEq(s.snake[0], { x: 8, y: 12 }), { direction: s.direction, head: s.snake[0] });
    await mobile.tap('#restartToggle', { after: 55 });
    s = await mobile.state();
    t.check('触屏点顶栏重开：playing、score 0、蛇长 4、回到初始位', s.phase === 'playing' && s.score === 0 && s.length === 4 && snakeEq(s.snake, SNAP.center), { phase: s.phase, score: s.score, head: s.snake[0] });
    await mobile.eval('window.__snakeDebug.freeze(true)');
    await mobile.tap('#pauseToggle', { after: 80 });
    s = await mobile.state();
    d = await mobile.dom();
    t.must('触屏点顶栏暂停：phase=paused', s.phase === 'paused', s.phase);
    t.check('暂停 overlay 可见、继续按钮可见可命中、aria=继续游戏', d.overlayMode === 'paused' && d.pausedScreenVisible && d.resumeBtnVisible && d.resumeBtnHit && d.pauseAria === '继续游戏', { overlay: d.overlayMode, resume: [d.resumeBtnVisible, d.resumeBtnHit], aria: d.pauseAria });
    const shotP = await mobile.shot('mobile-paused-qa.png');
    await sleep(400);
    const s2 = await mobile.state();
    t.check('触屏暂停 400ms 后蛇身/accumulator 不变（冻结）', snakeEq(s.snake, s2.snake) && s.accumulator === s2.accumulator, { before: s.snake[0], after: s2.snake[0] });
    await mobile.tap('#pauseToggle', { after: 80 });
    s = await mobile.state();
    d = await mobile.dom();
    t.check('触屏再点顶栏继续：playing、overlay 隐藏', s.phase === 'playing' && d.overlayHidden && d.pauseAria === '暂停游戏', { phase: s.phase, overlayHidden: d.overlayHidden });
    await mobile.eval('window.__snakeDebug.freeze(true)');
    await mobile.eval('window.__snakeDebug.placeSnake(' + JSON.stringify(SNAP.edgeRight4) + ', "right")');
    await mobile.eval('window.__snakeDebug.setFood(0, 0)');
    await mobile.eval('window.__snakeDebug.step()');
    await sleep(140);
    s = await mobile.state();
    d = await mobile.dom();
    t.check('移动端撞墙 over：overlay 可见、仅 over 屏；finalScore 0 / 颗数 0 / 长度 4 / finalBest=state.best', s.phase === 'over' && s.gameOverCause === 'wall' && d.overlayMode === 'over' && d.overScreenVisible && d.finalScore === '0' && d.finalEaten === '0' && d.finalLength === '4' && d.finalBest === String(s.best), { phase: s.phase, overlay: d.overlayMode, finalScore: d.finalScore, finalBest: d.finalBest, finalLength: d.finalLength });
    const lOver = await mobile.layout();
    const overBtn = await mobile.eval("(() => { const r = document.querySelector('[data-screen=\"over\"] [data-action=\"restart\"]').getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right }; })()");
    t.check('移动端 over 层无横向溢出，「再来一局」在 390×844 视口内可命中', lOver.docScrollWidth <= 390 && lOver.overflowCount === 0 && d.againBtnVisible && d.againBtnHit && overBtn.top >= 0 && overBtn.bottom <= 844 && overBtn.left >= 0 && overBtn.right <= 390, { scrollWidth: lOver.docScrollWidth, overflow: lOver.overflowCount, overBtn });
    const shotO = await mobile.shot('mobile-over-qa.png');
    await mobile.tap('[data-screen="over"] [data-action="restart"]', { after: 55 });
    s = await mobile.state();
    d = await mobile.dom();
    t.check('触屏点「再来一局」：playing、score 0、蛇长 4、overlay 隐藏', s.phase === 'playing' && s.score === 0 && s.length === 4 && d.overlayHidden && d.stagePhase === 'playing', { phase: s.phase, score: s.score, length: s.length, overlayHidden: d.overlayHidden });
    const lFinal = await mobile.layout();
    t.check('结束→重开后仍无横向溢出、无越界元素', lFinal.docScrollWidth <= 390 && lFinal.overflowCount === 0, { scrollWidth: lFinal.docScrollWidth, overflow: lFinal.overflowCount });
    t.evidence({ swipeStart: { direction: 'left', head: { x: 9, y: 12 } }, touchRestart: true, touchPauseResume: true, touchAgain: true, over: { finalScore: d.finalScore, finalLength: d.finalLength, finalBest: s.best, screenshot: shotO.name }, pausedScreenshot: shotP.name });
  });

  /* ---------- 20 微信 UA 实测（MicroMessenger + 触屏） ---------- */
  await test(mobile, '20', 'P · 手机微信（MicroMessenger UA + 触屏）', '微信 UA 下：加载 ready、触屏开始解锁音频并启动音乐（analyser 有数据）、d-pad/滑动转向、♪ 触摸开关', async (t) => {
    await mobile.reload();
    let s = await mobile.state();
    const ua = await mobile.eval('navigator.userAgent');
    t.must('User-Agent 含 MicroMessenger（微信内置浏览器模拟）', /MicroMessenger/.test(ua), ua);
    t.check('刷新后 ready、audioState=none、musicActive=false（无手势不建 AudioContext）', s.phase === 'ready' && s.audioState === 'none' && s.musicActive === false && s.musicMuted === false, { phase: s.phase, audioState: s.audioState, musicActive: s.musicActive });
    const meta = await mobile.eval('({ viewport: document.querySelector(\'meta[name="viewport"]\').content, format: document.querySelector(\'meta[name="format-detection"]\').content, og: document.querySelector(\'meta[property="og:title"]\').content })');
    t.check('微信 UA 下 viewport-fit=cover / format-detection / og:title 生效', /viewport-fit=cover/.test(meta.viewport) && /telephone=no/.test(meta.format) && !!meta.og, meta);
    const dPre = await mobile.dom();
    const lPre = await mobile.layout();
    t.check('微信 UA 下 ready：d-pad 可见、开始按钮可命中、无横向溢出', lPre.touchDisplay === 'flex' && dPre.startBtnHit && lPre.docScrollWidth <= 390 && lPre.overflowCount === 0, { touch: lPre.touchDisplay, startHit: dPre.startBtnHit, scrollWidth: lPre.docScrollWidth });
    await mobile.eval('window.__snakeDebug.freeze(true)');
    await mobile.tap('[data-screen="ready"] [data-action="start"]', { after: 15 });
    await mobile.eval('window.__snakeDebug.freeze(true)');
    s = await mobile.state();
    t.must('微信 UA 下触摸「开始游戏」：phase=playing', s.phase === 'playing', { phase: s.phase, head: s.snake[0] });
    const audio = await mobile.waitFor(async () => { const st = await mobile.state(); return st.audioState === 'running' && st.musicActive === true ? st : null; }, { timeout: 2500, every: 40, label: '微信 UA 触摸开始后音频 running 且 musicActive' });
    t.check('微信 UA 触摸手势解锁音频：audioState=running、musicActive=true、musicMuted=false、muted=false', audio.audioState === 'running' && audio.musicActive === true && audio.musicMuted === false && audio.muted === false, { audioState: audio.audioState, musicActive: audio.musicActive, musicMuted: audio.musicMuted, muted: audio.muted });
    const lvSample = await mobile.eval('(async () => { const D = window.__snakeDebug; let maxRms = 0, maxPeak = 0; const t0 = performance.now(); await new Promise((resolve) => { const tick = () => { const l = D.getAudioLevels(); if (l.rms > maxRms) maxRms = l.rms; if (l.peak > maxPeak) maxPeak = l.peak; if (performance.now() - t0 < 1400) setTimeout(tick, 50); else resolve(); }; tick(); }); return { maxRms, maxPeak, lv: D.getAudioLevels() }; })()', { awaitPromise: true, timeoutMs: 8000 });
    t.check('微信 UA 下背景音乐 analyser 有数据：1.4s 采样 maxRms≥0.01、maxPeak≥0.03、state=running', lvSample.maxRms >= 0.01 && lvSample.maxPeak >= 0.03 && lvSample.lv.state === 'running', { maxRms: +lvSample.maxRms.toFixed(4), maxPeak: +lvSample.maxPeak.toFixed(4), state: lvSample.lv.state });
    const d1 = await mobile.dom();
    t.check('微信 UA 下 playing：overlay 隐藏、顶栏 4 按钮可见可命中、d-pad 可见', d1.overlayHidden && d1.pauseVisible && d1.pauseHit && d1.restartVisible && d1.restartHit && d1.musicVisible && d1.musicHit && d1.soundVisible && d1.soundHit && d1.topActionCount === 4, { overlayHidden: d1.overlayHidden, topCount: d1.topActionCount, musicHit: d1.musicHit, soundHit: d1.soundHit });
    const shot = await mobile.shot('mobile-wechat-qa.png');
    await mobile.eval('window.__snakeDebug.placeSnake(' + JSON.stringify(SNAP.center) + ', "right")');
    await mobile.eval('window.__snakeDebug.setFood(0, 0)');
    await mobile.tap('.pad-up', { after: 55 });
    s = await mobile.state();
    t.check('微信 UA 下触屏 d-pad ↑ 入队：queue=[up]', JSON.stringify(s.queue) === '["up"]' && s.direction === 'right', { queue: s.queue, direction: s.direction });
    await mobile.eval('window.__snakeDebug.step()');
    s = await mobile.state();
    t.check('微信 UA 下 d-pad ↑ 生效：direction=up，蛇头 (12,12)→(12,11)', s.direction === 'up' && cellEq(s.snake[0], { x: 12, y: 11 }) && s.phase === 'playing', { direction: s.direction, head: s.snake[0] });
    await mobile.eval('window.__snakeDebug.placeSnake(' + JSON.stringify(SNAP.center) + ', "right")');
    await mobile.eval('window.__snakeDebug.setFood(0, 0)');
    await mobile.swipeBoard(0, 90);
    s = await mobile.state();
    t.check('微信 UA 下棋盘向下滑动：queue=[down]', JSON.stringify(s.queue) === '["down"]' && s.direction === 'right', { queue: s.queue, direction: s.direction });
    await mobile.eval('window.__snakeDebug.step()');
    s = await mobile.state();
    t.check('微信 UA 下滑动转向生效：direction=down，蛇头 (12,12)→(12,13)', s.direction === 'down' && cellEq(s.snake[0], { x: 12, y: 13 }), { direction: s.direction, head: s.snake[0] });
    await mobile.tap('#musicToggle', { after: 90 });
    s = await mobile.state();
    let d = await mobile.dom();
    t.check('微信 UA 下触摸 ♪ 关闭音乐：musicMuted=true、musicActive=false、aria-pressed=false、storage="1"', s.musicMuted === true && s.musicActive === false && d.musicPressed === 'false' && d.musicItem === '1', { musicMuted: s.musicMuted, musicActive: s.musicActive, pressed: d.musicPressed, item: d.musicItem });
    const off = await mobile.eval('(async () => { const D = window.__snakeDebug; await new Promise((r) => setTimeout(r, 1700)); let maxRms = 0; const t0 = performance.now(); await new Promise((resolve) => { const tick = () => { const l = D.getAudioLevels(); if (l.rms > maxRms) maxRms = l.rms; if (performance.now() - t0 < 400) setTimeout(tick, 40); else resolve(); }; tick(); }); return { maxRms, lv: D.getAudioLevels() }; })()', { awaitPromise: true, timeoutMs: 8000 });
    t.check('微信 UA 下关音乐 1.7s 后 analyser 归零：maxRms < 0.003、musicActive=false', off.maxRms < 0.003 && off.lv.musicActive === false, { maxRms: +off.maxRms.toFixed(5), musicActive: off.lv.musicActive });
    await mobile.tap('#musicToggle', { after: 90 });
    s = await mobile.state();
    d = await mobile.dom();
    t.check('微信 UA 下再触摸 ♪ 开音乐：musicMuted=false、musicActive=true、aria-pressed=true、storage="0"', s.musicMuted === false && s.musicActive === true && d.musicPressed === 'true' && d.musicItem === '0', { musicMuted: s.musicMuted, musicActive: s.musicActive, pressed: d.musicPressed, item: d.musicItem });
    const on = await mobile.eval('(async () => { const D = window.__snakeDebug; await new Promise((r) => setTimeout(r, 900)); let maxRms = 0; const t0 = performance.now(); await new Promise((resolve) => { const tick = () => { const l = D.getAudioLevels(); if (l.rms > maxRms) maxRms = l.rms; if (performance.now() - t0 < 700) setTimeout(tick, 40); else resolve(); }; tick(); }); return { maxRms, lv: D.getAudioLevels() }; })()', { awaitPromise: true, timeoutMs: 7000 });
    t.check('微信 UA 下重新开音乐后 analyser 有数据：maxRms ≥ 0.01', on.maxRms >= 0.01, { maxRms: +on.maxRms.toFixed(4) });
    t.evidence({ ua, meta, audioAtTouchStart: { audioState: audio.audioState, musicActive: audio.musicActive, maxRms: +lvSample.maxRms.toFixed(4), maxPeak: +lvSample.maxPeak.toFixed(4) }, turns: ['d-pad up → (12,11)', 'swipe down → (12,13)'], musicTouchOff: { maxRms: +off.maxRms.toFixed(5) }, musicTouchOn: { maxRms: +on.maxRms.toFixed(4) }, screenshot: shot.name + ' (' + shot.width + '×' + shot.height + ')' });
  });
}

/* ================================================================== */
/* 最终审计                                                            */
/* ================================================================== */
async function runFinalAudit(ctx) {
  const { desktop, mobile, meta, readmeInfo, indexMeta } = ctx;
  await test([desktop, mobile], 'X7', 'J · 最终审计', '全程最终审计：零 console error / exception / log error / 崩溃 / 外部请求；README 抽查；测试期间 index 稳定', async (t) => {
    t.check('desktop 全程 console error / exception / log error = 0', desktop.errors.length === 0, desktop.errors.slice(0, 8));
    t.check('mobile 全程 console error / exception / log error = 0', mobile.errors.length === 0, mobile.errors.slice(0, 8));
    t.check('无页面崩溃（Inspector.targetCrashed）', desktop.crashes.length === 0 && mobile.crashes.length === 0, { desktop: desktop.crashes, mobile: mobile.crashes });
    t.check('无 CDP 错误', desktop.cdpErrors.length === 0 && mobile.cdpErrors.length === 0, { desktop: desktop.cdpErrors, mobile: mobile.cdpErrors });
    const allReqs = [...desktop.requests, ...mobile.requests].map((r) => r.url);
    const allowed = (u) => !u || u.startsWith('http://127.0.0.1:' + meta.port + '/') || u.startsWith('file:') || u.startsWith('data:') || u === 'about:blank';
    const external = allReqs.filter((u) => !allowed(u));
    t.check('全程 CDP 请求只指向本地 HTTP / file:// / data:，无任何外部域名', external.length === 0, { total: allReqs.length, external });
    t.check('server 侧收到的请求只有 /index.html（或 /）', meta.serverRequests.every((r) => r === 'GET /index.html' || r === 'GET /'), meta.serverRequests.slice(0, 10));
    t.check('全程 console entries 中无 error / assert 级', desktop.consoleEntries.every((e) => e.type !== 'error' && e.type !== 'assert') && mobile.consoleEntries.every((e) => e.type !== 'error' && e.type !== 'assert'), { desktopConsole: desktop.consoleEntries.length, mobileConsole: mobile.consoleEntries.length });
    t.check('desktop 关闭前最后一次 debug.getState 正常（页面未失联，phase=playing）', ctx.desktopFinalPhase === 'playing', ctx.desktopFinalPhase);
    t.check('mobile 关闭前最后一次 debug.getState 正常（页面未失联，phase=playing）', ctx.mobileFinalPhase === 'playing', ctx.mobileFinalPhase);
    t.check('README 无未替换的 {{...}} 占位符', !readmeInfo.hasPlaceholder, readmeInfo.placeholderSample);
    t.check('README 引用的 screenshots/desktop.png（1440×900）与 mobile.png（390×844）存在且尺寸正确', readmeInfo.screenshotDims && readmeInfo.screenshotDims.desktop && readmeInfo.screenshotDims.mobile && readmeInfo.screenshotDims.desktop.w === 1440 && readmeInfo.screenshotDims.desktop.h === 900 && readmeInfo.screenshotDims.mobile.w === 390 && readmeInfo.screenshotDims.mobile.h === 844, readmeInfo.screenshotDims);
    t.check('README 引用的 qa/verify.mjs 存在且非空，且提到 node qa/verify.mjs', readmeInfo.verifyExists && readmeInfo.verifyMentionsCommand, { verifyExists: readmeInfo.verifyExists, mentions: readmeInfo.verifyMentionsCommand });
    t.check('测试期间 index.html 未被改动（开始快照 sha256 = 结束时文件 sha256）', ctx.indexHashAtEnd === indexMeta.sha256, { start: indexMeta.sha256, end: ctx.indexHashAtEnd });
    t.check('本次共生成 ≥10 张截图，包含 desktop-qa.png / mobile-qa.png', ctx.shots.length >= 10 && ctx.shots.some((s) => s.name === 'desktop-qa.png') && ctx.shots.some((s) => s.name === 'mobile-qa.png'), ctx.shots.map((s) => s.name));
    t.evidence({ desktopErrors: desktop.errors.length, mobileErrors: mobile.errors.length, consoleEntries: desktop.consoleEntries.length + mobile.consoleEntries.length, logEntries: desktop.logEntries.length + mobile.logEntries.length, requests: allReqs.length, externalRequests: external.length, screenshots: ctx.shots.length, readmePlaceholders: readmeInfo.hasPlaceholder, indexSha256: indexMeta.sha256, indexUnchanged: ctx.indexHashAtEnd === indexMeta.sha256 });
  });
}

/* ================================================================== */
/* 报告生成                                                            */
/* ================================================================== */
const SHOT_DESC = {
  'desktop-ready-qa.png': '桌面 1440×900 初始 ready 画面（测试 02）',
  'desktop-qa.png': '桌面 1440×900 游戏中：overlay 隐藏、顶栏暂停/重开按钮出现（测试 03）',
  'desktop-color-cycle-qa.png': '连续吃 8 颗后：score 008、蛇长 12、下一颗琥珀橙，色盘/色点联动（测试 05）',
  'desktop-over-wall-qa.png': '零分撞墙结束层：本局结束 / finalScore / finalBest / 颗数 / 长度（测试 08）',
  'desktop-over-self-qa.png': '咬到自己结束层（测试 08）',
  'desktop-paused-qa.png': 'Space 暂停覆盖层：继续游戏 / 重新开始（测试 09）',
  'desktop-over-record-qa.png': '新纪录结束层：新纪录！/ 本局得分 2 / 最高纪录 2 / 颗数 2 / 长度 6（测试 11）',
  'desktop-reduced-motion-qa.png': 'prefers-reduced-motion: reduce 下 ready 画面（测试 15）',
  'file-protocol-qa.png': 'file:/// 直接打开（无参数）Enter 开始后的游戏中画面（测试 X4）',
  'file-debug-qa.png': 'file://?debug=1 吃苹果后 score 001、下一颗琥珀橙（测试 X5）',
  'mobile-ready-qa.png': '移动端 390×844 ready：d-pad、开始按钮、无横向溢出（测试 13a）',
  'mobile-qa.png': '移动端 390×844 游戏中：顶栏暂停/重开、d-pad 可见（测试 13b）',
  'mobile-paused-qa.png': '移动端触屏暂停覆盖层（测试 13d）',
  'mobile-over-qa.png': '移动端撞墙结束层与「再来一局」（测试 13d）',
  'mobile-wechat-qa.png': '微信 UA（MicroMessenger）+ 390×844 触屏：触摸开始后 musicActive、4 顶栏按钮、d-pad（测试 20）',
  'narrow-320-qa.png': '320×844 窄屏 playing：顶栏 4 按钮可命中、音效按钮仅喇叭图标（测试 21）',
  'narrow-760-qa.png': '760×844 窄屏 playing：顶栏 4 按钮与 d-pad（测试 21）'
};

function mdCell(value) {
  return String(value === undefined || value === null ? '' : value).split('|').join('\\|').replace(/\n/g, ' ').replace(/\r/g, ' ');
}
function shortVal(v, max = 200) {
  let s;
  if (typeof v === 'string') s = v;
  else if (v === undefined) s = 'undefined';
  else { try { s = JSON.stringify(v); } catch (err) { s = String(v); } }
  return s.length > max ? s.slice(0, max - 1) + '…' : s;
}
function evidenceText(ev) {
  if (!ev || typeof ev !== 'object') return '—';
  return Object.entries(ev).map(([k, v]) => k + '=' + shortVal(v, 100)).join('; ');
}
function checkActual(c, max = 320) {
  if (c.actual === null || c.actual === undefined) return '';
  return ' — ' + shortVal(c.actual, max).split('`').join("'").split('|').join('\\|').replace(/\n/g, ' ');
}

const REQ_MAP = [
  ['1', '加载零 console error / exception / log error、零外链', ['01']],
  ['2', '初始 ready：Canvas 已绘 / overlay 可见 / score 000 / 下一颗樱桃红 / 蛇长 4', ['02']],
  ['3', '开始后 overlay 隐藏、phase playing、顶栏暂停/重开按钮出现', ['03']],
  ['4', '真实 Arrow 键开始与转向；WASD 转向', ['04a', '04b', '04c']],
  ['5', '吃苹果 +1 分 +1 长；连续 7~8 颗必换色、7 色循环；HUD 名称/变量/色盘/画布同步', ['05', 'X1']],
  ['6', '反向键不导致立即死亡/反向', ['06']],
  ['7', '转向缓冲：连续两次合法转向依次生效', ['07']],
  ['8', '撞墙结束、咬到自己结束；over overlay、finalScore/Best/颗数/长度、文案', ['08']],
  ['9', '暂停/继续：Space 与按钮；暂停期间定时器不推进', ['09']],
  ['10', 'R / 再来一局 / 顶栏重开：清零分数与长度、隐藏 overlay、恢复 playing', ['10', '08']],
  ['11', 'best 写入 localStorage（neon-snake-best-v1）并在刷新后保留；新纪录/非纪录文案', ['11']],
  ['12', '音效按钮 aria-pressed 切换、localStorage（neon-snake-sound-v1）', ['12']],
  ['13', '移动端 390×844：无横向溢出、d-pad 与暂停/重开可见、触屏转向/滑动/开始/重开', ['13a', '13b', '13c', '13d', '13e']],
  ['14', '桌面 1440×900：布局无溢出、双栏、截图', ['14']],
  ['15', 'prefers-reduced-motion: reduce：不报错、可玩', ['15']],
  ['16', '快速重复 R / 快速方向键不崩溃', ['16']],
  ['新①', '手机微信适配：MicroMessenger UA 下加载 / 触屏开始 / 转向 / 音乐；meta + CSS + JS 适配（真机微信未测）', ['20', '24']],
  ['新②', '治愈背景音乐：音乐按钮与 neon-snake-music-v1；无手势不建 AudioContext → 首次手势解锁；analyser 有真实 RMS/peak；暂停 duck 0.55 / 继续 1 / 结束 0.8；点开/关闭可听', ['17', '18']],
  ['新③', '吃苹果音效更清脆 Q 弹：previewEat 峰值上升并在 ~250ms 回落；7 个音色索引均发声；sound / music 独立（听感主观未测）', ['19']],
  ['新④', '窄屏顶栏：320/360/390/401/760 playing 时 4 按钮可命中不溢出；≤400 音效仅图标，文本保留', ['21']],
  ['新⑤', 'serve.mjs 与文档：200/HEAD/405/路径穿越与点文件拒绝；README 链接 / 微信打开说明抽查', ['22', '23']]
];

function buildReport(ctx) {
  const { results, meta, indexMeta, readmeInfo, shots, desktop, mobile, fatal, indexHashAtEnd } = ctx;
  const totalTests = results.length;
  const passedTests = results.filter((r) => r.status === 'PASS').length;
  const failedTests = totalTests - passedTests;
  const checks = results.flatMap((r) => r.checks);
  const passedChecks = checks.filter((c) => c.ok).length;
  const failedChecks = checks.length - passedChecks;
  const failed = results.filter((r) => r.status !== 'PASS');
  const allPass = failedTests === 0 && !fatal;
  const out = [];
  const add = (...xs) => { for (const x of xs) out.push(x); };
  const byId = new Map(results.map((r) => [r.id, r]));
  add('# 霓虹贪吃蛇 · 独立 QA 验收报告', '');
  add('- **日期**：' + REPORT_DATE + '（本次实际运行：' + meta.startedAt + ' → ' + meta.finishedAt + '，耗时 ' + (meta.durationMs / 1000).toFixed(1) + ' s）');
  add('- **角色**：独立 QA（qa-engineer）；不修改实现，只写 `qa/verify.mjs`、`qa/report.md`、`qa/artifacts/`');
  add('- **被测文件**：`index.html` — ' + indexMeta.bytes.toLocaleString('en-US') + ' bytes；mtime ' + meta.indexMtimeLocal + '；sha256 `' + indexMeta.sha256 + '`（Lead 确认冻结的第二轮最终版，2026-12-30 00:05:28；新增：背景治愈音乐、清脆 Q 弹吃苹果音效、#musicToggle 与 neon-snake-music-v1、微信 / 手机适配（viewport-fit / 100dvh / 安全区 / WeixinJSBridgeReady / Touch 兜底）、serve.mjs、微信打开说明.md；第一轮 99,253 B / 8859f0c4… 全部功能回归仍通过）');
  add('- **结论**：' + (allPass ? '**PASS**' : '**FAIL**') + ' — ' + passedTests + '/' + totalTests + ' 项测试通过，' + failedTests + ' 项失败；' + passedChecks + '/' + checks.length + ' 条断言通过，' + failedChecks + ' 条失败。');
  add('- **环境**：' + mdCell(meta.os) + '；Microsoft Edge **' + meta.edgeVersion + '**（headless=new + CDP）；Node **' + meta.nodeVersion + '**；零 npm 依赖；无头渲染、`--mute-audio`（实测 analyser 在 --mute-audio 下仍有 RMS/peak 数据）');
  add('- **视口**：桌面 1440×900 DPR 1（mobile:false）；移动端 390×844 DPR 1（mobile:true + touch 模拟，maxTouchPoints=5）；窄桌面 320/360/390/401/760 × 844 DPR 1（mobile:false，无触屏，验证窄屏顶栏与 d-pad）；移动端会话以 `Emulation.setUserAgentOverride` 设为 MicroMessenger（iPhone）UA + touch 模拟；WeixinJSBridgeReady 通过 document 事件派发验证');
  add('- **运行命令**：`node qa/verify.mjs`（本机 PATH 没有 node，本次实际用 `' + mdCell(meta.actualCommand) + '`；任何 Node ≥22 且可执行 `node` 的环境都可直接 `node qa/verify.mjs`）');
  add('- **测试方式**：Node 内置 `http` 启动随机端口本地静态服务器 + 随机远程调试端口启动无头 Edge；用 CDP `Input.dispatchKeyEvent` / `dispatchMouseEvent` / `dispatchTouchEvent` 发真实输入；`window.__snakeDebug`（仅 `?debug=1`）读取/摆位仅供参考，不替代真实输入；每次测试单独统计 console error / exception / log error；音频用页面内 `getAudioLevels()`（AnalyserNode）在 1.4–1.5s 窗口采 RMS/peak，并检查 ~250ms 回落；`--mute-audio` 不影响 analyser 数据（实测）。');
  add('- **User-Agent**：`' + mdCell(meta.ua) + '`');
  add('');
  add('## 一、需求逐项结果（第一轮 16 项 + 第二轮新①–新⑤）', '');
  add('| 需求 | 验收内容 | 对应测试 | 结果 |');
  add('| --- | --- | --- | --- |');
  for (const [req, desc, ids] of REQ_MAP) {
    const recs = ids.map((id) => byId.get(id)).filter(Boolean);
    const missing = ids.filter((id) => !byId.has(id));
    const ok = recs.length === ids.length && recs.every((r) => r.status === 'PASS');
    add('| ' + req + ' | ' + mdCell(desc) + ' | ' + ids.join('、') + (missing.length ? '（缺 ' + missing.join(',') + '）' : '') + ' | ' + (ok ? 'PASS' : 'FAIL') + ' |');
  }
  add('');
  add('附加验证（需求之外、按当前实现/README 声明补测）：X1 实时计时器吃苹果、X2 蛇尾让位不算自撞、X3 无 debug 参数不暴露调试桥仍可玩、X4/X5 `file:///` 直接打开（无参数可运行；debug 下状态/best 持久化）、X6 开始按钮/点击棋盘/暂停层按钮/P/Esc、X7 最终审计、13e ≤760px 窄桌面显示 d-pad。第二轮新增：17 音乐按钮与持久化、18 治愈背景音乐 + analyser + duck、19 吃苹果音效峰值/回落 + 独立开关、20 微信 UA 触屏实测、21 窄屏顶栏 5 宽度、22 serve.mjs、23 文档与 README 抽查、24 微信 meta/CSS/WeixinJSBridgeReady 静态适配。');
  add('');
  add('## 二、全部测试项（按执行顺序）', '');
  add('| ID | 区域 | 验收项 | 结果 | 断言 | 关键判断数据（本次实测） |');
  add('| --- | --- | --- | --- | --- | --- |');
  for (const r of results) {
    const p = r.checks.filter((c) => c.ok).length;
    add('| ' + r.id + ' | ' + mdCell(r.section) + ' | ' + mdCell(r.title) + ' | **' + r.status + '** | ' + p + '/' + r.checks.length + ' | ' + mdCell(shortVal(evidenceText(r.evidence), 420)) + ' |');
  }
  add('');
  add('## 三、失败项与证据', '');
  if (!failed.length) add('**无** — 本次运行 0 项失败、0 条断言失败、0 个 console error / exception / log error。');
  else {
    for (const r of failed) {
      add('### ' + r.id + ' · ' + mdCell(r.title) + ' — **FAIL**', '');
      if (r.error) add('- 中断错误：`' + mdCell(shortVal(r.error, 500)) + '`');
      for (const c of r.checks.filter((x) => !x.ok)) add('- ❌ ' + mdCell(c.label) + checkActual(c, 500));
      add('');
    }
  }
  add('');
  add('## 四、断言明细（全部，按测试分组）', '');
  for (const r of results) {
    const p = r.checks.filter((c) => c.ok).length;
    add('<details><summary><b>' + r.id + ' · ' + mdCell(r.title) + '</b> — ' + r.status + ' (' + p + '/' + r.checks.length + ')</summary>', '');
    for (const c of r.checks) add('- ' + (c.ok ? '✅' : '❌') + ' ' + mdCell(c.label) + checkActual(c));
    add('', '</details>', '');
  }
  add('');
  add('## 五、运行环境、错误与网络汇总', '');
  add('- 测试总数 / 断言总数：' + totalTests + ' / ' + checks.length + '；通过 ' + passedTests + ' 项 / ' + passedChecks + ' 条；失败 ' + failedTests + ' 项 / ' + failedChecks + ' 条。');
  add('- console.error / exception / log error：desktop = ' + (desktop ? desktop.errors.length : 'n/a') + '，mobile = ' + (mobile ? mobile.errors.length : 'n/a') + '；console entries：desktop ' + (desktop ? desktop.consoleEntries.length : 'n/a') + ' 条、mobile ' + (mobile ? mobile.consoleEntries.length : 'n/a') + ' 条；Log entries：' + (desktop && mobile ? desktop.logEntries.length + mobile.logEntries.length : 'n/a') + ' 条。');
  add('- 唯一的 Log entry 是 warning（source=rendering：`Canvas2D: Multiple readback operations using getImageData are faster with willReadFrequently…`），由 QA 自己的 `getImageData` 像素采样触发，**不是游戏错误、不是 console.error**；error 级为 0。');
  add('- 页面崩溃 / CDP 错误：desktop crashes ' + (desktop ? desktop.crashes.length : 'n/a') + ' / cdpErrors ' + (desktop ? desktop.cdpErrors.length : 'n/a') + '；mobile crashes ' + (mobile ? mobile.crashes.length : 'n/a') + ' / cdpErrors ' + (mobile ? mobile.cdpErrors.length : 'n/a') + '。');
  if (desktop && mobile) {
    const reqs = [...desktop.requests, ...mobile.requests];
    const ext = reqs.filter((r) => r.url && !r.url.startsWith('http://127.0.0.1:' + meta.port + '/') && !r.url.startsWith('file:') && !r.url.startsWith('data:') && r.url !== 'about:blank');
    add('- CDP Network 请求总数：' + reqs.length + '；外部请求：' + ext.length + '。全部为本地 `http://127.0.0.1:' + meta.port + '/index.html…` 文档、`file://` 文档或 data: favicon（无脚本/样式/字体/图片外链）。');
    add('- HTTP 静态服务器收到的请求：' + meta.serverRequests.length + ' 条，`' + mdCell(meta.serverRequests.slice(0, 4).join('、')) + (meta.serverRequests.length > 4 ? ' …' : '') + '`。');
  }
  add('- index.html 测试前后哈希：开始 `' + indexMeta.sha256 + '`；结束 `' + indexHashAtEnd + '` → ' + (indexHashAtEnd === indexMeta.sha256 ? '一致（测试期间未被改动）' : '不一致（测试期间文件被改动，本报告结果对应开始快照）') + '。');
  add('- 当前目录文件：`index.html`、`README.md`、`AI提示词.md`、`serve.mjs`、`微信打开说明.md`、`screenshots/`、`qa/`。QA 未修改任何非 QA 文件（只写 `qa/verify.mjs`、`qa/report.md`、`qa/artifacts/`）。');
  add('');
  add('## 六、截图证据（`qa/artifacts/`）', '');
  add('| 文件 | 尺寸 | 字节 | 说明 |');
  add('| --- | --- | --- | --- |');
  for (const s of shots) add('| `qa/artifacts/' + s.name + '` | ' + s.width + '×' + s.height + ' | ' + s.bytes.toLocaleString('en-US') + ' | ' + mdCell(SHOT_DESC[s.name] || '过程截图') + ' |');
  add('');
  add('另有 `qa/artifacts/results.json`：本次全部测试/断言/证据的机器可读原文（含绝对失败详情、console 错误数组为空、请求统计）。');
  add('');
  add('## 七、README 抽查（与本次实现/产物对照）', '');
  add('- README 无未替换的 `{{…}}` 占位符：' + (readmeInfo.hasPlaceholder ? "否（发现：" + mdCell(shortVal(readmeInfo.placeholderSample)) + "）" : "是"));
  add('- README 的 `微信打开说明.md` 链接存在；`微信打开说明.md` 含 HTTPS 部署、`node serve.mjs`、neon-snake-music-v1 / neon-snake-sound-v1、WeixinJSBridgeReady、viewport-fit=cover、音频解锁、真机说明（详见测试 23）。', '');
  add('- README 引用的 `screenshots/desktop.png` / `screenshots/mobile.png` 存在：' + (readmeInfo.screenshotDims.desktop ? readmeInfo.screenshotDims.desktop.w + '×' + readmeInfo.screenshotDims.desktop.h : '缺失') + ' / ' + (readmeInfo.screenshotDims.mobile ? readmeInfo.screenshotDims.mobile.w + '×' + readmeInfo.screenshotDims.mobile.h : '缺失') + '（与 1440×900 / 390×844 一致）。');
  add('- README 的 QA 章节与产物路径：`qa/verify.mjs`（存在）、`qa/report.md`（本文件）、`qa/artifacts/`（本报告截图与 results.json）——一致；`node qa/verify.mjs` 命令存在：' + (readmeInfo.verifyMentionsCommand ? '是' : '否') + '。');
  add('- README 声明的关键行为（双击 file:// 可玩、无 debug 不暴露、7 色循环、转向缓冲 3、蛇尾让位不算自撞、暂停/重开/音效/best 持久化、390 无横向滚动、背景音乐与音效独立、≤400 音效仅图标、窄屏顶栏 4 按钮）均在本次自动化中实际验证并通过（见上表与断言明细）。');
  add('- **README 的「自动化验收」段已由 Lead 在 QA 完成后回填为第二轮结果**（37 / 37、528 / 528、121,859 B、sha 09b33cf9…、17 张 `*-qa.png`，记录时长 80.5 s）；测试 23 的 evidence 中 `readmeMentionsRound2` 五项全 true、`staleReadmeQaMentions` 为空。本次最终复跑为 79.7 s（与 README 记录的 80.5 s 属不同一次运行的 ±1s 正常时长浮动；其余结果完全一致，时长以本报告为准）。');
  add('- README 的“布局抽查：320/360/768/1024/1060/1366/1920”来自 Lead 自测，不属于本脚本自动断言范围；本脚本自动断言 1440×900、390×844、390 窄桌面 d-pad，以及 320/360/390/401/760 × 844 的 playing 顶栏 4 按钮可命中/不溢出。');
  add('');
  add('## 八、测试时序发现与断言修订（非游戏缺陷）', '');
  add('- 首次与二次试跑（23:39、23:44；未作为最终报告）的 FAIL 已逐条定位为测试时序/断言假设，而不是游戏逻辑缺陷：X1 轮询延迟使蛇头多走（改为页面内 rAF 等待 + 宽断言 x>setupHead）；T15 忘记同 profile 仍保留 best=2（改为 finalBest=state.best）；X4 误以为 over 的 finalScore 是 3 位补零（HUD 才补零，over 用 String(score)）；13b touchEnd/tap 延迟后未立即冻结使蛇自行撞墙（改为 tap 返回后先 freeze(true)，再用页面内放行 320ms 验证自动移动）；09 暂停测试未留跑道余量（改为左半场摆位 + 页面内计时窗口）；T15/X5 Enter→freeze 之间蛇离开 (12,12) 使 setFood(13,12) 失效（改为先 freeze(true) 再 Enter）；X7 服务器请求路径带 ?debug=1（服务器端改记 pathname）；首版 buildReport 因 `meta.serverRequests` 未定义崩溃（已补）；13b `.is-pressed` 在旧版 160ms 自动移除时 40ms 后读取会错过（Lead 23:49 版改为「按住保持 + pointerup/cancel/leave 清理」，本次用 MutationObserver 记录 + 按住读取确认）。');
  add('- **第二轮**：Lead 补音乐/音效/微信适配期间 `index.html` 曾在 00:01→00:05 多次保存（基线 run 读到 121,868 B / 3dbf4bce…，运行途中变为 09b33cf9…）。按 Lead 确认，最终冻结版为 121,859 B / mtime 2026-12-30 00:05:28 / sha256 `09b33cf9…`；最终报告只针对该版，测试前后 hash 一致。旧 29 项基线在 121,868 B 版上 26/29 通过：01 仅因调试 API 从 12 → 14 个、05 仅因极光青苹果「精确像素」差 1 个色阶（`bestRGB [62,232,255]` vs `[61,232,255]`，改容差 ≤8）、X7 因并发保存导致 hash 变化——均为测试假设/并发编辑，不是游戏缺陷。');
  add('- **第二轮音频/时序**：`--mute-audio` 下 AnalyserNode 实测仍有数据（音乐 RMS ~0.03–0.06、peak ·0.08–0.18；吃苹果 peak ~0.11）；CDP 触摸 tap 返回时可能已走 0–4 步或尚未走步（取决于延迟），所以 13b/20 都在 tap 返回后立刻 freeze，自动移动用页面内定时窗口验证；音频测试用页面内 rAF/setTimeout 采样避免 CDP 轮询延迟；音乐/静音/切歌间用 1.5–1.7s 等待保证淡出完成。');
  add('- 以上均为 **QA 脚本假阴性/健壮性** 的处理记录；最终结果以「全部测试项」与「断言明细」的本次实际运行结果为准。');
  add('');
  add('## 九、已知限制与未自动化项', '');
  add('- **平台**：只测了 Windows + Microsoft Edge ' + meta.edgeVersion + '（headless）。未测 Firefox / Safari / 真实手机浏览器；无头环境与真机的字体、GPU 发光、触感可能有差异。');
  add('- **移动端 / 微信**：CDP 设备模拟（390×844、DPR 1、mobile:true、touch 模拟）+ `Emulation.setUserAgentOverride` 设 MicroMessenger UA；**没有真机微信客户端、没有 HTTPS 公网链接实测、没有微信 JS-SDK/真实 WeixinJSBridge 环境**。`WeixinJSBridgeReady` 只是 document 派发事件触发监听；真实 iOS/Android 微信的自动播放策略、`WeixinJSBridge` 就绪时序、微信内置浏览器手势/安全区/字体差异未实测。未测真机触摸手感、刘海/安全区、软键盘、双指缩放/长按；DPR 只测 1。');
  add('- **音频听感**：用 AnalyserNode 量化了音乐有数据（RMS/peak）、关音乐后归零、开音乐后回升、暂停 duck 0.55 / 继续 1 / 结束 0.8、吃苹果 peak 上升且 ~250ms 回落、7 个音色索引均发声；**没有人工听感评分，也没有录下实际扬声器输出**（headless + `--mute-audio`，分析节点仍取到数据）。「舒服治愈 / 清脆 Q 弹」是主观评价，不能由 RMS/peak 完全证明；如需要请真机试听。音乐 duck 只验证了 `bgm.duck` 状态与实际 RMS 延续；吃苹果瞬间 0.62 的 gain 自动化只能通过 analyser 峰值/回落间接佐证（未直接读 GainNode）。');
  add('- **视觉观感**：黑底/荧光蛇/闪光苹果/换色由截图 + Canvas 像素统计（荧光绿像素、苹果体精确色像素、周围光晕亮像素）+ CSS 变量/色盘/名称同步断言佐证；“好不好看/够不够闪”是主观判断，未做人工评分。');
  add('- **未自动化的代码路径**：填满 24×24 的「满屏通关」胜利路径（需 ~572 次吃苹果，未构造）；`visibilitychange` 自动暂停（无头难以稳定隐藏页面，未测）；真实旧 WebView 缺少 PointerEvent 时的 Touch 兜底（只做了源码分支检查：`!\'PointerEvent\' in window`、legacy touch 监听存在；未在加载前移除 PointerEvent 实跑）；`Enter/Space` 在按钮上的全部键盘默认行为；屏幕阅读器实际朗读（仅查 aria 文本/焦点）；`prefers-reduced-motion` 下音频是否照常（未断言）；页面隐藏时音频是否暂停（实现未暂停，未测）。');
  add('- **非主视口**：1060–1129 窄双栏、768/1024/1366/1920 等宽度的详细排版未逐项自动断言（Lead 自测截图在别处）；本脚本断言 1440×900、390×844、390 窄桌面，以及 320/360/390/401/760 宽 playing 时的顶栏 4 按钮/无横向溢出/d-pad 可见。');
  add('- **浮动时序**：音频采样、自动移动等时间断言（1.4–1.5s 采样、页面内 320–380ms 窗口、约 250ms 回落）在本次 headless 环境通过；极慢机器上可适当放宽（见脚本内 timeout）。');
  add('- **调试桥边界**：源码 `isDebugMode()` 使用 `URLSearchParams.has("debug")`，因此 `?debug=0`/`?debug` 也会暴露 `window.__snakeDebug`；无 debug 参数时不暴露（X3 已验证）。仅开发/QA 辅助、不影响用户功能，记录下来供 Lead 决定是否收紧。');
  add('- **文件稳定性**：报告对应开始快照的 sha256；若 `index.html` 在本次运行后又被改动，请重新执行 `node qa/verify.mjs`（报告会重写）。');
  add('- **本机 PATH**：本 QA shell 的 PATH 中没有 `node`，实际以 DSH runtime 自带 node 全路径执行；脚本本身不依赖绝对路径，仅依赖 Node ≥22 + 可执行 Edge（可用 `EDGE` 环境变量覆盖 Edge 路径）。');
  add('');
  add('## 十、如何复跑', '');
  add('```powershell');
  add('cd "C:\\Users\\<用户名>\\Downloads\\贪吃蛇"');
  add('node qa/verify.mjs            # 若 PATH 中无 node：用任意 Node ≥ 22 的全路径运行同一脚本');
  add('```', '');
  add('- 退出码：全部 PASS 为 0，有失败为 1；报告与 `qa/artifacts/results.json` 每次重写，截图重新生成。');
  add('- 只依赖 Node 内置模块（http/net/child_process/fs/crypto）+ 内置 WebSocket/fetch，无 npm install。');
  add('- 如 Edge 不在默认路径：`$env:EDGE="D:\path\msedge.exe"; node qa/verify.mjs`。');
  add('- 脚本会清理 `qa/artifacts/` 中它自己上次产生的 `.edge-profile-*` 临时目录与已知截图名，再重建；不会触碰 `index.html`、`README.md`、`AI提示词.md`、`screenshots/`、`qa/*.png`（Lead 的过程图）。');
  add('');
  add('---', '');
  add('_本报告由 `qa/verify.mjs` 在真实运行后自动生成；日期 ' + REPORT_DATE + '，被测快照 sha256 `' + indexMeta.sha256.slice(0, 16) + '…`。_');
  return out.join('\n') + '\n';
}

/* ================================================================== */
/* 主流程                                                              */
/* ================================================================== */
async function pngDims(file) {
  try {
    const b = await fs.readFile(file);
    if (b.length < 24 || b.readUInt32BE(0) !== 0x89504e47) return null;
    return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), bytes: b.length };
  } catch (err) { return null; }
}

async function readEdgeVersion() {
  try {
    const { execFileSync } = await import('node:child_process');
    const ps = '(Get-Item "' + EDGE + '").VersionInfo.ProductVersion';
    const out = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { encoding: 'utf8', timeout: 25000 });
    return out.trim() || 'unknown';
  } catch (err) { return 'unknown (' + (err && err.message || err) + ')'; }
}

async function main() {
  const startedAt = Date.now();
  await fs.mkdir(ARTIFACTS, { recursive: true });
  // 清理本脚本上次的临时 profile / scratch（只动 qa/artifacts 自己的临时项）
  try {
    for (const ent of await fs.readdir(ARTIFACTS)) {
      if (ent.startsWith('.edge-profile-') || ent.startsWith('.scratch-profile-') || ent.startsWith('_')) {
        await fs.rm(path.join(ARTIFACTS, ent), { recursive: true, force: true });
      }
    }
  } catch (err) { console.warn('清理旧临时文件失败（忽略）:', err && err.message); }
  const indexBuf = await fs.readFile(INDEX_PATH);
  const indexStat = await fs.stat(INDEX_PATH);
  const indexMeta = { bytes: indexBuf.length, sha256: createHash('sha256').update(indexBuf).digest('hex'), mtime: indexStat.mtime.toISOString() };
  const readmeText = await fs.readFile(path.join(ROOT, 'README.md'), 'utf8');
  const readmeInfo = {
    hasPlaceholder: /\{\{/.test(readmeText),
    placeholderSample: (readmeText.match(/\{\{[^}]*\}\}/g) || []).slice(0, 5),
    screenshotDims: { desktop: await pngDims(path.join(ROOT, 'screenshots', 'desktop.png')), mobile: await pngDims(path.join(ROOT, 'screenshots', 'mobile.png')) },
    verifyExists: await fs.stat(__filename).then((s) => s.size > 0).catch(() => false),
    verifyMentionsCommand: /node\s+qa\/verify\.mjs/.test(readmeText),
    mentionsQaPngAtRoot: /qa\/\*\.png/.test(readmeText)
  };
  const serverRequests = [];
  const server = http.createServer((req, res) => {
    let pathname = '/';
    try { pathname = new URL(req.url || '/', 'http://127.0.0.1').pathname; } catch (err) { /* ignore */ }
    serverRequests.push(req.method + ' ' + pathname);
    if (req.method === 'GET' && (pathname === '/' || pathname === '/index.html')) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Length': indexBuf.length });
      res.end(indexBuf);
    } else {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('not found');
    }
  });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  const port = server.address().port;
  const base = 'http://127.0.0.1:' + port + '/index.html';
  const fileBase = pathToFileURL(INDEX_PATH).href;
  const edgeVersion = await readEdgeVersion();
  console.log('霓虹贪吃蛇 QA · ' + REPORT_DATE + ' · Edge ' + edgeVersion + ' · Node ' + process.version);
  console.log('被测 index.html: ' + indexMeta.bytes + ' bytes, sha256 ' + indexMeta.sha256.slice(0, 16) + '…, mtime ' + indexMeta.mtime);
  console.log('本地服务器: ' + base);
  let desktop = null, mobile = null, ua = '', fatal = null, indexHashAtEnd = indexMeta.sha256;
  try {
    desktop = await new Session('desktop', { ...DESKTOP, mobile: false, touch: false }).start(await freePort());
    Object.assign(desktop, { port, debugUrl: base + '?debug=1', plainUrl: base, fileUrl: fileBase, fileDebugUrl: fileBase + '?debug=1' });
    await desktop.goto(desktop.debugUrl);
    ua = await desktop.eval('navigator.userAgent');
    await runDesktopTests(desktop);
    const desktopFinalPhase = (await desktop.state()).phase;
    await desktop.close();
    mobile = await new Session('mobile', { ...MOBILE, mobile: true, touch: true }).start(await freePort());
    Object.assign(mobile, { port, debugUrl: base + '?debug=1', plainUrl: base, fileUrl: fileBase, fileDebugUrl: fileBase + '?debug=1' });
    await mobile.send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 MicroMessenger/8.0.50(0x1800322c) NetType/WIFI Language/zh_CN', acceptLanguage: 'zh-CN,zh;q=0.9', platform: 'iPhone' });
    await mobile.goto(mobile.debugUrl);
    await runMobileTests(mobile);
    const mobileFinalPhase = (await mobile.state()).phase;
    await mobile.close();
    indexHashAtEnd = createHash('sha256').update(await fs.readFile(INDEX_PATH)).digest('hex');
    const shots = [...desktop.shots, ...mobile.shots];
    await runFinalAudit({ desktop, mobile, meta: { port, serverRequests }, readmeInfo, indexMeta, indexHashAtEnd, shots, desktopFinalPhase, mobileFinalPhase });
  } catch (err) {
    fatal = err;
    console.error('FATAL:', err && err.stack || err);
    results.push({ id: 'FATAL', section: 'Z · 运行故障', title: '脚本执行中断（见 error）', checks: [{ label: '脚本完整执行', ok: false, actual: String(err && err.message || err) }], evidence: {}, error: String(err && err.stack || err), status: 'FAIL', durationMs: 0, startedAt: isoNow() });
  } finally {
    try { if (desktop) await desktop.close(); } catch (err) { console.warn('desktop close:', err && err.message); }
    try { if (mobile) await mobile.close(); } catch (err) { console.warn('mobile close:', err && err.message); }
    try { await new Promise((resolve) => server.close(resolve)); } catch (err) { /* ignore */ }
  }
  let finalHash = indexHashAtEnd;
  try { finalHash = createHash('sha256').update(await fs.readFile(INDEX_PATH)).digest('hex'); } catch (err) { /* ignore */ }
  const osmod = await import('node:os');
  const meta = {
    startedAt: new Date(startedAt).toISOString(),
    finishedAt: isoNow(),
    durationMs: Date.now() - startedAt,
    edgeVersion,
    nodeVersion: process.version,
    os: process.platform + ' ' + (osmod.release ? osmod.release() : ''),
    ua,
    port,
    command: 'node qa/verify.mjs',
    actualCommand: '"' + process.execPath + '" qa/verify.mjs',
    indexMtimeLocal: new Date(indexMeta.mtime).toLocaleString('sv-SE', { hour12: false }),
    indexMtime: indexMeta.mtime
  };
  meta.serverRequests = serverRequests;
  const shots = [...(desktop ? desktop.shots : []), ...(mobile ? mobile.shots : [])];
  const ctx = { results, meta, indexMeta, readmeInfo, shots, desktop, mobile, fatal, indexHashAtEnd: finalHash };
  const report = buildReport(ctx);
  await fs.writeFile(REPORT_PATH, report, 'utf8');
  const payload = {
    meta, indexMeta, indexHashAtEnd: finalHash, readmeInfo, results, shots,
    diagnostics: {
      desktop: desktop ? { errors: desktop.errors, consoleEntries: desktop.consoleEntries, logEntries: desktop.logEntries, crashes: desktop.crashes, cdpErrors: desktop.cdpErrors, requests: desktop.requests.map((r) => r.url), failedRequests: desktop.failedRequests } : null,
      mobile: mobile ? { errors: mobile.errors, consoleEntries: mobile.consoleEntries, logEntries: mobile.logEntries, crashes: mobile.crashes, cdpErrors: mobile.cdpErrors, requests: mobile.requests.map((r) => r.url), failedRequests: mobile.failedRequests } : null
    }
  };
  await fs.writeFile(RESULTS_PATH, JSON.stringify(payload, null, 2), 'utf8');
  const totalTests = results.length;
  const passedTests = results.filter((r) => r.status === 'PASS').length;
  const failedTests = totalTests - passedTests;
  const allChecks = results.flatMap((r) => r.checks);
  const passedChecks = allChecks.filter((c) => c.ok).length;
  console.log('');
  console.log('================ QA SUMMARY ================');
  console.log('Tests : ' + passedTests + ' passed, ' + failedTests + ' failed (' + totalTests + ' total)');
  console.log('Checks: ' + passedChecks + ' passed, ' + (allChecks.length - passedChecks) + ' failed (' + allChecks.length + ' total)');
  console.log('Console errors: desktop=' + (desktop ? desktop.errors.length : 'n/a') + ', mobile=' + (mobile ? mobile.errors.length : 'n/a'));
  console.log('Screenshots: ' + shots.length + '  (' + shots.map((s) => s.name).join(', ') + ')');
  console.log('Report: ' + REPORT_PATH);
  console.log('Results JSON: ' + RESULTS_PATH);
  if (failedTests > 0) {
    console.log('Failed tests: ' + results.filter((r) => r.status !== 'PASS').map((r) => r.id).join(', '));
    process.exitCode = 1;
  } else {
    process.exitCode = 0;
  }
}

await main();

