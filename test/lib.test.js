const { fake } = require('./setup');
const { test, describe, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { markPaid, setStatus } = require('../server/lib/orders');
const { moveStock } = require('../server/lib/stock');
const { parseCsv, toCsv } = require('../server/lib/csv');
const { searchClause } = require('../server/lib/catalog');
const { sniff } = require('../server/routes/admin/uploads');
const { can } = require('../server/lib/perms');

beforeEach(() => fake.reset());

describe('orders', () => {
  test('markPaid does nothing for an order that is not pending (no double stock deduction)', async () => {
    fake.on(/SELECT id, status FROM orders WHERE id = :id FOR UPDATE/, [{ id: 1, status: 'paid' }]);
    const r = await markPaid(1);
    assert.equal(r.changed, false);
    assert.equal(fake.ran(/UPDATE products/).length, 0);
  });

  test('status can only move forward along allowed steps', async () => {
    fake.on(/SELECT id, status, stock_taken FROM orders/, [{ id: 1, status: 'shipped', stock_taken: 1 }]);
    await assert.rejects(setStatus(1, 'processing'), /can't be moved/);
  });

  test('cancelling a paid order puts its stock back', async () => {
    fake.on(/SELECT id, status, stock_taken FROM orders/, [{ id: 1, status: 'paid', stock_taken: 1 }])
      .on(/SELECT oi.product_id, oi.qty FROM order_items/, [{ product_id: 3, qty: 2 }])
      .on(/SELECT stock FROM products/, [{ stock: 4 }]);
    await setStatus(1, 'cancelled', { canCancelPaid: true });
    assert.equal(fake.ran(/UPDATE products SET stock = stock \+ :q/)[0].params.q, 2);
    assert.equal(fake.ran(/INSERT INTO stock_movements .*'cancelled_order'/).length, 1);
  });
});

describe('stock', () => {
  test('refuses to go below zero', async () => {
    fake.on(/SELECT id, name, stock, cost_price FROM products/, [{ id: 3, name: 'Charger', stock: 1, cost_price: null }]);
    await assert.rejects(moveStock(fake, { productId: 3, change: -2, reason: 'damaged' }), /Only 1/);
  });

  test('restock averages the cost price', async () => {
    fake.on(/SELECT id, name, stock, cost_price FROM products/, [{ id: 3, name: 'Charger', stock: 2, cost_price: 1000 }]);
    const bal = await moveStock(fake, { productId: 3, change: 2, reason: 'restock', unitCost: 2000 });
    assert.equal(bal, 4);
    assert.equal(fake.ran(/UPDATE products SET stock = :s, cost_price = :c/)[0].params.c, 1500);
  });
});

describe('csv', () => {
  test('parses quotes, commas and line breaks inside fields', () => {
    const { header, records } = parseCsv('Name,Specs,Price\n"HP 840, G8","Display: 14""\nRAM: 16GB",450000\n');
    assert.deepEqual(header, ['name', 'specs', 'price']);
    assert.equal(records[0].name, 'HP 840, G8');
    assert.equal(records[0].specs, 'Display: 14"\nRAM: 16GB');
  });

  test('neutralises spreadsheet formulas on export', () => {
    const out = toCsv([{ label: 'n', key: 'n' }], [{ n: '=HYPERLINK("x")' }, { n: -500 }]);
    assert.match(out, /'=HYPERLINK/);
    assert.match(out, /\r\n-500\r\n/);
  });
});

describe('security helpers', () => {
  test('search escapes LIKE wildcards', () => {
    const p = {};
    searchClause('100% fast', p);
    assert.equal(p.w0, '%100%');
    assert.ok(Object.values(p).every((x) => !/(^|[^\\])_/.test(x)));
  });

  test('photo check reads the file bytes, not the name', () => {
    assert.equal(sniff(Buffer.from([0xff, 0xd8, 0xff, 0xe0])), 'jpg');
    assert.equal(sniff(Buffer.from('<svg onload=alert(1)>')), null);
    assert.equal(sniff(Buffer.from('RIFF0000WEBPVP8 ')), 'webp');
  });

  test('roles', () => {
    assert.ok(can('owner', 'costs'));
    assert.ok(!can('sales', 'costs'));
    assert.ok(!can('sales', 'staff'));
    assert.ok(can('technician', 'requests'));
    assert.ok(!can('technician', 'orders.view'));
  });
});
