const mongoose = require('mongoose');
const holdingSchema = require('./Holding');

const portfolioSchema = new mongoose.Schema({
  ownerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true,
  },
  name: {
    type: String,
    required: true,
    trim: true,
  },
  holdings: [holdingSchema],
  cashBalance: {
    type: Number,
    default: 0,
  },
  sharedWith: [{
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    permission: {
      type: String,
      enum: ['view', 'edit'],
      required: true,
    },
    sharedAt: {
      type: Date,
      default: Date.now,
    },
  }],
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

// Indexes for efficient queries
portfolioSchema.index({ ownerId: 1 });
portfolioSchema.index({ 'sharedWith.userId': 1 });

const Portfolio = mongoose.model('Portfolio', portfolioSchema);

module.exports = Portfolio;
