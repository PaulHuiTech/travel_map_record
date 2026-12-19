import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const scryptAsync = promisify(scrypt);

const PORT = Number(process.env.PORT || 5174);
const HOST = process.env.HOST || '127.0.0.1';
const COOKIE_NAME = 'travel_session';
const SESSION_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_BODY = 2_000_000;
const APP_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const STORE_DIR = path.join(APP_ROOT, 'data');
const STORE_FILE = path.join(STORE_DIR, 'accounts.json');
const RECORD_DIR = path.join(STORE_DIR, 'records');
const DIST_DIR = path.join(APP_ROOT, 'dist');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.map': 'application/json; charset=utf-8',
};

let writeQueue = Promise.resolve();

function enqueue(task) {
  const run = writeQueue.then(task, task);
  writeQueue = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

function emptyStore() {
  return { users: [], sessions: [] };
}

async function readStore() {
  try {
    const raw = await readFile(STORE_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.users) || !Array.isArray(parsed.sessions)) {
      return emptyStore();
    }
    return parsed;
  } catch (err) {
    if (err && err.code === 'ENOENT') return emptyStore();
    throw err;
  }
}

async function writeStore(store) {
  await mkdir(STORE_DIR, { recursive: true });
  const tmp = `${STORE_FILE}.${process.pid}.tmp`;
  await writeFile(tmp, JSON.stringify(store, null, 2), 'utf8');
  await rename(tmp, STORE_FILE);
}

function sha256(value) {
  return createHash('sha256').update(value).digest('hex');
}

async function hashPassword(password) {
  const salt = randomBytes(16);
  const hash = await scryptAsync(password, salt, 32);
  return `scrypt$${salt.toString('hex')}$${Buffer.from(hash).toString('hex')}`;
}

async function verifyPassword(password, stored) {
  const parts = String(stored || '').split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const salt = Buffer.from(parts[1], 'hex');
  const expected = Buffer.from(parts[2], 'hex');
  if (salt.length === 0 || expected.length === 0) return false;
  const actual = Buffer.from(await scryptAsync(password, salt, expected.length));
  if (actual.length !== expected.length) return false;
  return timingSafeEqual(actual, expected);
}

function publicUser(user) {
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
  };
}

function normalizeUsername(value) {
  return String(value || '').trim();
}

function validateUsername(username) {
  if (username.length < 2 || username.length > 20) {
    return '用户名需要 2–20 个字符';
  }
  if (!/^[\u4e00-\u9fa5A-Za-z0-9_]+$/.test(username)) {
    return '用户名只能包含中文、字母、数字和下划线';
  }
  return '';
}

function validatePassword(password) {
  const value = String(password || '');
  if (value.length < 6 || value.length > 64) {
    return '密码需要 6–64 个字符';
  }
  return '';
}

function parseCookies(header) {
  const cookies = {};
  if (!header) return cookies;
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index === -1) continue;
    const key = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    cookies[key] = decodeURIComponent(value);
  }
  return cookies;
}

function sessionCookie(token, maxAge) {
  const pieces = [
    `${COOKIE_NAME}=${token}`,
    'HttpOnly',
    'SameSite=Lax',
    'Path=/',
    `Max-Age=${maxAge}`,
  ];
  return pieces.join('; ');
}

function pruneSessions(store) {
  const now = Date.now();
  store.sessions = store.sessions.filter((session) => session.expiresAt > now);
}

function findSession(store, token) {
  if (!token) return null;
  pruneSessions(store);
  const tokenHash = sha256(token);
  return store.sessions.find((session) => session.tokenHash === tokenHash) || null;
}

function isValidRecord(item) {
  if (!item || typeof item !== 'object') return false;
  const record = item;
  const precisionOk = record.datePrecision == null || record.datePrecision === 'day' || record.datePrecision === 'month';
  const noteOk = record.note == null || (typeof record.note === 'string' && record.note.length <= 500);
  const endOk = record.endDate == null || typeof record.endDate === 'string';
  const cityOk =
    typeof record.cityCode === 'string' &&
    record.cityCode.length > 0 &&
    typeof record.cityName === 'string' &&
    record.cityName.length > 0;
  const placeOk =
    record.scope === 'world'
      ? typeof record.countryCode === 'string' &&
        record.countryCode.length > 0 &&
        typeof record.countryName === 'string' &&
        record.countryName.length > 0
      : typeof record.provinceCode === 'string' && typeof record.provinceName === 'string';
  return (
    typeof record.id === 'string' &&
    record.id.length > 0 &&
    record.id.length <= 80 &&
    record.level === 'city' &&
    typeof record.visitDate === 'string' &&
    typeof record.color === 'string' &&
    /^#[0-9a-fA-F]{6}$/.test(record.color) &&
    precisionOk &&
    noteOk &&
    endOk &&
    cityOk &&
    placeOk
  );
}

function recordsPath(userId) {
  return path.join(RECORD_DIR, `${userId}.json`);
}

async function readRecords(userId) {
  try {
    const raw = await readFile(recordsPath(userId), 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isValidRecord) : [];
  } catch (err) {
    if (err && err.code === 'ENOENT') return [];
    throw err;
  }
}

async function writeRecords(userId, records) {
  await mkdir(RECORD_DIR, { recursive: true });
  const file = recordsPath(userId);
  const tmp = `${file}.${process.pid}.tmp`;
  await writeFile(tmp, JSON.stringify(records), 'utf8');
  await rename(tmp, file);
}

function sendJson(res, status, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(body),
    ...extraHeaders,
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        reject(Object.assign(new Error('请求体过大'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(Object.assign(new Error('请求格式不正确'), { status: 400 }));
      }
    });
    req.on('error', reject);
  });
}

function isInsideDist(filePath) {
  const relative = path.relative(DIST_DIR, filePath);
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative));
}

async function sendFile(req, res, filePath, cacheControl) {
  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
    'Cache-Control': cacheControl,
  });
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  createReadStream(filePath).pipe(res);
}

async function serveStatic(req, res, pathname) {
  const indexPath = path.join(DIST_DIR, 'index.html');
  try {
    await stat(indexPath);
  } catch {
    return false;
  }

  let decoded = '/';
  try {
    decoded = decodeURIComponent(pathname || '/');
  } catch {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Bad request');
    return true;
  }

  const relative = decoded === '/' ? 'index.html' : decoded.replace(/^\/+/, '');
  const filePath = path.resolve(DIST_DIR, relative);
  if (!isInsideDist(filePath)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return true;
  }

  try {
    const info = await stat(filePath);
    if (info.isFile()) {
      const hashedAsset = relative.startsWith('assets/');
      await sendFile(req, res, filePath, hashedAsset ? 'public, max-age=31536000, immutable' : 'no-cache');
      return true;
    }
  } catch {
    // Fall through to the single-page app entry when the path is a client route.
  }

  if (!path.extname(relative)) {
    await sendFile(req, res, indexPath, 'no-cache');
    return true;
  }

  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Not found');
  return true;
}

async function currentUser(req) {
  const store = await readStore();
  const token = parseCookies(req.headers.cookie)[COOKIE_NAME];
  const session = findSession(store, token);
  if (!session) return { store, user: null, session: null };
  const user = store.users.find((item) => item.id === session.userId) || null;
  return { store, user, session };
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${HOST}`);
  try {
    if (req.method === 'GET' && url.pathname === '/api/health') {
      sendJson(res, 200, { ok: true });
      return;
    }

    if (req.method === 'GET' && url.pathname === '/api/auth/me') {
      const { user } = await currentUser(req);
      if (!user) {
        sendJson(res, 401, { error: '未登录' });
        return;
      }
      sendJson(res, 200, { user: publicUser(user) });
      return;
    }

    if (req.method === 'POST' && url.pathname === '/api/auth/register') {
      const body = await readBody(req);
      const username = normalizeUsername(body.username);
      const password = String(body.password || '');
      const displayName = String(body.displayName || '').trim() || username;
      const usernameError = validateUsername(username);
      const passwordError = validatePassword(password);
      if (usernameError) {
        sendJson(res, 400, { error: usernameError });
        return;
      }
      if (passwordError) {
        sendJson(res, 400, { error: passwordError });
        return;
      }
      if (displayName.length > 20) {
        sendJson(res, 400, { error: '显示名称不能超过 20 个字符' });
        return;
      }

      const result = await enqueue(async () => {
        const store = await readStore();
        const exists = store.users.some((user) => user.username.toLowerCase() === username.toLowerCase());
        if (exists) {
          return { error: '这个用户名已被注册', status: 409 };
        }
        const user = {
          id: randomBytes(12).toString('hex'),
          username,
          displayName,
          passwordHash: await hashPassword(password),
          createdAt: Date.now(),
        };
        const token = randomBytes(32).toString('hex');
        pruneSessions(store);
        store.users.push(user);
        store.sessions.push({
          tokenHash: sha256(token),
          userId: user.id,
          expiresAt: Date.now() + SESSION_MS,
        });
        await writeStore(store);
        return { user, token };
      });

      if (result.error) {
        sendJson(res, result.status, { error: result.error });
        return;
      }
      sendJson(res, 201, { user: publicUser(result.user) }, {
        'Set-Cookie': sessionCookie(result.token, Math.floor(SESSION_MS / 1000)),
      });
      return;
    }

    if (req.method === 'POST' && url.pathname === '/api/auth/login') {
      const body = await readBody(req);
      const username = normalizeUsername(body.username);
      const password = String(body.password || '');
      const result = await enqueue(async () => {
        const store = await readStore();
        const user = store.users.find((item) => item.username.toLowerCase() === username.toLowerCase());
        if (!user || !(await verifyPassword(password, user.passwordHash))) {
          return { error: '用户名或密码不正确', status: 401 };
        }
        const token = randomBytes(32).toString('hex');
        pruneSessions(store);
        store.sessions.push({
          tokenHash: sha256(token),
          userId: user.id,
          expiresAt: Date.now() + SESSION_MS,
        });
        await writeStore(store);
        return { user, token };
      });
      if (result.error) {
        sendJson(res, result.status, { error: result.error });
        return;
      }
      sendJson(res, 200, { user: publicUser(result.user) }, {
        'Set-Cookie': sessionCookie(result.token, Math.floor(SESSION_MS / 1000)),
      });
      return;
    }

    if (req.method === 'POST' && url.pathname === '/api/auth/logout') {
      const token = parseCookies(req.headers.cookie)[COOKIE_NAME];
      if (token) {
        await enqueue(async () => {
          const store = await readStore();
          const tokenHash = sha256(token);
          store.sessions = store.sessions.filter((session) => session.tokenHash !== tokenHash);
          await writeStore(store);
        });
      }
      sendJson(res, 200, { ok: true }, { 'Set-Cookie': sessionCookie('', 0) });
      return;
    }

    if (url.pathname === '/api/records') {
      const { user } = await currentUser(req);
      if (!user) {
        sendJson(res, 401, { error: '登录已失效，请重新登录' });
        return;
      }
      if (req.method === 'GET') {
        const records = await readRecords(user.id);
        sendJson(res, 200, { records });
        return;
      }
      if (req.method === 'PUT') {
        const body = await readBody(req);
        const records = body.records;
        if (!Array.isArray(records) || records.length > 5000 || records.some((item) => !isValidRecord(item))) {
          sendJson(res, 400, { error: '足迹数据格式不正确' });
          return;
        }
        await enqueue(() => writeRecords(user.id, records));
        sendJson(res, 200, { ok: true });
        return;
      }
    }

    if (url.pathname.startsWith('/api/')) {
      sendJson(res, 404, { error: '接口不存在' });
      return;
    }

    if (req.method === 'GET' || req.method === 'HEAD') {
      const served = await serveStatic(req, res, url.pathname);
      if (served) return;
      res.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('前端尚未构建。请先在电脑上运行 npm run build，再把 dist 目录复制到服务器。');
      return;
    }

    sendJson(res, 404, { error: '接口不存在' });
  } catch (err) {
    const status = err && err.status ? err.status : 500;
    sendJson(res, status, { error: err instanceof Error ? err.message : '服务器错误' });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`API ready http://${HOST}:${PORT}`);
});
