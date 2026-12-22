const mongoose = require('mongoose');

const alertSchema = new mongoose.Schema(
  {
    budget: { type: mongoose.Schema.Types.ObjectId, ref: 'Budget', required: true, index: true },
    department: { type: mongoose.Schema.Types.ObjectId, ref: 'Department', required: true },
    expenditure: { type: mongoose.Schema.Types.ObjectId, ref: 'Expenditure' }, // for Spike alerts
    type: {
      type: String,
      enum: ['Under-utilization', 'Overspending', 'Spike', 'Inactivity', 'Deviation'],
      required: true,
    },
    severity: { type: String, enum: ['Low', 'Medium', 'High', 'Critical'], required: true },
    message: { type: String, required: true },
    metrics: { type: mongoose.Schema.Types.Mixed },
    status: { type: String, enum: ['open', 'acknowledged', 'resolved'], default: 'open', index: true },
    acknowledgedAt: Date,
    acknowledgedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    resolvedAt: Date,
    resolvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, // empty when auto-resolved
    resolutionNote: String,
  },
  { timestamps: true } // createdAt = alert timestamp
);

module.exports = mongoose.model('Alert', alertSchema);
