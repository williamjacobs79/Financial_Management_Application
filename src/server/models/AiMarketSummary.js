const mongoose = require('mongoose');

const aiMarketSummarySchema = new mongoose.Schema(
  {
    date: { type: String, index: true },
    marketSummary: String,
    buys: [
      {
        ticker: String,
        reason: String,
      },
    ],
    holds: [
      {
        ticker: String,
        reason: String,
      },
    ],
    sells: [
      {
        ticker: String,
        reason: String,
      },
    ],
    rawModelOutput: String,
    createdAt: { type: Date, default: Date.now },
  },
  { collection: "ai_market_summaries" }
);

aiMarketSummarySchema.index({ date: 1 }, { unique: true });

const AiMarketSummary =
  mongoose.models.AiMarketSummary ||
  mongoose.model("AiMarketSummary", aiMarketSummarySchema);

module.exports = AiMarketSummary;
