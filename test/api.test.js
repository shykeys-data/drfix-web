const { fake, start, staff, sign } = require('./setup');
const { test, describe, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');

let server;
let base;
before(async () => { ({ server, base } = await start()); });
after(() => server.close());
beforeEach(() => fake.reset());

const post = (path, body, headers = {}) => fetch(base + path, {
  method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body)
});
const get = (path, headers = {}) => fetch(base + path, { headers });

describe('health check', () => {
  test('reports ok when the database answers', async () => {
    const res = await get('/api/health');
    assert.equal(res.status, 200);
    assert.equal((await res.json()).db, 'ok');
  });
  test('reports 503 when the database is down', async () => {
    fake.down = true;
    const res = await get('/api/health');
    assert.equal(res.status, 503);
  });
});

describe('Paystack webhook', () => {
  const event = (amount = 500000, reference = 'DF-ABC123') => JSON.stringify({ event: 'charge.success', data: { reference, amount, currency: 'NGN' } });
  const paidOrder = () => {
    fake.on(/INSERT IGNORE INTO payment_events/, { affectedRows: 1 })
      .on(/SELECT id, total FROM orders WHERE paystack_reference/, [{ id: 7, total: 5000 }])
      .on(/SELECT id, status FROM orders WHERE id = :id FOR UPDATE/, [{ id: 7, status: 'pending' }])
      .on(/SELECT id, product_id, name, qty FROM order_items/, [{ id: 1, product_id: 3, name: 'iPhone 13', qty: 1 }])
      .on(/SELECT stock, cost_price FROM products/, [{ stock: 0, cost_price: 400000 }]);
  };

  test('rejects a missing or wrong signature without touching the database', async () => {
    const body = event();
    const res = await post('/api/payments/paystack/webhook', body, { 'x-paystack-signature': 'bad' });
    assert.equal(res.status, 401);
    assert.equal(fake.calls.length, 0);
  });

  test('marks the order paid, takes stock and records the cost', async () => {
    paidOrder();
    const body = event();
    const res = await post('/api/payments/paystack/webhook', body, { 'x-paystack-signature': sign(body) });
    assert.equal(res.status, 200);
    assert.equal(fake.ran(/UPDATE orders SET status = 'paid'/).length, 1);
    assert.equal(fake.ran(/UPDATE products SET stock = stock - :qty WHERE id = :pid AND stock >= :qty/).length, 1);
    assert.equal(fake.ran(/INSERT INTO stock_movements .*'sale'/).length, 1);
    assert.equal(fake.ran(/UPDATE order_items SET unit_cost/)[0].params.c, 400000);
    assert.equal(fake.ran(/UPDATE payment_events SET outcome/)[0].params.o, 'paid');
  });

  test('ignores a replayed event', async () => {
    fake.on(/INSERT IGNORE INTO payment_events/, { affectedRows: 0 });
    const body = event();
    const res = await post('/api/payments/paystack/webhook', body, { 'x-paystack-signature': sign(body) });
    assert.equal(res.status, 200);
    assert.equal(fake.ran(/UPDATE orders/).length, 0);
  });

  test('does not mark paid when the amount does not match the order total', async () => {
    paidOrder();
    const body = event(100);
    await post('/api/payments/paystack/webhook', body, { 'x-paystack-signature': sign(body) });
    assert.equal(fake.ran(/UPDATE orders SET status = 'paid'/).length, 0);
    assert.equal(fake.ran(/UPDATE payment_events SET outcome/)[0].params.o, 'amount_mismatch');
  });

  test('flags the order when the last unit was already sold, without going below zero', async () => {
    paidOrder();
    fake.on(/UPDATE products SET stock = stock - :qty/, { affectedRows: 0 });
    const body = event();
    await post('/api/payments/paystack/webhook', body, { 'x-paystack-signature': sign(body) });
    assert.equal(fake.ran(/UPDATE orders SET needs_attention = 1/).length, 1);
    assert.equal(fake.ran(/INSERT INTO stock_movements/).length, 0);
    assert.equal(fake.ran(/UPDATE payment_events SET outcome/)[0].params.o, 'paid_stock_short');
  });

  test('a processing failure forgets the event and answers 500 so Paystack retries', async () => {
    paidOrder();
    fake.on(/SELECT id, status FROM orders WHERE id = :id FOR UPDATE/, () => { throw new Error('lock wait timeout'); });
    const body = event();
    const res = await post('/api/payments/paystack/webhook', body, { 'x-paystack-signature': sign(body) });
    assert.equal(res.status, 500);
    assert.equal(fake.ran(/DELETE FROM payment_events/).length, 1);
  });
});

describe('placing an order', () => {
  const product = (over = {}) => fake
    .on(/SELECT id, name, storage, price, stock, is_active FROM products/, [{ id: 3, name: 'iPhone 13', storage: '256GB', price: 100000, stock: 5, is_active: 1, ...over }])
    .on(/SELECT value FROM settings WHERE name = 'delivery_fee'/, [{ value: '5000' }])
    .on(/INSERT INTO orders/, { insertId: 11, affectedRows: 1 });
  const order = (items) => post('/api/orders', { items, name: 'Ada Obi', phone: '08012345678', payment: 'transfer', delivery: 'deliver', address: '12 Allen Avenue, Ikeja' });

  test('uses database prices and ignores prices sent by the browser', async () => {
    product();
    const res = await order([{ id: 3, qty: 2, price: 1 }]);
    assert.equal(res.status, 201);
    const ins = fake.ran(/INSERT INTO orders/)[0].params;
    assert.equal(ins.subtotal, 200000);
    assert.equal(ins.fee, 5000);
    assert.equal(ins.total, 205000);
  });

  test('refuses more than is in stock', async () => {
    product({ stock: 1 });
    const res = await order([{ id: 3, qty: 2 }]);
    assert.equal(res.status, 400);
    assert.match((await res.json()).error, /Only 1/);
  });

  test('refuses a product with no price yet', async () => {
    product({ price: null });
    const res = await order([{ id: 3, qty: 1 }]);
    assert.equal(res.status, 400);
  });
});

describe('admin access', () => {
  test('needs a signed-in account', async () => {
    assert.equal((await get('/api/admin/dashboard')).status, 401);
  });

  test('a technician can open requests but not reports', async () => {
    const { cookie } = staff('technician', { id: 5 });
    fake.on(/SELECT COUNT\(\*\) AS n FROM service_requests/, [{ n: 0 }]);
    assert.equal((await get('/api/admin/requests', { cookie })).status, 200);
    assert.equal((await get('/api/admin/reports/sales', { cookie })).status, 403);
    assert.equal((await get('/api/admin/staff', { cookie })).status, 403);
  });

  test('an old session stops working after a password change or deactivation', async () => {
    let { cookie } = staff('owner', { id: 2, tokenVersion: 1 });
    assert.equal((await get('/api/admin/staff', { cookie })).status, 401);
    fake.reset();
    ({ cookie } = staff('owner', { id: 2, active: 0 }));
    assert.equal((await get('/api/admin/staff', { cookie })).status, 401);
  });

  test('someone with a temporary password must change it first', async () => {
    const { cookie } = staff('sales', { id: 4, mustChange: 1 });
    const res = await get('/api/admin/orders', { cookie });
    assert.equal(res.status, 403);
    assert.equal((await res.json()).code, 'must_change_password');
  });

  test('only accounts allowed to see costs get cost prices', async () => {
    const row = [{ id: 3, slug: 'x', sku: null, name: 'iPhone 13', brand: 'Apple', item_condition: 'new', storage: '', description: '', specs: '', price: 500000, old_price: null, cost_price: 400000, stock: 2, low_stock_at: 1, image_url: null, gallery: '[]', is_featured: 0, is_deal: 0, is_active: 1, category_slug: 'phones', category_name: 'Phones' }];
    let { cookie } = staff('sales', { id: 4 });
    fake.on(/FROM products p JOIN categories c ON c.id = p.category_id WHERE p.id = :id/, row);
    let body = await (await get('/api/admin/products/3', { cookie })).json();
    assert.equal(body.costPrice, undefined);
    fake.reset();
    ({ cookie } = staff('owner', { id: 1 }));
    fake.on(/FROM products p JOIN categories c ON c.id = p.category_id WHERE p.id = :id/, row);
    body = await (await get('/api/admin/products/3', { cookie })).json();
    assert.equal(body.costPrice, 400000);
    assert.equal(body.margin, 100000);
  });

  test('photo upload needs sign-in before the large body is read', async () => {
    const res = await post('/api/admin/uploads', { dataUrl: `data:image/png;base64,${'A'.repeat(1000)}` });
    assert.equal(res.status, 401);
  });

  test('sales staff cannot cancel a paid order', async () => {
    const { cookie } = staff('sales', { id: 4 });
    fake.on(/SELECT id, status, payment_method FROM orders WHERE id = :id/, [{ id: 9, status: 'paid', payment_method: 'transfer' }])
      .on(/SELECT id, status, stock_taken FROM orders WHERE id = :id FOR UPDATE/, [{ id: 9, status: 'paid', stock_taken: 1 }]);
    const res = await post('/api/admin/orders/9/status', { status: 'cancelled' }, { cookie });
    assert.equal(res.status, 403);
    assert.equal(fake.ran(/UPDATE products SET stock = stock \+/).length, 0);
  });
});
