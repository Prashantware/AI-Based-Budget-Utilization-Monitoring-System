const mongoose = require('mongoose');

const CATEGORIES = [
  'Salaries & Wages',
  'Capital Works',
  'Grants & Subsidies',
  'Procurement',
  'Maintenance',
  'Administrative',
  'Other',
];

const expenditureSchema = new mongoose.Schema(
  {
    budget: { type: mongoose.Schema.Types.ObjectId, ref: 'Budget', required: true, index: true },
    department: { type: mongoose.Schema.Types.ObjectId, ref: 'Department', required: true, index: true },
    amount: { type: Number, required: true, min: 0.01 }, // Rs. crore
    category: { type: String, enum: CATEGORIES, required: true },
    date: { type: Date, required: true },
    description: { type: String, trim: true, maxlength: 300 },
    vendor: { type: String, trim: true },
    documentRef: { type: String, trim: true }, // voucher / sanction order number
    document: {
      filename: String,
      originalName: String,
      mimetype: String,
      size: Number,
    },
    recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

expenditureSchema.statics.CATEGORIES = CATEGORIES;

module.exports = mongoose.model('Expenditure', expenditureSchema);
