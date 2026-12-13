const express = require('express');
const crypto = require('crypto');
const fs = require('fs/promises');
const path = require('path');
const { requirePerm } = require('../../middleware/auth');
const { audit } = require('../../lib/audit');
const v = require('../../lib/validate');

const router = express.Router();

// Product photos. The browser shrinks the photo to WebP (max 1600px) before sending it as a data URL.
// We accept only JPEG, PNG and WebP, checked by the file's own bytes (not its name), up to 4 MB,
// and store it under a random name so nothing the user typed ends up in a file path.
const UPLOAD_ROOT = path.join(__dirname, '..', '..', '..', 'public', 'uploads');
const MAX_BYTES = 4 * 1024 * 1024;

function sniff(buf) {
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (buf.length > 12 && buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') return 'webp';
  return null;
}

router.post('/', requirePerm('products.manage'), async (req, res, next) => {
  try {
    const dataUrl = v.str(req.body && req.body.dataUrl, { name: 'Photo', max: 6_000_000 });
    const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
    if (!m) throw new v.ValidationError('Upload a JPG, PNG or WebP photo');
    const buf = Buffer.from(m[2], 'base64');
    if (buf.length > MAX_BYTES) throw new v.ValidationError('Photo is too large (max 4 MB)');
    const ext = sniff(buf);
    if (!ext) throw new v.ValidationError('That file is not a valid photo');
    const now = new Date();
    const sub = path.join(String(now.getUTCFullYear()), String(now.getUTCMonth() + 1).padStart(2, '0'));
    const dir = path.join(UPLOAD_ROOT, sub);
    await fs.mkdir(dir, { recursive: true });
    const file = `${crypto.randomBytes(12).toString('hex')}.${ext}`;
    await fs.writeFile(path.join(dir, file), buf, { flag: 'wx' });
    const url = `/uploads/${sub.split(path.sep).join('/')}/${file}`;
    await audit(req, 'photo_uploaded', 'upload', null, { url, bytes: buf.length });
    res.status(201).json({ url });
  } catch (e) { next(e); }
});

module.exports = router;
module.exports.sniff = sniff;
