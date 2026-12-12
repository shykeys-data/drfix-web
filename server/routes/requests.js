const express = require('express');
const { query } = require('../db');
const { makeRef } = require('../lib/refs');
const v = require('../lib/validate');

const router = express.Router();

const PREFIX = { repair: 'DF-R', starlink: 'DF-S', custom_pc: 'DF-P' };

// Repair reports, Starlink requests and custom PC quote requests.
router.post('/', async (req, res, next) => {
  try {
    const b = req.body || {};
    const type = v.oneOf(b.type, Object.keys(PREFIX), 'Request type');
    const name = v.str(b.name, { name: 'Your name', min: 2, max: 120 });
    const phone = v.phone(b.phone);
    const email = v.email(b.email, true);
    const channel = v.oneOf(b.channel || 'whatsapp', ['whatsapp', 'email'], 'Contact channel');
    if (channel === 'email' && !email) throw new v.ValidationError('Add your email so we can reply by email');

    const d = b.details && typeof b.details === 'object' ? b.details : {};
    const details = {};
    if (type === 'repair') {
      details.device = v.str(d.device, { name: 'Device type', max: 40 });
      details.model = v.str(d.model, { name: 'Brand and model', max: 120, optional: true });
      details.issues = Array.isArray(d.issues) ? d.issues.slice(0, 12).map((x) => v.str(x, { name: 'Issue', max: 60 })) : [];
      details.description = v.str(d.description, { name: 'Description', max: 2000, optional: true });
      details.dropOff = v.oneOf(d.dropOff || 'walk-in', ['walk-in', 'pickup'], 'Drop-off option');
    } else if (type === 'starlink') {
      details.need = v.oneOf(d.need || 'install', ['buy', 'install', 'buy-and-install', 'troubleshoot'], 'Starlink request');
      details.location = v.str(d.location, { name: 'Location (city and state)', min: 2, max: 160 });
      details.notes = v.str(d.notes, { name: 'Notes', max: 2000, optional: true });
    } else {
      details.use = v.str(d.use, { name: 'What the PC is for', max: 300 });
      details.budget = v.str(d.budget, { name: 'Budget', max: 60, optional: true });
      details.quantity = v.int(d.quantity || 1, { name: 'Number of PCs', min: 1, max: 500 });
      details.company = v.str(d.company, { name: 'Company', max: 160, optional: true });
    }

    const ref = makeRef(PREFIX[type]);
    await query(
      `INSERT INTO service_requests (ref, type, name, phone, email, channel, details)
       VALUES (:ref, :type, :name, :phone, :email, :channel, :details)`,
      { ref, type, name, phone, email, channel, details: JSON.stringify(details) }
    );
    res.status(201).json({ ref });
  } catch (e) { next(e); }
});

module.exports = router;
