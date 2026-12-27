require('dotenv').config();
const path = require('path');
const express = require('express');
const mysql = require('mysql2/promise');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 5001;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD = 6;

// Secret used to sign login tokens. Put JWT_SECRET in .env; without it, users are logged out whenever the server restarts.
const JWT_SECRET = process.env.JWT_SECRET || crypto.randomBytes(32).toString('hex');
if (!process.env.JWT_SECRET) console.warn('Warning: JWT_SECRET is not set in .env, so logins will not survive a server restart.');

app.use(express.json());
app.use(cors()); // fine while developing; restrict `origin` to your site before deploying
app.use(express.static(path.join(__dirname, '../frontend')));

// Database settings come from the .env file, so the password is not written in the code.
const db = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME || 'recipe_match',
  waitForConnections: true,
  connectionLimit: 10
});

app.get('/api/health', (req, res) => {
  res.json({ message: 'Recipe Match backend is running!' });
});

// Sign up
app.post('/api/signup', async (req, res) => {
  const name = String(req.body.name || '').trim();
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');

  // The page checks these too, but the server must never trust the browser.
  if (!name) return res.status(400).json({ message: 'Name is required.' });
  if (!EMAIL_RE.test(email)) return res.status(400).json({ message: 'Enter a valid email address.' });
  if (password.length < MIN_PASSWORD) {
    return res.status(400).json({ message: `Password must be at least ${MIN_PASSWORD} characters.` });
  }

  try {
    const hashed = await bcrypt.hash(password, 10);
    await db.execute('INSERT INTO users (name, email, password) VALUES (?, ?, ?)', [name, email, hashed]);
    res.status(201).json({ message: 'Account created successfully!' });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return res.status(409).json({ message: 'Email already registered.' });
    console.error('Signup error:', err.message);
    res.status(500).json({ message: 'Server error during registration.' });
  }
});

// Log in with the email OR the name
app.post('/api/login', async (req, res) => {
  const identifier = String(req.body.email || req.body.identifier || '').trim();
  const password = String(req.body.password || '');

  if (!identifier || !password) {
    return res.status(400).json({ message: 'Please provide your email or name and your password.' });
  }

  try {
    const [rows] = await db.execute(
      'SELECT id, name, password FROM users WHERE email = ? OR name = ?',
      [identifier, identifier]
    );

    // Names are not unique, so check every match instead of only the first row.
    let user = null;
    for (const row of rows) {
      if (await bcrypt.compare(password, row.password)) { user = row; break; }
    }

    if (!user) {
      // Shown only in this terminal, never to the browser, so you can see why a login failed.
      console.log(`Login failed for "${identifier}": ${rows.length ? 'wrong password' : 'no user with that name or email'}`);
      return res.status(401).json({ message: 'Invalid user or password.' });
    }
    const token = jwt.sign({ id: user.id }, JWT_SECRET, { expiresIn: '7d' });
    res.json({ message: 'Login successful!', name: user.name, token });
  } catch (err) {
    console.error('Login error:', err.message);
    res.status(500).json({ message: 'Server error during login.' });
  }
});

// Checks the token the page sends with every protected request.
function requireLogin(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ message: 'Not logged in.' });
  try {
    req.userId = jwt.verify(token, JWT_SECRET).id;
    next();
  } catch {
    res.status(401).json({ message: 'Session expired. Please log in again.' });
  }
}

// Who is logged in? The page calls this after a refresh.
app.get('/api/me', requireLogin, async (req, res) => {
  try {
    const [rows] = await db.execute('SELECT name, email FROM users WHERE id = ?', [req.userId]);
    if (!rows.length) return res.status(401).json({ message: 'Account not found.' });
    res.json(rows[0]);
  } catch (err) {
    console.error('Me error:', err.message);
    res.status(500).json({ message: 'Server error.' });
  }
});

require('./recipes')(app, db);

// Start the server only after the database answers.
(async () => {
  try {
    await db.query('SELECT 1');
    console.log('Connected to MySQL successfully!');
    app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
  } catch (err) {
    console.error('MySQL connection failed:', err.message);
  }
})();
