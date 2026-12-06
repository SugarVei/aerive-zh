export function validateInquiry(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return { status: 400, error: '请求格式有误。' };
  if (data.company) return { status: 400, error: '暂时无法提交咨询。' };
  const fields = {};
  const row = {};
  const limits = { fullName: 120, email: 160, phone: 40, departure: 120, destination: 120, travelDate: 10, notes: 1500 };
  for (const [key, limit] of Object.entries(limits)) {
    const value = data[key] ?? '';
    row[key] = typeof value === 'string' ? value.trim() : '';
    if (typeof value !== 'string' || row[key].length > limit) fields[key] = '请检查填写的内容。';
  }
  for (const key of ['fullName', 'departure', 'destination']) {
    if (row[key].length < 2) fields[key] = '请填写至少两个字。';
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(row.email)) fields.email = '请填写有效的电子邮箱。';
  if (row.phone && !/^[+\d][\d\s().-]{5,}$/.test(row.phone)) fields.phone = '请检查电话号码，或留空。';
  const now = new Date();
  const today = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const travel = new Date(row.travelDate + 'T12:00:00Z');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(row.travelDate) || !Number.isFinite(travel.getTime()) ||
      travel.toISOString().slice(0, 10) !== row.travelDate || row.travelDate < today) fields.travelDate = '请选择今天或之后的出行日期。';
  row.passengers = data.passengers;
  if (!Number.isInteger(row.passengers) || row.passengers < 1 || row.passengers > 19) fields.passengers = '乘客人数须为 1 至 19 位。';
  if (Object.keys(fields).length) return { status: 422, error: '请检查标出的项目。', fields };
  return { details: row };
}
