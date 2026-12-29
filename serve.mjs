#!/usr/bin/env node
// Zero-dependency local preview server for the single-file game.
// Usage: node serve.mjs [port]      or set PORT=8787
// It prints a localhost URL and LAN URLs so a phone on the same Wi-Fi can open it.
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || process.argv[2] || 8787);
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

function sendText(res, status, message) {
  res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(message);
}

const server = http.createServer(async (req, res) => {
  try {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { Allow: 'GET, HEAD' });
      res.end('Method Not Allowed');
      return;
    }
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    const relative = pathname === '/' ? '/index.html' : pathname;
    if (relative.includes('\0')) { sendText(res, 400, 'Bad Request'); return; }
    const target = path.resolve(ROOT, '.' + relative);
    if (target !== ROOT && !target.startsWith(ROOT + path.sep)) { sendText(res, 403, 'Forbidden'); return; }
    // Do not expose dotfiles or local tooling folders.
    const relFromRoot = path.relative(ROOT, target);
    if (relFromRoot.split(path.sep).some((part) => part.startsWith('.') || part === 'node_modules')) { sendText(res, 404, 'Not Found'); return; }
    const stat = await fs.stat(target).catch(() => null);
    if (!stat || !stat.isFile()) { sendText(res, 404, 'Not Found'); return; }
    const type = MIME[path.extname(target).toLowerCase()] || 'application/octet-stream';
    const body = req.method === 'HEAD' ? null : await fs.readFile(target);
    res.writeHead(200, {
      'Content-Type': type,
      'Content-Length': stat.size,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'Permissions-Policy': 'geolocation=(), microphone=(), camera=()'
    });
    res.end(body);
  } catch (err) {
    sendText(res, 500, 'Internal Server Error');
  }
});

server.on('error', (err) => {
  if (err && err.code === 'EADDRINUSE') console.error('端口 ' + PORT + ' 已被占用，请换一个：node serve.mjs 8788');
  else console.error(err);
  process.exitCode = 1;
});

server.listen(PORT, '0.0.0.0', () => {
  const lan = [];
  const nets = os.networkInterfaces();
  Object.values(nets).forEach((list) => (list || []).forEach((item) => {
    if (item && item.family === 'IPv4' && !item.internal) lan.push(item.address);
  }));
  console.log('');
  console.log('  霓虹贪吃蛇 · 本地预览已启动');
  console.log('  本机：  http://localhost:' + PORT + '/');
  if (lan.length) {
    console.log('  局域网（同一 Wi-Fi 的手机 / 微信可试）：');
    lan.forEach((ip) => console.log('          http://' + ip + ':' + PORT + '/'));
    console.log('  注：微信正式打开请使用 HTTPS 静态托管，见 微信打开说明.md。');
  }
  console.log('  按 Ctrl+C 停止。');
  console.log('');
});