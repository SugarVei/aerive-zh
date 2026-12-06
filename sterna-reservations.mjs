import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { isInitiallyTaken, seatPrice } from './assets/sterna/inventory.js';

const directory = process.env.AERIVE_RESERVATION_DIR ||
  fileURLToPath(new URL('./.local-data/sterna/', import.meta.url));
let database;

function inventoryDatabase() {
  if (database) return database;
  mkdirSync(directory, { recursive: true });
  const connection = new DatabaseSync(join(directory, 'reservations.sqlite'), { timeout: 5000 });
  try {
    connection.exec(`CREATE TABLE IF NOT EXISTS reservations (
      id TEXT PRIMARY KEY,
      request_id TEXT NOT NULL UNIQUE,
      cabin TEXT NOT NULL,
      seat TEXT NOT NULL UNIQUE,
      price INTEGER NOT NULL
    )`);
    database = connection;
    return database;
  } catch (error) {
    connection.close();
    throw error;
  }
}

function send(response, status, body, allow) {
  const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };
  if (allow) headers.Allow = allow;
  response.writeHead(status, headers);
  response.end(JSON.stringify(body));
}

async function reserve(request, response) {
  const origin = request.headers.origin;
  if (origin && ![ 'http://' + request.headers.host, 'https://' + request.headers.host ].includes(origin)) {
    return send(response, 403, { error: '请从本站提交订座。' });
  }
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers['content-type'] || '')) {
    return send(response, 415, { error: '请使用 JSON 格式提交订座。' });
  }
  let size = 0;
  const chunks = [];
  for await (const chunk of request) {
    size += chunk.length;
    if (size > 4096) return send(response, 413, { error: '订座信息过长。' });
    chunks.push(chunk);
  }
  let body;
  try {
    body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    return send(response, 400, { error: '订座信息格式有误。' });
  }
  const {cabin, seat, requestId} = body ?? {};
  const price = seatPrice(cabin, seat);
  if (price === null || typeof requestId !== 'string' || !/^[a-z\d_.-]{1,128}$/i.test(requestId)) {
    return send(response, 422, { error: '请重新选择舱位和座位后再提交。' });
  }
  if (isInitiallyTaken(cabin, seat)) {
    return send(response, 409, { error: '该座位已被预订，请选择其他座位。' });
  }

  const db = inventoryDatabase();
  // Both uniqueness checks belong to the same atomic INSERT, including when
  // the Windows launcher and the development server share a data directory.
  const inserted = db.prepare(`INSERT INTO reservations (id, request_id, cabin, seat, price)
    VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING`).run(randomUUID(), requestId, cabin, seat, price);
  const record = db.prepare('SELECT id, cabin, seat, price FROM reservations WHERE request_id = ?').get(requestId);
  if (!record) return send(response, 409, { error: '该座位已被预订，请选择其他座位。' });
  if (record.cabin !== cabin || record.seat !== seat) {
    return send(response, 409, { error: '此请求已用于另一座位，请重新提交。' });
  }
  return send(response, inserted.changes ? 201 : 200, record);
}

export async function handleSternaRequest(path, request, response) {
  if (path === '/api/sterna/seats') {
    if (request.method !== 'GET') return send(response, 405, { error: '不支持此请求方式。' }, 'GET');
    const rows = inventoryDatabase().prepare('SELECT seat FROM reservations ORDER BY seat').all();
    return send(response, 200, { reserved: rows.map(row => row.seat) });
  }
  if (request.method !== 'POST') return send(response, 405, { error: '不支持此请求方式。' }, 'POST');
  return reserve(request, response);
}
