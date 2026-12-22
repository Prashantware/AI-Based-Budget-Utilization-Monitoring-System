const mongoose = require('mongoose');

const budgetSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    financialYear: { type: String, required: true, match: /^\d{4}-\d{2}$/ }, // e.g. 2026-27
    type: { type: String, enum: ['annual', 'quarterly'], default: 'annual' },
    quarter: { type: Number, min: 1, max: 4 },
    department: { type: mongoose.Schema.Types.ObjectId, ref: 'Department', required: true },
    allocated: { type: Number, required: true, min: 0.01 }, // Rs. crore
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    allocationDate: { type: Date, default: Date.now },
    status: { type: String, enum: ['active', 'closed'], default: 'active' },
    notes: { type: String, trim: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

budgetSchema.index({ department: 1, financialYear: 1 });

module.exports = mongoose.model('Budget', budgetSchema);
