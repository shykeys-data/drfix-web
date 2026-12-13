const { query } = require('../db');
const { log } = require('./log');

// Records a back-office action. Never throws: a failed audit write must not undo the action itself.
async function audit(req, action, entity = null, entityId = null, details = null) {
  try {
    await query(
      'INSERT INTO audit_log (admin_id, action, entity, entity_id, details, ip) VALUES (:a, :action, :entity, :eid, :details, :ip)',
      {
        a: req && req.admin ? req.admin.id : null,
        action,
        entity,
        eid: entityId === null ? null : String(entityId),
        details: details ? JSON.stringify(details).slice(0, 4000) : null,
        ip: req ? String(req.ip || '').slice(0, 45) : null
      }
    );
  } catch (err) {
    log.warn('audit write failed', { action, err });
  }
}

module.exports = { audit };
