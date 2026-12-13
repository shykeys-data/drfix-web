const v = require('../../lib/validate');

const num = (x) => (x === null || x === undefined ? 0 : Number(x));
const PAID_SQL = "o.status IN ('paid','processing','shipped','completed')";

// Page and page size from the query string. Values are validated integers, so they can be placed in LIMIT safely.
function paging(q, { per = 25, max = 100 } = {}) {
  const page = Math.max(1, Math.min(10000, parseInt(q.page, 10) || 1));
  const size = Math.max(1, Math.min(max, parseInt(q.per, 10) || per));
  return { page, size, limit: `LIMIT ${size} OFFSET ${(page - 1) * size}` };
}
const pageResult = (rows, total, { page, size }) => ({ rows, total: num(total), page, pages: Math.max(1, Math.ceil(num(total) / size)) });

const isoDay = (d) => d.toISOString().slice(0, 10);
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

// Lagos "today" as YYYY-MM-DD (UTC+1, no daylight saving).
function lagosToday() {
  return isoDay(new Date(Date.now() + 60 * 60 * 1000));
}
function addDays(day, n) {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return isoDay(d);
}

// from/to as inclusive YYYY-MM-DD days; defaults to the last `days` days.
function dateRange(q, days = 30) {
  const to = DAY_RE.test(q.to || '') ? q.to : lagosToday();
  const from = DAY_RE.test(q.from || '') ? q.from : addDays(to, -(days - 1));
  if (from > to) throw new v.ValidationError('The start date is after the end date');
  return { from, to, toNext: addDays(to, 1) };
}

// Builds ":p0,:p1" placeholders for an IN list.
function inList(values, prefix = 'p') {
  const params = {};
  const sql = values.map((val, i) => { params[`${prefix}${i}`] = val; return `:${prefix}${i}`; }).join(',');
  return { sql: sql || 'NULL', params };
}

const escapeLike = (s) => String(s).replace(/[\\%_]/g, (m) => `\\${m}`);
const likeParam = (s) => `%${escapeLike(String(s).trim().slice(0, 80))}%`;

module.exports = { num, PAID_SQL, paging, pageResult, dateRange, addDays, lagosToday, inList, likeParam, escapeLike, DAY_RE };
