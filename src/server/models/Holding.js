const mongoose = require('mongoose');
const transactionSchema = require('./Transaction');

const holdingSchema = new mongoose.Schema({
  symbol: {
    type: String,
    required: true,
    uppercase: true,
    trim: true,
  },
  shares: {
    type: Number,
    required: true,
    min: 0,
  },
  averageCost: {
    type: Number,
    required: true,
    min: 0,
  },
  purchaseDate: {
    type: Date,
    default: Date.now,
  },
  transactions: [transactionSchema],
  addedAt: {
    type: Date,
    default: Date.now,
  },
});

module.exports = holdingSchema;
