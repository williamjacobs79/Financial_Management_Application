// External Imports
const express = require('express');
const User = require('./models/User');
const Portfolio = require('./models/Portfolio');
const mongoose = require('mongoose');

// Yahoo Finance Setup
const YahooFinance = require('yahoo-finance2').default;
const yahooFinance = new YahooFinance({ 
  suppressNotices: ['yahooSurvey', 'ripHistorical'],
  validation: false
});

const router = express.Router();

// Checks if user has access to portfolio (owner or shared with permission)
// Returns: { hasAccess: boolean, canEdit: boolean, portfolio: Portfolio | null }
async function checkPortfolioAccess(userId, portfolioId, requireEdit = false) {
  try {
    if (!mongoose.Types.ObjectId.isValid(portfolioId)) {
      return { hasAccess: false, canEdit: false, portfolio: null };
    }

    const portfolio = await Portfolio.findById(portfolioId);
    if (!portfolio) {
      return { hasAccess: false, canEdit: false, portfolio: null };
    }

    // Check if user is owner
    if (portfolio.ownerId.toString() === userId) {
      return { hasAccess: true, canEdit: true, portfolio };
    }

    // Check if user has shared access
    const sharedAccess = portfolio.sharedWith.find(
      share => share.userId.toString() === userId
    );

    if (sharedAccess) {
      const canEdit = sharedAccess.permission === 'edit';
      if (requireEdit && !canEdit) {
        return { hasAccess: false, canEdit: false, portfolio: null };
      }
      return { hasAccess: true, canEdit, portfolio };
    }

    return { hasAccess: false, canEdit: false, portfolio: null };
  } catch (err) {
    console.error('Portfolio access check error:', err);
    return { hasAccess: false, canEdit: false, portfolio: null };
  }
}

// Gets the current market price for a symbol
async function getCurrentPrice(symbol) {
  try {
    const quote = await yahooFinance.quote(symbol);
    
    // Return null if quote or price is missing
    if (!quote || !quote.regularMarketPrice) {
      console.warn(`No price found for ${symbol}`);
      return null;
    }

    return quote.regularMarketPrice;
  } catch (err) {
    console.error(`Error fetching price for ${symbol}:`, err.message);
    return null;
  }
}

// Gets company information including price, name, and description
async function getCompanyInfo(symbol) {
  try {
    const quote = await yahooFinance.quote(symbol);
    
    // Return null if quote or price is missing
    if (!quote || !quote.regularMarketPrice) {
      console.warn(`No quote found for ${symbol}`);
      return null;
    }

    // Extract and format company information
    return {
      price: quote.regularMarketPrice,
      name: quote.longName || quote.shortName || quote.displayName || symbol,
      description: quote.longBusinessSummary || null,
    };
  } catch (err) {
    console.error(`Error fetching company info for ${symbol}:`, err.message);
    return null;
  }
}

// Gets the most recent trading day for a symbol
async function getMostRecentTradingDay(symbol) {
  try {
    // Set up date range (last 7 days to today)
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    const todayStr = today.toISOString().split('T')[0];
    const startDate = new Date(today);
    startDate.setDate(startDate.getDate() - 7);
    const endDate = new Date(today);
    endDate.setDate(endDate.getDate() + 1);
    
    try {
      // Fetch recent trading data
      const data = await yahooFinance.chart(symbol, {
        period1: startDate,
        period2: endDate,
        interval: "1d",
      });
      
      // Find most recent trading day with valid data (sort descending)
      if (data && data.quotes && data.quotes.length > 0) {
        const tradingDays = data.quotes
          .filter(q => q.close !== null && q.close !== undefined)
          .map(q => new Date(q.date))
          .sort((a, b) => b - a);
        
        if (tradingDays.length > 0) {
          const mostRecent = tradingDays[0];
          mostRecent.setHours(0, 0, 0, 0);
          return mostRecent;
        }
      }
    } catch (err) {
      console.warn(`Could not fetch trading day data for ${symbol}, using today:`, err.message);
    }
    
    // Fallback to today if data fetch fails
    return today;
  } catch (err) {
    console.error(`Error getting most recent trading day for ${symbol}:`, err.message);
    return new Date();
  }
}


// List Portfolios | GET /api/portfolio/list | Protected: Yes | Input: none (userId from JWT)
// Output: { portfolios: [{ id: string, name: string, holdingsCount: number, cashBalance: number, createdAt: Date }] } | Errors: 404 (user not found), 500 (server error)
router.get('/list', async (req, res) => {
  try {
    // Find user and validate
    const user = await User.findById(req.userId);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Fetch portfolios owned by user
    const portfolios = await Portfolio.find({ ownerId: req.userId });

    // Format portfolio list with summary data
    const formattedPortfolios = portfolios.map(p => ({
      id: p._id.toString(),
      name: p.name,
      holdingsCount: p.holdings?.length || 0,
      cashBalance: p.cashBalance || 0,
      createdAt: p.createdAt,
    }));

    res.json({ portfolios: formattedPortfolios });
  } catch (err) {
    console.error('List portfolios error:', err);
    res.status(500).json({ message: 'Error fetching portfolios' });
  }
});

// Create Portfolio | POST /api/portfolio/create | Protected: Yes | Input: { name: string }
// Output: { message: string, portfolio: { id: string, name: string, holdings: [], cashBalance: number } } | Errors: 400 (invalid name), 404 (user not found), 409 (portfolio name exists), 500 (server error)
router.post('/create', async (req, res) => {
  try {
    // Parse and validate portfolio name
    const { name } = req.body;

    if (!name || typeof name !== 'string' || name.trim().length === 0) {
      return res.status(400).json({ message: 'Portfolio name is required' });
    }

    // Find user and validate
    const user = await User.findById(req.userId);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Check for duplicate portfolio name (case-insensitive) for this user
    const existingPortfolio = await Portfolio.findOne({
      ownerId: req.userId,
      name: { $regex: new RegExp(`^${name.trim()}$`, 'i') }
    });

    if (existingPortfolio) {
      return res.status(409).json({ message: 'Portfolio with this name already exists' });
    }

    // Create new portfolio
    const newPortfolio = new Portfolio({
      ownerId: req.userId,
      name: name.trim(),
      holdings: [],
      cashBalance: 0,
      sharedWith: [],
    });

    await newPortfolio.save();

    res.status(201).json({
      message: 'Portfolio created successfully',
      portfolio: {
        id: newPortfolio._id.toString(),
        name: newPortfolio.name,
        holdings: [],
        cashBalance: newPortfolio.cashBalance,
      },
    });
  } catch (err) {
    console.error('Create portfolio error:', err);
    res.status(500).json({ message: 'Error creating portfolio' });
  }
});

// Delete Portfolio | DELETE /api/portfolio/:portfolioId | Protected: Yes | Input: portfolioId (URL param)
// Output: { message: string } | Errors: 400 (invalid portfolio ID), 403 (not owner), 404 (user/portfolio not found), 500 (server error)
router.delete('/:portfolioId', async (req, res) => {
  try {
    // Parse and validate portfolio ID
    const { portfolioId } = req.params;

    // Check if user is owner (only owners can delete)
    const access = await checkPortfolioAccess(req.userId, portfolioId, false);
    if (!access.hasAccess || access.portfolio.ownerId.toString() !== req.userId) {
      return res.status(403).json({ message: 'Only portfolio owner can delete' });
    }

    await Portfolio.findByIdAndDelete(portfolioId);

    res.json({ message: 'Portfolio deleted successfully' });
  } catch (err) {
    console.error('Delete portfolio error:', err);
    res.status(500).json({ message: 'Error deleting portfolio' });
  }
});

// Rename Portfolio | PATCH /api/portfolio/:portfolioId/rename | Protected: Yes | Input: portfolioId (URL param), { name: string }
// Output: { message: string, portfolio: { id: string, name: string } } | Errors: 400 (invalid name/portfolio ID), 403 (not owner), 404 (user/portfolio not found), 409 (name exists), 500 (server error)
router.patch('/:portfolioId/rename', async (req, res) => {
  try {
    // Parse and validate parameters
    const { portfolioId } = req.params;
    const { name } = req.body;

    if (!name || typeof name !== 'string' || name.trim().length === 0) {
      return res.status(400).json({ message: 'Portfolio name is required' });
    }

    // Check if user is owner (only owners can rename)
    const access = await checkPortfolioAccess(req.userId, portfolioId, false);
    if (!access.hasAccess || !access.portfolio) {
      return res.status(404).json({ message: 'Portfolio not found' });
    }
    if (access.portfolio.ownerId.toString() !== req.userId) {
      return res.status(403).json({ message: 'Only portfolio owner can rename' });
    }

    // Check for duplicate name (excluding current portfolio) for this user
    const existingPortfolio = await Portfolio.findOne({
      ownerId: req.userId,
      _id: { $ne: portfolioId },
      name: { $regex: new RegExp(`^${name.trim()}$`, 'i') }
    });

    if (existingPortfolio) {
      return res.status(409).json({ message: 'Portfolio with this name already exists' });
    }

    // Update name and save
    access.portfolio.name = name.trim();
    await access.portfolio.save();

    res.json({
      message: 'Portfolio renamed successfully',
      portfolio: {
        id: access.portfolio._id.toString(),
        name: access.portfolio.name,
      },
    });
  } catch (err) {
    console.error('Rename portfolio error:', err);
    res.status(500).json({ message: 'Error renaming portfolio' });
  }
});

// Update Cash Balance | PATCH /api/portfolio/:portfolioId/cash | Protected: Yes | Input: portfolioId (URL param), { cashBalance: number }
// Output: { message: string, cashBalance: number } | Errors: 400 (invalid cash balance/portfolio ID), 403 (no edit access), 404 (user/portfolio not found), 500 (server error)
router.patch('/:portfolioId/cash', async (req, res) => {
  try {
    // Parse and validate parameters
    const { portfolioId } = req.params;
    const { cashBalance } = req.body;

    if (cashBalance == null || isNaN(cashBalance) || cashBalance < 0) {
      return res.status(400).json({ message: 'Valid cash balance (>= 0) is required' });
    }

    // Check if user has edit access
    const access = await checkPortfolioAccess(req.userId, portfolioId, true);
    if (!access.hasAccess || !access.canEdit || !access.portfolio) {
      return res.status(access.portfolio ? 403 : 404).json({ 
        message: access.portfolio ? 'You do not have permission to edit this portfolio' : 'Portfolio not found' 
      });
    }

    // Update cash balance and save
    access.portfolio.cashBalance = parseFloat(cashBalance);
    await access.portfolio.save();

    res.json({
      message: 'Cash balance updated successfully',
      cashBalance: access.portfolio.cashBalance,
    });
  } catch (err) {
    console.error('Update cash balance error:', err);
    res.status(500).json({ message: 'Error updating cash balance' });
  }
});

// Get Aggregated Portfolio | GET /api/portfolio/aggregated | Protected: Yes | Input: none (userId from JWT) 
// Output: { name: string, holdings: Array, cashBalance: number, totalValue: number, totalGainLoss: number, totalGainLossPercent: number } | Errors: 404 (user not found), 500 (server error)
router.get('/aggregated', async (req, res) => {
  try {
    // Find user and validate
    const user = await User.findById(req.userId);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Fetch all portfolios owned by user
    const portfolios = await Portfolio.find({ ownerId: req.userId });
    
    const allHoldingsMap = new Map();
    let totalCashBalance = 0;

    // Collect all holdings and transactions from all portfolios
    for (const portfolio of portfolios) {
      totalCashBalance += portfolio.cashBalance || 0;
      
      const holdings = portfolio.holdings || [];
      for (const holding of holdings) {
        const symbol = holding.symbol.toUpperCase();
        
        // Initialize aggregated holding if first occurrence
        if (!allHoldingsMap.has(symbol)) {
          allHoldingsMap.set(symbol, {
            symbol,
            transactions: [],
            addedAt: holding.addedAt,
          });
        }
        
        const aggregated = allHoldingsMap.get(symbol);
        
        // Merge transactions (or create from old format)
        if (holding.transactions && holding.transactions.length > 0) {
          aggregated.transactions.push(...holding.transactions);
        } else {
          aggregated.transactions.push({
            date: holding.purchaseDate || holding.addedAt || new Date(),
            shares: holding.shares,
            price: holding.averageCost,
          });
        }
        
        // Track earliest addedAt date
        if (holding.addedAt < aggregated.addedAt) {
          aggregated.addedAt = holding.addedAt;
        }
      }
    }

    // Calculate aggregated values and enrich with company info
    const allHoldings = Array.from(allHoldingsMap.values());
    const enrichedHoldings = await Promise.all(
      allHoldings.map(async (holding) => {
        // Calculate totals from all transactions
        let totalShares = 0;
        let totalCost = 0;
        let earliestDate = null;
        let latestDate = null;
        
        holding.transactions.forEach(tx => {
          totalShares += tx.shares;
          totalCost += tx.shares * tx.price;
          const txDate = new Date(tx.date);
          if (!earliestDate || txDate < earliestDate) {
            earliestDate = txDate;
          }
          if (!latestDate || txDate > latestDate) {
            latestDate = txDate;
          }
        });
        
        // Calculate weighted average cost
        const averageCost = totalShares > 0 ? totalCost / totalShares : 0;
        
        // Fetch current market data
        const companyInfo = await getCompanyInfo(holding.symbol);
        const currentPrice = companyInfo ? companyInfo.price : 0;
        const marketValue = currentPrice ? currentPrice * totalShares : 0;
        const totalCostValue = averageCost * totalShares;

        // Determine date range for purchase dates
        const earliestDateFinal = earliestDate || holding.addedAt || new Date();
        const latestDateFinal = latestDate || earliestDate || holding.addedAt || new Date();
        
        return {
          symbol: holding.symbol,
          companyName: companyInfo ? companyInfo.name : holding.symbol,
          description: companyInfo ? companyInfo.description : null,
          shares: totalShares,
          averageCost,
          currentPrice: currentPrice || 0,
          marketValue,
          totalCost: totalCostValue,
          purchaseDate: earliestDateFinal ? earliestDateFinal.toISOString() : null,
          purchaseDateRange: {
            earliest: earliestDateFinal ? earliestDateFinal.toISOString() : null,
            latest: latestDateFinal ? latestDateFinal.toISOString() : null,
          },
          transactions: (holding.transactions || []).map(tx => ({
            date: tx.date ? new Date(tx.date).toISOString() : null,
            shares: tx.shares,
            price: tx.price,
          })),
          addedAt: holding.addedAt ? holding.addedAt.toISOString() : null,
        };
      })
    );

    // Calculate aggregated portfolio totals
    const totalValue = enrichedHoldings.reduce((sum, h) => sum + h.marketValue, 0);
    const totalCost = enrichedHoldings.reduce((sum, h) => sum + h.totalCost, 0);
    const totalGainLoss = totalValue - totalCost;
    const totalGainLossPercent = totalCost > 0 ? (totalGainLoss / totalCost) * 100 : 0;

    res.json({
      name: 'All Portfolios',
      holdings: enrichedHoldings,
      cashBalance: totalCashBalance,
      totalValue,
      totalGainLoss,
      totalGainLossPercent,
    });
  } catch (err) {
    console.error('Aggregated portfolio fetch error:', err);
    res.status(500).json({ message: 'Error fetching aggregated portfolio' });
  }
});

// Get Portfolio | GET /api/portfolio/:portfolioId | Protected: Yes | Input: portfolioId (URL param)
// Output: { id: string, name: string, holdings: Array, cashBalance: number, totalValue: number, totalGainLoss: number, totalGainLossPercent: number }
// Errors: 400 (invalid portfolio ID), 403 (no access), 404 (user/portfolio not found), 500 (server error)
router.get('/:portfolioId', async (req, res) => {
  try {
    // Parse and validate portfolio ID
    const { portfolioId } = req.params;

    // Check if user has access (owner or shared)
    const access = await checkPortfolioAccess(req.userId, portfolioId, false);
    if (!access.hasAccess || !access.portfolio) {
      return res.status(404).json({ message: 'Portfolio not found' });
    }

    const portfolio = access.portfolio;

    // Enrich holdings with current market data
    const holdings = portfolio.holdings || [];
    const enrichedHoldings = await Promise.all(
      holdings.map(async (holding) => {
        // Fetch current market data
        const companyInfo = await getCompanyInfo(holding.symbol);
        const currentPrice = companyInfo ? companyInfo.price : 0;
        const marketValue = currentPrice ? currentPrice * holding.shares : 0;
        const totalCost = holding.averageCost * holding.shares;

        // Calculate purchase date range from transactions
        let earliestDate = holding.purchaseDate || holding.addedAt;
        let latestDate = holding.purchaseDate || holding.addedAt;
        
        if (holding.transactions && holding.transactions.length > 0) {
          const dates = holding.transactions.map(tx => new Date(tx.date));
          earliestDate = new Date(Math.min(...dates));
          latestDate = new Date(Math.max(...dates));
        }

        return {
          symbol: holding.symbol,
          companyName: companyInfo ? companyInfo.name : holding.symbol,
          description: companyInfo ? companyInfo.description : null,
          shares: holding.shares,
          averageCost: holding.averageCost,
          currentPrice: currentPrice || 0,
          marketValue,
          totalCost,
          purchaseDate: earliestDate ? earliestDate.toISOString() : null,
          purchaseDateRange: {
            earliest: earliestDate ? earliestDate.toISOString() : null,
            latest: latestDate ? latestDate.toISOString() : null,
          },
          transactions: (holding.transactions || []).map(tx => ({
            date: tx.date ? new Date(tx.date).toISOString() : null,
            shares: tx.shares,
            price: tx.price,
          })),
          addedAt: holding.addedAt ? holding.addedAt.toISOString() : null,
        };
      })
    );

    // Calculate portfolio totals
    const totalValue = enrichedHoldings.reduce((sum, h) => sum + h.marketValue, 0);
    const totalCost = enrichedHoldings.reduce((sum, h) => sum + h.totalCost, 0);
    const totalGainLoss = totalValue - totalCost;
    const totalGainLossPercent = totalCost > 0 ? (totalGainLoss / totalCost) * 100 : 0;

    res.json({
      id: portfolio._id.toString(),
      name: portfolio.name,
      holdings: enrichedHoldings,
      cashBalance: portfolio.cashBalance || 0,
      totalValue,
      totalGainLoss,
      totalGainLossPercent,
    });
  } catch (err) {
    console.error('Portfolio fetch error:', err);
    res.status(500).json({ message: 'Error fetching portfolio' });
  }
});

// Add Holding | POST /api/portfolio/:portfolioId/add | Protected: Yes | Input: portfolioId (URL param), { symbol: string, shares: number, averageCost: number, purchaseDate: string (optional) }
// Output: { message: string } | Errors: 400 (invalid input, invalid symbol, invalid date, insufficient cash), 403 (no edit access), 404 (user/portfolio not found), 500 (server error)
router.post('/:portfolioId/add', async (req, res) => {
  try {
    // Parse and validate input parameters
    const { portfolioId } = req.params;
    const { symbol, shares, averageCost, purchaseDate } = req.body;

    if (!symbol || !shares || !averageCost) {
      return res.status(400).json({ message: 'symbol, shares, and averageCost are required' });
    }

    if (shares <= 0 || averageCost <= 0) {
      return res.status(400).json({ message: 'shares and averageCost must be positive' });
    }

    // Check if user has edit access
    const access = await checkPortfolioAccess(req.userId, portfolioId, true);
    if (!access.hasAccess || !access.canEdit || !access.portfolio) {
      return res.status(access.portfolio ? 403 : 404).json({ 
        message: access.portfolio ? 'You do not have permission to edit this portfolio' : 'Portfolio not found' 
      });
    }

    const portfolio = access.portfolio;

    // Validate symbol exists
    const normalizedSymbol = symbol.toUpperCase().trim();
    const currentPrice = await getCurrentPrice(normalizedSymbol);
    
    if (currentPrice === null) {
      return res.status(400).json({ 
        message: `Invalid symbol: "${normalizedSymbol}" does not exist or is not available. Please enter a valid stock or ETF symbol.` 
      });
    }

    // Validate purchase date if provided
    if (purchaseDate) {
      const purchaseDateObj = new Date(purchaseDate);
      if (isNaN(purchaseDateObj.getTime())) {
        return res.status(400).json({ message: 'Invalid purchase date format' });
      }

      // Check date is not in the future
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      purchaseDateObj.setHours(0, 0, 0, 0);
      
      if (purchaseDateObj > today) {
        return res.status(400).json({ 
          message: 'Purchase date cannot be in the future. Please select a date on or before today.' 
        });
      }

      // Check date is not after most recent trading day
      const mostRecentTradingDay = await getMostRecentTradingDay(normalizedSymbol);
      mostRecentTradingDay.setHours(0, 0, 0, 0);
      
      if (purchaseDateObj > mostRecentTradingDay) {
        const tradingDayStr = mostRecentTradingDay.toISOString().split('T')[0];
        return res.status(400).json({ 
          message: `Purchase date cannot be after the most recent trading day (${tradingDayStr}). Please select a valid trading day.` 
        });
      }

      // Verify date is an actual trading day
      try {
        const startDate = new Date(purchaseDateObj);
        startDate.setDate(startDate.getDate() - 7);
        const endDate = new Date(purchaseDateObj);
        endDate.setDate(endDate.getDate() + 7);

        const data = await yahooFinance.chart(normalizedSymbol, {
          period1: startDate,
          period2: endDate,
          interval: "1d",
        });

        if (!data || !data.quotes || data.quotes.length === 0) {
          return res.status(400).json({ 
            message: `No trading data available for ${normalizedSymbol} around ${purchaseDate}. Please select a valid trading day.` 
          });
        }

        // Check for exact date match
        const purchaseDateStr = purchaseDateObj.toISOString().split('T')[0];
        const exactDateMatch = data.quotes.find(q => {
          if (!q.close && q.close !== 0) return false;
          const quoteDateStr = new Date(q.date).toISOString().split('T')[0];
          return quoteDateStr === purchaseDateStr;
        });

        // If no exact match, find closest and return error
        if (!exactDateMatch) {
          let closestQuote = null;
          let minDiff = Infinity;
          const targetTimestamp = purchaseDateObj.getTime();

          for (const quote of data.quotes) {
            if (quote.close === null && quote.close !== 0) continue;
            const quoteDate = new Date(quote.date);
            const diff = Math.abs(quoteDate.getTime() - targetTimestamp);
            if (diff < minDiff) {
              minDiff = diff;
              closestQuote = quote;
            }
          }

          if (closestQuote) {
            const closestDateStr = new Date(closestQuote.date).toISOString().split('T')[0];
            return res.status(400).json({ 
              message: `${purchaseDateStr} is not a trading day for ${normalizedSymbol}. The closest trading day is ${closestDateStr}. Please select a valid trading day.` 
            });
          } else {
            return res.status(400).json({ 
              message: `${purchaseDateStr} is not a trading day for ${normalizedSymbol}. Please select a valid trading day.` 
            });
          }
        }
      } catch (err) {
        console.error(`Error validating trading day for ${normalizedSymbol} on ${purchaseDate}:`, err.message);
        return res.status(400).json({ 
          message: `Unable to verify if ${purchaseDate} is a trading day for ${normalizedSymbol}. Please select a valid trading day.` 
        });
      }
    }

    // Initialize holdings array if needed
    if (!portfolio.holdings) {
      portfolio.holdings = [];
    }

    // Check if holding already exists
    const existingHoldingIndex = portfolio.holdings.findIndex(
      (h) => h.symbol.toUpperCase() === normalizedSymbol
    );

    // Validate sufficient cash
    const purchaseCost = shares * averageCost;
    
    const currentCashBalance = portfolio.cashBalance || 0;
    if (purchaseCost > currentCashBalance) {
      return res.status(400).json({ 
        message: `Insufficient cash. Required: ${purchaseCost.toFixed(2)}, Available: ${currentCashBalance.toFixed(2)}` 
      });
    }

    // Create new transaction
    const purchaseDateObj = purchaseDate ? new Date(purchaseDate) : new Date();
    const newTransaction = {
      date: purchaseDateObj,
      shares,
      price: averageCost,
    };

    // Add to existing holding or create new one
    if (existingHoldingIndex !== -1) {
      // Update existing holding
      const existingHolding = portfolio.holdings[existingHoldingIndex];
      
      // Migrate old format if needed
      if (!existingHolding.transactions || existingHolding.transactions.length === 0) {
        existingHolding.transactions = [{
          date: existingHolding.purchaseDate || existingHolding.addedAt || new Date(),
          shares: existingHolding.shares,
          price: existingHolding.averageCost,
        }];
      }
      
      // Add new transaction
      existingHolding.transactions.push(newTransaction);
      
      // Recalculate aggregated values from all transactions
      let totalShares = 0;
      let totalCost = 0;
      let earliestDate = null;
      let latestDate = null;
      
      existingHolding.transactions.forEach(tx => {
        totalShares += tx.shares;
        totalCost += tx.shares * tx.price;
        const txDate = new Date(tx.date);
        if (!earliestDate || txDate < earliestDate) {
          earliestDate = txDate;
        }
        if (!latestDate || txDate > latestDate) {
          latestDate = txDate;
        }
      });
      
      // Update holding with new weighted average
      const newAverageCost = totalCost / totalShares;
      
      portfolio.holdings[existingHoldingIndex].shares = totalShares;
      portfolio.holdings[existingHoldingIndex].averageCost = newAverageCost;
      portfolio.holdings[existingHoldingIndex].purchaseDate = earliestDate;
    } else {
      // Create new holding
      const newHolding = {
        symbol: normalizedSymbol,
        shares,
        averageCost,
        purchaseDate: purchaseDateObj,
        transactions: [newTransaction],
      };
      
      portfolio.holdings.push(newHolding);
    }

    // Deduct purchase cost from cash balance
    portfolio.cashBalance = currentCashBalance - purchaseCost;

    await portfolio.save();

    res.json({
      message: 'Holding added successfully',
    });
  } catch (err) {
    console.error('Add holding error:', err);
    res.status(500).json({ message: 'Error adding holding' });
  }
});

// Remove Holding | DELETE /api/portfolio/:portfolioId/remove/:symbol | Protected: Yes | Input: portfolioId, symbol (URL params) 
// Output: { message: string } | Errors: 400 (invalid portfolio ID), 403 (no edit access), 404 (user/portfolio/holding not found), 500 (server error)
router.delete('/:portfolioId/remove/:symbol', async (req, res) => {
  try {
    // Parse and validate parameters
    const { portfolioId, symbol } = req.params;

    // Check if user has edit access
    const access = await checkPortfolioAccess(req.userId, portfolioId, true);
    if (!access.hasAccess || !access.canEdit || !access.portfolio) {
      return res.status(access.portfolio ? 403 : 404).json({ 
        message: access.portfolio ? 'You do not have permission to edit this portfolio' : 'Portfolio not found' 
      });
    }

    const portfolio = access.portfolio;

    if (!portfolio.holdings || portfolio.holdings.length === 0) {
      return res.status(404).json({ message: 'No holdings found' });
    }

    // Remove holding by symbol (case-insensitive)
    const initialLength = portfolio.holdings.length;
    portfolio.holdings = portfolio.holdings.filter(
      (h) => h.symbol.toUpperCase() !== symbol.toUpperCase()
    );

    // Check if holding was actually removed
    if (portfolio.holdings.length === initialLength) {
      return res.status(404).json({ message: 'Holding not found' });
    }

    await portfolio.save();

    res.json({
      message: 'Holding removed successfully',
    });
  } catch (err) {
    console.error('Remove holding error:', err);
    res.status(500).json({ message: 'Error removing holding' });
  }
});

module.exports = router;
