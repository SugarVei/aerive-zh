import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { mkdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { extname, resolve, sep, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pipeline } from 'node:stream/promises';
import { validateInquiry } from './inquiry-validation.mjs';
import { handleSternaRequest } from './sterna-reservations.mjs';

const root = fileURLToPath(new URL('.', import.meta.url));
const assets = resolve(root, 'assets');
const records = process.env.AERIVE_INQUIRY_DIR || resolve(root, '.local-data', 'inquiries');
const args = process.argv.slice(2);
const option = (name, fallback) => args.includes(name) ? args[args.indexOf(name) + 1] : fallback;
const host = option('--host', '127.0.0.1');
const port = Number(option('--port', '4278'));
const mimeTypes = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.woff2': 'font/woff2',
  '.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png',
  '.avif': 'image/avif', '.txt': 'text/plain; charset=utf-8', '.json': 'application/json'
};

function json(response, code, body) {
  response.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify(body));
}

async function saveInquiry(request, response) {
  const origin = request.headers.origin;
  if (origin && new URL(origin).host !== request.headers.host) return json(response, 403, { error: '请从本站提交咨询。' });
  if (!/^application\/json\b/i.test(request.headers['content-type'] || '')) return json(response, 415, { error: '请求格式有误。' });
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > 16384) return json(response, 413, { error: '咨询内容过长，请精简后重试。' });
    chunks.push(chunk);
  }
  let data;
  try {
    data = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    return json(response, 400, { error: '请求格式有误。' });
  }
  const { details, status, ...problem } = validateInquiry(data);
  if (status) return json(response, status, problem);
  await mkdir(records, { recursive: true });
  const id = randomUUID();
  const pending = join(records, id + '.tmp');
  try {
    await writeFile(pending, JSON.stringify({ id, createdAt: new Date(), ...details }, null, 2), { flag: 'wx', mode: 0o600 });
    await rename(pending, join(records, id + '.json'));
  } finally {
    await rm(pending, { force: true });
  }
  return json(response, 201, { id });
}

const server = createServer(async (req, res) => {
  try {
    const path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (path === '/api/sterna/seats' || path === '/api/sterna/reservations') return await handleSternaRequest(path, req, res);
    if (path === '/api/inquiries' && req.method === 'POST') return await saveInquiry(req, res);
    if (req.method !== 'GET' && req.method !== 'HEAD') return json(res, 405, { error: '不支持此请求方式。' });
    if (path === '/sterna') {
      res.writeHead(308, { Location: '/sterna/' + new URL(req.url, 'http://localhost').search });
      return res.end();
    }
    const home = path === '/' || path === '/index.html';
    const resource = path === '/sterna/' ? '/assets/sterna/index.html' : path;
    const file = home ? resolve(root, 'index.html') : resolve(root, '.' + resource);
    if (!home && !file.startsWith(assets + sep)) return json(res, 404, { error: '没有找到该资源。' });
    const facts = await stat(file);
    if (!facts.isFile()) return json(res, 404, { error: '没有找到该资源。' });
    res.writeHead(200, { 'Content-Type': mimeTypes[extname(file)] || 'application/octet-stream', 'Content-Length': facts.size });
    if (req.method === 'HEAD') return res.end();
    await pipeline(createReadStream(file), res);
  } catch (error) {
    if (!res.headersSent && !res.destroyed) json(res, error.code === 'ENOENT' ? 404 : 500, { error: '暂时无法完成请求。' });
  }
});

server.listen(port, host, () => {
  const url = 'http://' + host + ':' + server.address().port + '/';
  console.log('AERIVE 中文预览  ' + url);
  if (args.includes('--open') && process.platform === 'win32') {
    spawn('rundll32.exe', ['url.dll,FileProtocolHandler', url], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
  }
});
