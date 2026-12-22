const mongoose = require('mongoose');

const auditSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    userName: String,
    role: String,
    action: { type: String, required: true }, // LOGIN, CREATE, UPDATE, DELETE, RESOLVE ...
    entity: { type: String, required: true }, // Budget, Expenditure, User ...
    entityId: String,
    summary: String,
    before: mongoose.Schema.Types.Mixed,
    after: mongoose.Schema.Types.Mixed,
    ip: String,
  },
  { timestamps: { createdAt: 'timestamp', updatedAt: false } }
);

auditSchema.index({ timestamp: -1 });

module.exports = mongoose.model('AuditLog', auditSchema);
