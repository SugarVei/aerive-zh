import { isInitiallyTaken, seatPrice } from '../assets/sterna/inventory.js';
import { validateInquiry } from '../inquiry-validation.mjs';

const origin = 'https://works.sugarv.mom';
// Fingerprint of the publishable key served by the portfolio's /config.js.
// The newer Edge runtime also provides active publishable keys directly.
const portfolioKeyDigest = 'e036cc37e769e1c2b69bca8255cd844c0132091b6f44dfc70f4438bb260ef80e';
const commonHeaders = {
  'Access-Control-Allow-Origin': origin,
  'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type,apikey',
  'Vary': 'Origin',
  'Cache-Control': 'no-store',
};

function reply(status: number, body: unknown) {
  return Response.json(body, {status, headers: commonHeaders});
}

async function hasPortfolioKey(request: Request) {
  const supplied = request.headers.get('apikey') || '';
  if (!/^sb_publishable_[a-zA-Z0-9_-]{12,180}$/.test(supplied)) return false;
  const available = JSON.parse(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS') || '{}');
  if (Object.values(available).includes(supplied)) return true;
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(supplied));
  const digest = Array.from(new Uint8Array(bytes), value => value.toString(16).padStart(2,'0')).join('');
  return digest === portfolioKeyDigest;
}

async function database(path: string, details?: unknown, representation = false) {
  const url = Deno.env.get('SUPABASE_URL');
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !service) throw new Error('Database configuration unavailable');
  const headers: Record<string,string> = {apikey: service, Authorization: 'Bearer ' + service};
  if (details !== undefined) {
    headers['Content-Type'] = 'application/json';
    headers.Prefer = representation ? 'return=representation' : 'return=minimal';
  }
  return fetch(url + '/rest/v1/' + path, {
    method: details === undefined ? 'GET' : 'POST',
    headers,
    body: details === undefined ? undefined : JSON.stringify(details),
  });
}

async function reserve(body: Record<string,unknown>) {
  const {cabin, seat, requestId} = body;
  if (typeof cabin !== 'string' || typeof seat !== 'string' || typeof requestId !== 'string' ||
      !/^[a-z\d_.-]{1,128}$/i.test(requestId)) {
    return reply(422, {error:'请重新选择舱位和座位后再提交。'});
  }
  const price = seatPrice(cabin, seat);
  if (price === null) return reply(422, {error:'请重新选择舱位和座位后再提交。'});
  if (isInitiallyTaken(cabin, seat)) return reply(409, {error:'该座位已被预订。'});

  const table = 'vault_aerive_reservations?select=id,seat,cabin,price';
  const inserted = await database(table, {cabin, seat, price, request_id:requestId}, true);
  if (inserted.ok) return reply(201, (await inserted.json())[0]);
  if (inserted.status !== 409) throw new Error('Database write failed');

  // Only a replay with the same request ID and the same payload can receive
  // the original receipt. Another browser competing for this seat gets a 409.
  const existing = await database(table + '&request_id=eq.' + encodeURIComponent(requestId));
  if (!existing.ok) throw new Error('Database lookup failed');
  const [record] = await existing.json();
  if (record?.seat === seat && record.cabin === cabin) return reply(200, record);
  return reply(409, {error:'该座位或订座请求已被使用。'});
}

async function readJson(request: Request, limit: number) {
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type') || '')) {
    return reply(415, {error:'请使用 JSON 格式提交。'});
  }
  const reader = request.body?.getReader();
  if (!reader) return reply(400, {error:'请求格式有误。'});
  let length = 0, text = '';
  const decoder = new TextDecoder();
  while (true) {
    const {done, value} = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > limit) {
      await reader.cancel();
      return reply(413, {error:'填写内容过长。'});
    }
    text += decoder.decode(value, {stream:true});
  }
  try {
    const body = JSON.parse(text + decoder.decode());
    if (body && typeof body === 'object' && !Array.isArray(body)) return body;
  } catch {}
  return reply(400, {error:'请求格式有误。'});
}

Deno.serve(async request => {
  try {
    if (request.headers.get('origin') && request.headers.get('origin') !== origin) {
      return reply(403, {error:'请从作品集提交。'});
    }
    if (request.method === 'OPTIONS') return new Response(null,{status:204,headers:commonHeaders});
    if (!await hasPortfolioKey(request)) return reply(401, {error:'作品集访问凭据无效。'});
    const path = new URL(request.url).pathname.replace(/^.*\/vault-aerive(?=\/)/, '');
    if (path === '/api/sterna/seats') {
      if (request.method !== 'GET') return reply(405, {error:'不支持此请求方式。'});
      const seats = await database('vault_aerive_reservations?select=seat&order=seat');
      if (!seats.ok) throw new Error('Inventory unavailable');
      return reply(200, {reserved:(await seats.json()).map((row:{seat:string}) => row.seat)});
    }
    if (!['/api/sterna/reservations','/api/inquiries'].includes(path)) return reply(404, {error:'没有找到该资源。'});
    if (request.method !== 'POST') return reply(405, {error:'不支持此请求方式。'});
    const body = await readJson(request, path === '/api/inquiries' ? 16384 : 4096);
    if (body instanceof Response) return body;
    if (path === '/api/sterna/reservations') return await reserve(body);
    const {details, status, ...problem} = validateInquiry(body);
    if (status) return reply(status, problem);
    const id = crypto.randomUUID();
    const result = await database('vault_aerive_inquiries', {id, details});
    if (!result.ok) throw new Error('Inquiry write failed');
    return reply(201, {id});
  } catch {
    return reply(503, {error:'服务暂时无法完成请求，请稍后重试。'});
  }
});
