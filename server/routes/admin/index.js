const express = require('express');
const { requireAdmin } = require('../../middleware/auth');

const router = express.Router();
router.use(requireAdmin);

// Staff who were given a temporary password must set their own before doing anything else.
router.use((req, res, next) => {
  if (req.admin.mustChangePassword) return res.status(403).json({ error: 'Set a new password before continuing', code: 'must_change_password' });
  return next();
});

router.use('/dashboard', require('./dashboard'));
router.use('/orders', require('./orders'));
router.use('/customers', require('./customers'));
router.use('/products', require('./products'));
router.use('/inventory', require('./inventory'));
router.use('/requests', require('./requests'));
router.use('/reports', require('./reports'));
router.use('/staff', require('./staff'));
router.use('/settings', require('./settings'));
router.use('/audit', require('./audit'));
router.use('/uploads', require('./uploads'));

module.exports = router;
