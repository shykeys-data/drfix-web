// Database setup and versioned migrations.
// The app runs this automatically every time it starts (see app.js), so a deploy only needs a restart.
// It can also be run by hand:  npm run migrate   (DirectAdmin: Node.js app > Run JS script > migrate)
// A MySQL named lock makes sure two app processes starting together don't migrate at the same time.
//
// 1. Creates the base tables if they don't exist (sql/schema.sql).
// 2. Loads the starter catalogue on a brand-new database only (sql/seed.sql).
// 3. Applies each file in scripts/migrations/ once, in name order, and records it in schema_migrations.
//    Migrations check what already exists before changing anything, so a half-finished run can be repeated.
// 4. Creates the first owner account from ADMIN_EMAIL / ADMIN_INITIAL_PASSWORD if there are no accounts.
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');

function helpers(conn, database) {
  const one = async (sql, params) => (await conn.query(sql, params))[0];
  const db = {
    exec: (sql, params) => one(sql, params),
    async hasTable(table) {
      const rows = await one('SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?', [database, table]);
      return rows.length > 0;
    },
    async hasColumn(table, column) {
      const rows = await one('SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND COLUMN_NAME = ?', [database, table, column]);
      return rows.length > 0;
    },
    async hasIndex(table, index) {
      const rows = await one('SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND INDEX_NAME = ?', [database, table, index]);
      return rows.length > 0;
    },
    async addColumn(table, column, definition) {
      if (await db.hasColumn(table, column)) return false;
      await one(`ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${definition}`);
      return true;
    },
    async modifyColumn(table, column, definition) {
      await one(`ALTER TABLE \`${table}\` MODIFY COLUMN \`${column}\` ${definition}`);
    },
    async addIndex(table, index, columns, { unique = false } = {}) {
      if (await db.hasIndex(table, index)) return false;
      await one(`ALTER TABLE \`${table}\` ADD ${unique ? 'UNIQUE ' : ''}INDEX \`${index}\` (${columns})`);
      return true;
    },
    log: (msg) => console.log(`  ${msg}`)
  };
  return db;
}

async function migrate({ log = console.log } = {}) {
  const database = process.env.DB_NAME;
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 3306),
    database,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    multipleStatements: true,
    charset: 'utf8mb4'
  });
  await conn.query("SET time_zone = '+01:00'");
  const [[{ got }]] = await conn.query("SELECT GET_LOCK('drfix_migrate', 60) AS got");
  if (Number(got) !== 1) { await conn.end(); throw new Error('Another process is migrating; gave up after 60 seconds'); }
  try {
  const [[{ version }]] = await conn.query('SELECT VERSION() AS version');
  log(`Database server ${version}`);

  const sqlDir = path.join(__dirname, '..', 'sql');
  await conn.query(fs.readFileSync(path.join(sqlDir, 'schema.sql'), 'utf8'));
  log('Base tables checked');

  const [[{ cats }]] = await conn.query('SELECT COUNT(*) AS cats FROM categories');
  if (Number(cats) === 0) {
    await conn.query(fs.readFileSync(path.join(sqlDir, 'seed.sql'), 'utf8'));
    log('Loaded starter catalogue');
  }

  await conn.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
    name VARCHAR(120) PRIMARY KEY,
    applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
  const [doneRows] = await conn.query('SELECT name FROM schema_migrations');
  const done = new Set(doneRows.map((r) => r.name));

  const migDir = path.join(__dirname, 'migrations');
  const files = fs.readdirSync(migDir).filter((f) => /^\d{3}_[\w-]+\.js$/.test(f)).sort();
  const db = helpers(conn, database);
  let applied = 0;
  for (const file of files) {
    const name = file.replace(/\.js$/, '');
    if (done.has(name)) continue;
    log(`Applying ${name}`);
    // eslint-disable-next-line global-require, import/no-dynamic-require
    await require(path.join(migDir, file)).up(db);
    await conn.query('INSERT INTO schema_migrations (name) VALUES (?)', [name]);
    applied += 1;
  }
  log(applied ? `${applied} migration(s) applied` : 'Database is up to date');

  const [[{ n }]] = await conn.query('SELECT COUNT(*) AS n FROM admins');
  if (Number(n) === 0) {
    const email = (process.env.ADMIN_EMAIL || '').toLowerCase();
    const pass = process.env.ADMIN_INITIAL_PASSWORD || '';
    if (!email || pass.length < 12) {
      log('No admin created: set ADMIN_EMAIL and ADMIN_INITIAL_PASSWORD (12+ characters), then run again.');
    } else {
      const hasRole = await db.hasColumn('admins', 'role');
      await conn.query(
        hasRole ? "INSERT INTO admins (email, password_hash, name, role) VALUES (?, ?, 'Owner', 'owner')" : 'INSERT INTO admins (email, password_hash) VALUES (?, ?)',
        [email, await bcrypt.hash(pass, 12)]
      );
      log(`Owner account created for ${email}. Remove ADMIN_INITIAL_PASSWORD from the environment now.`);
    }
  }
  return applied;
  } finally {
    await conn.query("SELECT RELEASE_LOCK('drfix_migrate')").catch(() => {});
    await conn.end();
  }
}

module.exports = { migrate };

if (require.main === module) {
  migrate().catch((err) => {
    console.error(`Migration failed: ${err.message}`);
    process.exit(1);
  });
}
