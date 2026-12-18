import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const viteBin = path.join(root, 'node_modules', 'vite', 'bin', 'vite.js');
const extraArgs = process.argv.slice(2);

let shuttingDown = false;
let vite;

const server = spawn(process.execPath, [path.join(root, 'server', 'index.mjs')], {
  cwd: root,
  stdio: ['ignore', 'pipe', 'pipe'],
  windowsHide: false,
});

function stop(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  if (vite && !vite.killed) vite.kill();
  if (!server.killed) server.kill();
  setTimeout(() => process.exit(code), 50);
}

server.stderr.on('data', (chunk) => {
  process.stderr.write(chunk);
});

let started = false;
const readyTimer = setTimeout(() => {
  if (!started) {
    console.error('账号服务启动超时。');
    stop(1);
  }
}, 8000);

server.stdout.on('data', (chunk) => {
  const text = chunk.toString();
  process.stdout.write(chunk);
  if (!started && text.includes('API ready')) {
    started = true;
    clearTimeout(readyTimer);
    vite = spawn(process.execPath, [viteBin, ...extraArgs], {
      cwd: root,
      stdio: 'inherit',
    });
    vite.on('exit', (code) => stop(code ?? 0));
  }
});

server.on('exit', (code) => {
  if (!shuttingDown) {
    console.error('账号服务已退出。');
    stop(code ?? 1);
  }
});

process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));
