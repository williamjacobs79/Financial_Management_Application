// Imports
import React, { useEffect, useState, useMemo, useRef } from "react";
import "./ResearchPage.css";

export default function ResearchPage() {
  // Market indices state
  const [indices, setIndices] = useState([]);
  const [indicesLoading, setIndicesLoading] = useState(false);
  const [indicesError, setIndicesError] = useState("");
  const [indicesTimeframe, setIndicesTimeframe] = useState("1D");

  // Symbol search state
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState("");

  // Selected ticker and quote state
  const [selectedTicker, setSelectedTicker] = useState("AAPL");
  const [quote, setQuote] = useState(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState("");

  // Price history state
  const [range, setRange] = useState("6M");
  const [historyPoints, setHistoryPoints] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");

  // Top movers state
  const [moversType, setMoversType] = useState("all");
  const [moversTimeframe, setMoversTimeframe] = useState("1D");
  const [movers, setMovers] = useState({ gainers: [], losers: [] });
  const [moversLoading, setMoversLoading] = useState(false);
  const [moversError, setMoversError] = useState("");

  // AI market insights state
  const [aiMarket, setAiMarket] = useState(null);
  const [aiMarketLoading, setAiMarketLoading] = useState(false);
  const [aiMarketError, setAiMarketError] = useState("");

  // Chart interaction state
  const [hoveredPoint, setHoveredPoint] = useState(null);
  const chartRef = useRef(null);
  const rafRef = useRef(null);

  // Technical indicators toggle state
  const [indicators, setIndicators] = useState({
    percentChange: false,
    sma20: false,
    sma50: false,
    bollingerBands: false,
    trendLine: false
  });

  // Fetches JSON data from an API endpoint with error handling
  async function fetchJSON(url) {
    const res = await fetch(url);
    if (!res.ok) {
      const txt = await res.text();
      throw new Error(`${res.status} ${res.statusText}: ${txt}`);
    }
    return res.json();
  }

  // Loads market indices data for a given timeframe
  async function loadIndices(timeframe = "1D") {
    try {
      setIndicesLoading(true);
      setIndicesError("");
      const data = await fetchJSON(`/api/research/indices?timeframe=${timeframe}`);
      setIndices(data.indices || []);
    } catch (err) {
      console.error("Indices error:", err);
      setIndicesError("Unable to load indices right now.");
    } finally {
      setIndicesLoading(false);
    }
  }

  // Loads historical price data for a symbol
  async function loadHistory(symbol, newRange = range) {
    if (!symbol) return;
    try {
      setHistoryLoading(true);
      setHistoryError("");
      const data = await fetchJSON(
        `/api/research/history/${symbol}?range=${newRange}`
      );
      setHistoryPoints(data.points || []);
    } catch (err) {
      console.error("History error:", err);
      setHistoryPoints([]);
      setHistoryError("Could not load price history.");
    } finally {
      setHistoryLoading(false);
    }
  }

  // Loads quote and history data for a symbol
  async function loadQuoteAndHistory(symbol, newRange = range) {
    if (!symbol) return;
    setSelectedTicker(symbol);

    try {
      setQuoteLoading(true);
      setQuoteError("");
      const data = await fetchJSON(`/api/research/quote/${symbol}`);
      setQuote(data);
    } catch (err) {
      console.error("Quote error:", err);
      setQuote(null);
      setQuoteError("Could not load quote for this symbol.");
    } finally {
      setQuoteLoading(false);
    }

    await loadHistory(symbol, newRange);
  }

  // Loads top movers (gainers and losers) for a given type and timeframe
  async function loadMovers(type = moversType, timeframe = moversTimeframe) {
    try {
      setMoversLoading(true);
      setMoversError("");
      const data = await fetchJSON(
        `/api/research/movers?type=${encodeURIComponent(type)}&timeframe=${encodeURIComponent(timeframe)}&limit=5`
      );
      setMovers({
        gainers: data.gainers || [],
        losers: data.losers || [],
      });
    } catch (err) {
      console.error("Movers error:", err);
      setMovers({ gainers: [], losers: [] });
      setMoversError("Unable to load top movers.");
    } finally {
      setMoversLoading(false);
    }
  }

  // Loads AI-generated market snapshot
  async function loadAiMarketSnapshot() {
    try {
      setAiMarketLoading(true);
      setAiMarketError("");
      const data = await fetchJSON("/api/research/ai-market");
      setAiMarket(data);
    } catch (err) {
      console.error("AI market snapshot error:", err);
      setAiMarket(null);
      setAiMarketError("Unable to load AI insight right now.");
    } finally {
      setAiMarketLoading(false);
    }
  }

  // Handles symbol search form submission
  async function handleSearchSubmit(e) {
    e.preventDefault();
    if (!searchQuery.trim()) return;

    try {
      setSearchLoading(true);
      setSearchError("");
      const data = await fetchJSON(
        `/api/research/search?q=${encodeURIComponent(searchQuery.trim())}`
      );
      setSearchResults(data.results || []);
    } catch (err) {
      console.error("Search error:", err);
      setSearchResults([]);
      setSearchError("Unable to search symbols right now.");
    } finally {
      setSearchLoading(false);
    }
  }

  // Load initial data on component mount
  useEffect(() => {
    loadIndices(indicesTimeframe);
    loadQuoteAndHistory(selectedTicker, range);
    loadMovers("all");
    loadAiMarketSnapshot();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Reload indices when timeframe changes
  useEffect(() => {
    loadIndices(indicesTimeframe);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [indicesTimeframe]);

  // Reload history when range changes
  useEffect(() => {
    if (selectedTicker) {
      loadHistory(selectedTicker, range);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range]);

  // Reload movers when type or timeframe changes
  useEffect(() => {
    loadMovers(moversType, moversTimeframe);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moversType, moversTimeframe]);
  
  // Calculate technical indicators from price history
  const technicalData = useMemo(() => {
    if (!historyPoints || historyPoints.length === 0) return null;

    // Extract valid prices
    const prices = historyPoints.map(p => p.close).filter(v => v != null);
    if (prices.length === 0) return null;
    
    const firstPrice = prices[0];

    // Calculate percentage change from first price
    const percentChanges = prices.map(p => ((p - firstPrice) / firstPrice) * 100);

    // Calculate Simple Moving Average (SMA) for given period
    const calculateSMA = (period) => {
      return prices.map((_, idx) => {
        if (idx < period - 1) return null;
        const sum = prices.slice(idx - period + 1, idx + 1).reduce((a, b) => a + b, 0);
        return sum / period;
      });
    };

    // Calculate Bollinger Bands (SMA ± 2 standard deviations)
    const calculateBollingerBands = (period = 20) => {
      const sma = calculateSMA(period);
      return prices.map((price, idx) => {
        if (idx < period - 1) return null;
        const slice = prices.slice(idx - period + 1, idx + 1);
        const mean = sma[idx];
        const variance = slice.reduce((sum, p) => sum + Math.pow(p - mean, 2), 0) / period;
        const stdDev = Math.sqrt(variance);
        return {
          upper: mean + 2 * stdDev,
          middle: mean,
          lower: mean - 2 * stdDev
        };
      });
    };

    // Calculate linear regression trend line
    const calculateTrendLine = () => {
      const n = prices.length;
      const xValues = prices.map((_, i) => i);
      const sumX = xValues.reduce((a, b) => a + b, 0);
      const sumY = prices.reduce((a, b) => a + b, 0);
      const sumXY = xValues.reduce((sum, x, i) => sum + x * prices[i], 0);
      const sumX2 = xValues.reduce((sum, x) => sum + x * x, 0);
      
      const slope = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX);
      const intercept = (sumY - slope * sumX) / n;
      
      return xValues.map(x => slope * x + intercept);
    };

    return {
      percentChanges,
      sma20: calculateSMA(20),
      sma50: calculateSMA(50),
      bollingerBands: calculateBollingerBands(20),
      trendLine: calculateTrendLine()
    };
  }, [historyPoints]);


  // Calculate chart dimensions, scales, and data points
  const chartData = useMemo(() => {
    if (!historyPoints || historyPoints.length === 0) return null;

    // Chart dimensions and padding
    const width = 1000;
    const height = 400;
    const paddingLeft = 70;
    const paddingRight = 30;
    const paddingTop = 30;
    const paddingBottom = 50;

    // Extract valid closing prices
    const ys = historyPoints.map((p) => p.close).filter((v) => v != null);
    if (ys.length === 0) return null;

    // Determine Y-axis range including active technical indicators
    let allValues = [...ys];
    
    if (technicalData) {
      if (indicators.sma20 && technicalData.sma20) {
        allValues.push(...technicalData.sma20.filter(v => v !== null));
      }
      if (indicators.sma50 && technicalData.sma50) {
        allValues.push(...technicalData.sma50.filter(v => v !== null));
      }
      if (indicators.bollingerBands && technicalData.bollingerBands) {
        technicalData.bollingerBands.forEach(band => {
          if (band) {
            allValues.push(band.upper, band.lower);
          }
        });
      }
      if (indicators.trendLine && technicalData.trendLine) {
        allValues.push(...technicalData.trendLine);
      }
    }

    // Calculate Y-axis scale
    const minY = Math.min(...allValues);
    const maxY = Math.max(...allValues);
    const spanY = maxY - minY || 1;
    const maxX = historyPoints.length - 1 || 1;

    // Scaling functions for X and Y axes
    const scaleX = (i) =>
      paddingLeft + ((width - paddingLeft - paddingRight) * i) / (maxX === 0 ? 1 : maxX);
    const scaleY = (v) =>
      height - paddingBottom - ((height - paddingTop - paddingBottom) * (v - minY)) / spanY;

    // Generate SVG path for price line
    let d = "";
    const dataPoints = [];
    historyPoints.forEach((p, index) => {
      if (p.close == null) return;
      const x = scaleX(index);
      const y = scaleY(p.close);
      d += index === 0 ? `M ${x} ${y}` : ` L ${x} ${y}`;
      dataPoints.push({ x, y, price: p.close, date: p.date, index });
    });

    // Generate Y-axis tick marks (5 ticks)
    const yTicks = [];
    for (let i = 0; i <= 4; i++) {
      const value = minY + (spanY * i) / 4;
      const y = scaleY(value);
      yTicks.push({ value, y });
    }

    // Generate X-axis tick marks (5 ticks with dates)
    const xTicks = [];
    const numTicks = 5;
    for (let i = 0; i <= numTicks; i++) {
      const idx = Math.floor((maxX * i) / numTicks);
      if (historyPoints[idx] && historyPoints[idx].date) {
        const x = scaleX(idx);
        xTicks.push({ date: historyPoints[idx].date, x });
      }
    }

    return { 
      d, 
      width, 
      height, 
      paddingLeft, 
      paddingRight, 
      paddingTop, 
      paddingBottom,
      yTicks, 
      xTicks,
      minY,
      maxY,
      scaleX,
      scaleY,
      dataPoints
    };
  }, [historyPoints, indicators, technicalData]);

  // Handles mouse movement over chart for hover tooltip
  const handleChartMouseMove = (e) => {
    if (!chartData || !chartRef.current || !historyPoints || historyPoints.length === 0) return;

    // Cancel any pending animation frame
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
    }

    // Use requestAnimationFrame for smooth, lag-free updates
    rafRef.current = requestAnimationFrame(() => {
      const svg = chartRef.current;
      if (!svg) return;
      
      const rect = svg.getBoundingClientRect();
      
      // Convert mouse coordinates from screen space to SVG coordinate space
      const scaleX = chartData.width / rect.width;
      const scaleY = chartData.height / rect.height;
      const mouseX = (e.clientX - rect.left) * scaleX;
      const mouseY = (e.clientY - rect.top) * scaleY;

      // Check if mouse is within the chart area
      const { paddingLeft, paddingRight, paddingTop, paddingBottom, width, height } = chartData;
      if (
        mouseX < paddingLeft || 
        mouseX > width - paddingRight || 
        mouseY < paddingTop || 
        mouseY > height - paddingBottom
      ) {
        setHoveredPoint(null);
        return;
      }

      // Find the two data points that the cursor is between
      const chartWidth = width - paddingLeft - paddingRight;
      const normalizedX = (mouseX - paddingLeft) / chartWidth;
      const dataIndex = normalizedX * (historyPoints.length - 1);
      
      const leftIndex = Math.floor(dataIndex);
      const rightIndex = Math.ceil(dataIndex);
      
      if (leftIndex < 0 || rightIndex >= historyPoints.length) {
        setHoveredPoint(null);
        return;
      }

      // Get the data points
      const leftPoint = historyPoints[leftIndex];
      const rightPoint = historyPoints[rightIndex];
      
      if (!leftPoint || !rightPoint || leftPoint.close == null || rightPoint.close == null) {
        setHoveredPoint(null);
        return;
      }

      // Interpolate the price based on cursor position
      const fraction = dataIndex - leftIndex;
      const interpolatedPrice = leftPoint.close + (rightPoint.close - leftPoint.close) * fraction;
      const interpolatedY = chartData.scaleY(interpolatedPrice);
      
      // Use the closer date for display
      const closerPoint = fraction < 0.5 ? leftPoint : rightPoint;

      setHoveredPoint({
        x: mouseX,
        y: interpolatedY,
        price: interpolatedPrice,
        date: closerPoint.date,
        index: leftIndex
      });
    });
  };

  // Clears hover tooltip when mouse leaves chart
  const handleChartMouseLeave = () => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
    }
    setHoveredPoint(null);
  };

  // Format percentage values for display
  function formatPct(pct) {
    if (pct == null || isNaN(pct)) return "--";
    return `${pct.toFixed(2)}%`;
  }

  // Format price values for display
  function formatPrice(price) {
    if (price == null || isNaN(price)) return "--";
    return `$${price.toFixed(2)}`;
  }


  return (
    <div className="research-page">
      <div className="research-container">
        {/* Header */}
        <div className="rp-header">
          <div className="rp-header-left">
            <h1 className="rp-title">Research Center</h1>
            <p className="rp-subtitle">
              Glassy overview of markets, quotes, price history, and AI-driven
              **market** sentiment.
            </p>
          </div>
        </div>

        {/* Market Overview */}
        <div className="rp-card">
          <div className="rp-section-header-with-controls">
            <div className="rp-section-title">Market overview</div>
            <div className="rp-timeframe-buttons">
              {["1D", "2D", "3D", "4D", "5D"].map((tf) => (
                <button
                  key={tf}
                  onClick={() => setIndicesTimeframe(tf)}
                  className={`rp-pill-btn ${
                    tf === indicesTimeframe ? "rp-pill-btn--active" : ""
                  }`}
                >
                  {tf}
                </button>
              ))}
            </div>
          </div>
          {indicesLoading && (
            <p className="rp-small-muted">Loading indices...</p>
          )}
          {indicesError && (
            <p className="rp-small-muted rp-small-muted--error">
              {indicesError}
            </p>
          )}
          <div className="rp-market-grid">
            {indices.map((idx) => {
              const positive =
                idx.changePercent != null && idx.changePercent > 0;
              const negative =
                idx.changePercent != null && idx.changePercent < 0;
              return (
                <div key={idx.symbol} className="rp-market-card">
                  <div className="rp-market-name">{idx.name}</div>
                  <div className="rp-market-price">
                    {formatPrice(idx.price)}
                  </div>
                  <div
                    className={`rp-market-change ${
                      positive
                        ? "rp-market-change--up"
                        : negative
                        ? "rp-market-change--down"
                        : ""
                    }`}
                  >
                    {idx.change != null ? idx.change.toFixed(2) : "--"} (
                    {formatPct(idx.changePercent)})
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Search + Quote */}
        <div className="rp-card">
          <div className="rp-section-title">Search & quote</div>
          <div className="rp-search-quote">
            {/* Search column */}
            <div className="rp-search-column">
              <form onSubmit={handleSearchSubmit}>
                <label className="rp-label">Search equities & ETFs</label>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="e.g. AAPL, SPY, Tesla"
                  className="rp-input"
                />
                <button
                  type="submit"
                  className="rp-primary-btn"
                  disabled={searchLoading}
                >
                  {searchLoading ? "Searching..." : "Search"}
                </button>
              </form>
              {searchError && (
                <p className="rp-small-muted rp-small-muted--error">
                  {searchError}
                </p>
              )}
              {searchResults.length > 0 && (
                <div className="rp-search-results">
                  <div className="rp-small-muted rp-results-label">
                    Results
                  </div>
                  <div className="rp-search-results-inner">
                    {searchResults.slice(0, 8).map((r) => (
                      <button
                        key={r.symbol}
                        className="rp-search-result-btn"
                        onClick={() => {
                          setSearchResults([]);
                          setSearchQuery(r.symbol);
                          loadQuoteAndHistory(r.symbol, range);
                          // IMPORTANT: we do NOT call AI here; AI is global, once/day.
                        }}
                      >
                        <div className="rp-search-result-symbol">
                          {r.symbol}
                        </div>
                        <div className="rp-search-result-meta">
                          {r.name} &middot; {r.type}{" "}
                          {r.region ? `· ${r.region}` : ""}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Quote column */}
            <div className="rp-quote-column">
              <div className="rp-quote-box">
                {quoteLoading && (
                  <p className="rp-small-muted">Loading quote...</p>
                )}
                {quoteError && (
                  <p className="rp-small-muted rp-small-muted--error">
                    {quoteError}
                  </p>
                )}
                {!quoteLoading && !quoteError && quote && (
                  <>
                    <div className="rp-quote-header">
                      <div>
                        <div className="rp-quote-symbol">
                          {quote.symbol}
                        </div>
                        <div className="rp-quote-date">
                          Latest trading day:{" "}
                          {quote.latestTradingDay || "N/A"}
                        </div>
                      </div>
                      <div className="rp-badge">Equity / ETF</div>
                    </div>

                    <div className="rp-quote-main">
                      <div className="rp-quote-price">
                        {formatPrice(quote.price)}
                      </div>
                      <div
                        className={`rp-quote-change ${
                          quote.changePercent > 0
                            ? "rp-quote-change--up"
                            : quote.changePercent < 0
                            ? "rp-quote-change--down"
                            : ""
                        }`}
                      >
                        {quote.change != null
                          ? quote.change.toFixed(2)
                          : "--"}{" "}
                        ({formatPct(quote.changePercent)})
                      </div>
                    </div>

                    <div className="rp-grid-stats">
                      <div>
                        <div className="rp-stat-label">Open</div>
                        <div>{formatPrice(quote.open)}</div>
                      </div>
                      <div>
                        <div className="rp-stat-label">Day high</div>
                        <div>{formatPrice(quote.high)}</div>
                      </div>
                      <div>
                        <div className="rp-stat-label">Day low</div>
                        <div>{formatPrice(quote.low)}</div>
                      </div>
                      <div>
                        <div className="rp-stat-label">Prev close</div>
                        <div>{formatPrice(quote.previousClose)}</div>
                      </div>
                      <div>
                        <div className="rp-stat-label">Volume</div>
                        <div>
                          {quote.volume != null
                            ? quote.volume.toLocaleString()
                            : "--"}
                        </div>
                      </div>
                    </div>
                  </>
                )}
                {!quote && !quoteLoading && !quoteError && (
                  <p className="rp-small-muted">
                    Search for a symbol to view its quote.
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Price History */}
        <div className="rp-card">
          <div className="rp-price-history-header">
            <div className="rp-section-title rp-section-title--tight">
              Price history{selectedTicker ? ` – ${selectedTicker}` : ""}
            </div>
            <div className="rp-range-buttons">
              {["1M", "3M", "6M", "1Y"].map((r) => (
                <button
                  key={r}
                  onClick={() => setRange(r)}
                  className={`rp-pill-btn ${
                    r === range ? "rp-pill-btn--active" : ""
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          {/* Technical Indicators Controls */}
          {historyPoints.length > 0 && !historyLoading && (
            <div className="rp-indicators-controls">
              <label className="rp-indicator-checkbox">
                <input
                  type="checkbox"
                  checked={indicators.percentChange}
                  onChange={(e) => setIndicators({...indicators, percentChange: e.target.checked})}
                />
                <span>% Change</span>
              </label>
              <label className="rp-indicator-checkbox">
                <input
                  type="checkbox"
                  checked={indicators.sma20}
                  onChange={(e) => setIndicators({...indicators, sma20: e.target.checked})}
                />
                <span>20-Day MA</span>
              </label>
              <label className="rp-indicator-checkbox">
                <input
                  type="checkbox"
                  checked={indicators.sma50}
                  onChange={(e) => setIndicators({...indicators, sma50: e.target.checked})}
                />
                <span>50-Day MA</span>
              </label>
              <label className="rp-indicator-checkbox">
                <input
                  type="checkbox"
                  checked={indicators.bollingerBands}
                  onChange={(e) => setIndicators({...indicators, bollingerBands: e.target.checked})}
                />
                <span>Bollinger Bands</span>
              </label>
              <label className="rp-indicator-checkbox">
                <input
                  type="checkbox"
                  checked={indicators.trendLine}
                  onChange={(e) => setIndicators({...indicators, trendLine: e.target.checked})}
                />
                <span>Trend Line</span>
              </label>
            </div>
          )}

          {historyLoading && (
            <p className="rp-small-muted">Loading price history...</p>
          )}
          {historyError && (
            <p className="rp-small-muted rp-small-muted--error">
              {historyError}
            </p>
          )}
          {!historyLoading &&
            !historyError &&
            historyPoints.length === 0 && (
              <p className="rp-small-muted">
                No historical data available for this symbol and range.
              </p>
            )}

          {chartData && (
            <div className="rp-chart-wrapper">
              <svg
                ref={chartRef}
                width="100%"
                height="100%"
                viewBox={`0 0 ${chartData.width} ${chartData.height}`}
                preserveAspectRatio="none"
                className="rp-chart-svg"
                onMouseMove={handleChartMouseMove}
                onMouseLeave={handleChartMouseLeave}
                style={{ display: 'block' }}
              >
                {/* Y-axis */}
                <line
                  x1={chartData.paddingLeft}
                  y1={chartData.paddingTop}
                  x2={chartData.paddingLeft}
                  y2={chartData.height - chartData.paddingBottom}
                  stroke="#cbd5e1"
                  strokeWidth="3"
                />
                
                {/* Y-axis grid lines */}
                {chartData.yTicks.map((tick, i) => (
                  <line
                    key={i}
                    x1={chartData.paddingLeft}
                    y1={tick.y}
                    x2={chartData.width - chartData.paddingRight}
                    y2={tick.y}
                    stroke="#1a1f3a"
                    strokeWidth="1"
                    strokeDasharray="4,4"
                  />
                ))}

                {/* X-axis */}
                <line
                  x1={chartData.paddingLeft}
                  y1={chartData.height - chartData.paddingBottom}
                  x2={chartData.width - chartData.paddingRight}
                  y2={chartData.height - chartData.paddingBottom}
                  stroke="#cbd5e1"
                  strokeWidth="3"
                />

                {/* Bollinger Bands (render first so they're behind) */}
                {indicators.bollingerBands && technicalData && technicalData.bollingerBands && historyPoints && (
                  <>
                    {/* Upper band */}
                    {(() => {
                      let d = "";
                      technicalData.bollingerBands.forEach((band, i) => {
                        if (!band || !historyPoints[i]) return;
                        const x = chartData.scaleX(i);
                        const y = chartData.scaleY(band.upper);
                        d += d === "" ? `M ${x} ${y}` : ` L ${x} ${y}`;
                      });
                      return d ? (
                        <path
                          d={d}
                          fill="none"
                          stroke="#3b82f6"
                          strokeWidth="1.5"
                          strokeDasharray="4,4"
                          opacity="0.6"
                        />
                      ) : null;
                    })()}
                    
                    {/* Lower band */}
                    {(() => {
                      let d = "";
                      technicalData.bollingerBands.forEach((band, i) => {
                        if (!band || !historyPoints[i]) return;
                        const x = chartData.scaleX(i);
                        const y = chartData.scaleY(band.lower);
                        d += d === "" ? `M ${x} ${y}` : ` L ${x} ${y}`;
                      });
                      return d ? (
                        <path
                          d={d}
                          fill="none"
                          stroke="#3b82f6"
                          strokeWidth="1.5"
                          strokeDasharray="4,4"
                          opacity="0.6"
                        />
                      ) : null;
                    })()}
                    
                    {/* Fill between bands */}
                    {(() => {
                      const upperPoints = [];
                      const lowerPoints = [];
                      technicalData.bollingerBands.forEach((band, i) => {
                        if (!band || !historyPoints[i]) return;
                        const x = chartData.scaleX(i);
                        upperPoints.push(`${x},${chartData.scaleY(band.upper)}`);
                        lowerPoints.push(`${x},${chartData.scaleY(band.lower)}`);
                      });
                      if (upperPoints.length > 0 && lowerPoints.length > 0) {
                        return (
                          <polygon
                            points={[...upperPoints, ...lowerPoints.reverse()].join(' ')}
                            fill="#3b82f6"
                            opacity="0.1"
                          />
                        );
                      }
                      return null;
                    })()}
                  </>
                )}

                {/* Trend line */}
                {indicators.trendLine && technicalData && technicalData.trendLine && historyPoints && (
                  <>
                    {(() => {
                      let d = "";
                      technicalData.trendLine.forEach((value, i) => {
                        if (value === null || !historyPoints[i]) return;
                        const x = chartData.scaleX(i);
                        const y = chartData.scaleY(value);
                        d += d === "" ? `M ${x} ${y}` : ` L ${x} ${y}`;
                      });
                      return d ? (
                        <path
                          d={d}
                          fill="none"
                          stroke="#a855f7"
                          strokeWidth="2"
                          strokeDasharray="8,4"
                          opacity="0.8"
                        />
                      ) : null;
                    })()}
                  </>
                )}

                {/* 50-Day MA (render before 20-day so 20-day is on top) */}
                {indicators.sma50 && technicalData && technicalData.sma50 && historyPoints && (
                  <>
                    {(() => {
                      let d = "";
                      technicalData.sma50.forEach((value, i) => {
                        if (value === null || !historyPoints[i]) return;
                        const x = chartData.scaleX(i);
                        const y = chartData.scaleY(value);
                        d += d === "" ? `M ${x} ${y}` : ` L ${x} ${y}`;
                      });
                      return d ? (
                        <path
                          d={d}
                          fill="none"
                          stroke="#22d3ee"
                          strokeWidth="2"
                          opacity="0.8"
                        />
                      ) : null;
                    })()}
                  </>
                )}

                {/* 20-Day MA */}
                {indicators.sma20 && technicalData && technicalData.sma20 && historyPoints && (
                  <>
                    {(() => {
                      let d = "";
                      technicalData.sma20.forEach((value, i) => {
                        if (value === null || !historyPoints[i]) return;
                        const x = chartData.scaleX(i);
                        const y = chartData.scaleY(value);
                        d += d === "" ? `M ${x} ${y}` : ` L ${x} ${y}`;
                      });
                      return d ? (
                        <path
                          d={d}
                          fill="none"
                          stroke="#10b981"
                          strokeWidth="2"
                          opacity="0.8"
                        />
                      ) : null;
                    })()}
                  </>
                )}

                {/* Price line */}
                <path
                  d={chartData.d}
                  fill="none"
                  stroke="#f97316"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />

                {/* Hover indicator (crosshairs and circle only) */}
                {hoveredPoint && (
                  <g>
                    {/* Vertical line at hover point */}
                    <line
                      x1={hoveredPoint.x}
                      y1={chartData.paddingTop}
                      x2={hoveredPoint.x}
                      y2={chartData.height - chartData.paddingBottom}
                      stroke="#cbd5e1"
                      strokeWidth="1"
                      strokeDasharray="4,4"
                    />
                    
                    {/* Horizontal line at hover point */}
                    <line
                      x1={chartData.paddingLeft}
                      y1={hoveredPoint.y}
                      x2={chartData.width - chartData.paddingRight}
                      y2={hoveredPoint.y}
                      stroke="#cbd5e1"
                      strokeWidth="1"
                      strokeDasharray="4,4"
                    />

                    {/* Hover point circle */}
                    <circle
                      cx={hoveredPoint.x}
                      cy={hoveredPoint.y}
                      r="6"
                      fill="#f97316"
                      stroke="#fff"
                      strokeWidth="2"
                    />
                  </g>
                )}
              </svg>

              {/* HTML Tooltip overlay (not stretched by SVG) */}
              {hoveredPoint && chartRef.current && (
                <div 
                  className="rp-chart-tooltip"
                  style={{
                    left: `${(hoveredPoint.x / chartData.width) * 100}%`,
                    top: `${(hoveredPoint.y / chartData.height) * 100}%`,
                    transform: hoveredPoint.x > chartData.width / 2 
                      ? 'translate(-100%, -50%) translateX(-15px)' 
                      : 'translate(0, -50%) translateX(15px)'
                  }}
                >
                  <div className="rp-tooltip-price">${hoveredPoint.price.toFixed(2)}</div>
                  {indicators.percentChange && (
                    <div className="rp-tooltip-percent">
                      {technicalData.percentChanges[hoveredPoint.index] >= 0 ? '+' : ''}
                      {technicalData.percentChanges[hoveredPoint.index].toFixed(2)}%
                    </div>
                  )}
                  <div className="rp-tooltip-date">
                    {new Date(hoveredPoint.date).toLocaleDateString('en-US', { 
                      month: 'short', 
                      day: 'numeric',
                      year: 'numeric'
                    })}
                  </div>
                </div>
              )}

              {/* Y-axis labels (HTML overlay) */}
              {chartData.yTicks.map((tick, i) => (
                <div
                  key={`y-${i}`}
                  className="rp-axis-label rp-y-axis-label"
                  style={{
                    top: `${(tick.y / chartData.height) * 100}%`,
                    left: '10px'
                  }}
                >
                  ${tick.value.toFixed(2)}
                </div>
              ))}

              {/* X-axis labels (HTML overlay) */}
              {chartData.xTicks.map((tick, i) => (
                <div
                  key={`x-${i}`}
                  className="rp-axis-label rp-x-axis-label"
                  style={{
                    left: `${(tick.x / chartData.width) * 100}%`,
                    bottom: '10px'
                  }}
                >
                  {new Date(tick.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Top Movers */}
        <div className="rp-card">
          <div className="rp-section-title">Top movers</div>
          
          {/* Timeframe buttons */}
          <div className="rp-movers-controls">
            <div className="rp-control-group">
              <span className="rp-control-label">Timeframe:</span>
              <div className="rp-range-buttons">
                {["1D", "1W", "1M", "6M", "1Y"].map((tf) => (
                  <button
                    key={tf}
                    onClick={() => setMoversTimeframe(tf)}
                    className={`rp-pill-btn ${
                      tf === moversTimeframe ? "rp-pill-btn--active" : ""
                    }`}
                  >
                    {tf}
                  </button>
                ))}
              </div>
            </div>

            <div className="rp-control-group">
              <span className="rp-control-label">Type:</span>
              <div className="rp-range-buttons">
                {["all", "equity", "etf"].map((t) => (
                  <button
                    key={t}
                    onClick={() => setMoversType(t)}
                    className={`rp-pill-btn ${
                      t === moversType ? "rp-pill-btn--active" : ""
                    }`}
                  >
                    {t === "all"
                      ? "All"
                      : t === "equity"
                      ? "Equities"
                      : "ETFs"}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {moversLoading && (
            <p className="rp-small-muted">Loading movers...</p>
          )}
          {moversError && (
            <p className="rp-small-muted rp-small-muted--error">
              {moversError}
            </p>
          )}

          {!moversLoading && !moversError && (
            <div className="rp-movers-grid">
              <div className="rp-movers-column">
                <h3 className="rp-movers-title">Top gainers</h3>
                <div className="rp-movers-box">
                  {movers.gainers.length === 0 && (
                    <p className="rp-small-muted">No gainers available.</p>
                  )}
                  {movers.gainers.map((g) => (
                    <div key={g.symbol} className="rp-mover-row">
                      <div>
                        <div className="rp-mover-symbol">{g.symbol}</div>
                        <div className="rp-small-muted">
                          {g.isEtf ? "ETF" : "Equity"}
                        </div>
                      </div>
                      <div className="rp-mover-right">
                        <div className="rp-mover-change-up">
                          {formatPct(g.changePercent)}
                        </div>
                        <div className="rp-small-muted">
                          {formatPrice(g.price)}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rp-movers-column">
                <h3 className="rp-movers-title">Top losers</h3>
                <div className="rp-movers-box">
                  {movers.losers.length === 0 && (
                    <p className="rp-small-muted">No losers available.</p>
                  )}
                  {movers.losers.map((l) => (
                    <div key={l.symbol} className="rp-mover-row">
                      <div>
                        <div className="rp-mover-symbol">{l.symbol}</div>
                        <div className="rp-small-muted">
                          {l.isEtf ? "ETF" : "Equity"}
                        </div>
                      </div>
                      <div className="rp-mover-right">
                        <div className="rp-mover-change-down">
                          {formatPct(l.changePercent)}
                        </div>
                        <div className="rp-small-muted">
                          {formatPrice(l.price)}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* GLOBAL AI market insight */}
        <div className="rp-card">
          <div className="rp-section-title">
            AI market snapshot &amp; sentiment
          </div>

          {aiMarketLoading && (
            <p className="rp-small-muted">Generating insight...</p>
          )}
          {aiMarketError && (
            <p className="rp-small-muted rp-small-muted--error">
              {aiMarketError}
            </p>
          )}

          {!aiMarketLoading && !aiMarketError && aiMarket && (
            <>
              <p className="rp-small-muted">
                Updated for {aiMarket.date}. This is a generalized AI view of
                global equities and is for educational purposes only, not
                investment advice.
              </p>

              <div className="rp-ai-summary-text">
                <p>{aiMarket.marketSummary}</p>
              </div>

              <div className="rp-ai-lists">
                <div className="rp-ai-list">
                  <h4 className="rp-ai-list-title">Ideas to explore – BUY</h4>
                  <ul>
                    {aiMarket.buys.map((b) => (
                      <li key={b.ticker}>
                        <strong>{b.ticker}</strong> – {b.reason}
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="rp-ai-list">
                  <h4 className="rp-ai-list-title">Steady names – HOLD</h4>
                  <ul>
                    {aiMarket.holds.map((h) => (
                      <li key={h.ticker}>
                        <strong>{h.ticker}</strong> – {h.reason}
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="rp-ai-list">
                  <h4 className="rp-ai-list-title">Caution list – SELL / AVOID</h4>
                  <ul>
                    {aiMarket.sells.map((s) => (
                      <li key={s.ticker}>
                        <strong>{s.ticker}</strong> – {s.reason}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </>
          )}

          {!aiMarketLoading && !aiMarketError && !aiMarket && (
            <p className="rp-small-muted">
              No AI market snapshot available yet.
            </p>
          )}
        </div>

        {/* Footer */}
        <p className="rp-footer-note">
          Data and AI content are for educational purposes only, may be delayed
          or incomplete, and should not be used as the sole basis for investment
          decisions.
        </p>
      </div>
    </div>
  );
}
