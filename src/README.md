# CM Finance - Portfolio Management Platform

A full-stack investment portfolio management application with real-time stock data, market research, and AI-powered insights.

## Setup

### Installation
1. Install server dependencies:
   ```  bash
        cd server
        npm install
   ```

2. Install client dependencies:
   ```  bash
        cd client
        npm install
   ```

### Running the Application
1. Start the backend server:
   ```  bash
        cd server
        node server.js
   ```
   Server runs on `http://localhost:4000`

2. Start the frontend (in a new terminal):
   ```  bash
        cd client
        npm run dev
   ```
   Client runs on `http://localhost:5173`

## Tech Stack
Frontend:   React 19, Vite, CSS3
Backend:    Node.js, Express.js, MongoDB with Mongoose, JWT Authentication, Yahoo Finance API, OpenAI API

## API Endpoints:

### Authentication
- `POST /api/auth/register` - Create new user
- `POST /api/auth/login` - Login user
- `GET /api/auth/me` - Get current user (protected)

### Portfolio
- `GET /api/portfolio/list` - List all portfolios (protected)
- `GET /api/portfolio/:portfolioId` - Get portfolio (protected)
- `GET /api/portfolio/aggregated` - Get aggregated portfolio data (protected)
- `POST /api/portfolio/create` - Create portfolio (protected)
- `DELETE /api/portfolio/:portfolioId` - Delete portfolio (protected, owner only)
- `PATCH /api/portfolio/:portfolioId/rename` - Rename portfolio (protected, owner only)
- `POST /api/portfolio/:portfolioId/add` - Add holding (protected, edit access required)
- `DELETE /api/portfolio/:portfolioId/remove/:symbol` - Remove holding (protected, edit access required)
- `PATCH /api/portfolio/:portfolioId/cash` - Update cash balance (protected, edit access required)

### Research
- `GET /api/research/indices` - Market indices data
- `GET /api/research/quote/:ticker` - Stock quote
- `GET /api/research/price/:ticker` - Historical price for specific date
- `GET /api/research/history/:ticker` - Price history
- `GET /api/research/search` - Search stocks/ETFs
- `GET /api/research/movers` - Top gainers/losers
- `GET /api/research/ai-market` - AI market insights
