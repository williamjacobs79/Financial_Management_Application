// Imports
import { useState, useEffect } from "react";
import "./HomePage.css";

export default function HomePage({ user }) {
  // Portfolio data state
  const [portfolio, setPortfolio] = useState(null);
  const [portfolios, setPortfolios] = useState([]);
  const [selectedPortfolioId, setSelectedPortfolioId] = useState(null); // null = "All Portfolios"
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Load all portfolios on mount
  useEffect(() => {
    loadPortfolios();
  }, []);

  // Load portfolio data when portfolios list or selection changes
  // Loads aggregated data by default (when selectedPortfolioId is null), or specific portfolio
  useEffect(() => {
    if (portfolios.length > 0) {
      // Load aggregated data by default (when selectedPortfolioId is null)
      if (selectedPortfolioId === null) {
        loadAggregatedPortfolio();
      } else {
        loadPortfolio(selectedPortfolioId);
      }
    } else if (portfolios.length === 0 && !loading) {
      // No portfolios, set empty state
      setPortfolio({
        name: "All Portfolios",
        holdings: [],
        totalValue: 0,
        totalGainLoss: 0,
        totalGainLossPercent: 0,
        cashBalance: 0,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [portfolios, selectedPortfolioId]);

  // Fetches all portfolios for the user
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
    } catch (err) {
      console.error("Portfolios error:", err);
      setError("Unable to load portfolios.");
      setPortfolios([]);
    } finally {
      setLoading(false);
    }
  }

  // Fetches aggregated portfolio data (sum of all portfolios)
  async function loadAggregatedPortfolio() {
    try {
      setError("");
      setLoading(true);
      const token = localStorage.getItem("token");
      
      const res = await fetch("/api/portfolio/aggregated", {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok) {
        throw new Error("Failed to load aggregated portfolio");
      }

      const data = await res.json();
      setPortfolio(data);
    } catch (err) {
      console.error("Aggregated portfolio error:", err);
      setError("Unable to load portfolio data.");
      setPortfolio({
        name: "All Portfolios",
        holdings: [],
        totalValue: 0,
        totalGainLoss: 0,
        totalGainLossPercent: 0,
        cashBalance: 0,
      });
    } finally {
      setLoading(false);
    }
  }

  // Fetches data for a specific portfolio
  async function loadPortfolio(portfolioId) {
    try {
      setError("");
      setLoading(true);
      const token = localStorage.getItem("token");
      
      const res = await fetch(`/api/portfolio/${portfolioId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok) {
        throw new Error("Failed to load portfolio");
      }

      const data = await res.json();
      setPortfolio(data);
    } catch (err) {
      console.error("Portfolio error:", err);
      setError("Unable to load portfolio data.");
      setPortfolio({
        holdings: [],
        totalValue: 0,
        totalGainLoss: 0,
        totalGainLossPercent: 0,
        cashBalance: 0,
      });
    } finally {
      setLoading(false);
    }
  }

  // Handles portfolio selection change from dropdown
  function handlePortfolioChange(portfolioId) {
    setSelectedPortfolioId(portfolioId);
  }

  // Formats a number as USD currency
  function formatCurrency(value) {
    if (value == null || isNaN(value)) return "$0.00";
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
    }).format(value);
  }

  // Formats a number as percentage with +/- sign
  function formatPercent(value) {
    if (value == null || isNaN(value)) return "0.00%";
    return `${value >= 0 ? "+" : ""}${value.toFixed(2)}%`;
  }

  if (loading) {
    return (
      <div className="home-page">
        <div className="home-container">
          <p className="loading-text">Loading your portfolio...</p>
        </div>
      </div>
    );
  }

  const totalValue = portfolio?.totalValue || 0;
  const totalGainLoss = portfolio?.totalGainLoss || 0;
  const totalGainLossPercent = portfolio?.totalGainLossPercent || 0;
  const holdings = portfolio?.holdings || [];

  return (
    <div className="home-page">
      <div className="home-container">
        <div className="home-header">
          <div>
            <h1 className="home-title">Welcome back, {user?.name || user?.email}!</h1>
            <p className="home-subtitle">
              {portfolio?.name ? `${portfolio.name} - Portfolio Overview` : "Here's your portfolio overview"}
            </p>
          </div>
          {portfolios.length > 0 && (
            <div className="portfolio-selector">
              <label htmlFor="portfolio-select" className="portfolio-select-label">
                View:
              </label>
              <select
                id="portfolio-select"
                value={selectedPortfolioId || "all"}
                onChange={(e) => handlePortfolioChange(e.target.value === "all" ? null : e.target.value)}
                className="portfolio-select"
              >
                <option value="all">All Portfolios</option>
                {portfolios.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {error && <p className="error-message">{error}</p>}

        {/* Portfolio Summary Cards */}
        <div className="summary-cards">
          <div className="summary-card summary-card--primary">
            <div className="summary-card-label">Total Portfolio Value</div>
            <div className="summary-card-value">{formatCurrency(totalValue)}</div>
          </div>

          <div className={`summary-card ${totalGainLoss >= 0 ? "summary-card--gain" : "summary-card--loss"}`}>
            <div className="summary-card-label">Total Gain/Loss</div>
            <div className="summary-card-value">
              {formatCurrency(totalGainLoss)}
              <span className="summary-card-percent">
                {formatPercent(totalGainLossPercent)}
              </span>
            </div>
          </div>

          <div className="summary-card">
            <div className="summary-card-label">Total Holdings</div>
            <div className="summary-card-value">{holdings.length}</div>
          </div>
        </div>

        {/* Holdings Table */}
        <div className="holdings-section">
          <h2 className="section-title">Your Holdings</h2>

          {portfolios.length === 0 ? (
            <div className="empty-state">
              <h3>No portfolios yet</h3>
              <p>Create your first portfolio in the Edit Portfolio page to start tracking your investments.</p>
            </div>
          ) : holdings.length === 0 ? (
            <div className="empty-state">
              <h3>No holdings yet</h3>
              <p>Add stocks to your portfolio to start tracking your investments.</p>
            </div>
          ) : (
            <div className="holdings-table-wrapper">
              <table className="holdings-table">
                <thead>
                  <tr>
                    <th>Symbol</th>
                    <th>Shares</th>
                    <th>Avg. Cost</th>
                    <th>Current Price</th>
                    <th>Market Value</th>
                    <th>Gain/Loss</th>
                    <th>Return %</th>
                  </tr>
                </thead>
                <tbody>
                  {holdings.map((holding) => {
                    const gainLoss = holding.marketValue - holding.totalCost;
                    const gainLossPercent = ((gainLoss / holding.totalCost) * 100) || 0;
                    const isPositive = gainLoss >= 0;

                    return (
                      <tr key={holding.symbol}>
                        <td className="holding-symbol">{holding.symbol}</td>
                        <td>{holding.shares}</td>
                        <td>{formatCurrency(holding.averageCost)}</td>
                        <td>{formatCurrency(holding.currentPrice)}</td>
                        <td>{formatCurrency(holding.marketValue)}</td>
                        <td className={isPositive ? "gain" : "loss"}>
                          {formatCurrency(gainLoss)}
                        </td>
                        <td className={isPositive ? "gain" : "loss"}>
                          {formatPercent(gainLossPercent)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Quick Stats */}
        <div className="quick-stats">
          <div className="stat-card">
            <div className="stat-content">
              <div className="stat-label">Cash Available</div>
              <div className="stat-value">{formatCurrency(portfolio?.cashBalance || 0)}</div>
            </div>
          </div>

          <div className="stat-card">
            <div className="stat-content">
              <div className="stat-label">Best Performer</div>
              <div className="stat-value">
                {holdings.length > 0 ? holdings[0]?.symbol || "N/A" : "N/A"}
              </div>
            </div>
          </div>

          <div className="stat-card">
            <div className="stat-content">
              <div className="stat-label">Diversification</div>
              <div className="stat-value">{holdings.length} stocks</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

