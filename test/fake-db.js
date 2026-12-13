// In-memory stand-in for server/db.js so the API can be tested without MySQL.
// Tests register handlers: fake.on(/SQL pattern/, result or (params, sql) => result).
// Later handlers win, so a test can override a default. Every query is recorded in fake.calls.
const fake = {
  calls: [],
  handlers: [],
  down: false,
  on(re, result) { fake.handlers.push({ re, result }); return fake; },
  reset() { fake.calls.length = 0; fake.handlers.length = 0; fake.down = false; },
  async query(sql, params = {}) {
    const flat = sql.replace(/\s+/g, ' ').trim();
    fake.calls.push({ sql: flat, params });
    for (let i = fake.handlers.length - 1; i >= 0; i -= 1) {
      const h = fake.handlers[i];
      if (h.re.test(flat)) return typeof h.result === 'function' ? h.result(params, flat) : h.result;
    }
    return /^(INSERT|UPDATE|DELETE)/i.test(flat) ? { affectedRows: 1, insertId: 1 } : [];
  },
  async transaction(fn) { return fn({ query: fake.query }); },
  async ping() { if (fake.down) throw new Error('database down'); },
  ran(re) { return fake.calls.filter((c) => re.test(c.sql)); },
  pool: {},
  TZ: '+01:00'
};

const dbPath = require.resolve('../server/db');
require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: fake };

module.exports = fake;
