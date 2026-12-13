const mysql = require('mysql2/promise');
const config = require('./config');

// All dates are handled in Lagos time (WAT, UTC+1, no daylight saving), so "today" in reports means today in Nigeria.
const TZ = '+01:00';

const pool = mysql.createPool({
  ...config.db,
  waitForConnections: true,
  connectionLimit: 8,
  namedPlaceholders: true,
  charset: 'utf8mb4',
  timezone: TZ,
  dateStrings: false
});
pool.pool.on('connection', (conn) => { conn.query(`SET time_zone = '${TZ}'`); });

async function query(sql, params = {}) {
  const [rows] = await pool.execute(sql, params);
  return rows;
}

// Runs fn inside one transaction. fn gets { query }, which uses the same connection.
async function transaction(fn) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn({
      query: async (sql, params = {}) => (await conn.execute(sql, params))[0]
    });
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

async function ping() {
  await pool.query('SELECT 1');
}

module.exports = { pool, query, transaction, ping, TZ };
