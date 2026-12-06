function rowRange(first, last) {
  return Array.from({ length: last - first + 1 }, (_, index) => first + index);
}

export const cabins = [
  {
    id: 'economy', title: '经济舱', price: 1015, basePrice: 980, layout: '3-3-3',
    boarding: '09:35', sample: '31A', rows: rowRange(21, 40), letters: [...'ABCDEFHJK'],
    openSeats: 112
  },
  {
    id: 'premium', title: '优选舱', price: 2200, basePrice: 2140, layout: '2-3-2',
    boarding: '09:25', sample: '12A', rows: rowRange(10, 16), letters: [...'ACDEGHK'],
    openSeats: 28
  },
  {
    id: 'suite', title: '私人套房', price: 9000, basePrice: 8600, layout: '1-2-1',
    boarding: '09:10', sample: '1A', rows: [1, 2], letters: [...'ADFK'],
    openSeats: 5
  },
  {
    id: 'loft', title: '空中官邸', price: 26500, basePrice: 26500, layout: '每班一套',
    boarding: '09:10', sample: 'LOFT', rows: [], letters: [], openSeats: 1
  }
];

const availableByCabin = new Map();
const idsByCabin = new Map();

for (const cabin of cabins) {
  const ids = cabin.id === 'loft' ? ['LOFT'] : cabin.rows.flatMap(row => cabin.letters.map(letter => row + letter));
  const origin = ids.indexOf(cabin.sample);
  // The recording shows open-seat totals, but not an inventory export. Distribute
  // those seats throughout the cabin, keeping the featured window seats available.
  const open = ids.filter((seat, index) => {
    const distance = (index - origin + ids.length) % ids.length;
    return distance * 71 % ids.length < cabin.openSeats;
  });
  idsByCabin.set(cabin.id, Object.freeze(ids));
  availableByCabin.set(cabin.id, new Set(open));
}

export function seatIds(cabinId) {
  return idsByCabin.get(cabinId) || [];
}

export function isInitiallyTaken(cabinId, seatId) {
  return !availableByCabin.get(cabinId)?.has(seatId);
}

export function seatType(cabinId, seatId) {
  if (!seatIds(cabinId).includes(seatId)) return '';
  if (cabinId === 'loft') return '独立套房';
  const letter = seatId.slice(-1);
  if (letter === 'A' || letter === 'K') return '靠窗';
  const aisle = { economy: 'CDFH', premium: 'CDGH', suite: 'DF' };
  return aisle[cabinId].includes(letter) ? '靠过道' : '中间';
}

export function seatPrice(cabinId, seatId) {
  const type = seatType(cabinId, seatId);
  if (!type) return null;
  const cabin = cabins.find(item => item.id === cabinId);
  if (type === '靠窗' || cabinId === 'loft') return cabin.price;
  return cabin.basePrice;
}
