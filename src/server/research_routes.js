// External Imports
require("dotenv").config();
const express = require("express");
const mongoose = require("mongoose");
const OpenAI = require("openai");
const AiMarketSummary = require("./models/AiMarketSummary");

// Yahoo Finance Setup
const YahooFinance = require("yahoo-finance2").default;
const yahooFinance = new YahooFinance({ 
  suppressNotices: ['yahooSurvey', 'ripHistorical'],
  validation: false
});

// Setup Routes
const router = express.Router();

// OpenAI Setup
const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

if (!process.env.OPENAI_API_KEY) {
  console.warn("OPENAI_API_KEY is not set in .env");
}

// In-memory cache for API responses to reduce external API calls
// Structure: Map<key, { data: any, expiresAt: number }>
// Each entry stores the cached data and a timestamp when it expires
const cache = new Map();

// Background cleanup: removes expired cache entries every 5 minutes
// This prevents the cache from growing indefinitely with stale data
setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of cache.entries()) {
    if (now > entry.expiresAt) {
      cache.delete(key);
    }
  }
}, 5 * 60 * 1000);

// Fetches data with in-memory caching based on TTL (Time To Live)
// Parameters:
//   - cacheKey: unique string identifier for this cache entry
//   - ttlMs: cache duration in milliseconds (e.g., 60000 for 1 minute)
//   - fetcher: async function that fetches the data if cache miss/expired
// Returns: cached data if valid, otherwise fetches and caches new data
async function fetchWithCache(cacheKey, ttlMs, fetcher) {
  const now = Date.now();
  const entry = cache.get(cacheKey);

  // Return cached data if it exists and hasn't expired
  if (entry && now < entry.expiresAt) {
    return entry.data;
  }

  // Cache miss or expired: fetch new data
  const data = await fetcher();
  
  // Store in cache with expiration timestamp
  cache.set(cacheKey, {
    data,
    expiresAt: now + ttlMs,
  });

  return data;
}

// -------------------- ChatGPT Query --------------------

// Generates daily AI market snapshot with buy/hold/sell recommendations
async function getDailyMarketSnapshot() {
  const today = new Date().toISOString().slice(0, 10);

  // Check if snapshot already exists for today
  const existing = await AiMarketSummary.findOne({ date: today });
  if (existing) {
    return {
      date: existing.date,
      marketSummary: existing.marketSummary,
      buys: existing.buys,
      holds: existing.holds,
      sells: existing.sells,
    };
  }

  if (!process.env.OPENAI_API_KEY) {
    throw new Error("OPENAI_API_KEY is not set");
  }

  // Build prompt for AI market analysis
  const prompt = `
    You are a neutral financial educator summarizing global *equity* markets.

    Once per day, generate:
    1) A concise 1–2 sentence overview of the global equities market.
    2) Three large, widely-known stocks that are interesting BUY ideas right now, with a one-sentence rationale each.
    3) Three stocks that are good candidates to HOLD.
    4) Three stocks that are candidates to SELL or avoid for now.

    IMPORTANT:
    - This content is general and educational, NOT personalized advice.
    - Do NOT reference any specific user, portfolio, or goals.
    - Avoid extreme language. Use phrases like "may be attractive", "face headwinds", etc.
    - Use real, commonly traded tickers (US-listed where possible).
    - Keep each reason to one short sentence.

    Return ONLY valid JSON with exactly this shape:

    {
      "marketSummary": "<1–2 sentences>",
      "buys": [
        { "ticker": "AAPL", "reason": "<1 sentence>" },
        { "ticker": "...",   "reason": "<1 sentence>" },
        { "ticker": "...",   "reason": "<1 sentence>" }
      ],
      "holds": [
        { "ticker": "...", "reason": "<1 sentence>" },
        { "ticker": "...", "reason": "<1 sentence>" },
        { "ticker": "...", "reason": "<1 sentence>" }
      ],
      "sells": [
        { "ticker": "...", "reason": "<1 sentence>" },
        { "ticker": "...", "reason": "<1 sentence>" },
        { "ticker": "...", "reason": "<1 sentence>" }
      ]
    }
`.trim();

  // Call OpenAI API to generate market snapshot
  const resp = await openai.responses.create({
    model: "gpt-5.1",
    input: prompt,
  });

  let rawText = "";

  if (resp.output_text) {
    rawText = resp.output_text;
  } else if (Array.isArray(resp.output)) {
    rawText = resp.output
      .map((o) =>
        (o.content || [])
          .map((c) => (typeof c.text === "string" ? c.text : ""))
          .join(" ")
      )
      .join("\n");
  } else {
    console.error(
      "Unexpected OpenAI response shape:",
      JSON.stringify(resp, null, 2)
    );
    throw new Error("Unexpected OpenAI response format from model");
  }

  // Parse JSON response from AI
  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch (err) {
    console.error("Failed to parse AI JSON. Raw output:", rawText);
    throw new Error("Model output was not valid JSON");
  }

  // Normalize and validate buy/hold/sell lists (limit to 3 items each)
  const normalizeList = (arr) =>
    Array.isArray(arr)
      ? arr
          .slice(0, 3)
          .map((item) => ({
            ticker: String(item.ticker || "").toUpperCase().slice(0, 10),
            reason: String(item.reason || "").trim(),
          }))
          .filter((x) => x.ticker && x.reason)
      : [];

  // Save snapshot to database for today
  const doc = await AiMarketSummary.findOneAndUpdate(
    { date: today },
    {
      date: today,
      marketSummary: String(parsed.marketSummary || "").trim(),
      buys: normalizeList(parsed.buys),
      holds: normalizeList(parsed.holds),
      sells: normalizeList(parsed.sells),
      rawModelOutput: rawText,
    },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );

  return {
    date: doc.date,
    marketSummary: doc.marketSummary,
    buys: doc.buys,
    holds: doc.holds,
    sells: doc.sells,
  };
}

// Search Symbols | GET /api/research/search | Protected: No | Input: q (query param)
// Output: { query: string, count: number, results: [{ symbol: string, name: string, type: string, region: string, currency: string }] }
// Errors: 400 (missing query parameter), 500 (server error)
router.get("/search", async (req, res) => {
  try {
    // Parse and validate query parameter
    const q = (req.query.q || "").trim();
    if (!q) {
      return res.status(400).json({ message: "Query parameter q is required" });
    }

    // Fetch search results with 24-hour cache
    const cacheKey = `search:${q.toUpperCase()}`;
    const ttlMs = 24 * 60 * 60 * 1000;

    const raw = await fetchWithCache(cacheKey, ttlMs, () =>
      yahooFinance.search(q)
    );

    // Extract and format search results
    const quotes = Array.isArray(raw?.quotes) ? raw.quotes : [];

    const results = quotes.map((m) => ({
      symbol: m.symbol,
      name: m.shortname || m.longname || "",
      type: m.quoteType || "equity",
      region: m.exchDisp || "",
      currency: m.currency || "",
    }));

    res.json({ query: q, count: results.length, results });
  } catch (err) {
    console.error("Search error:", err.message);
    res.status(500).json({ message: "Error searching symbols" });
  }
});

// Get Stock Quote | GET /api/research/quote/:ticker | Protected: No | Input: ticker (URL param)
// Output: { symbol: string, name: string, price: number, change: number, changePercent: number, open: number, high: number, low: number, volume: number, previousClose: number, latestTradingDay: string, high52Week: number, low52Week: number }
// Errors: 400 (missing ticker), 404 (no quote data), 500 (server error)
router.get("/quote/:ticker", async (req, res) => {
  try {
    // Parse and validate ticker parameter
    const ticker = (req.params.ticker || "").trim().toUpperCase();
    if (!ticker) {
      return res.status(400).json({ message: "Ticker is required" });
    }

    // Fetch quote with 1-minute cache
    const cacheKey = `quote:${ticker}`;
    const ttlMs = 60 * 1000;

    const raw = await fetchWithCache(cacheKey, ttlMs, () =>
      yahooFinance.quote(ticker)
    );

    if (!raw || typeof raw.regularMarketPrice === "undefined") {
      return res.status(404).json({ message: `No quote data for ${ticker}` });
    }

    // Extract and format quote data
    const price = Number(raw.regularMarketPrice);
    const change =
      raw.regularMarketChange != null
        ? Number(raw.regularMarketChange)
        : null;
    const changePercent =
      raw.regularMarketChangePercent != null
        ? Number(raw.regularMarketChangePercent)
        : null;

    res.json({
      symbol: ticker,
      name: raw.longName || raw.shortName || raw.displayName || ticker,
      price: isNaN(price) ? null : price,
      change: isNaN(change) ? null : change,
      changePercent: isNaN(changePercent) ? null : changePercent,
      open:
        raw.regularMarketOpen != null
          ? Number(raw.regularMarketOpen)
          : null,
      high:
        raw.regularMarketDayHigh != null
          ? Number(raw.regularMarketDayHigh)
          : null,
      low:
        raw.regularMarketDayLow != null
          ? Number(raw.regularMarketDayLow)
          : null,
      volume:
        raw.regularMarketVolume != null
          ? Number(raw.regularMarketVolume)
          : null,
      previousClose:
        raw.regularMarketPreviousClose != null
          ? Number(raw.regularMarketPreviousClose)
          : null,
      latestTradingDay: raw.regularMarketTime
        ? new Date(raw.regularMarketTime * 1000)
            .toISOString()
            .slice(0, 10)
        : null,
      high52Week:
        raw.fiftyTwoWeekHigh != null
          ? Number(raw.fiftyTwoWeekHigh)
          : null,
      low52Week:
        raw.fiftyTwoWeekLow != null ? Number(raw.fiftyTwoWeekLow) : null,
    });
  } catch (err) {
    console.error("Quote error:", err.message);
    res.status(500).json({ message: "Error fetching quote" });
  }
});

// Get Historical Price | GET /api/research/price/:ticker | Protected: No | Input: ticker (URL param), date (query param, YYYY-MM-DD)
// Output: { symbol: string, date: string, price: number, high: number, low: number, open: number, volume: number } | Errors: 400 (missing/invalid ticker or date), 404 (no price data found), 500 (server error)
router.get("/price/:ticker", async (req, res) => {
  try {
    // Parse and validate parameters
    const ticker = req.params.ticker.toUpperCase();
    const dateStr = req.query.date;

    if (!ticker) {
      return res.status(400).json({ message: "Ticker is required" });
    }

    if (!dateStr) {
      return res.status(400).json({ message: "Date parameter is required (format: YYYY-MM-DD)" });
    }

    const targetDate = new Date(dateStr);
    if (isNaN(targetDate.getTime())) {
      return res.status(400).json({ message: "Invalid date format. Use YYYY-MM-DD" });
    }

    // Fetch data around target date (±7 days) to find closest trading day
    const startDate = new Date(targetDate);
    startDate.setDate(startDate.getDate() - 7);
    const endDate = new Date(targetDate);
    endDate.setDate(endDate.getDate() + 7);

    // Fetch historical data with 24-hour cache
    const cacheKey = `price:${ticker}:${dateStr}`;
    const ttlMs = 24 * 60 * 60 * 1000;

    const raw = await fetchWithCache(cacheKey, ttlMs, async () => {
      const data = await yahooFinance.chart(ticker, {
        period1: startDate,
        period2: endDate,
        interval: "1d",
      });

      if (!data || !data.quotes || data.quotes.length === 0) {
        return null;
      }

      // Find closest trading day to target date (prefer date on or before target)
      const targetTimestamp = targetDate.getTime();
      let closestQuote = null;
      let minDiff = Infinity;

      // First pass: find closest date on or before target
      for (const quote of data.quotes) {
        if (quote.close === null || quote.close === undefined) continue;
        
        const quoteDate = new Date(quote.date);
        const diff = Math.abs(quoteDate.getTime() - targetTimestamp);
        
        if (quoteDate <= targetDate && diff < minDiff) {
          minDiff = diff;
          closestQuote = quote;
        }
      }

      // Second pass: if no date before target, find closest overall
      if (!closestQuote) {
        for (const quote of data.quotes) {
          if (quote.close === null || quote.close === undefined) continue;
          
          const quoteDate = new Date(quote.date);
          const diff = Math.abs(quoteDate.getTime() - targetTimestamp);
          
          if (diff < minDiff) {
            minDiff = diff;
            closestQuote = quote;
          }
        }
      }

      return closestQuote;
    });

    if (!raw) {
      return res.status(404).json({ 
        message: `No price data found for ${ticker} around ${dateStr}` 
      });
    }

    // Extract and format price data
    const price = Number(raw.close);
    const high = raw.high != null ? Number(raw.high) : null;
    const low = raw.low != null ? Number(raw.low) : null;
    const open = raw.open != null ? Number(raw.open) : null;
    const volume = raw.volume != null ? Number(raw.volume) : null;
    const actualDate = raw.date ? new Date(raw.date).toISOString().slice(0, 10) : dateStr;

    res.json({
      symbol: ticker,
      date: actualDate,
      price: isNaN(price) ? null : price,
      high: high != null && !isNaN(high) ? high : null,
      low: low != null && !isNaN(low) ? low : null,
      open: open != null && !isNaN(open) ? open : null,
      volume: volume != null && !isNaN(volume) ? volume : null,
    });
  } catch (err) {
    console.error("Historical price error:", err.message);
    res.status(500).json({ message: "Error fetching historical price" });
  }
});

// Get Price History | GET /api/research/history/:ticker | Protected: No | Input: ticker (URL param), range (query param, optional: "1M", "3M", "6M", "1Y", default: "6M")
// Output: { symbol: string, range: string, points: [{ date: string, close: number }] } | Errors: 400 (missing ticker), 404 (no history data), 500 (server error)
router.get("/history/:ticker", async (req, res) => {
  try {
    // Parse and validate parameters
    const ticker = req.params.ticker.toUpperCase();
    const range = (req.query.range || "6M").toUpperCase();

    if (!ticker) {
      return res.status(400).json({ message: "Ticker is required" });
    }

    // Convert range to number of days
    let days;
    switch (range) {
      case "1M": days = 30; break;
      case "3M": days = 90; break;
      case "6M": days = 180; break;
      case "1Y": days = 365; break;
      default: days = 180;
    }

    // Calculate date range
    const now = new Date();
    const from = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);

    // Fetch historical chart data
    const data = await yahooFinance.chart(ticker, {
      period1: from,
      period2: now,
      interval: "1d",
    });

    if (!data || !data.quotes || data.quotes.length === 0) {
      return res.status(404).json({ message: `No history data for ${ticker}` });
    }

    // Format data for frontend (date and close price only)
    const points = data.quotes
      .filter(q => q.close !== null)
      .map(q => ({
        date: q.date.toISOString().slice(0, 10),
        close: q.close,
      }));

    return res.json({
      symbol: ticker,
      range,
      points,
    });

  } catch (err) {
    console.error("History error:", err);
    return res.status(500).json({ message: "Error fetching price history" });
  }
});

// Get Market Indices | GET /api/research/indices | Protected: No | Input: timeframe (query param, optional: "1D", "2D", "3D", "4D", "5D", default: "1D")
// Output: { indices: [{ symbol: string, name: string, price: number, change: number, changePercent: number }] } | Errors: 500 (server error)
router.get("/indices", async (req, res) => {
  try {
    // Parse query parameters
    const timeframe = req.query.timeframe || "1D";
    const indices = [
      { symbol: "SPY", name: "S&P 500 (SPY ETF)" },
      { symbol: "QQQ", name: "Nasdaq 100 (QQQ ETF)" },
      { symbol: "DIA", name: "Dow Jones (DIA ETF)" },
    ];

    const ttlMs = 60 * 1000;
    const results = [];

    // Map timeframe to number of days back
    const daysMap = { "1D": 1, "2D": 2, "3D": 3, "4D": 4, "5D": 5 };
    const daysBack = daysMap[timeframe] || 1;

    // Process each index
    for (const idx of indices) {
      // Fetch current quote with caching
      const cacheKey = `quote:${idx.symbol}`;
      const raw = await fetchWithCache(cacheKey, ttlMs, () =>
        yahooFinance.quote(idx.symbol)
      );

      const currentPrice =
        raw && raw.regularMarketPrice != null
          ? Number(raw.regularMarketPrice)
          : null;

      // For 1D, use built-in change percent from quote
      if (timeframe === "1D") {
        const change =
          raw && raw.regularMarketChange != null
            ? Number(raw.regularMarketChange)
            : null;
        const changePercent =
          raw && raw.regularMarketChangePercent != null
            ? Number(raw.regularMarketChangePercent)
            : null;

        results.push({
          symbol: idx.symbol,
          name: idx.name,
          price: currentPrice != null && !isNaN(currentPrice) ? currentPrice : null,
          change: change != null && !isNaN(change) ? change : null,
          changePercent:
            changePercent != null && !isNaN(changePercent)
              ? changePercent
              : null,
        });
      } else {
        // For 2D-5D, calculate change from historical data
        try {
          const histCacheKey = `hist:${idx.symbol}:${timeframe}:${daysBack}d`;
          const endDate = new Date();
          const startDate = new Date();
          // Fetch extra days to ensure we have enough trading days
          startDate.setDate(startDate.getDate() - Math.max(daysBack * 2 + 5, 10));

          // Fetch historical chart data with caching
          const chartData = await fetchWithCache(
            histCacheKey,
            ttlMs,
            () =>
              yahooFinance.chart(idx.symbol, {
                period1: startDate,
                period2: endDate,
                interval: "1d",
              })
          );

          // Find price from N trading days ago
          let oldPrice = null;
          if (chartData && chartData.quotes && Array.isArray(chartData.quotes)) {
            const validQuotes = chartData.quotes.filter(q => q.close != null && q.close !== undefined);
            
            // Get price from exactly N days back if available
            if (validQuotes.length >= daysBack + 1) {
              const targetIndex = validQuotes.length - 1 - daysBack;
              if (targetIndex >= 0 && targetIndex < validQuotes.length && validQuotes[targetIndex]) {
                oldPrice = Number(validQuotes[targetIndex].close);
              }
            } else if (validQuotes.length > 0) {
              // Fallback to oldest available price
              oldPrice = Number(validQuotes[0].close);
            }
          }

          // Calculate change and change percent
          let change = null;
          let changePercent = null;

          if (currentPrice != null && oldPrice != null) {
            change = currentPrice - oldPrice;
            changePercent = (change / oldPrice) * 100;
          }

          results.push({
            symbol: idx.symbol,
            name: idx.name,
            price: currentPrice != null && !isNaN(currentPrice) ? currentPrice : null,
            change: change != null && !isNaN(change) ? change : null,
            changePercent:
              changePercent != null && !isNaN(changePercent)
                ? changePercent
                : null,
          });
        } catch (histErr) {
          // On error, return current price without change data
          console.error(`Historical data error for ${idx.symbol}:`, histErr.message);
          results.push({
            symbol: idx.symbol,
            name: idx.name,
            price: currentPrice,
            change: null,
            changePercent: null,
          });
        }
      }
    }

    res.json({ indices: results });
  } catch (err) {
    console.error("Indices error:", err.message);
    res.status(500).json({ message: "Error fetching indices" });
  }
});

// -------------------- Movers Section --------------------

// List of symbols to track for top movers (stocks and ETFs)
const EXPANDED_UNIVERSE = [
  "AAPL", "MSFT", "GOOGL", "AMZN", "NVDA", "META", "TSLA", "BRK.B", "UNH", "XOM",
  "JNJ", "JPM", "V", "PG", "MA", "AVGO", "HD", "CVX", "MRK", "ABBV",
  "PEP", "COST", "ADBE", "WMT", "CRM", "TMO", "ACN", "CSCO", "NFLX", "AMD",
  "DIS", "PM", "LIN", "NKE", "ABT", "TXN", "DHR", "VZ", "CMCSA", "NEE",
  "RTX", "HON", "UPS", "QCOM", "AMGN", "T", "SPGI", "INTU", "AMAT", "DE",
  "BKNG", "LOW", "ADI", "SBUX", "GE", "ISRG", "PLD", "GILD", "C", "AXP",
  "BLK", "MDT", "ADP", "TJX", "ZTS", "REGN", "MMC", "PANW", "CDNS", "KLAC",
  "SNPS", "FTNT", "MCHP", "NXPI", "APH", "CTSH", "FAST", "ANSS", "PAYX", "WDAY",
  "INTC", "MU", "LRCX", "AMAT", "ON", "MPWR", "SWKS", "QRVO", "MRNA", "BIIB",
  "BA", "CAT", "GS", "IBM", "MCD", "NKE", "TRV", "UNH", "VZ", "WBA",
  "SPY", "QQQ", "IWM", "DIA", "VTI", "VOO", "VEA", "VWO", "AGG", "BND",
  "XLF", "XLK", "XLE", "XLV", "XLY", "XLI", "XLP", "XLB", "XLU", "XLC",
  "IWF", "IWD", "IWN", "IWO", "EFA", "EEM", "IEMG", "VGK", "VPL", "VXUS",
  "RIVN", "LCID", "F", "GM", "NIO", "XPEV", "LI", "SOFI", "HOOD", "PLTR",
  "RBLX", "COIN", "SQ", "PYPL", "SHOP", "ZM", "DOCU", "CRWD", "NET", "DDOG",
  "SNOW", "ZS", "OKTA", "TEAM", "NOW", "VEEV", "W", "ETSY", "ROKU", "PTON"
];

// Get Top Movers | GET /api/research/movers | Protected: No
// Input: type (query param, optional: "all", "equity", "etf", default: "all"), timeframe (query param, optional: "1D", "1W", "1M", "6M", "1Y", default: "1D"), limit (query param, optional, default: 5)
// Output: { type: string, timeframe: string, limit: number, universeSize: number, processedCount: number, gainers: Array, losers: Array } | Errors: 500 (server error)
router.get("/movers", async (req, res) => {
  try {
    // Parse query parameters
    const type = (req.query.type || "all").toLowerCase();
    const timeframe = req.query.timeframe || "1D";
    const limit = parseInt(req.query.limit, 10) || 5;
    const ttlMs = 60 * 1000;

    // Calculate date range based on timeframe
    const endDate = new Date();
    const startDate = new Date();
    
    switch (timeframe) {
      case "1D": 
        startDate.setDate(startDate.getDate() - 1);
        break;
      case "1W": 
        startDate.setDate(startDate.getDate() - 7);
        break;
      case "1M": 
        startDate.setDate(startDate.getDate() - 30);
        break;
      case "6M": 
        startDate.setDate(startDate.getDate() - 180);
        break;
      case "1Y": 
        startDate.setDate(startDate.getDate() - 365);
        break;
      default: 
        startDate.setDate(startDate.getDate() - 1);
    }

    const quotes = [];
    const etfCache = new Map(); // Cache ETF detection to avoid repeated checks

    // Process symbols in batches to avoid overwhelming the API
    const batchSize = 20;
    for (let i = 0; i < EXPANDED_UNIVERSE.length; i += batchSize) {
      const batch = EXPANDED_UNIVERSE.slice(i, i + batchSize);
      
      await Promise.all(batch.map(async (symbol) => {
        try {
          // Fetch current quote with caching
          const quoteCacheKey = `quote:${symbol}`;
          let currentQuote;
          try {
            currentQuote = await fetchWithCache(quoteCacheKey, ttlMs, () =>
              yahooFinance.quote(symbol)
            );
          } catch (quoteErr) {
            return;
          }

          if (!currentQuote || currentQuote.regularMarketPrice == null) {
            return;
          }

          const currentPrice = Number(currentQuote.regularMarketPrice);
          if (isNaN(currentPrice) || currentPrice <= 0) return;

          let changePercent = null;

          // For 1D, use built-in change percent from quote
          if (timeframe === "1D") {
            if (currentQuote.regularMarketChangePercent == null) {
              return;
            }
            changePercent = Number(currentQuote.regularMarketChangePercent);
            if (isNaN(changePercent)) return;
          } else {
            // For longer timeframes, calculate change from historical data
            try {
              const histCacheKey = `hist:${symbol}:${timeframe}:${startDate.toISOString().split('T')[0]}`;
              const chartData = await fetchWithCache(histCacheKey, ttlMs, () =>
                yahooFinance.chart(symbol, {
                  period1: startDate,
                  period2: endDate,
                  interval: "1d",
                })
              );

              if (!chartData || !chartData.quotes || !Array.isArray(chartData.quotes) || chartData.quotes.length === 0) {
                return;
              }

              // Get oldest valid price from historical data
              const validQuotes = chartData.quotes.filter(q => q.close != null && q.close !== undefined);
              if (validQuotes.length === 0) {
                return;
              }

              const oldPrice = Number(validQuotes[0].close);
              
              if (isNaN(oldPrice) || oldPrice <= 0) {
                return;
              }

              // Calculate percentage change
              changePercent = ((currentPrice - oldPrice) / oldPrice) * 100;
            } catch (histErr) {
              return;
            }
          }

          // Detect if symbol is an ETF (cache result to avoid repeated checks)
          let isEtf = false;
          if (etfCache.has(symbol)) {
            isEtf = etfCache.get(symbol);
          } else {
            isEtf = currentQuote.quoteType === 'ETF' || 
                    currentQuote.quoteType === 'MUTUALFUND' ||
                    (currentQuote.longName && (currentQuote.longName.includes('ETF') || currentQuote.longName.includes('Exchange Traded Fund')));
            etfCache.set(symbol, isEtf);
          }

          // Filter by type (equity/etf/all)
          if (type === "equity" && isEtf) return;
          if (type === "etf" && !isEtf) return;

          quotes.push({
            symbol,
            isEtf,
            price: currentPrice,
            changePercent,
          });
        } catch (err) {
          return;
        }
      }));
    }

    // Sort by change percent and extract top gainers/losers
    const sorted = quotes.sort((a, b) => b.changePercent - a.changePercent);
    const gainers = sorted.slice(0, limit);
    const losers = sorted.slice(-limit).reverse();

    res.json({ 
      type, 
      timeframe,
      limit, 
      universeSize: EXPANDED_UNIVERSE.length,
      processedCount: quotes.length,
      gainers, 
      losers,
    });
  } catch (err) {
    console.error("Movers error:", err.message);
    res.status(500).json({ message: "Error fetching movers" });
  }
});

// Get AI Market Insights | GET /api/research/ai-market | Protected: No | Input: none 
// Output: { date: string, marketSummary: string, buys: [{ ticker: string, reason: string }], holds: [{ ticker: string, reason: string }], sells: [{ ticker: string, reason: string }] } | Errors: 500 (server error, OpenAI API error)
router.get("/ai-market", async (_req, res) => {
  try {
    // Fetch or generate daily AI market snapshot
    const snapshot = await getDailyMarketSnapshot();
    res.json(snapshot);
  } catch (err) {
    console.error("AI market snapshot error:", err);
    res.status(500).json({
      message: err.message || "Error generating AI market insight.",
    });
  }
});

module.exports = router;
