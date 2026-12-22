const AuditLog = require('../models/AuditLog');

// Never let an audit failure break the main request
module.exports = async function logAudit(req, { action, entity, entityId, summary, before, after, user }) {
  try {
    const u = user || req.user;
    await AuditLog.create({
      user: u ? u._id : undefined,
      userName: u ? u.name : 'system',
      role: u ? u.role : undefined,
      action,
      entity,
      entityId,
      summary,
      before,
      after,
      ip: req && req.ip,
    });
  } catch (e) {
    console.error('Audit log failed:', e.message);
  }
};
