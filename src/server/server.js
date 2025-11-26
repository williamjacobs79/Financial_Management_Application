// External Imports
require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

// Internal Imports
const connectDB = require('./db');
const User = require('./models/User');
const researchRouter = require('./research_routes');
const portfolioRouter = require('./portfolio_routes');

// Variable Setup
const app = express();
const PORT = process.env.PORT || 4000;

// MongoDB Connection
connectDB();

// -------------------- Middleware --------------------

// Middleware Setup & logger
app.use(express.json());
app.use((req, res, next) => {
  console.log(`${req.method} ${req.url}`);
  next();
});

// JWT Token Generator
function generateToken(userId) {
  return jwt.sign(
    { id: userId },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '1h' }
  );
}

// Verify JWT token and Add userId to Req
function authMiddleware(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'No token provided' });
  }

  const token = authHeader.split(' ')[1];

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.userId = decoded.id;
    next();
  } catch (err) {
    console.error('JWT verify error:', err.message);
    return res.status(401).json({ message: 'Invalid or expired token' });
  }
}

// -------------------- Start Server & Other File End Points --------------------

// Start  Server
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});

// Research Routes | All /api/research/* routes | Protected: No
app.use('/api/research', researchRouter);

// Portfolio Routes | All /api/portfolio/* routes | Protected: Yes
app.use('/api/portfolio', authMiddleware, portfolioRouter);

// -------------------- End Points --------------------

// Health Check | GET / | Protected: No | Input: none | Output: { status: 'ok', message: 'API running' }
app.get('/', (req, res) => {
  res.json({ status: 'ok', message: 'API running' });
});

// User Registration | POST /api/auth/register | Protected: No | Input: { email: string, password: string, name: string }
// Output: { token: string, user: { id: string, email: string, name: string } } | Errors: 400 (missing/invalid fields), 409 (user exists), 500 (server error)
app.post('/api/auth/register', async (req, res) => {
  try {
    const { email, password, name } = req.body;

    if (!email || !password) {
      return res.status(400).json({ message: 'email and password required' });
    }

    if (!name || typeof name !== 'string' || name.trim().length < 1) {
      return res.status(400).json({ message: 'Name must be at least 1 character' });
    }

    if (password.length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters' });
    }

    const existing = await User.findOne({ email });
    if (existing) {
      return res.status(409).json({ message: 'User already exists' });
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    const user = await User.create({ email, passwordHash, name: name.trim() });

    const token = generateToken(user._id);

    res.status(201).json({
      token,
      user: {
        id: user._id,
        email: user.email,
        name: user.name,
      },
    });
  } catch (err) {
    console.error('Register error:', err);
    res.status(500).json({ message: 'Server error during registration' });
  }
});

// User Login | POST /api/auth/login | Protected: No | Input: { email: string, password: string }
// Output: { token: string, user: { id: string, email: string, name: string } } | Errors: 401 (invalid credentials), 500 (server error)
app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    const token = generateToken(user._id);

    res.json({
      token,
      user: {
        id: user._id,
        email: user.email,
        name: user.name,
      },
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ message: 'Server error during login' });
  }
});

// Get Current User | GET /api/auth/me | Protected: Yes | Input: none (userId from JWT)
// Output: User object (without passwordHash) | Errors: 401 (no/invalid token), 404 (user not found), 500 (server error)
app.get('/api/auth/me', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.userId).select('-passwordHash');
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }
    res.json(user);
  } catch (err) {
    console.error('Me error:', err);
    res.status(500).json({ message: 'Server error' });
  }
});
