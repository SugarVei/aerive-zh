import { cabins, seatIds, seatPrice, seatType, isInitiallyTaken } from './inventory.js';

const site = window.aeriveSite;
const sceneMedia = new URL('scene-media/', import.meta.url);
const mark = new URL('type/mark.png', import.meta.url);

const flight = document.getElementById('flight');
const embedded = window.parent !== window && new URLSearchParams(location.search).get('embed') === '1';
flight.classList.toggle('embedded', embedded);
const status = document.getElementById('flight-status');
const content = document.getElementById('scene-content');
const nav = document.getElementById('cabins');
const chapter = document.getElementById('chapter');
const tip = document.getElementById('seat-tip');
const previous = document.getElementById('previous');
const seatList = document.getElementById('seat-list');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const numbers = new Intl.NumberFormat('en-IE');
const euros = n => '€' + numbers.format(n);
const cabinsById = Object.fromEntries(cabins.map(cabin => [cabin.id, cabin]));
const rooms = [
  {id:'lounge', title:'会客厅', copy:'酒红色天鹅绒沙发、洞石茶几，还有一座随时为你开放的吧台。', next:'参观卧室'},
  {id:'bedroom', title:'卧室', copy:'一张真正的床，安放在舷窗之下。床头灯从两侧洒下柔光。', next:'参观浴室'},
  {id:'bath', title:'浴室', copy:'雨淋花洒、石质洗手盆，还有一扇望得见云海的窗。', next:'走出客舱'}
];
let stage = 'exterior';
let cabin = cabins[0];
let seat = '';
let roomIndex = 0;
let scene;
let reservations = new Set();
let booking = false;
let transition = 0;
let chapterTimer;
let noticeTimer;
let bookedId = '';
const requestIds = new Map();

function store(key, value) {
  try { sessionStorage.setItem('sterna-st214:' + key, value); } catch {}
}
function read(key) {
  try { return sessionStorage.getItem('sterna-st214:' + key); } catch { return null; }
}
function requestIdFor(id) {
  if (!requestIds.has(id)) {
    const value = read('request:' + id) || crypto.randomUUID();
    requestIds.set(id, value);
    store('request:' + id, value);
  }
  return requestIds.get(id);
}
function notify(message) {
  const notice = document.getElementById('notice');
  clearTimeout(noticeTimer);
  notice.textContent = message;
  notice.hidden = false;
  noticeTimer = setTimeout(() => { notice.hidden = true; }, 4500);
}
function available(id, target = cabin.id) {
  return !isInitiallyTaken(target, id) && !reservations.has(id);
}
function availableCount(target) {
  return seatIds(target).filter(id => available(id, target)).length;
}
async function refreshInventory() {
  try {
    const response = await site.request('api/sterna/seats', {cache:'no-store'});
    if (!response.ok) return;
    const result = await response.json();
    reservations = new Set(result.reserved);
    updateHeader();
    if (seatList.open) buildGrid();
  } catch { /* Exploring the cabin remains available while the service is offline. */ }
}
function exitBooking() {
  if (embedded) {
    window.parent.postMessage({type:'sterna:close'}, location.origin);
  } else {
    location.assign(site.home);
  }
}
function updateHeader() {
  status.hidden = stage === 'exterior';
  if (status.hidden) return;
  let label = 'ST 214';
  let detail = '选择客舱';
  let count = '';
  if (stage === 'cabin') {
    label = cabin.title;
    detail = '选择座位';
    count = `<button type="button" data-action="list" aria-label="打开座位列表，${availableCount(cabin.id)} 席可选">${availableCount(cabin.id)} 席可选 ▾</button>`;
  } else if (stage === 'seat' || stage === 'booked') {
    label = cabin.title;
    detail = stage === 'booked' ? '已预留' : '座位 ' + seat;
  } else if (stage === 'loft') {
    label = cabin.title;
    detail = rooms[roomIndex].title;
  } else if (stage === 'outro') {
    detail = '里斯本至东京羽田';
  }
  status.innerHTML = `<strong>${label}</strong><em>${detail}</em>${count}`;
}
function updateScene() {
  const details = {cabin:cabin.id,seat,room:rooms[roomIndex].id};
  if (!scene) {
    const roomsByCabin = {economy:'window-economy',premium:'window-premium',suite:'suite',loft:'loft-' + details.room};
    const base = {exterior:'exterior',outro:'exterior',map:'map-all',cabin:'map-' + cabin.id,
      loft:roomsByCabin.loft, seat:roomsByCabin[cabin.id], booked:roomsByCabin[cabin.id]}[stage];
    const mobile = base === 'exterior' || base.startsWith('map-') ? base + '-mobile' : base;
    const surface = document.getElementById('flight-scene');
    surface.style.setProperty('--flight-still', 'url("' + sceneMedia + base + '.webp")');
    surface.style.setProperty('--portrait-still', 'url("' + sceneMedia + mobile + '.webp")');
    return;
  }
  if (stage === 'exterior' || stage === 'outro') scene.setScene('exterior', {outro:stage === 'outro'});
  if (stage === 'map') scene.setScene('map', {cabin:null});
  if (stage === 'cabin') scene.setScene('map', {cabin:cabin.id});
  if (stage === 'loft' || (stage === 'booked' && cabin.id === 'loft')) scene.setScene('loft', details);
  if ((stage === 'seat' || stage === 'booked') && cabin.id !== 'loft') scene.setScene(cabin.id === 'suite' ? 'suite' : 'window', details);
}
function changeStage(next) {
  transition++;
  clearTimeout(chapterTimer);
  chapter.hidden = true;
  tip.hidden = true;
  if (seatList.open) seatList.close();
  stage = next;
  flight.dataset.stage = next;
  document.getElementById('introduction').hidden = next !== 'exterior';
  nav.hidden = ['exterior','outro'].includes(next);
  for (const button of nav.children) button.setAttribute('aria-current', String(next !== 'map' && button.dataset.cabin === cabin.id));
  previous.hidden = next === 'exterior';
  const backLabel = {map:'航班首页',cabin:'客舱图',seat:'座位图',loft:'客舱图',booked:'客舱图',outro:'航班首页'}[next];
  previous.innerHTML = `← &nbsp;${backLabel || ''} <kbd>Esc</kbd>`;
  content.replaceChildren();
  updateHeader();
  updateScene();
}
function openMap() {
  if (booking) return;
  changeStage('map');
  void refreshInventory();
}
function selectCabin(id) {
  if (booking || !cabinsById[id]) return;
  cabin = cabinsById[id];
  roomIndex = 0;
  seat = id === 'loft' ? 'LOFT' : '';
  changeStage(id === 'loft' ? 'loft' : 'cabin');
  if (id === 'loft') renderRoom();
  const number = String(cabins.indexOf(cabin) + 1).padStart(2,'0');
  const supply = id === 'loft' ? '每班一套' : `${cabin.layout} · ${availableCount(id)} 席可选`;
  chapter.innerHTML = `<small>舱等 ${number} / 04</small><h2>${cabin.title}</h2><p>${supply} · ${euros(cabin.basePrice)} 起</p>`;
  if (!reducedMotion.matches) {
    chapter.hidden = false;
    chapterTimer = setTimeout(() => { chapter.hidden = true; }, 1070);
  }
  void refreshInventory();
}
function renderRoom() {
  const room = rooms[roomIndex];
  content.innerHTML = `<div class="room-copy"><small>空中官邸 · 0${roomIndex+1} / 03</small><h2>${room.title}</h2><p>${room.copy}</p></div>
    <div class="room-actions"><button class="light-action" data-action="reserve">预订空中官邸 · ${euros(cabin.price)}</button>
    <button class="dark-action" data-action="next-room">${room.next}<span>→</span></button></div>`;
  if (reservations.has('LOFT')) {
    content.querySelector('[data-action=reserve]').textContent = '空中官邸已预留';
    content.querySelector('[data-action=reserve]').disabled = true;
  }
}
function seatHover(id, position) {
  if (!id || stage !== 'cabin' || !position || seatList.open || !chapter.hidden) { tip.hidden = true; return; }
  if (!seatIds(cabin.id).includes(id)) { tip.hidden = true; return; }
  tip.innerHTML = `<strong>${id}</strong><small>${seatType(cabin.id,id)} · ${available(id) ? euros(seatPrice(cabin.id,id)) : '已占用'}</small>`;
  tip.hidden = false;
  tip.style.left = Math.max(6, Math.min(innerWidth - tip.offsetWidth - 6, position.x - tip.offsetWidth / 2)) + 'px';
  tip.style.top = Math.max(65, position.y - tip.offsetHeight - 14) + 'px';
}
function selectSeat(id) {
  if (booking || stage !== 'cabin' || !seatIds(cabin.id).includes(id)) return;
  if (!available(id)) { notify('这个座位已被预留，请选择其他座位。'); return; }
  seat = id;
  changeStage('seat');
  const token = transition;
  if (reducedMotion.matches) renderTicket();
  else setTimeout(() => { if (transition === token) renderTicket(); }, 940);
}
function ticketHTML(held) {
  const dark = ['suite','loft'].includes(cabin.id);
  const id = seat === 'LOFT' ? '01' : seat;
  const type = seat === 'LOFT' ? '整套官邸' : seatType(cabin.id,seat) + ' · 第 ' + parseInt(seat,10) + ' 排';
  return `<article class="ticket ${dark?'dark':''}" aria-label="${held?'已预留':'登机牌预览'}，${cabin.title} ${id}">
    <div class="ticket-main">
      <div class="ticket-top"><small><img src="${mark}" alt="">登机牌 · ${cabin.title}</small><small>ST 214</small></div>
      <div class="airports">
        <div class="airport"><strong>LIS</strong><span>里斯本 · 10:25</span></div>
        <div class="flight-line"><svg viewBox="0 0 300 48" aria-hidden="true"><path d="M2 43 Q145 -20 298 43" fill="none" stroke="currentColor" stroke-width="1" stroke-dasharray="3 4" opacity=".5"/><path d="M2 43 Q98 1 188 10" fill="none" stroke="currentColor" stroke-width="1.4"/><path transform="translate(143 0) scale(.52)" fill="currentColor" d="M22 10v2l-8 2-4 8H8l2-8-6 .6L2 18H0l1-6-1-6h2l2 3.4 6 .6-2-8h2l4 8z"/></svg><small>14小时15分 · 直飞</small></div>
        <div class="airport"><strong>HND</strong><span>东京 · 06:40<sup>+1</sup></span></div>
      </div>
      <dl><div><dt>乘客</dt><dd>您</dd></div><div><dt>座位</dt><dd>${id}</dd></div><div><dt>登机口</dt><dd>31</dd></div><div><dt>登机时间</dt><dd>${cabin.boarding}</dd></div></dl>
    </div>
    <div class="ticket-stub"><div><small>座位</small><div class="seat-number">${id}</div><p>${type}</p></div><div><div class="fare">${euros(seatPrice(cabin.id,seat))}</div><div class="barcode" aria-hidden="true"></div><div class="stamp">${held ? '已预留 · ' + bookedId.slice(0,6).toUpperCase() : '尚未预留'}</div></div></div>
  </article>`;
}
function renderTicket() {
  const held = stage === 'booked';
  const next = cabins[cabins.indexOf(cabin)+1];
  const prompts = {economy:'想要更宽的座距？',premium:'想要独立空间？',suite:'想要整套官邸？'};
  const actions = held
    ? '<button class="primary" data-action="exit">返回 AERIVE <span>→</span></button><button class="light-action" data-action="map">查看客舱图</button>'
    : `<button class="primary" data-action="reserve">预留 ${seat} · ${euros(seatPrice(cabin.id,seat))}</button>
       ${next ? `<button class="secondary-cta" data-cabin="${next.id}"><em>${prompts[cabin.id]}</em><b>${next.title} →</b></button>` : ''}`;
  content.innerHTML = `<div class="ticket-stack">${ticketHTML(held)}<div class="ticket-actions">${actions}</div></div>`;
}
async function reserveSeat() {
  if (booking || !['seat','loft'].includes(stage)) return;
  booking = true;
  const button = content.querySelector('[data-action=reserve]');
  if (button) { button.disabled = true; button.textContent = '正在预留…'; }
  try {
    const response = await site.request('api/sterna/reservations', {
      method:'POST', headers:{'Content-Type':'application/json'},
      body:JSON.stringify({cabin:cabin.id,seat,requestId:requestIdFor(seat)})
    });
    if (response.status === 409) {
      await refreshInventory();
      if (cabin.id === 'loft') { changeStage('map'); } else { changeStage('cabin'); }
      notify('这个座位刚被预留，请重新选择。');
      return;
    }
    if (!response.ok) throw new Error('reservation');
    const result = await response.json();
    bookedId = result.id;
    reservations.add(seat);
    changeStage('booked');
    renderTicket();
    notify(site.portfolio ? '演示航班订座已保存。' : '订座已保存到本机。');
  } catch {
    if (stage === 'loft') renderRoom(); else renderTicket();
    notify('暂时无法保存订座，请重试。');
  } finally {
    booking = false;
  }
}
function buildGrid() {
  const grid = document.getElementById('seat-grid');
  const aisles = cabin.layout.split('-').map(Number);
  const boundaries = [aisles[0], aisles[0]+aisles[1]];
  document.getElementById('list-heading').textContent = cabin.title + ' · 选择座位';
  grid.innerHTML = cabin.rows.map(row => `<div class="seat-row"><span>${row}</span>${cabin.letters.map((letter,i) => {
    const id = row + letter;
    const free = available(id);
    return `<button type="button" data-seat="${id}" class="${boundaries.includes(i)?'aisle':''}" aria-label="${id}，${seatType(cabin.id,id)}，${free?euros(seatPrice(cabin.id,id)):'已占用'}" ${free?'':'disabled'}>${id}</button>`;
  }).join('')}</div>`).join('');
}
function goBack() {
  if (booking) return;
  if (seatList.open) { seatList.close(); return; }
  if (stage === 'seat') changeStage('cabin');
  else if (['booked','cabin','loft'].includes(stage)) openMap();
  else if (['map','outro'].includes(stage)) changeStage('exterior');
  else exitBooking();
}
nav.innerHTML = cabins.map((item,i) => `<button type="button" data-cabin="${item.id}" aria-current="false"><small>0${i+1}</small>${item.title}</button>`).join('');
flight.addEventListener('click', event => {
  const control = event.target.closest('[data-action],[data-cabin],[data-seat]');
  if (!control) return;
  if (control.dataset.cabin) { selectCabin(control.dataset.cabin); return; }
  if (control.dataset.seat) { selectSeat(control.dataset.seat); return; }
  switch (control.dataset.action) {
    case 'exit': event.preventDefault(); exitBooking(); break;
    case 'map': openMap(); break;
    case 'back': goBack(); break;
    case 'list': buildGrid(); seatList.showModal(); void refreshInventory(); break;
    case 'close-list': seatList.close(); break;
    case 'reserve': void reserveSeat(); break;
    case 'next-room':
      if (booking) break;
      if (roomIndex === rooms.length-1) changeStage('outro');
      else { roomIndex++; updateScene(); updateHeader(); renderRoom(); }
      break;
  }
});
seatList.addEventListener('click', event => {
  if (event.target !== seatList) return;
  const box = seatList.getBoundingClientRect();
  if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) seatList.close();
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') { event.preventDefault(); goBack(); }
  if (stage === 'exterior' && ['ArrowDown','PageDown'].includes(event.key)) { event.preventDefault(); openMap(); }
});
flight.addEventListener('wheel', event => { if (stage === 'exterior' && event.deltaY > 10) openMap(); }, {passive:true});
let startY;
flight.addEventListener('touchstart',event=>{startY=event.touches[0].clientY;},{passive:true});
flight.addEventListener('touchend',event=>{if(stage==='exterior' && startY-event.changedTouches[0].clientY>55) openMap();},{passive:true});
window.addEventListener('focus', () => void refreshInventory());
const entryActions = document.querySelector('.intro-actions');
entryActions.setAttribute('data-ready', '');
if (entryActions.getAttribute('aria-busy') === 'true') {
  entryActions.removeAttribute('aria-busy');
  openMap();
} else {
  void refreshInventory();
}
import('./scene.js').then(({createFlightScene}) => {
  scene = createFlightScene(document.getElementById('flight-scene'), {
    onCabinPick: id => {if (stage === 'map') selectCabin(id);},
    onSeatPick:selectSeat, onSeatHover:seatHover,
    isSeatAvailable: (id,target) => available(id, target || cabin.id)
  });
  updateScene();
  window.addEventListener('pagehide', e => {if(!e.persisted) scene?.destroy();},{once:true});
}).catch(() => {
  document.getElementById('flight-scene').dataset.fallback = 'true';
});
