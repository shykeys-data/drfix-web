const crypto = require('crypto');

// Human-friendly, unguessable references, e.g. DF-O-7K3QX9
function makeRef(prefix) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(6);
  let out = '';
  for (const b of bytes) out += alphabet[b % alphabet.length];
  return `${prefix}-${out}`;
}

module.exports = { makeRef };
