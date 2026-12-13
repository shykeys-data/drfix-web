// Shared test environment. Must be required before anything from server/.
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-only-secret-test-only-secret-1234';
process.env.PAYSTACK_SECRET_KEY = 'sk_test_drfix_unit_tests';
process.env.DB_NAME = process.env.DB_USER = 'unused';

const fake = require('./fake-db');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { once } = require('events');

async function start() {
  const app = require('../server/app');
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return { server, base: `http://127.0.0.1:${server.address().port}` };
}

// A signed-in staff member: the cookie plus the admins row requireAdmin will look up.
function staff(role, { id = 1, tokenVersion = 0, active = 1, mustChange = 0 } = {}) {
  fake.on(/FROM admins WHERE id = :id$/, (p) => (p.id === id
    ? [{ id, email: `${role}@drfix.ng`, name: role, role, is_active: active, token_version: tokenVersion, must_change_password: mustChange }]
    : []));
  const token = jwt.sign({ sub: id, tv: 0 }, process.env.JWT_SECRET, { expiresIn: '1h' });
  return { cookie: `drfix_admin=${token}` };
}

function sign(body) {
  return crypto.createHmac('sha512', process.env.PAYSTACK_SECRET_KEY).update(body).digest('hex');
}

module.exports = { fake, start, staff, sign };
