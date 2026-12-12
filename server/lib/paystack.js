const crypto = require('crypto');
const config = require('../config');

const API = 'https://api.paystack.co';

async function call(path, options = {}) {
  const res = await fetch(API + path, {
    ...options,
    headers: {
      Authorization: `Bearer ${config.paystackSecret}`,
      'Content-Type': 'application/json',
      ...(options.headers || {})
    }
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.status === false) {
    const err = new Error(body.message || `Paystack error ${res.status}`);
    err.status = 502;
    throw err;
  }
  return body.data;
}

// amountNaira is converted to kobo here, the only place money leaves the server.
function initialize({ email, amountNaira, reference, callbackUrl, metadata }) {
  return call('/transaction/initialize', {
    method: 'POST',
    body: JSON.stringify({
      email,
      amount: amountNaira * 100,
      currency: 'NGN',
      reference,
      callback_url: callbackUrl,
      metadata
    })
  });
}

function verify(reference) {
  return call(`/transaction/verify/${encodeURIComponent(reference)}`);
}

function validSignature(rawBody, signature) {
  if (!config.paystackSecret || !signature) return false;
  const hash = crypto.createHmac('sha512', config.paystackSecret).update(rawBody).digest('hex');
  const a = Buffer.from(hash);
  const b = Buffer.from(String(signature));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

module.exports = { enabled: () => Boolean(config.paystackSecret), initialize, verify, validSignature };
