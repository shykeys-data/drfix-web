const express = require('express');
const { query, transaction } = require('../db');
const config = require('../config');
const paystack = require('../lib/paystack');
const { makeRef } = require('../lib/refs');
const v = require('../lib/validate');

const router = express.Router();

// Create an order. Prices always come from the database, never from the browser.
router.post('/', async (req, res, next) => {
  try {
    const body = req.body || {};
    const items = Array.isArray(body.items) ? body.items.slice(0, 30) : [];
    if (!items.length) throw new v.ValidationError('Your cart is empty');

    const name = v.str(body.name, { name: 'Full name', min: 2, max: 120 });
    const phone = v.phone(body.phone);
    const payment = v.oneOf(body.payment, ['card', 'transfer'], 'Payment method');
    const email = v.email(body.email, payment !== 'card');
    const delivery = v.oneOf(body.delivery, ['deliver', 'collect'], 'Delivery option');
    const address = delivery === 'deliver' ? v.str(body.address, { name: 'Delivery address', min: 8, max: 500 }) : null;
    if (payment === 'card' && !paystack.enabled()) throw new v.ValidationError('Card payment is not available yet. Please choose bank transfer.');

    const wanted = new Map();
    for (const it of items) {
      const id = v.int(it.id, { name: 'Item', min: 1 });
      const qty = v.int(it.qty, { name: 'Quantity', min: 1, max: 20 });
      wanted.set(id, (wanted.get(id) || 0) + qty);
    }
    const ids = [...wanted.keys()];
    const products = await query(
      `SELECT id, name, storage, price, stock, is_active FROM products WHERE id IN (${ids.map((_, i) => `:p${i}`).join(',')})`,
      Object.fromEntries(ids.map((id, i) => [`p${i}`, id]))
    );
    if (products.length !== ids.length) throw new v.ValidationError('Some items in your cart are no longer available');

    const lines = products.map((p) => {
      const qty = wanted.get(p.id);
      if (!p.is_active) throw new v.ValidationError(`${p.name} is no longer available`);
      if (p.price === null) throw new v.ValidationError(`${p.name} has no price yet. Ask us on WhatsApp.`);
      if (p.stock < qty) throw new v.ValidationError(`Only ${p.stock} of ${p.name} left in stock`);
      return { productId: p.id, name: [p.name, p.storage].filter(Boolean).join(' '), unitPrice: p.price, qty };
    });

    const [feeRow] = await query(`SELECT value FROM settings WHERE name = 'delivery_fee'`);
    const deliveryFee = delivery === 'deliver' ? Number(feeRow ? feeRow.value : 0) || 0 : 0;
    const subtotal = lines.reduce((s, l) => s + l.unitPrice * l.qty, 0);
    const total = subtotal + deliveryFee;
    const ref = makeRef('DF');

    const orderId = await transaction(async (tx) => {
      const r = await tx.query(
        `INSERT INTO orders (ref, customer_name, phone, email, delivery_method, address, payment_method, subtotal, delivery_fee, total)
         VALUES (:ref, :name, :phone, :email, :delivery, :address, :payment, :subtotal, :fee, :total)`,
        { ref, name, phone, email, delivery, address, payment, subtotal, fee: deliveryFee, total }
      );
      await tx.query("INSERT INTO order_events (order_id, type, status, note) VALUES (:o, 'status', 'pending', 'Order placed')", { o: r.insertId });
      for (const l of lines) {
        await tx.query(
          'INSERT INTO order_items (order_id, product_id, name, unit_price, qty) VALUES (:o, :p, :n, :u, :q)',
          { o: r.insertId, p: l.productId, n: l.name, u: l.unitPrice, q: l.qty }
        );
      }
      return r.insertId;
    });

    if (payment === 'card') {
      const data = await paystack.initialize({
        email,
        amountNaira: total,
        reference: ref,
        callbackUrl: `${config.publicUrl}/order/${ref}`,
        metadata: { order_id: orderId }
      });
      await query('UPDATE orders SET paystack_reference = :r WHERE id = :id', { r: data.reference, id: orderId });
      return res.status(201).json({ ref, authorizationUrl: data.authorization_url });
    }
    return res.status(201).json({ ref });
  } catch (e) { next(e); }
});

// Public order status. The reference is random and unguessable; we only expose what the customer needs.
router.get('/:ref', async (req, res, next) => {
  try {
    const [o] = await query(
      `SELECT id, ref, status, payment_method, delivery_method, subtotal, delivery_fee, total, created_at
       FROM orders WHERE ref = :ref`,
      { ref: String(req.params.ref).slice(0, 24) }
    );
    if (!o) return res.status(404).json({ error: 'Order not found' });
    const items = await query('SELECT name, unit_price, qty FROM order_items WHERE order_id = :id', { id: o.id });
    res.json({
      ref: o.ref,
      status: o.status,
      payment: o.payment_method,
      delivery: o.delivery_method,
      subtotal: o.subtotal,
      deliveryFee: o.delivery_fee,
      total: o.total,
      createdAt: o.created_at,
      items: items.map((i) => ({ name: i.name, unitPrice: i.unit_price, qty: i.qty })),
      bank: o.payment_method === 'transfer' && o.status === 'pending' ? config.bank : null
    });
  } catch (e) { next(e); }
});

module.exports = router;
