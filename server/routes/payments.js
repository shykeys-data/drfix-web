const express = require('express');
const { query } = require('../db');
const paystack = require('../lib/paystack');
const { markPaid } = require('../lib/orders');
const { log } = require('../lib/log');

const router = express.Router();

// Called by the order page after Paystack redirects the customer back.
router.post('/verify/:ref', async (req, res, next) => {
  try {
    const [o] = await query('SELECT id, status, total, paystack_reference FROM orders WHERE ref = :ref AND payment_method = \'card\'',
      { ref: String(req.params.ref).slice(0, 24) });
    if (!o) return res.status(404).json({ error: 'Order not found' });
    if (o.status !== 'pending') return res.json({ status: o.status });
    if (!paystack.enabled() || !o.paystack_reference) return res.json({ status: o.status });
    const data = await paystack.verify(o.paystack_reference);
    if (data.status === 'success' && Number(data.amount) === o.total * 100 && data.currency === 'NGN') {
      await markPaid(o.id, { reference: data.reference, via: 'card' });
      return res.json({ status: 'paid' });
    }
    return res.json({ status: o.status, gateway: data.status });
  } catch (e) { next(e); }
});

/**
 * Paystack webhook. Mounted with express.raw so the signature is checked against the exact bytes sent.
 * 1. Reject anything without a valid HMAC-SHA512 signature.
 * 2. Record (provider, reference, event) in payment_events; a unique key means a replayed event is a no-op.
 * 3. Check the amount and currency against our own order total before marking it paid.
 * Processing finishes before we answer (it takes milliseconds); on failure we answer 500 so Paystack retries.
 */
async function webhook(req, res) {
  if (!paystack.validSignature(req.body, req.get('x-paystack-signature'))) {
    log.warn('paystack webhook rejected: bad signature', { ip: req.ip });
    return res.sendStatus(401);
  }
  let event;
  try {
    event = JSON.parse(req.body.toString('utf8'));
  } catch {
    return res.sendStatus(400);
  }
  const d = event.data || {};
  const reference = String(d.reference || '').slice(0, 100);
  const type = String(event.event || '').slice(0, 60);
  if (!reference || !type) return res.sendStatus(200);

  let recorded = false;
  try {
    const ins = await query(
      "INSERT IGNORE INTO payment_events (provider, reference, event, amount) VALUES ('paystack', :r, :e, :a)",
      { r: reference, e: type, a: Number(d.amount) || null }
    );
    if (!ins.affectedRows) {
      log.info('paystack webhook duplicate ignored', { reference, event: type });
      return res.sendStatus(200);
    }
    recorded = true;
    let outcome = 'ignored';
    let orderId = null;
    if (type === 'charge.success') {
      const [o] = await query('SELECT id, total FROM orders WHERE paystack_reference = :r OR ref = :r LIMIT 1', { r: reference });
      if (!o) outcome = 'order_not_found';
      else if (Number(d.amount) !== o.total * 100 || d.currency !== 'NGN') {
        outcome = 'amount_mismatch';
        log.warn('paystack amount mismatch', { reference, amount: d.amount });
      } else {
        orderId = o.id;
        const r = await markPaid(o.id, { reference, via: 'card' });
        outcome = r.changed ? (r.short.length ? 'paid_stock_short' : 'paid') : 'already_paid';
      }
    }
    await query("UPDATE payment_events SET outcome = :o, order_id = :id WHERE provider = 'paystack' AND reference = :r AND event = :e",
      { o: outcome, id: orderId, r: reference, e: type });
    return res.sendStatus(200);
  } catch (err) {
    log.error('paystack webhook error', { reference, err });
    // Forget the event so Paystack's retry is processed instead of being treated as a duplicate.
    if (recorded) {
      await query("DELETE FROM payment_events WHERE provider = 'paystack' AND reference = :r AND event = :e", { r: reference, e: type }).catch(() => {});
    }
    return res.sendStatus(500);
  }
}

module.exports = { router, webhook };
