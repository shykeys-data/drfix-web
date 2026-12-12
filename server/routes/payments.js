const express = require('express');
const { query } = require('../db');
const paystack = require('../lib/paystack');
const { markPaid } = require('../lib/orders');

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
      await markPaid(o.id, { reference: data.reference });
      return res.json({ status: 'paid' });
    }
    return res.json({ status: o.status, gateway: data.status });
  } catch (e) { next(e); }
});

// Paystack webhook. Mounted with express.raw so the signature is checked against the exact bytes sent.
async function webhook(req, res) {
  if (!paystack.validSignature(req.body, req.get('x-paystack-signature'))) return res.sendStatus(401);
  res.sendStatus(200); // acknowledge fast; Paystack retries on non-2xx
  try {
    const event = JSON.parse(req.body.toString('utf8'));
    if (event.event !== 'charge.success') return;
    const d = event.data || {};
    const [o] = await query('SELECT id, total FROM orders WHERE paystack_reference = :r OR ref = :r LIMIT 1', { r: String(d.reference || '') });
    if (o && Number(d.amount) === o.total * 100 && d.currency === 'NGN') await markPaid(o.id, { reference: d.reference });
  } catch (err) {
    console.error('Paystack webhook error', err.message);
  }
}

module.exports = { router, webhook };
