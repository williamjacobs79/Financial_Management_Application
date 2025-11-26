// Imports
import { useState, useEffect } from "react";
import "./PortfolioEditPage.css";

// Mini chart component: displays a 1-month price history line chart for a stock symbol
function MiniChart({ symbol }) {
  const [chartData, setChartData] = useState(null);
  const [loading, setLoading] = useState(true);

  // Fetch 1-month price history when symbol changes
  useEffect(() => {
    async function fetchChartData() {
      try {
        const res = await fetch(`/api/research/history/${symbol}?range=1M`);
        if (res.ok) {
          const data = await res.json();
          if (data.points && data.points.length > 0) {
            setChartData(data.points);
          }
        }
      } catch (err) {
        console.error("Chart data error:", err);
      } finally {
        setLoading(false);
      }
    }
    fetchChartData();
  }, [symbol]);

  // Don't render if still loading or no data
  if (loading || !chartData || chartData.length === 0) {
    return null;
  }

  // Extract closing prices and calculate min/max for scaling
  const prices = chartData.map(p => p.close).filter(p => p != null);
  if (prices.length === 0) return null;

  const minPrice = Math.min(...prices);
  const maxPrice = Math.max(...prices);
  const range = maxPrice - minPrice || 1;
  const width = 120;
  const height = 40;
  const padding = 4;

  // Convert prices to SVG path coordinates (scaled to fit chart dimensions)
  const points = prices.map((price, index) => {
    const x = padding + (index / (prices.length - 1)) * (width - padding * 2);
    const y = padding + height - padding * 2 - ((price - minPrice) / range) * (height - padding * 2);
    return `${x},${y}`;
  }).join(" ");

  // Determine line color: green if price increased, red if decreased
  const isPositive = prices[prices.length - 1] >= prices[0];
  const lineColor = isPositive ? "#10b981" : "#ef4444";

  return (
    <div className="mini-chart">
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
        <polyline
          points={points}
          fill="none"
          stroke={lineColor}
          strokeWidth="1.5"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    </div>
  );
}

export default function PortfolioEditPage() {
  // Portfolio list and selection state
  const [portfolios, setPortfolios] = useState([]);
  const [selectedPortfolioId, setSelectedPortfolioId] = useState(null);
  const [selectedPortfolio, setSelectedPortfolio] = useState(null);
  const [holdings, setHoldings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Form state for adding new holding
  const [showAddForm, setShowAddForm] = useState(false);
  const [newHolding, setNewHolding] = useState({
    symbol: "",
    shares: "",
    averageCost: "",
    purchaseDate: new Date().toISOString().split('T')[0], // Default to today
  });
  const [validatedSymbol, setValidatedSymbol] = useState(null); // { symbol, name, price } - set when symbol is confirmed valid
  const [validatingSymbol, setValidatingSymbol] = useState(false);
  const [symbolValidationError, setSymbolValidationError] = useState("");
  const [historicalPriceData, setHistoricalPriceData] = useState(null); // { price, high, low, date } - for purchase date validation
  const [loadingHistoricalPrice, setLoadingHistoricalPrice] = useState(false);
  const [priceError, setPriceError] = useState("");

  // Portfolio management state
  const [showCreatePortfolio, setShowCreatePortfolio] = useState(false);
  const [portfolioSelectorCollapsed, setPortfolioSelectorCollapsed] = useState(false);
  const [newPortfolioName, setNewPortfolioName] = useState("");
  const [editingPortfolioId, setEditingPortfolioId] = useState(null);
  const [editingPortfolioName, setEditingPortfolioName] = useState("");
  const [editingCashBalance, setEditingCashBalance] = useState(false);
  const [cashBalanceInput, setCashBalanceInput] = useState("");

  // Load all portfolios on mount
  useEffect(() => {
    loadPortfolios();
  }, []);

  // Load selected portfolio's holdings when selection changes
  useEffect(() => {
    if (selectedPortfolioId) {
      loadPortfolio(selectedPortfolioId);
    } else {
      setHoldings([]);
      setSelectedPortfolio(null);
    }
  }, [selectedPortfolioId]);

  // Debounced symbol validation: waits 500ms after user stops typing before validating
  useEffect(() => {
    const symbol = newHolding.symbol.trim().toUpperCase();
    
    if (!symbol) {
      setValidatedSymbol(null);
      setSymbolValidationError("");
      return;
    }

    // Debounce validation
    const timeoutId = setTimeout(async () => {
      await validateSymbol(symbol);
    }, 500); // Wait 500ms after user stops typing

    return () => clearTimeout(timeoutId);
  }, [newHolding.symbol]);

  // Fetches all portfolios for the user and auto-selects the first one if available
  async function loadPortfolios() {
    try {
      setLoading(true);
      setError("");
      const token = localStorage.getItem("token");

      const res = await fetch("/api/portfolio/list", {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok) {
        throw new Error("Failed to load portfolios");
      }

      const data = await res.json();
      setPortfolios(data.portfolios || []);

      // Auto-select first portfolio if available
      if (data.portfolios && data.portfolios.length > 0 && !selectedPortfolioId) {
        setSelectedPortfolioId(data.portfolios[0].id);
      }
    } catch (err) {
      console.error("Portfolios error:", err);
      setError("Unable to load portfolios.");
      setPortfolios([]);
    } finally {
      setLoading(false);
    }
  }

  // Fetches detailed data for a specific portfolio including all holdings
  async function loadPortfolio(portfolioId) {
    try {
      setError("");
      const token = localStorage.getItem("token");

      const res = await fetch(`/api/portfolio/${portfolioId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok) {
        throw new Error("Failed to load portfolio");
      }

      const data = await res.json();
      setSelectedPortfolio(data);
      setHoldings(data.holdings || []);
    } catch (err) {
      console.error("Portfolio error:", err);
      setError("Unable to load portfolio data.");
      setHoldings([]);
      setSelectedPortfolio(null);
    }
  }

  // Creates a new portfolio with the given name and auto-selects it
  async function handleCreatePortfolio(e) {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (!newPortfolioName.trim()) {
      setError("Portfolio name is required");
      return;
    }

    const token = localStorage.getItem("token");

    try {
      const res = await fetch("/api/portfolio/create", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ name: newPortfolioName.trim() }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.message || "Failed to create portfolio");
      }

      setSuccess(`Successfully created portfolio "${newPortfolioName.trim()}"!`);
      setNewPortfolioName("");
      setShowCreatePortfolio(false);
      await loadPortfolios();
      // Select the newly created portfolio
      if (data.portfolio) {
        setSelectedPortfolioId(data.portfolio.id);
      }
    } catch (err) {
      console.error("Create portfolio error:", err);
      setError(err.message);
    }
  }

  // Deletes a portfolio after confirmation, clears selection if it was selected
  async function handleDeletePortfolio(portfolioId, portfolioName) {
    if (!confirm(`Are you sure you want to delete "${portfolioName}"? This action cannot be undone.`)) {
      return;
    }

    setError("");
    setSuccess("");
    const token = localStorage.getItem("token");

    try {
      const res = await fetch(`/api/portfolio/${portfolioId}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.message || "Failed to delete portfolio");
      }

      setSuccess(`Successfully deleted portfolio "${portfolioName}"!`);
      
      // If deleted portfolio was selected, clear selection
      if (selectedPortfolioId === portfolioId) {
        setSelectedPortfolioId(null);
        setHoldings([]);
        setSelectedPortfolio(null);
      }
      
      await loadPortfolios();
    } catch (err) {
      console.error("Delete portfolio error:", err);
      setError(err.message);
    }
  }

  // Renames a portfolio and reloads the portfolio list
  async function handleRenamePortfolio(portfolioId, newName) {
    if (!newName.trim()) {
      setError("Portfolio name is required");
      return;
    }

    setError("");
    setSuccess("");
    const token = localStorage.getItem("token");

    try {
      const res = await fetch(`/api/portfolio/${portfolioId}/rename`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ name: newName.trim() }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.message || "Failed to rename portfolio");
      }

      setSuccess(`Successfully renamed portfolio to "${newName.trim()}"!`);
      setEditingPortfolioId(null);
      setEditingPortfolioName("");
      await loadPortfolios();
      // Reload current portfolio if it was renamed
      if (selectedPortfolioId === portfolioId) {
        await loadPortfolio(portfolioId);
      }
    } catch (err) {
      console.error("Rename portfolio error:", err);
      setError(err.message);
    }
  }

  // For adding a new holding to a portfolio
  async function handleAddHolding(e) {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (!selectedPortfolioId) {
      setError("Please select a portfolio first");
      return;
    }

    // Validate that symbol has been confirmed as valid
    const symbol = newHolding.symbol.trim().toUpperCase();
    if (!symbol) {
      setError("Please enter a stock symbol");
      return;
    }

    if (!validatedSymbol || validatedSymbol.symbol !== symbol) {
      setError("Please wait for symbol validation to complete. The symbol must be confirmed as valid before adding.");
      return;
    }

    if (symbolValidationError) {
      setError(`Invalid symbol: ${symbolValidationError}. Please enter a valid stock or ETF symbol.`);
      return;
    }

    // Validate purchase date is not in the future
    if (newHolding.purchaseDate) {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const purchaseDate = new Date(newHolding.purchaseDate);
      purchaseDate.setHours(0, 0, 0, 0);
      
      if (purchaseDate > today) {
        setError("Purchase date cannot be in the future. Please select a date on or before today.");
        return;
      }
    }

    // Validate price is within bounds if historical data exists
    if (historicalPriceData && newHolding.averageCost) {
      const price = parseFloat(newHolding.averageCost);
      const { low, high } = historicalPriceData;
      if (low != null && price < low) {
        setError(`Price cannot be below the daily low of ${formatCurrency(low)} for ${newHolding.purchaseDate}`);
        return;
      }
      if (high != null && price > high) {
        setError(`Price cannot be above the daily high of ${formatCurrency(high)} for ${newHolding.purchaseDate}`);
        return;
      }
    }

    if (priceError) {
      setError(priceError);
      return;
    }

    const token = localStorage.getItem("token");

    try {
      const res = await fetch(`/api/portfolio/${selectedPortfolioId}/add`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          symbol: newHolding.symbol.toUpperCase(),
          shares: parseFloat(newHolding.shares),
          averageCost: parseFloat(newHolding.averageCost),
          purchaseDate: newHolding.purchaseDate,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.message || "Failed to add holding");
      }

      setSuccess(`Successfully added ${newHolding.symbol.toUpperCase()} to your portfolio!`);
      setNewHolding({ symbol: "", shares: "", averageCost: "", purchaseDate: new Date().toISOString().split('T')[0] });
      setValidatedSymbol(null);
      setSymbolValidationError("");
      setHistoricalPriceData(null);
      setPriceError("");
      setShowAddForm(false);
      await loadPortfolio(selectedPortfolioId);
    } catch (err) {
      console.error("Add holding error:", err);
      setError(err.message);
    }
  }

  // Removes a holding from a portfolio (all transactions of that portfolio)
  async function handleRemoveHolding(symbol) {
    if (!confirm(`Are you sure you want to remove ${symbol} from your portfolio?`)) {
      return;
    }

    setError("");
    setSuccess("");
    const token = localStorage.getItem("token");

    try {
      const res = await fetch(`/api/portfolio/${selectedPortfolioId}/remove/${symbol}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.message || "Failed to remove holding");
      }

      setSuccess(`Successfully removed ${symbol} from your portfolio!`);
      await loadPortfolio(selectedPortfolioId);
    } catch (err) {
      console.error("Remove holding error:", err);
      setError(err.message);
    }
  }

  // Validates stock symbol via API and auto-fills price (current or historical based on purchase date)
  async function validateSymbol(symbol) {
    if (!symbol) {
      setValidatedSymbol(null);
      setSymbolValidationError("");
      return;
    }

    setValidatingSymbol(true);
    setSymbolValidationError("");
    setValidatedSymbol(null);

    try {
      const res = await fetch(`/api/research/quote/${symbol}`);
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.message || "Symbol not found");
      }

      if (data.price == null) {
        throw new Error("No price data available for this symbol");
      }

      // Symbol is valid
      setValidatedSymbol({
        symbol: data.symbol,
        name: data.name || symbol,
        price: data.price,
      });

      // Auto-fill average cost with current market price only if purchase date is today or not set
      // If purchase date is in the past, we'll fetch historical price instead
      const today = new Date().toISOString().split('T')[0];
      const purchaseDate = newHolding.purchaseDate || today;
      
      if (purchaseDate === today) {
        // Use current price for today
        setNewHolding((prev) => ({
          ...prev,
          averageCost: data.price.toFixed(2),
        }));
      } else {
        // Fetch historical price for the purchase date
        await fetchHistoricalPrice(data.symbol, purchaseDate);
      }
    } catch (err) {
      console.error("Symbol validation error:", err);
      setSymbolValidationError(err.message || "Invalid symbol");
      setValidatedSymbol(null);
      // Clear average cost if symbol is invalid
      setNewHolding((prev) => ({
        ...prev,
        averageCost: "",
      }));
    } finally {
      setValidatingSymbol(false);
    }
  }

  // Fetches historical price data for a specific date and auto-fills the price field
  async function fetchHistoricalPrice(symbol, date) {
    if (!symbol || !date) return;

    // Validate date is not in the future
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const selectedDate = new Date(date);
    selectedDate.setHours(0, 0, 0, 0);
    
    if (selectedDate > today) {
      setPriceError("Purchase date cannot be in the future. Please select a date on or before today.");
      setHistoricalPriceData(null);
      setLoadingHistoricalPrice(false);
      return;
    }

    setLoadingHistoricalPrice(true);
    setPriceError("");
    setHistoricalPriceData(null);

    try {
      const res = await fetch(`/api/research/price/${symbol}?date=${date}`);
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.message || "Failed to fetch historical price");
      }

      if (data.price == null) {
        throw new Error("No price data available for this date. This may not be a trading day.");
      }

      setHistoricalPriceData({
        price: data.price,
        high: data.high,
        low: data.low,
        date: data.date,
      });

      // Auto-fill average cost with historical price
      setNewHolding((prev) => ({
        ...prev,
        averageCost: data.price.toFixed(2),
      }));
    } catch (err) {
      console.error("Historical price error:", err);
      setPriceError(err.message || "Unable to fetch price for this date. Please select a valid trading day.");
      setHistoricalPriceData(null);
    } finally {
      setLoadingHistoricalPrice(false);
    }
  }

  // Handles purchase date change: validates date and fetches historical price if symbol is validated
  async function handlePurchaseDateChange(date) {
    // Validate date is not in the future
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const selectedDate = new Date(date);
    selectedDate.setHours(0, 0, 0, 0);
    
    if (selectedDate > today) {
      setPriceError("Purchase date cannot be in the future. Please select a date on or before today.");
      return;
    }

    setPriceError("");
    setNewHolding((prev) => ({
      ...prev,
      purchaseDate: date,
    }));

    // If symbol is validated, fetch historical price for the new date
    if (validatedSymbol && date) {
      await fetchHistoricalPrice(validatedSymbol.symbol, date);
    }
  }

  // Validates price input against daily high/low bounds and updates form state
  function handlePriceChange(price) {
    const numPrice = parseFloat(price);
    
    if (isNaN(numPrice)) {
      setNewHolding((prev) => ({
        ...prev,
        averageCost: price,
      }));
      setPriceError("");
      return;
    }

    // Validate price is within min/max bounds if historical data exists
    if (historicalPriceData) {
      const { low, high } = historicalPriceData;
      if (low != null && numPrice < low) {
        setPriceError(`Price cannot be below the daily low of ${formatCurrency(low)}`);
      } else if (high != null && numPrice > high) {
        setPriceError(`Price cannot be above the daily high of ${formatCurrency(high)}`);
      } else {
        setPriceError("");
      }
    }

    setNewHolding((prev) => ({
      ...prev,
      averageCost: price,
    }));
  }

  // Updates the cash balance for the selected portfolio
  async function handleUpdateCashBalance(e) {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (!selectedPortfolioId) {
      setError("Please select a portfolio first");
      return;
    }

    const cashBalance = parseFloat(cashBalanceInput);
    if (isNaN(cashBalance) || cashBalance < 0) {
      setError("Please enter a valid cash balance (>= 0)");
      return;
    }

    const token = localStorage.getItem("token");

    try {
      const res = await fetch(`/api/portfolio/${selectedPortfolioId}/cash`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ cashBalance }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.message || "Failed to update cash balance");
      }

      setSuccess(`Successfully updated cash balance to ${formatCurrency(cashBalance)}!`);
      setEditingCashBalance(false);
      setCashBalanceInput("");
      await loadPortfolio(selectedPortfolioId);
    } catch (err) {
      console.error("Update cash balance error:", err);
      setError(err.message);
    }
  }

  // Formats a number as USD currency
  function formatCurrency(value) {
    if (value == null || isNaN(value)) return "$0.00";
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
    }).format(value);
  }

  // Show loading state while fetching portfolios
  if (loading) {
    return (
      <div className="portfolio-edit-page">
        <div className="portfolio-edit-container">
          <p className="loading-text">Loading your portfolios...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="portfolio-edit-page">
      <div className="portfolio-edit-container">
        {/* Page header with title and subtitle */}
        <div className="page-header">
          <div>
            <h1 className="page-title">Edit Portfolio</h1>
            <p className="page-subtitle">Manage your holdings and positions</p>
          </div>
        </div>

        {/* Portfolio Selector: Collapsible section to create, select, rename, and delete portfolios */}
        <div className="portfolio-selector-card">
          <div className="portfolio-selector-header">
            <div className="portfolio-selector-title-row">
              <h2 className="card-title">Select Portfolio</h2>
              <button
                className="collapse-toggle-btn"
                onClick={() => setPortfolioSelectorCollapsed(!portfolioSelectorCollapsed)}
                title={portfolioSelectorCollapsed ? "Expand" : "Collapse"}
              >
                {portfolioSelectorCollapsed ? "▼" : "▲"}
              </button>
            </div>
            <button
              className="create-portfolio-btn"
              onClick={() => {
                setShowCreatePortfolio(!showCreatePortfolio);
                setNewPortfolioName("");
              }}
            >
              {showCreatePortfolio ? "Cancel" : "+ New Portfolio"}
            </button>
          </div>

          {/* Create Portfolio Form */}
          {showCreatePortfolio && !portfolioSelectorCollapsed && (
            <form onSubmit={handleCreatePortfolio} className="create-portfolio-form">
              <input
                type="text"
                placeholder="Enter portfolio name"
                value={newPortfolioName}
                onChange={(e) => setNewPortfolioName(e.target.value)}
                className="portfolio-name-input"
                autoFocus
              />
              <button type="submit" className="submit-portfolio-btn">
                Create
              </button>
            </form>
          )}

          {/* Portfolio List */}
          {!portfolioSelectorCollapsed && (
          <div className="portfolios-list">
            {portfolios.length === 0 ? (
              <div className="empty-state">
                <p>No portfolios yet. Create your first portfolio to get started.</p>
              </div>
            ) : (
              portfolios.map((portfolio) => (
                <div
                  key={portfolio.id}
                  className={`portfolio-item ${selectedPortfolioId === portfolio.id ? "portfolio-item--active" : ""}`}
                >
                  {editingPortfolioId === portfolio.id ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        handleRenamePortfolio(portfolio.id, editingPortfolioName);
                      }}
                      className="portfolio-edit-form"
                    >
                      <input
                        type="text"
                        value={editingPortfolioName}
                        onChange={(e) => setEditingPortfolioName(e.target.value)}
                        className="portfolio-name-input"
                        autoFocus
                      />
                      <button type="submit" className="save-portfolio-btn">Save</button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPortfolioId(null);
                          setEditingPortfolioName("");
                        }}
                        className="cancel-portfolio-btn"
                      >
                        Cancel
                      </button>
                    </form>
                  ) : (
                    <>
                      <div
                        className="portfolio-item-content"
                        onClick={() => setSelectedPortfolioId(portfolio.id)}
                      >
                        <div className="portfolio-item-name">{portfolio.name}</div>
                        <div className="portfolio-item-meta">
                          {portfolio.holdingsCount} holdings • {formatCurrency(portfolio.cashBalance)} cash
                        </div>
                      </div>
                      <div className="portfolio-item-actions">
                        <button
                          className="portfolio-action-btn"
                          onClick={() => {
                            setEditingPortfolioId(portfolio.id);
                            setEditingPortfolioName(portfolio.name);
                          }}
                          title="Rename"
                        >
                          ✏️
                        </button>
                        <button
                          className="portfolio-action-btn"
                          onClick={() => handleDeletePortfolio(portfolio.id, portfolio.name)}
                          title="Delete"
                        >
                          🗑️
                        </button>
                      </div>
                    </>
                  )}
                </div>
              ))
            )}
          </div>
          )}
        </div>

        {/* Error and success message alerts */}
        {error && <div className="alert alert-error">{error}</div>}
        {success && <div className="alert alert-success">{success}</div>}

        {/* Holdings Section: Only shown when a portfolio is selected */}
        {/* Displays portfolio name, cash balance (editable), and add holding button */}
        {selectedPortfolioId && selectedPortfolio && (
          <>
            <div className="selected-portfolio-header">
              <div>
                <h2 className="card-title">{selectedPortfolio.name}</h2>
                {!editingCashBalance ? (
                  <div className="cash-balance-display">
                    <span className="cash-balance-label">Cash Balance:</span>
                    <span className="cash-balance-value">{formatCurrency(selectedPortfolio.cashBalance || 0)}</span>
                    <button
                      className="edit-cash-btn"
                      onClick={() => {
                        setEditingCashBalance(true);
                        setCashBalanceInput(selectedPortfolio.cashBalance?.toString() || "0");
                      }}
                    >
                      Edit
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleUpdateCashBalance} className="cash-balance-edit-form">
                    <label htmlFor="cashBalance" className="cash-balance-label">Cash Balance:</label>
                    <input
                      id="cashBalance"
                      type="number"
                      step="0.01"
                      min="0"
                      value={cashBalanceInput}
                      onChange={(e) => setCashBalanceInput(e.target.value)}
                      className="cash-balance-input"
                      autoFocus
                    />
                    <button type="submit" className="save-cash-btn">Save</button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingCashBalance(false);
                        setCashBalanceInput("");
                      }}
                      className="cancel-cash-btn"
                    >
                      Cancel
                    </button>
                  </form>
                )}
              </div>
              <button
                className="add-holding-btn"
                onClick={() => {
                  if (showAddForm) {
                    // Reset form state when closing
                    setNewHolding({ symbol: "", shares: "", averageCost: "", purchaseDate: new Date().toISOString().split('T')[0] });
                    setValidatedSymbol(null);
                    setSymbolValidationError("");
                    setHistoricalPriceData(null);
                    setPriceError("");
                  }
                  setShowAddForm(!showAddForm);
                }}
              >
                {showAddForm ? "Cancel" : "+ Add Holding"}
              </button>
            </div>

            {/* Add Holding Form: Form to add a new stock/ETF to the portfolio */}
            {/* Includes symbol validation, purchase date selection, shares, and price (auto-filled from historical data) */}
            {showAddForm && (
              <div className="add-form-card">
                <h3 className="form-title">Add New Holding</h3>
                <form onSubmit={handleAddHolding} className="add-form">
                  <div className="form-group">
                    <label htmlFor="symbol">Stock Symbol</label>
                    <input
                      id="symbol"
                      type="text"
                      placeholder="e.g., AAPL"
                      value={newHolding.symbol}
                      onChange={(e) =>
                        setNewHolding({ ...newHolding, symbol: e.target.value })
                      }
                      required
                      className={`form-input ${validatedSymbol ? "form-input--valid" : ""} ${symbolValidationError ? "form-input--error" : ""}`}
                    />
                    {validatingSymbol && (
                      <div className="symbol-validation-status">
                        <span className="validation-text">Validating symbol...</span>
                      </div>
                    )}
                    {validatedSymbol && (
                      <div className="symbol-validation-status symbol-validation-status--valid">
                        <span className="validation-text">
                          ✓ {validatedSymbol.name} - Current Price: {formatCurrency(validatedSymbol.price)}
                        </span>
                      </div>
                    )}
                    {symbolValidationError && (
                      <div className="symbol-validation-status symbol-validation-status--error">
                        <span className="validation-text">✗ {symbolValidationError}</span>
                      </div>
                    )}
                  </div>

                  <div className="form-group">
                    <label htmlFor="purchaseDate">Purchase Date</label>
                    <input
                      id="purchaseDate"
                      type="date"
                      value={newHolding.purchaseDate}
                      onChange={(e) => handlePurchaseDateChange(e.target.value)}
                      max={new Date().toISOString().split('T')[0]}
                      required
                      className="form-input"
                    />
                    {loadingHistoricalPrice && (
                      <div className="form-hint">Loading price for selected date...</div>
                    )}
                    {historicalPriceData && (
                      <div className="form-hint">
                        Price range for {historicalPriceData.date}: {formatCurrency(historicalPriceData.low)} - {formatCurrency(historicalPriceData.high)}
                      </div>
                    )}
                    {priceError && !loadingHistoricalPrice && (
                      <div className="symbol-validation-status symbol-validation-status--error">
                        <span className="validation-text">{priceError}</span>
                      </div>
                    )}
                  </div>

                  <div className="form-group">
                    <label htmlFor="shares">Number of Shares</label>
                    <input
                      id="shares"
                      type="number"
                      step="0.01"
                      placeholder="e.g., 10"
                      value={newHolding.shares}
                      onChange={(e) =>
                        setNewHolding({ ...newHolding, shares: e.target.value })
                      }
                      required
                      className="form-input"
                    />
                  </div>

                  <div className="form-group">
                    <label htmlFor="cost">Average Cost per Share</label>
                    <input
                      id="cost"
                      type="number"
                      step="0.01"
                      placeholder={historicalPriceData ? `Auto-filled: ${formatCurrency(historicalPriceData.price)}` : validatedSymbol ? `Auto-filled: ${formatCurrency(validatedSymbol.price)}` : "e.g., 150.00"}
                      value={newHolding.averageCost}
                      onChange={(e) => handlePriceChange(e.target.value)}
                      required
                      className={`form-input ${priceError ? "form-input--error" : ""}`}
                    />
                    {historicalPriceData && newHolding.averageCost && parseFloat(newHolding.averageCost) === historicalPriceData.price && (
                      <div className="form-hint">
                        Pre-filled with historical price for {historicalPriceData.date}
                      </div>
                    )}
                    {validatedSymbol && !historicalPriceData && newHolding.averageCost && parseFloat(newHolding.averageCost) === validatedSymbol.price && (
                      <div className="form-hint">
                        Pre-filled with current market price
                      </div>
                    )}
                  </div>

                  <button 
                    type="submit" 
                    className="submit-btn"
                    disabled={!validatedSymbol || validatingSymbol || !!symbolValidationError}
                  >
                    {validatingSymbol ? "Validating..." : "Add to Portfolio"}
                  </button>
                </form>
              </div>
            )}

            {/* Holdings List: Displays all holdings in the selected portfolio */}
            {/* Shows company name, symbol, shares, avg cost, purchase date range, current price, market value, and gain/loss */}
            {/* Each holding includes a mini chart and company description */}
            <div className="holdings-card">
              <h2 className="card-title">Holdings</h2>

              {holdings.length === 0 ? (
                <div className="empty-state">
                  <h3>No holdings yet</h3>
                  <p>Click "Add Holding" above to start building your portfolio.</p>
                </div>
              ) : (
                <div className="holdings-list">
                  {holdings.map((holding) => {
                    const gainLoss = holding.marketValue - holding.totalCost;
                    const gainLossPercent = ((gainLoss / holding.totalCost) * 100) || 0;
                    const isPositive = gainLoss >= 0;

                    return (
                      <div key={holding.symbol} className="holding-item">
                        <div className="holding-header">
                          <div className="holding-main-info">
                            <div className="holding-company-name">{holding.companyName || holding.symbol}</div>
                            <div className="holding-info-row">
                              {holding.description && (
                                <div className="holding-description">
                                  {holding.description.length > 150 
                                    ? `${holding.description.substring(0, 150)}...` 
                                    : holding.description}
                                </div>
                              )}
                              <MiniChart symbol={holding.symbol} />
                            </div>
                          </div>
                          <button
                            className="remove-btn"
                            onClick={() => handleRemoveHolding(holding.symbol)}
                          >
                            Remove
                          </button>
                        </div>

                        <div className="holding-details">
                          <div className="detail-group">
                            <span className="detail-label">Symbol:</span>
                            <span className="detail-value">{holding.symbol}</span>
                          </div>

                          <div className="detail-group">
                            <span className="detail-label">Shares:</span>
                            <span className="detail-value">{holding.shares}</span>
                          </div>

                          <div className="detail-group">
                            <span className="detail-label">Avg. Cost:</span>
                            <span className="detail-value">
                              {formatCurrency(holding.averageCost)}
                            </span>
                          </div>

                          <div className="detail-group">
                            <span className="detail-label">Purchase Date Range:</span>
                            <span className="detail-value">
                              {(() => {
                                if (holding.purchaseDateRange) {
                                  const earliest = new Date(holding.purchaseDateRange.earliest);
                                  const latest = new Date(holding.purchaseDateRange.latest);
                                  const earliestStr = earliest.toISOString().split('T')[0];
                                  const latestStr = latest.toISOString().split('T')[0];
                                  
                                  if (earliestStr === latestStr) {
                                    return earliest.toLocaleDateString('en-US', { 
                                      month: 'short', 
                                      day: 'numeric', 
                                      year: 'numeric' 
                                    });
                                  } else {
                                    return `${earliest.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} - ${latest.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`;
                                  }
                                } else if (holding.purchaseDate) {
                                  return new Date(holding.purchaseDate).toLocaleDateString('en-US', { 
                                    month: 'short', 
                                    day: 'numeric', 
                                    year: 'numeric' 
                                  });
                                }
                                return 'N/A';
                              })()}
                            </span>
                          </div>

                          <div className="detail-group">
                            <span className="detail-label">Current Price:</span>
                            <span className="detail-value">
                              {formatCurrency(holding.currentPrice)}
                            </span>
                          </div>

                          <div className="detail-group">
                            <span className="detail-label">Market Value:</span>
                            <span className="detail-value">
                              {formatCurrency(holding.marketValue)}
                            </span>
                          </div>

                          <div className="detail-group">
                            <span className="detail-label">Gain/Loss:</span>
                            <span className={`detail-value ${isPositive ? "positive" : "negative"}`}>
                              {formatCurrency(gainLoss)} ({isPositive ? "+" : ""}
                              {gainLossPercent.toFixed(2)}%)
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}

        {/* Empty state: Prompt to select a portfolio when none is selected but portfolios exist */}
        {!selectedPortfolioId && portfolios.length > 0 && (
          <div className="empty-state">
            <p>Select a portfolio from above to view and edit its holdings.</p>
          </div>
        )}
      </div>
    </div>
  );
}
