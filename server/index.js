require('dotenv').config({ path: require('path').join(__dirname, '..', '.env'), override: true });

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const cookieParser = require('cookie-parser');
const path = require('path');
const fs = require('fs');
const http = require('http');
const https = require('https');
const crypto = require('crypto');
const multer = require('multer');
const sharp = require('sharp');
const bcrypt = require('bcryptjs');
const { getDb, runAndSave, getOne, getAll, runInsert, generateShareCode } = require('./db');
const { generateToken, authMiddleware, revokeUserTokens } = require('./auth');
const { setupAdminRoutes } = require('./admin');
const logger = require('./logger');

const app = express();
const PORT = process.env.PORT || 3001;
const HTTPS_PORT = process.env.HTTPS_PORT || 443;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';
const BCRYPT_ROUNDS = 12;
const SSL_DIR = path.join(__dirname, '..', 'ssl');
const SSL_AVAILABLE = fs.existsSync(path.join(SSL_DIR, 'key.pem')) && fs.existsSync(path.join(SSL_DIR, 'cert.pem'));
// For self-signed certificates, we don't use secure cookies on HTTP
// Only use secure cookies if we have a proper domain with valid SSL
const SECURE_COOKIE = false; // Disabled for IP-based access with self-signed certs

// ── Constants (extracted from magic numbers) ──
const CSRF_MAX_AGE = 8 * 60 * 60 * 1000; // 8 hours
const GLOBAL_RATE_LIMIT_WINDOW = 15 * 60 * 1000; // 15 minutes
const GLOBAL_RATE_LIMIT_MAX = 200; // requests per window
const AUTH_RATE_LIMIT_MAX = 20; // requests per window for auth endpoints
const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB
const DAILY_POST_LIMIT = 10; // max posts per day
const DAILY_VIEW_LIMIT = 30; // max views per day
const MAX_ITEMS_PER_PAGE = 100; // max items per page
const MAX_PAGE_NUMBER = 1000; // max page number
const DEFAULT_PAGE_SIZE = 20; // default items per page
const TOKEN_MAX_AGE = 7 * 24 * 60 * 60 * 1000; // 7 days
const IMAGE_MAX_DIM = 1200; // max image dimension
const IMAGE_QUALITY = 80; // JPEG quality
const DEBOUNCE_SAVE_MS = 50; // debounce DB save

// ── Sanitization utilities ──
function stripHtml(str) {
  if (typeof str !== 'string') return '';
  return str.replace(/<[^>]*>/g, '').trim();
}
function sanitizeText(str, maxLen) {
  if (typeof str !== 'string') return '';
  let s = str.replace(/<[^>]*>/g, '').trim();
  s = s.replace(/\n{3,}/g, '\n\n');
  s = s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return s.slice(0, maxLen || Infinity);
}
function sanitizeHtml(str) {
  if (typeof str !== 'string') return '';
  return stripHtml(str)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

// ── CSRF Protection ──
function generateCsrfToken() {
  return crypto.randomBytes(32).toString('hex');
}
function setCsrfCookie(res) {
  const token = generateCsrfToken();
  res.cookie('csrf_token', token, {
    httpOnly: false,
    secure: SECURE_COOKIE,
    sameSite: 'strict',
    maxAge: CSRF_MAX_AGE
  });
  return token;
}
function csrfMiddleware(req, res, next) {
  // Only validate mutating methods
  const safeMethods = ['GET', 'HEAD', 'OPTIONS'];

  // For safe methods, set CSRF cookie if not present (refresh token)
  if (safeMethods.includes(req.method)) {
    // Only set if user is authenticated (has ft_token cookie)
    if (req.cookies?.ft_token && !req.cookies?.csrf_token) {
      setCsrfCookie(res);
    }
    return next();
  }

  // Skip for WebSocket upgrade
  if (req.headers.upgrade) return next();

  // Exempt auth entry points (no cookie yet for new users) and logout (safe)
  const exemptPaths = ['/api/auth/register', '/api/auth/login', '/api/admin/login', '/api/auth/logout'];
  if (exemptPaths.includes(req.path)) return next();

  // Admin routes use their own admin_token cookie; skip CSRF for all admin endpoints
  if (req.path.startsWith('/api/admin/')) return next();

  const cookieToken = req.cookies?.csrf_token;
  const headerToken = req.headers['x-csrf-token'];

  if (!cookieToken) {
    setCsrfCookie(res);
    return res.status(403).json({ error: 'CSRF validation failed. No cookie token.' });
  }

  if (!headerToken) {
    setCsrfCookie(res);
    return res.status(403).json({ error: 'CSRF validation failed. No header token.' });
  }

  if (cookieToken !== headerToken) {
    setCsrfCookie(res);
    return res.status(403).json({ error: 'CSRF validation failed. Tokens do not match.' });
  }

  next();
}

// ── Brute Force Protection (per-account lockout) ──
const loginAttempts = new Map(); // email -> { count, lockUntil }
const MAX_LOGIN_ATTEMPTS = 5;
const LOCKOUT_MINUTES = 15;
function checkLoginLockout(email) {
  const record = loginAttempts.get(email);
  if (!record) return false;
  if (record.lockUntil && Date.now() < record.lockUntil) {
    return true; // still locked
  }
  if (record.lockUntil && Date.now() >= record.lockUntil) {
    loginAttempts.delete(email); // lock expired, clear
    return false;
  }
  return false;
}
function recordLoginFailure(email) {
  const record = loginAttempts.get(email) || { count: 0, lockUntil: null };
  record.count++;
  if (record.count >= MAX_LOGIN_ATTEMPTS) {
    record.lockUntil = Date.now() + LOCKOUT_MINUTES * 60 * 1000;
  }
  loginAttempts.set(email, record);
}
function clearLoginAttempts(email) {
  loginAttempts.delete(email);
}

// ── Real MIME type detection via magic bytes ──
const MAGIC_BYTES = {
  'ffd8ff': 'image/jpeg',
  '89504e47': 'image/png',
  '47494638': 'image/gif',
  '52494646': 'image/webp', // RIFF....WEBP
  '424d': 'image/bmp',
};
function detectRealMime(filePath) {
  try {
    const fd = fs.openSync(filePath, 'r');
    const buf = Buffer.alloc(12);
    fs.readSync(fd, buf, 0, 12, 0);
    fs.closeSync(fd);
    const hex = buf.toString('hex').toLowerCase();
    for (const [sig, mime] of Object.entries(MAGIC_BYTES)) {
      if (hex.startsWith(sig)) return mime;
    }
    // Check webp more carefully (RIFF????WEBP)
    if (hex.startsWith('52494646') && hex.includes('57454250')) return 'image/webp';
    return null;
  } catch {
    return null;
  }
}

// ── Security Middleware ──
const isProduction = IS_PRODUCTION;
app.use(helmet({
  contentSecurityPolicy: false, // 自定义 CSP（无 HTTPS 证书，不强制升级）
  crossOriginResourcePolicy: { policy: "cross-origin" },
  hsts: false, // 自签名证书不启用 HSTS
  crossOriginOpenerPolicy: false, // 避免 COOP 警告
  originAgentCluster: false, // 避免 OAC 警告
}));

// 自定义 CSP 中间件（不强制 HTTPS 升级）
app.use((req, res, next) => {
  if (isProduction) {
    res.setHeader('Content-Security-Policy', [
      "default-src 'self'",
      "style-src 'self' 'unsafe-inline'",
      "script-src 'self' 'unsafe-inline'",
      "img-src 'self' data: https:",
      "connect-src 'self' ws: wss:",
      "font-src 'self'",
      "object-src 'none'",
      "media-src 'self'",
      "frame-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'self'",
    ].join('; '));
  }
  next();
});

// Cookie parser (needed for req.cookies)
app.use(cookieParser());

// Debug middleware to track cookies (only in development)
if (!IS_PRODUCTION) {
  app.use((req, res, next) => {
    console.log(`[DEBUG] ${req.method} ${req.path}`);
    next();
  });
}

// CORS: restrict in production
const corsOriginsRaw = (process.env.CORS_ORIGINS || '').trim();
const allowedOrigins = IS_PRODUCTION
  ? (corsOriginsRaw === '*' || !corsOriginsRaw)
    ? (() => { console.warn('[Security] Wildcard CORS blocked in production. Set CORS_ORIGINS to specific domain(s).'); return false; })()
    : corsOriginsRaw.split(',').map(s => s.trim())
  : true;
app.use(cors({ 
  origin: allowedOrigins, 
  credentials: true,
  exposedHeaders: ['set-cookie'] // Ensure cookies are exposed to client
}));

// Body parser with size limit
app.use(express.json({ limit: '1mb' }));

// CSRF protection for all mutating requests
app.use(csrfMiddleware);

// ── Rate Limiting ──
// Global rate limiter — skip for local dev / localhost
const globalLimiter = rateLimit({
  windowMs: GLOBAL_RATE_LIMIT_WINDOW,
  max: GLOBAL_RATE_LIMIT_MAX,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests, please try again later.' },
  skip: (req) => {
    const ip = req.ip || req.socket?.remoteAddress || '';
    return ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1';
  },
});
app.use('/api', globalLimiter);

// Strict rate limiter for auth endpoints
const authLimiter = rateLimit({
  windowMs: GLOBAL_RATE_LIMIT_WINDOW,
  max: AUTH_RATE_LIMIT_MAX,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many auth attempts, please try again later.' },
});
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);
app.use('/api/admin/login', authLimiter);

// Setup admin routes
setupAdminRoutes(app);

// Security: Block access to sensitive files
app.use((req, res, next) => {
  const sensitivePaths = [
    '/server/', '/.env', '/package.json', '/node_modules/',
    '/data.db', '/.git/', '/README.md', '/.gitignore'
  ];
  const reqPath = req.path.toLowerCase();
  for (const path of sensitivePaths) {
    if (reqPath.includes(path)) {
      return res.status(403).send('Forbidden');
    }
  }
  next();
});

// Serve uploaded files (primary: server writes here)
const uploadsDir = path.join(__dirname, '..', 'public', 'uploads');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });
app.use('/uploads', express.static(uploadsDir, { maxAge: IS_PRODUCTION ? '30d' : '0', etag: true }));

// Also serve static assets from the original uploads folder
const origUploads = path.join(__dirname, '..', 'uploads');
if (fs.existsSync(origUploads)) {
  app.use('/static-assets', express.static(origUploads));
}

// Serve built frontend (dist/) for production
const distDir = path.join(__dirname, '..', 'dist');
if (fs.existsSync(distDir)) {
  // HTML 永不缓存（确保部署后用户能立即看到新版本）
  app.use((req, res, next) => {
    if (req.path === '/' || req.path.endsWith('.html')) {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.setHeader('Pragma', 'no-cache');
    }
    next();
  });
  app.use(express.static(distDir, { maxAge: IS_PRODUCTION ? '7d' : '0', etag: true }));
  app.get('/admin', (req, res) => {
    const adminHtml = path.join(distDir, 'admin.html');
    if (fs.existsSync(adminHtml)) {
      res.sendFile(adminHtml);
    } else {
      res.status(404).send('Admin page not built');
    }
  });
  // Language routes: /vi, /zh, /en, /th - serve index.html for SPA routing
  app.get(['/:lang(vi|zh|en|th)', '/:lang(vi|zh|en|th)/*'], (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(distDir, 'index.html'));
  });
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    if (req.path === '/admin') return next();
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

// Multer config
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadsDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `${Date.now()}-${Math.random().toString(36).slice(2)}${ext}`);
  },
});
const ALLOWED_IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif', '.bmp', '.tiff']);
const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!file.mimetype.startsWith('image/')) {
      return cb(new Error('Only image files (jpg, jpeg, png, webp, gif) are allowed'), false);
    }
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_IMAGE_EXTS.has(ext)) {
      return cb(new Error('Invalid file extension. Allowed: ' + Array.from(ALLOWED_IMAGE_EXTS).join(', ')), false);
    }
    cb(null, true);
  },
});

// Image normalization: resize + compress uploaded images
async function normalizeImage(filePath, maxDim = 1200, quality = 80) {
  // Verify file is a real image by magic bytes (not just MIME header)
  const realMime = detectRealMime(filePath);
  if (!realMime) {
    try { fs.unlinkSync(filePath); } catch {}
    throw new Error('File is not a valid image (magic byte check failed)');
  }
  const metadata = await sharp(filePath).metadata();
  const needsResize = metadata.width > maxDim || metadata.height > maxDim;
  const pipeline = sharp(filePath);
  if (needsResize) {
    pipeline.resize(maxDim, maxDim, { fit: 'inside', withoutEnlargement: true });
  }
  const tmpPath = filePath + '.tmp';
  await pipeline.jpeg({ quality, progressive: true }).toFile(tmpPath);
  const origSize = fs.statSync(filePath).size;
  const newSize = fs.statSync(tmpPath).size;
  if (newSize < origSize) {
    fs.renameSync(tmpPath, filePath);
  } else {
    fs.unlinkSync(tmpPath);
  }
}

// ─── AUTH ROUTES ───────────────────────────────────────────────────────────

app.post('/api/auth/register', (req, res) => {
  try {
    let { email, username, password, region } = req.body;
    if (!email || !username || !password) return res.status(400).json({ error: 'Missing required fields' });

    // Sanitize inputs
    email = sanitizeText(email, 255);
    username = sanitizeText(username, 30);
    region = sanitizeText(region, 50);

    // Validate password strength
    if (typeof password !== 'string' || password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters' });
    }
    if (password.length > 128) {
      return res.status(400).json({ error: 'Password too long (max 128 characters)' });
    }
    const hasUpper = /[A-Z]/.test(password);
    const hasLower = /[a-z]/.test(password);
    const hasDigit = /[0-9]/.test(password);
    const hasSpecial = /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?`~]/.test(password);
    if (!hasUpper || !hasLower || !hasDigit || !hasSpecial) {
      return res.status(400).json({ error: 'Password must contain uppercase, lowercase, digits and special characters' });
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Invalid email address' });
    }

    const existing = getOne('SELECT id FROM users WHERE email = ?', [email]);
    if (existing) return res.status(400).json({ error: 'Email already registered' });

    const hash = bcrypt.hashSync(password, BCRYPT_ROUNDS);
    const colors = ['#e056a0', '#8b5cf6', '#10b981', '#f59e0b', '#3b82f6', '#06b6d4', '#ec4899', '#a78bfa'];
    const color = colors[Math.floor(Math.random() * colors.length)];

    const now = new Date().toISOString();
    const id = runInsert(
      'INSERT INTO users (email, username, password_hash, region, color, created_at, name_updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [email, username, hash, region || '', color, now, now]
    );
    const uid = `UID${String(id).padStart(6, '0')}`;
    runAndSave('UPDATE users SET uid = ? WHERE id = ?', [uid, id]);
    const user = getOne('SELECT * FROM users WHERE id = ?', [id]);
    const token = generateToken(user.id, user.token_version || 0);
    const u = formatUser(user, true);
    
    res.cookie('ft_token', token, {
      httpOnly: true,
      secure: SECURE_COOKIE,
      sameSite: 'strict',
      maxAge: TOKEN_MAX_AGE
    });
    const csrfToken = setCsrfCookie(res);
    
    res.json({ user: u, csrfToken });
  } catch (e) {
    console.error('Register error:', e.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.post('/api/auth/login', (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) return res.status(401).json({ error: 'Invalid email or password' });

    // Check brute-force lockout
    if (checkLoginLockout(email)) {
      const record = loginAttempts.get(email);
      const remaining = Math.ceil((record.lockUntil - Date.now()) / 60000);
      return res.status(429).json({ error: `Account locked. Try again in ${remaining} minute(s).` });
    }

    const user = getOne('SELECT * FROM users WHERE email = ?', [email]);
    if (!user || !bcrypt.compareSync(password, user.password_hash)) {
      recordLoginFailure(email);
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    // Check if user is banned
    if (user.banned) {
      return res.status(403).json({ error: 'Account has been suspended.' });
    }

    // Successful login — clear attempts
    clearLoginAttempts(email);

    // Update last_seen timestamp
    const now = new Date().toISOString();
    runAndSave('UPDATE users SET last_seen = ? WHERE id = ?', [now, user.id]);

    const token = generateToken(user.id, user.token_version || 0);
    
    res.cookie('ft_token', token, {
      httpOnly: true,
      secure: SECURE_COOKIE,
      sameSite: 'strict',
      maxAge: 7 * 24 * 60 * 60 * 1000
    });
    const csrfToken = setCsrfCookie(res);
    console.log('[Login] Setting cookies:', {
      ft_token_set: !!token,
      csrf_token_set: !!csrfToken,
      secure_cookie: SECURE_COOKIE,
      sameSite: 'strict'
    });
    
    res.json({ user: formatUser(user, true), csrfToken });
  } catch (e) {
    console.error('Login error:', e.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.post('/api/auth/logout', (req, res) => {
  res.clearCookie('ft_token');
  res.clearCookie('csrf_token');
  res.json({ success: true });
});

// Password change — revokes all existing tokens via token_version increment
app.put('/api/auth/password', authMiddleware, (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ error: 'Current and new password required' });
    }
    if (typeof newPassword !== 'string' || newPassword.length < 8 || newPassword.length > 128) {
      return res.status(400).json({ error: 'New password must be 8-128 characters' });
    }
    const user = getOne('SELECT * FROM users WHERE id = ?', [req.userId]);
    if (!user || !bcrypt.compareSync(currentPassword, user.password_hash)) {
      return res.status(401).json({ error: 'Current password is incorrect' });
    }
    const newHash = bcrypt.hashSync(newPassword, BCRYPT_ROUNDS);
    revokeUserTokens(req.userId);
    runAndSave('UPDATE users SET password_hash = ?, token_version = token_version + 1 WHERE id = ?', [newHash, req.userId]);
    res.json({ success: true, message: 'Password changed. All other sessions have been revoked.' });
  } catch (e) {
    console.error('Password change error:', e.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.get('/api/auth/me', authMiddleware, (req, res) => {
  const user = getOne('SELECT * FROM users WHERE id = ?', [req.userId]);
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json({ user: formatUser(user, true) });
});

// Check if user has at least one social contact
app.get('/api/auth/has-social', authMiddleware, (req, res) => {
  const user = getOne('SELECT fb, line, ig, tg FROM users WHERE id = ?', [req.userId]);
  if (!user) return res.status(404).json({ error: 'User not found' });
  const hasSocial = !!(user.fb || user.line || user.ig || user.tg);
  res.json({ hasSocial });
});

app.put('/api/auth/profile', authMiddleware, (req, res) => {
  try {
    const { name, bio, fb, line, ig, tg } = req.body;
    const currentUser = getOne('SELECT username, name_updated_at FROM users WHERE id = ?', [req.userId]);
    if (!currentUser) return res.status(404).json({ error: 'User not found' });

    // Sanitize inputs
    const safeName = name ? sanitizeText(name, 30) : null;
    const safeBio = bio ? sanitizeText(bio, 300) : '';
    const safeFb = fb ? sanitizeText(fb, 200) : '';
    const safeLine = line ? sanitizeText(line, 100) : '';
    const safeIg = ig ? sanitizeText(ig, 100) : '';
    const safeTg = tg ? sanitizeText(tg, 100) : '';

    if (safeName && safeName !== currentUser.username) {
      const createdAt = new Date(currentUser.created_at);
      const now = new Date();
      const fourteenDays = 14 * 24 * 60 * 60 * 1000;
      if ((now - createdAt) < fourteenDays) {
        const remaining = Math.ceil((fourteenDays - (now - createdAt)) / (24 * 60 * 60 * 1000));
        return res.status(400).json({ error: `Nickname can only be changed 14 days after registration. ${remaining} day(s) remaining.`, daysRemaining: remaining });
      }
    }

    const nameUpdatedAt = (safeName && safeName !== currentUser.username) ? new Date().toISOString() : currentUser.name_updated_at;

    runAndSave(
      'UPDATE users SET username = ?, bio = ?, fb = ?, line = ?, ig = ?, tg = ?, name_updated_at = ? WHERE id = ?',
      [safeName || currentUser.username, safeBio, safeFb, safeLine, safeIg, safeTg, nameUpdatedAt, req.userId]
    );
    const user = getOne('SELECT * FROM users WHERE id = ?', [req.userId]);
    res.json({ user: formatUser(user, true) });
  } catch (e) {
    console.error('Update profile error:', e.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.post('/api/auth/avatar', authMiddleware, upload.single('avatar'), async (req, res) => {
  try {
    await normalizeImage(path.join(uploadsDir, req.file.filename));
    const avatarUrl = `/uploads/${req.file.filename}`;
    runAndSave('UPDATE users SET avatar = ? WHERE id = ?', [avatarUrl, req.userId]);
    res.json({ avatar: avatarUrl });
  } catch (e) {
    console.error('Avatar upload error:', e.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── ITEM ROUTES ───────────────────────────────────────────────────────────

app.get('/api/items', (req, res) => {
  try {
    const { type, search, seller_id, status, category, ip, page = 1, limit = 20,
            priceMin, priceMax, since, tag, city, sort, condition } = req.query;
    const pageNum = parseInt(page) || 1;
    let limitNum = parseInt(limit) || 20;
    // Enforce limits: max 100 items per page, max page 1000
    if (limitNum > 100) limitNum = 100;
    if (pageNum > 1000) return res.status(400).json({ error: 'Page number too large' });
    const offset = (pageNum - 1) * limitNum;
    // Sanitize search string: max 100 chars
    const sanitizedSearch = search ? String(search).slice(0, 100) : null;
    
    let query = `
      SELECT i.*, u.username as seller_name, u.uid as seller_uid, u.color as seller_color, u.rating as seller_rating, 
             u.review_count as seller_review_count, u.verified as seller_verified,
             u.fb as seller_fb, u.line as seller_line, u.ig as seller_ig, u.tg as seller_tg
      FROM items i JOIN users u ON i.seller_id = u.id
      WHERE 1=1
    `;
    const params = [];
    if (status) {
      query += ' AND i.status = ?'; params.push(status);
    } else if (!seller_id) {
      query += " AND i.status = 'active'";
    }
    if (type) { query += ' AND i.type = ?'; params.push(type); }
    if (category) {
      // Support parent categories: include all child categories too
      query += ' AND i.category_slug IN (SELECT slug FROM categories WHERE slug = ? OR parent = ?)';
      params.push(category, category);
    }
    if (ip) {
      const ips = String(ip).split(',').map(s => s.trim()).filter(Boolean);
      if (ips.length > 0) {
        const ipClauses = ips.map(() => 'i.ip_slug = ?').join(' OR ');
        query += ` AND (${ipClauses})`;
        ips.forEach(s => params.push(s));
      }
    }
    
    // ── Condition filter (sealed/new/used/flawed/other) ──
    if (condition) {
      query += ' AND i.condition_key = ?';
      params.push(String(condition));
    }
    
    // ── Price range ──
    if (priceMin) {
      query += ' AND CAST(i.price_value AS REAL) >= ?';
      params.push(parseFloat(priceMin));
    }
    if (priceMax) {
      query += ' AND CAST(i.price_value AS REAL) <= ?';
      params.push(parseFloat(priceMax));
    }
    
    // ── Time filter ──
    if (since) {
      const now = new Date();
      let sinceDate;
      if (since === 'today') {
        sinceDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      } else if (since === '3days') {
        sinceDate = new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000);
      } else if (since === '7days') {
        sinceDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      }
      if (sinceDate) {
        query += ' AND i.created_at >= ?';
        params.push(sinceDate.toISOString());
      }
    }
    
    // ── City filter ──
    if (city) {
      query += ' AND i.city = ?';
      params.push(city);
    }
    
    // ── Tag filter (comma-separated) ──
    if (tag) {
      const tags = tag.split(',').map(t => t.trim()).filter(Boolean);
      if (tags.length > 0) {
        const tagClauses = tags.map(() => 'i.tag_slugs LIKE ?').join(' OR ');
        query += ` AND (${tagClauses})`;
        tags.forEach(t => params.push(`%"${t}"%`));
      }
    }
    
    if (sanitizedSearch) {
      const s = `%${sanitizedSearch}%`;
      query += ` AND (
        i.title LIKE ? OR i.series LIKE ? OR i.pid LIKE ? OR i.description LIKE ?
        OR i.type LIKE ? OR i.character_name LIKE ? OR i.tags LIKE ? OR i."condition" LIKE ?
        OR i.category_slug IN (SELECT slug FROM categories WHERE name_en LIKE ? OR name_zh LIKE ? OR name_vi LIKE ?)
        OR i.ip_slug IN (SELECT slug FROM ips WHERE name_en LIKE ? OR name_zh LIKE ? OR name_vi LIKE ?)
        OR i.ip_slug IN (SELECT ip_slug FROM characters WHERE name_en LIKE ? OR name_zh LIKE ? OR name_vi LIKE ?)
      )`;
      params.push(s, s, s, s, s, s, s, s, s, s, s, s, s, s, s, s, s);

      const matchingTags = getAll(
        "SELECT DISTINCT slug FROM canonical_tags WHERE name_en LIKE ? OR synonyms LIKE ?",
        [s, s]
      );
      if (matchingTags.length > 0) {
        const tagConditions = matchingTags.map(() => "i.tag_slugs LIKE ?").join(' OR ');
        query += ` OR (${tagConditions})`;
        matchingTags.forEach(t => params.push(`%${t.slug}%`));
      }

      const allIps = getAll("SELECT slug, aliases FROM ips WHERE aliases LIKE ?", [s]);
      if (allIps.length > 0) {
        const ipOrs = allIps.map(() => 'i.ip_slug = ?').join(' OR ');
        query += ` OR (${ipOrs})`;
        allIps.forEach(ip => params.push(ip.slug));
      }
      const allChars = getAll("SELECT ip_slug, slug FROM characters WHERE aliases LIKE ? OR name_en LIKE ? OR name_zh LIKE ? OR name_vi LIKE ?", [s, s, s, s]);
      if (allChars.length > 0) {
        const charOrs = allChars.map(() => '(i.ip_slug = ? AND i.character_slug = ?)').join(' OR ');
        query += ` OR (${charOrs})`;
        allChars.forEach(ch => { params.push(ch.ip_slug); params.push(ch.slug); });
      }
    }
    if (seller_id) { query += ' AND i.seller_id = ?'; params.push(seller_id); }
    
    // ── Sort ──
    const sortNum = parseInt(sort) || 0;
    if (sortNum === 4) {
      query += ' ORDER BY RANDOM()';
    } else if (sortNum === 1) {
      query += ' ORDER BY CAST(i.price_value AS REAL) ASC, i.created_at DESC';
    } else if (sortNum === 2) {
      query += ' ORDER BY CAST(i.price_value AS REAL) DESC, i.created_at DESC';
    } else if (sortNum === 3) {
      query += ' ORDER BY u.rating DESC, i.created_at DESC';
    } else {
      query += ' ORDER BY i.created_at DESC';
    }
    
    // Build the same WHERE conditions for COUNT query
    const buildCountConditions = () => {
      let cq = '';
      const cp = [];
      if (status) { cq += ' AND i.status = ?'; cp.push(status); }
      else if (!seller_id) { cq += " AND i.status = 'active'"; }
      if (type) { cq += ' AND i.type = ?'; cp.push(type); }
      if (category) {
        cq += ' AND i.category_slug IN (SELECT slug FROM categories WHERE slug = ? OR parent = ?)';
        cp.push(category, category);
      }
      if (ip) {
        const ips = String(ip).split(',').map(s => s.trim()).filter(Boolean);
        if (ips.length > 0) {
          const ipClauses = ips.map(() => 'i.ip_slug = ?').join(' OR ');
          cq += ` AND (${ipClauses})`;
          ips.forEach(s => cp.push(s));
        }
      }
      if (priceMin) { cq += ' AND CAST(i.price_value AS REAL) >= ?'; cp.push(parseFloat(priceMin)); }
      if (priceMax) { cq += ' AND CAST(i.price_value AS REAL) <= ?'; cp.push(parseFloat(priceMax)); }
      if (condition) { cq += ' AND i.condition_key = ?'; cp.push(String(condition)); }
      if (since) {
        const now = new Date();
        let sinceDate;
        if (since === 'today') sinceDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        else if (since === '3days') sinceDate = new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000);
        else if (since === '7days') sinceDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        if (sinceDate) { cq += ' AND i.created_at >= ?'; cp.push(sinceDate.toISOString()); }
      }
      if (city) { cq += ' AND i.city = ?'; cp.push(city); }
      if (tag) {
        const tags = tag.split(',').map(t => t.trim()).filter(Boolean);
        if (tags.length > 0) {
          cq += ' AND (' + tags.map(() => 'i.tag_slugs LIKE ?').join(' OR ') + ')';
          tags.forEach(t => cp.push(`%"${t}"%`));
        }
      }
      if (sanitizedSearch) {
        const s = `%${sanitizedSearch}%`;
        cq += ` AND (i.title LIKE ? OR i.series LIKE ? OR i.pid LIKE ? OR i.description LIKE ? OR i.type LIKE ? OR i.character_name LIKE ? OR i.tags LIKE ? OR i."condition" LIKE ?)`;
        cp.push(s, s, s, s, s, s, s, s);
      }
      if (seller_id) { cq += ' AND i.seller_id = ?'; cp.push(seller_id); }
      return { cq, cp };
    };
    const { cq: countWhere, cp: countParams } = buildCountConditions();
    const countResult = getOne(
      `SELECT COUNT(*) as total FROM items i JOIN users u ON i.seller_id = u.id WHERE 1=1${countWhere}`,
      countParams
    );
    const total = countResult ? countResult.total : 0;
    
    // 添加分页
    query += ' LIMIT ? OFFSET ?';
    params.push(limitNum, offset);

    const rows = getAll(query, params);
    
    // Get price range for current filter conditions (without price filter)
    // Build a separate query without price conditions
    let priceRangeWhere = '';
    const priceRangeParams = [];
    
    if (status) { priceRangeWhere += ' AND i.status = ?'; priceRangeParams.push(status); }
    else if (!seller_id) { priceRangeWhere += " AND i.status = 'active'"; }
    if (type) { priceRangeWhere += ' AND i.type = ?'; priceRangeParams.push(type); }
    if (category) {
      priceRangeWhere += ' AND i.category_slug IN (SELECT slug FROM categories WHERE slug = ? OR parent = ?)';
      priceRangeParams.push(category, category);
    }
    if (ip) {
      const ips = String(ip).split(',').map(s => s.trim()).filter(Boolean);
      if (ips.length > 0) {
        const ipClauses = ips.map(() => 'i.ip_slug = ?').join(' OR ');
        priceRangeWhere += ` AND (${ipClauses})`;
        ips.forEach(s => priceRangeParams.push(s));
      }
    }
    if (condition) { priceRangeWhere += ' AND i.condition_key = ?'; priceRangeParams.push(String(condition)); }
    // Skip priceMin/priceMax for price range query
    if (since) {
      const now = new Date();
      let sinceDate;
      if (since === 'today') sinceDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      else if (since === '3days') sinceDate = new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000);
      else if (since === '7days') sinceDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      if (sinceDate) { priceRangeWhere += ' AND i.created_at >= ?'; priceRangeParams.push(sinceDate.toISOString()); }
    }
    if (city) { priceRangeWhere += ' AND i.city = ?'; priceRangeParams.push(city); }
    if (tag) {
      const tags = tag.split(',').map(t => t.trim()).filter(Boolean);
      if (tags.length > 0) {
        priceRangeWhere += ' AND (' + tags.map(() => 'i.tag_slugs LIKE ?').join(' OR ') + ')';
        tags.forEach(t => priceRangeParams.push(`%"${t}"%`));
      }
    }
    if (seller_id) { priceRangeWhere += ' AND i.seller_id = ?'; priceRangeParams.push(seller_id); }
    
    // Add search condition to price range query
    if (sanitizedSearch) {
      const s = `%${sanitizedSearch}%`;
      priceRangeWhere += ` AND (i.title LIKE ? OR i.series LIKE ? OR i.pid LIKE ? OR i.description LIKE ? OR i.type LIKE ? OR i.character_name LIKE ? OR i.tags LIKE ? OR i."condition" LIKE ?)`;
      priceRangeParams.push(s, s, s, s, s, s, s, s);
    }
    
    const priceRangeQuery = `
      SELECT 
        MIN(CAST(i.price_value AS REAL)) as minPrice,
        MAX(CAST(i.price_value AS REAL)) as maxPrice
      FROM items i JOIN users u ON i.seller_id = u.id
      WHERE 1=1${priceRangeWhere}
    `;
    const priceRangeResult = getOne(priceRangeQuery, priceRangeParams);
    
    res.json({ 
      items: rows.map(formatItem),
      pagination: {
        page: pageNum,
        limit: limitNum,
        total: total,
        totalPages: Math.ceil(total / limitNum)
      },
      priceRange: {
        min: priceRangeResult?.minPrice || 0,
        max: priceRangeResult?.maxPrice || 0
      }
    });
  } catch (e) {
    console.error('Get items error:', e.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Track browse view and check limit
app.post('/api/daily/view', authMiddleware, (req, res) => {
  try {
    const today = new Date().toISOString().slice(0, 10);
    const usage = getOrCreateDailyUsage(req.userId);
    if ((usage.view_count || 0) >= 30) {
      return res.status(400).json({ error: 'Daily view limit reached (30/day)', limitReached: true });
    }
    runAndSave('UPDATE daily_usage SET view_count = view_count + 1 WHERE user_id = ? AND usage_date = ?', [req.userId, today]);
    res.json({ success: true, viewsUsed: (usage.view_count || 0) + 1, viewsMax: 30 });
  } catch (e) {
    console.error('Daily view error:', e.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.get('/api/items/:id', (req, res) => {
  try {
    const row = getOne(`
      SELECT i.*, u.username as seller_name, u.uid as seller_uid, u.color as seller_color, u.rating as seller_rating,
             u.review_count as seller_review_count, u.verified as seller_verified,
             u.fb as seller_fb, u.line as seller_line, u.ig as seller_ig, u.tg as seller_tg,
             u.created_at as seller_since, u.last_seen as seller_last_seen
      FROM items i JOIN users u ON i.seller_id = u.id
      WHERE i.id = ?
    `, [req.params.id]);
    if (!row) return res.status(404).json({ error: 'Item not found' });
    res.json({ item: formatItem(row) });
  } catch (e) {
    console.error('Get item error:', e.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.post('/api/items', authMiddleware, async (req, res) => {
  try {
    const body = req.body || {};

    // Sanitize text inputs FIRST (before destructuring) so destructured vars are also clean
    body.title = sanitizeText(body.title, 80);
    body.desc = sanitizeText(body.desc, 1000);
    body.series = sanitizeText(body.series, 50);
    body.character = sanitizeText(body.character, 50);
    body.city = sanitizeText(body.city, 100);
    body.address = sanitizeText(body.address, 200);

    const { type, series, character, title, desc, tags, condition, price, currency, priceValue, delivery, quantity, gradient,
            categorySlug, ipSlug, characterSlug, officiality, conditionKey, tagSlugs,
            batch, mode, comboItems } = body;

    // Detect mode: 'combo' = multi-product combo, 'batch' = multi-item batch, 'single' = default
    const effectiveMode = mode || (batch && Array.isArray(batch) ? 'batch' : 'single');

    // ── COMBO mode: multiple products sold as one listing ──
    if (effectiveMode === 'combo') {
      if (!type || !title || !price || !comboItems || !Array.isArray(comboItems) || comboItems.length === 0) {
        return res.status(400).json({ error: 'Missing required fields for combo (type, title, price, comboItems)' });
      }
      const today = new Date().toISOString().slice(0, 10);
      const usage = getOrCreateDailyUsage(req.userId);
      if ((usage.post_count || 0) >= 10) {
        return res.status(400).json({ error: 'Daily post limit reached (10/day)', limitReached: true });
      }
      const groupId = `GRP${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).slice(2, 10).toUpperCase()}${Math.random().toString(36).slice(2, 10).toUpperCase()}`;
      const db = await getDb();
      try {
        db.exec('BEGIN');
        const now = new Date().toISOString();
        const expiry = new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString();

        const createdItems = [];
        for (let idx = 0; idx < comboItems.length; idx++) {
          const ci = comboItems[idx];
          const ciQty = ci.quantity || 1;
          const ciQtyErr = validate.quantity(ciQty);
          if (ciQtyErr) {
            db.exec('ROLLBACK');
            return res.status(400).json({ error: `Item ${idx + 1}: ${ciQtyErr}` });
          }
          const itemTitle = idx === 0 ? title : (ci.name || `Item ${idx + 1}`);
          const itemPrice = idx === 0 ? price : (ci.price || price);
          const itemPriceValue = idx === 0 ? (priceValue || 0) : (ci.priceValue || 0);
          const itemCurrency = idx === 0 ? (currency || '₫') : (ci.currency || currency || '₫');
          const h = 180 + Math.floor(Math.random() * 120);
          const id = runInsert(
            `INSERT INTO items (seller_id, type, series, character_name, title, description, tags, "condition", price, currency, price_value, delivery, quantity, gradient, height, created_at, last_modified_at, expires_at, category_slug, ip_slug, character_slug, officiality, condition_key, tag_slugs, city, address, pay_method, group_id, combo_flag) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [req.userId, type, series || '', ci.characterName || character || '', itemTitle, (idx === 0 ? (desc || '') : (ci.desc || '')), JSON.stringify(tags || []), ci.condition || condition || '', itemPrice, itemCurrency, itemPriceValue, delivery || '', ciQty, JSON.stringify(gradient || ['#333','#555']), h, now, now, expiry,
             categorySlug || '', ipSlug || '', characterSlug || '', officiality || 'official', ci.conditionKey || conditionKey || '', JSON.stringify(tagSlugs || []), body.city || '', body.address || '', body.payMethod || '', groupId, 1]
          );
          const pid = `PID${String(id).padStart(6, '0')}`;
          const shareCode = generateShareCode();
          runAndSave('UPDATE items SET pid = ?, share_code = ? WHERE id = ?', [pid, shareCode, id]);
          createdItems.push(id);
        }
        db.exec('COMMIT');
        runAndSave('UPDATE daily_usage SET post_count = post_count + 1 WHERE user_id = ? AND usage_date = ?', [req.userId, today]);
        const items = createdItems.map(id => formatItem(getOne('SELECT * FROM items WHERE id = ?', [id])));
        return res.status(201).json({ items, groupId, mode: 'combo' });
      } catch (comboErr) {
        try { db.exec('ROLLBACK'); } catch {}
        throw comboErr;
      }
    }

    // ── BATCH mode ──
    if (effectiveMode === 'batch' && batch && Array.isArray(batch) && batch.length > 1) {
      const today = new Date().toISOString().slice(0, 10);
      const usage = getOrCreateDailyUsage(req.userId);
      const remaining = 10 - (usage.post_count || 0);
      if (remaining <= 0) {
        return res.status(400).json({ error: 'Daily post limit reached (10/day)', limitReached: true });
      }
      const toCreate = batch.slice(0, Math.min(batch.length, remaining));
      const groupId = `GRP${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).slice(2, 10).toUpperCase()}${Math.random().toString(36).slice(2, 10).toUpperCase()}`;
      const db = await getDb();
      try {
        db.exec('BEGIN');
        const now = new Date().toISOString();
        const expiry = new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString();

        const createdItems = [];
        for (const v of toCreate) {
          if (!v || v.price == null) continue;
          const vQty = v.quantity || 1;
          const vQtyErr = validate.quantity(vQty);
          if (vQtyErr) {
            db.exec('ROLLBACK');
            return res.status(400).json({ error: vQtyErr });
          }
          const h = 180 + Math.floor(Math.random() * 120);
          const vTags = v.tags || tags || [];
          const vCond = v.condition || condition || '';
          const vCondKey = v.conditionKey || conditionKey || '';
          const vPrice = v.price || price || '';
          const vCurrency = v.currency || currency || '₫';
          const vPriceValue = v.priceValue !== undefined ? v.priceValue : (priceValue || 0);
          const id = runInsert(
            `INSERT INTO items (seller_id, type, series, character_name, title, description, tags, "condition", price, currency, price_value, delivery, quantity, gradient, height, created_at, last_modified_at, expires_at, category_slug, ip_slug, character_slug, officiality, condition_key, tag_slugs, city, address, pay_method, group_id, combo_flag) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [req.userId, type, series || '', v.characterName || character || '', v.name || title, v.desc || desc || '', JSON.stringify(vTags), vCond, vPrice, vCurrency, vPriceValue, delivery || '', vQty, JSON.stringify(gradient || ['#333','#555']), h, now, now, expiry,
             categorySlug || '', ipSlug || '', characterSlug || '', officiality || 'official', vCondKey, JSON.stringify(tagSlugs || []), body.city || '', body.address || '', body.payMethod || '', groupId, 0]
          );
          const pid = `PID${String(id).padStart(6, '0')}`;
          const shareCode = generateShareCode();
          runAndSave('UPDATE items SET pid = ?, share_code = ? WHERE id = ?', [pid, shareCode, id]);
          createdItems.push(id);
        }
        db.exec('COMMIT');
        runAndSave('UPDATE daily_usage SET post_count = post_count + ? WHERE user_id = ? AND usage_date = ?', [createdItems.length, req.userId, today]);
        const items = createdItems.map(id => formatItem(getOne('SELECT * FROM items WHERE id = ?', [id])));
        return res.status(201).json({ items, groupId, batch: true });
      } catch (batchErr) {
        try { db.exec('ROLLBACK'); } catch {}
        throw batchErr;
      }
    }

    // ── SINGLE item mode ──
    if (!type || !title || !price) return res.status(400).json({ error: 'Missing required fields' });
    const qtyErr = validate.quantity(quantity);
    if (qtyErr) return res.status(400).json({ error: qtyErr });
    const today = new Date().toISOString().slice(0, 10);
    const usage = getOrCreateDailyUsage(req.userId);
    if ((usage.post_count || 0) >= 10) {
      return res.status(400).json({ error: 'Daily post limit reached (10/day)', limitReached: true });
    }
    const now = new Date().toISOString();
    const h = 180 + Math.floor(Math.random() * 120);
    const expiry = new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString();
    const insertValues = [req.userId, type, series || '', character || '', title, desc || '', JSON.stringify(tags || []), condition || '', price, currency || '₫', priceValue || 0, delivery || '', quantity || 1, JSON.stringify(gradient || ['#333','#555']), h, now, now, expiry,
       categorySlug || '', ipSlug || '', characterSlug || '', officiality || 'official', conditionKey || '', JSON.stringify(tagSlugs || []), body.city || '', body.address || '', body.payMethod || '', '', 0];
    const id = runInsert(
      `INSERT INTO items (seller_id, type, series, character_name, title, description, tags, "condition", price, currency, price_value, delivery, quantity, gradient, height, created_at, last_modified_at, expires_at, category_slug, ip_slug, character_slug, officiality, condition_key, tag_slugs, city, address, pay_method, group_id, combo_flag) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      insertValues
    );
    const pid = `PID${String(id).padStart(6, '0')}`;
    const shareCode = generateShareCode();
    runAndSave('UPDATE items SET pid = ?, share_code = ? WHERE id = ?', [pid, shareCode, id]);
    runAndSave('UPDATE daily_usage SET post_count = post_count + 1 WHERE user_id = ? AND usage_date = ?', [req.userId, today]);
    const item = getOne('SELECT * FROM items WHERE id = ?', [id]);
    res.status(201).json({ item: formatItem(item) });
  } catch (e) {
    console.error('Create item error:', e.stack || e.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.put('/api/items/:id', authMiddleware, (req, res) => {
  try {
    const item = getOne('SELECT * FROM items WHERE id = ? AND seller_id = ?', [req.params.id, req.userId]);
    if (!item) return res.status(403).json({ error: 'Not your item' });

    if (item.status === 'delisted') {
      return res.status(400).json({ error: 'Cannot edit a delisted item' });
    }

    let { type, series, character, title, desc, tags, condition, price, currency, priceValue, delivery, quantity, gradient,
            categorySlug, ipSlug, characterSlug, officiality, conditionKey, tagSlugs } = req.body;

    // Sanitize text inputs (only if provided)
    if (title !== undefined) title = sanitizeText(title, 80);
    if (desc !== undefined) desc = sanitizeText(desc, 1000);
    if (series !== undefined) series = sanitizeText(series, 50);
    if (character !== undefined) character = sanitizeText(character, 50);
    const now = new Date().toISOString();

    const trackChange = (fieldName, oldVal, newVal) => {
      if (oldVal !== newVal && newVal !== undefined && newVal !== null && newVal !== '') {
        runAndSave(
          'INSERT INTO edit_history (item_id, field_name, old_value, new_value, changed_at) VALUES (?, ?, ?, ?, ?)',
          [req.params.id, fieldName, String(oldVal || ''), String(newVal), now]
        );
      }
    };

    const newPrice = price || item.price;
    const newPriceValue = priceValue !== undefined ? priceValue : item.price_value;

    const priceChanged = newPrice !== item.price || newPriceValue !== item.price_value;
    if (priceChanged) {
      runAndSave(
        'INSERT INTO price_history (item_id, old_price, old_price_value, new_price, new_price_value, changed_at) VALUES (?, ?, ?, ?, ?, ?)',
        [req.params.id, item.price, item.price_value, newPrice, newPriceValue, now]
      );
      // Removed: trackChange('price', item.price, newPrice); - Avoid duplicate price change record
    }

    const descChanged = desc !== undefined && desc !== item.description;
    if (descChanged) {
      trackChange('description', item.description, desc);
    }

    if (priceChanged || descChanged) {
      runAndSave('UPDATE items SET last_modified_at = ? WHERE id = ?', [now, req.params.id]);
    }

    if (title !== undefined && title !== item.title) {
      trackChange('title', item.title, title);
    }

    if (type !== undefined && type !== item.type) {
      trackChange('type', item.type, type);
    }

    if (condition !== undefined && condition !== item.condition) {
      trackChange('condition', item.condition, condition);
    }

    runAndSave(
      'UPDATE items SET type=?, series=?, character_name=?, title=?, description=?, tags=?, "condition"=?, price=?, currency=?, price_value=?, delivery=?, quantity=?, gradient=?, category_slug=?, ip_slug=?, character_slug=?, officiality=?, condition_key=?, tag_slugs=? WHERE id=?',
      [type || item.type, series || item.series, character || item.character_name,
       title || item.title, desc !== undefined ? desc : item.description, tags ? JSON.stringify(tags) : item.tags,
       condition || item.condition, newPrice, currency || item.currency,
       newPriceValue, delivery || item.delivery, quantity || item.quantity,
       gradient ? JSON.stringify(gradient) : item.gradient,
       categorySlug !== undefined ? categorySlug : (item.category_slug || ''),
       ipSlug !== undefined ? ipSlug : (item.ip_slug || ''),
       characterSlug !== undefined ? characterSlug : (item.character_slug || ''),
       officiality !== undefined ? officiality : (item.officiality || 'official'),
       conditionKey !== undefined ? conditionKey : (item.condition_key || ''),
       tagSlugs !== undefined ? JSON.stringify(tagSlugs) : (item.tag_slugs || '[]'),
       req.params.id]
    );
    const updated = getOne('SELECT * FROM items WHERE id = ?', [req.params.id]);
    res.json({ item: formatItem(updated) });
  } catch (e) {
    console.error('Update item error:', e.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.post('/api/items/:id/refresh', authMiddleware, (req, res) => {
  try {
    const item = getOne('SELECT * FROM items WHERE id = ? AND seller_id = ?', [req.params.id, req.userId]);
    if (!item) return res.status(403).json({ error: 'Not your item' });
    if (item.status === 'delisted') return res.status(400).json({ error: 'Cannot refresh a delisted item' });
    const now = new Date().toISOString();
    runAndSave('UPDATE items SET refreshed_at = ?, last_modified_at = ? WHERE id = ?', [now, now, req.params.id]);
    const updated = getOne('SELECT * FROM items WHERE id = ?', [req.params.id]);
    res.json({ item: formatItem(updated) });
  } catch (e) {
    console.error('Refresh item error:', e.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.delete('/api/items/:id', authMiddleware, (req, res) => {
  try {
    const item = getOne('SELECT * FROM items WHERE id = ? AND seller_id = ?', [req.params.id, req.userId]);
    if (!item) return res.status(403).json({ error: 'Not your item' });
    runAndSave('DELETE FROM item_comments WHERE item_id = ?', [req.params.id]);
    runAndSave('DELETE FROM notifications WHERE related_item_id = ?', [req.params.id]);
    runAndSave('DELETE FROM items WHERE id = ?', [req.params.id]);
    res.json({ success: true });
  } catch (e) {
    console.error('Delete item error:', e.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Delist / mark as sold
app.patch('/api/items/:id/status', authMiddleware, (req, res) => {
  try {
    const { status, reason } = req.body;
    if (!status || !['active', 'sold', 'delisted'].includes(status)) {
      return res.status(400).json({ error: 'Invalid status' });
    }
    const item = getOne('SELECT * FROM items WHERE id = ? AND seller_id = ?', [req.params.id, req.userId]);
    if (!item) return res.status(403).json({ error: 'Not your item' });

    if (item.status === 'delisted' && status !== 'delisted') {
      return res.status(400).json({ error: 'Cannot restore a delisted item' });
    }

    const now = new Date().toISOString();
    if (status === 'delisted') {
      runAndSave('UPDATE items SET status = ?, delist_reason = ?, delist_at = ? WHERE id = ?', [status, reason || '', now, req.params.id]);
      runAndSave('DELETE FROM item_comments WHERE item_id = ?', [req.params.id]);
      runAndSave('DELETE FROM notifications WHERE related_item_id = ?', [req.params.id]);
    } else {
      runAndSave('UPDATE items SET status = ? WHERE id = ?', [status, req.params.id]);
    }
    const updated = getOne('SELECT * FROM items WHERE id = ?', [req.params.id]);
    res.json({ item: formatItem(updated) });
  } catch (e) {
    console.error('Update item status error:', e.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Lookup item by share_code (encrypted direct link — unguessable)
app.get('/api/items/by-code/:code', (req, res) => {
  try {
    const row = getOne(`
      SELECT i.*, u.username as seller_name, u.uid as seller_uid, u.color as seller_color, u.rating as seller_rating,
        u.verified as seller_verified, u.review_count as seller_review_count
      FROM items i
      LEFT JOIN users u ON i.seller_id = u.id
      WHERE i.share_code = ? AND i.status != 'delisted'
    `, [req.params.code]);
    if (!row) return res.status(404).json({ error: 'Item not found' });
    res.json({ item: formatItem(row) });
  } catch (e) {
    console.error('lookup by share_code error:', e.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get group items (items in the same combo/group)
app.get('/api/items/:id/group', (req, res) => {
  try {
    const item = getOne('SELECT group_id FROM items WHERE id = ?', [req.params.id]);
    if (!item || !item.group_id) {
      return res.json({ items: [] });
    }
    const rows = getAll(`
      SELECT i.*, u.username as seller_name, u.uid as seller_uid, u.color as seller_color, u.rating as seller_rating,
        u.verified as seller_verified, u.review_count as seller_review_count
      FROM items i
      LEFT JOIN users u ON i.seller_id = u.id
      WHERE i.group_id = ? AND i.id != ? AND i.status != 'delisted'
      ORDER BY i.id ASC
    `, [item.group_id, req.params.id]);
    res.json({ items: rows.map(formatItem) });
  } catch (e) {
    console.error('getItemGroup error:', e.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get price history for an item
app.get('/api/items/:id/price-history', (req, res) => {
  try {
    const rows = getAll('SELECT * FROM price_history WHERE item_id = ? ORDER BY changed_at DESC', [req.params.id]);
    res.json({ history: rows });
  } catch (e) {
    console.error('Price history error:', e.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get edit history for an item
app.get('/api/items/:id/edit-history', (req, res) => {
  try {
    const rows = getAll('SELECT * FROM edit_history WHERE item_id = ? ORDER BY changed_at DESC', [req.params.id]);
    res.json({ history: rows });
  } catch (e) {
    console.error('Edit history error:', e.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.post('/api/items/:id/images', authMiddleware, (req, res) => {
  upload.single('image')(req, res, async (multerErr) => {
    try {
      if (multerErr) {
        if (multerErr.code === 'LIMIT_FILE_SIZE') {
          return res.status(400).json({ error: 'Image too large. Max size is 10MB.' });
        }
        return res.status(400).json({ error: multerErr.message || 'Image upload failed' });
      }
      const item = getOne('SELECT * FROM items WHERE id = ? AND seller_id = ?', [req.params.id, req.userId]);
      if (!item) return res.status(403).json({ error: 'Not your item' });

      await normalizeImage(path.join(uploadsDir, req.file.filename));
      const images = JSON.parse(item.images || '[]');
      const imageUrl = `/uploads/${req.file.filename}`;
      images.push(imageUrl);
      runAndSave('UPDATE items SET images = ? WHERE id = ?', [JSON.stringify(images), req.params.id]);
      res.json({ images });
    } catch (e) {
      console.error('Upload image error:', e.message);
      res.status(500).json({ error: 'Internal server error' });
    }
  });
});

// ─── USER / SELLER ROUTES ──────────────────────────────────────────────────

app.get('/api/users/:id', (req, res) => {
  try {
    const user = getOne('SELECT id, uid, email, username, region, bio, avatar, color, verified, rating, review_count, fb, line, ig, tg, created_at, name_updated_at, last_seen FROM users WHERE id = ?', [req.params.id]);
    if (!user) return res.status(404).json({ error: 'User not found' });
    // Determine if requester is the owner (via token) or admin
    let isOwner = false;
    try {
      const token = req.cookies?.ft_token || (req.headers.authorization || '').replace('Bearer ', '');
      if (token) {
        const jwt = require('jsonwebtoken');
        const payload = jwt.verify(token, process.env.JWT_SECRET);
        isOwner = payload.userId === user.id;
      }
    } catch { /* anonymous — hide private fields */ }
    res.json({ user: formatUser(user, isOwner) });
  } catch (e) {
    console.error('Get user error:', e.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.get('/api/users/:id/items', (req, res) => {
  try {
    const { page = 1, limit = 50 } = req.query;
    const pageNum = parseInt(page) || 1;
    let limitNum = parseInt(limit) || 50;
    if (limitNum > 100) limitNum = 100;
    if (pageNum > 1000) return res.status(400).json({ error: 'Page number too large' });
    const offset = (pageNum - 1) * limitNum;
    
    const countRow = getOne(
      'SELECT COUNT(*) as total FROM items i JOIN users u ON i.seller_id = u.id WHERE i.seller_id = ?',
      [req.params.id]
    );
    const total = countRow ? countRow.total : 0;
    
    const rows = getAll(`
      SELECT i.*, u.username as seller_name, u.uid as seller_uid, u.color as seller_color, u.rating as seller_rating,
             u.review_count as seller_review_count, u.verified as seller_verified,
             u.fb as seller_fb, u.line as seller_line, u.ig as seller_ig, u.tg as seller_tg
      FROM items i JOIN users u ON i.seller_id = u.id
      WHERE i.seller_id = ?
      ORDER BY i.created_at DESC
      LIMIT ? OFFSET ?
    `, [req.params.id, limitNum, offset]);
    res.json({ 
      items: rows.map(formatItem),
      pagination: {
        page: pageNum,
        limit: limitNum,
        total: total,
        totalPages: Math.ceil(total / limitNum)
      }
    });
  } catch (e) {
    console.error('Get user items error:', e.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── REVIEW ROUTES ─────────────────────────────────────────────────────────

app.get('/api/reviews/seller/:sellerId', (req, res) => {
  try {
    const reviews = getAll('SELECT * FROM reviews WHERE seller_id = ? ORDER BY created_at DESC', [req.params.sellerId]);
    res.json({ reviews });
  } catch (e) {
    console.error('Get reviews error:', e.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.post('/api/reviews', authMiddleware, (req, res) => {
  try {
    const { sellerId, rating, comment } = req.body;
    if (!sellerId || !rating) return res.status(400).json({ error: 'Missing required fields' });
    if (req.userId === sellerId) return res.status(400).json({ error: 'Cannot review yourself' });

    const safeComment = sanitizeHtml((comment || '').slice(0, 500));
    const now = new Date().toISOString();
    const reviewer = getOne('SELECT username FROM users WHERE id = ?', [req.userId]);
    runAndSave(
      'INSERT INTO reviews (seller_id, reviewer_id, reviewer_name, rating, comment, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      [sellerId, req.userId, reviewer.username, rating, safeComment, now]
    );

    const stats = getOne('SELECT AVG(rating) as avg, COUNT(*) as count FROM reviews WHERE seller_id = ?', [sellerId]);
    runAndSave('UPDATE users SET rating = ?, review_count = ? WHERE id = ?', [
      Math.round(stats.avg * 10) / 10, stats.count, sellerId
    ]);

    res.status(201).json({ success: true });
  } catch (e) {
    console.error('Create review error:', e.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── HELPERS ───────────────────────────────────────────────────────────────

function formatUser(u, includePrivate = false) {
  // Check if user is online (last_seen within 5 minutes)
  const isOnline = u.last_seen && (new Date() - new Date(u.last_seen)) < 5 * 60 * 1000;
  const base = {
    id: u.id, uid: u.uid || '', email: includePrivate ? u.email : '', name: u.username, region: u.region, bio: includePrivate ? (u.bio || '') : '',
    avatar: u.avatar || '', color: u.color, verified: !!u.verified,
    rating: u.rating || 0, reviewCount: u.review_count || 0,
    fb: includePrivate ? (u.fb || '') : '', line: includePrivate ? (u.line || '') : '', ig: includePrivate ? (u.ig || '') : '', tg: includePrivate ? (u.tg || '') : '',
    i: u.username ? u.username.charAt(0).toUpperCase() : '?',
    initials: u.username ? u.username.charAt(0).toUpperCase() : '?',
    createdAt: u.created_at,
    since: u.created_at ? u.created_at.slice(0, 7) : '',
    nameUpdatedAt: u.name_updated_at || '',
    isOnline: isOnline,
    lastSeen: u.last_seen || '',
  };
  return base;
}

function formatItem(row) {
  return {
    id: row.id,
    pid: row.pid || '',
    shareCode: row.share_code || '',
    sellerId: row.seller_id,
    type: row.type,
    series: row.series,
    character: row.character_name,
    title: row.title,
    desc: row.description,
    tags: JSON.parse(row.tags || '[]'),
    cond: row.condition,
    condition: row.condition,
    price: row.price,
    currency: row.currency,
    // curr: numeric currency index (0=VND/₫, 1=TWD/NT$, 2=USD) for frontend formatting
    curr: row.currency === 'NT$' ? 1 : row.currency === 'USD' ? 2 : 0,
    priceValue: row.price_value,
    delivery: row.delivery,
    quantity: row.quantity,
    g: JSON.parse(row.gradient || '["#333","#555"]'),
    gradient: JSON.parse(row.gradient || '["#333","#555"]'),
    images: JSON.parse(row.images || '[]'),
    h: row.height || 210,
    status: row.status || 'active',
    delistReason: row.delist_reason || '',
    delistAt: row.delist_at || '',
    createdAt: row.created_at,
    lastModifiedAt: row.last_modified_at || '',
    refreshedAt: row.refreshed_at || '',
    categorySlug: row.category_slug || '',
    ipSlug: row.ip_slug || '',
    characterSlug: row.character_slug || '',
    officiality: row.officiality || 'official',
    conditionKey: row.condition_key || '',
    tagSlugs: JSON.parse(row.tag_slugs || '[]'),
    city: row.city || '',
    address: row.address || '',
    payMethod: row.pay_method || '',
    groupId: row.group_id || '',
    seller: {
      id: row.seller_id,
      uid: row.seller_uid || '',
      name: row.seller_name,
      color: row.seller_color,
      r: row.seller_rating || 0,
      rating: row.seller_rating || 0,
      n: row.seller_review_count || 0,
      reviewCount: row.seller_review_count || 0,
      v: !!row.seller_verified,
      verified: !!row.seller_verified,
      i: row.seller_name ? row.seller_name.charAt(0).toUpperCase() : '?',
      initials: row.seller_name ? row.seller_name.charAt(0).toUpperCase() : '?',
      fb: row.seller_fb || '',
      line: row.seller_line || '',
      ig: row.seller_ig || '',
      tg: row.seller_tg || '',
      isOnline: row.seller_last_seen && (new Date() - new Date(row.seller_last_seen)) < 5 * 60 * 1000,
    },
  };
}

// ─── CATEGORIES / IPs / TAGS ROUTES ─────────────────────────────────────────

app.get('/api/categories', (req, res) => {
  try {
    const cats = getAll('SELECT * FROM categories ORDER BY sort_order');
    res.json({ categories: cats.map(c => ({
      slug: c.slug,
      parent: c.parent || null,
      sortOrder: c.sort_order,
      icon: c.icon,
      nameEn: c.name_en,
      nameZh: c.name_zh,
      nameVi: c.name_vi,
    }))});
  } catch (e) {
    console.error('Get categories error:', e.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.get('/api/ips', (req, res) => {
  try {
    const ips = getAll('SELECT * FROM ips ORDER BY name_en');
    const result = ips.map(ip => {
      const chars = getAll('SELECT * FROM characters WHERE ip_slug = ?', [ip.slug]);
      return {
        slug: ip.slug,
        domain: ip.domain,
        nameEn: ip.name_en,
        nameZh: ip.name_zh,
        nameVi: ip.name_vi,
        aliases: JSON.parse(ip.aliases || '[]'),
        characters: chars.map(ch => ({
          slug: ch.slug,
          nameEn: ch.name_en,
          nameZh: ch.name_zh,
          nameVi: ch.name_vi,
          aliases: JSON.parse(ch.aliases || '[]'),
        })),
      };
    });
    res.json({ ips: result });
  } catch (e) {
    console.error('Get IPs error:', e.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.get('/api/tags', (req, res) => {
  try {
    const tags = getAll('SELECT * FROM canonical_tags ORDER BY "group", slug');
    res.json({ tags: tags.map(t => ({
      slug: t.slug,
      group: t.group,
      nameEn: t.name_en,
      synonyms: JSON.parse(t.synonyms || '[]'),
    }))});
  } catch (e) {
    console.error('Get tags error:', e.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.get('/api/cities', (req, res) => {
  try {
    const cities = getAll("SELECT DISTINCT city FROM items WHERE city != '' AND status = 'active' ORDER BY city");
    res.json({ cities: cities.map(c => c.city) });
  } catch (e) {
    console.error('Get cities error:', e.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── FAVORITES ROUTES ──────────────────────────────────────────────────────

app.get('/api/favorites', authMiddleware, (req, res) => {
  try {
    const rows = getAll(
      'SELECT f.item_id FROM favorites f WHERE f.user_id = ? ORDER BY f.created_at DESC',
      [req.userId]
    );
    res.json({ favorites: rows.map(r => r.item_id) });
  } catch (e) {
    console.error('Get favorites error:', e.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.post('/api/favorites', authMiddleware, (req, res) => {
  try {
    const { itemId } = req.body;
    if (!itemId) return res.status(400).json({ error: 'Missing itemId' });

    const existing = getOne('SELECT id FROM favorites WHERE user_id = ? AND item_id = ?', [req.userId, itemId]);
    if (existing) return res.json({ success: true, favorited: true });

    runAndSave(
      'INSERT INTO favorites (user_id, item_id, created_at) VALUES (?, ?, ?)',
      [req.userId, itemId, new Date().toISOString()]
    );
    res.json({ success: true, favorited: true });
  } catch (e) {
    console.error('Add favorite error:', e.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.delete('/api/favorites/:itemId', authMiddleware, (req, res) => {
  try {
    const itemId = req.params.itemId;
    runAndSave('DELETE FROM favorites WHERE user_id = ? AND item_id = ?', [req.userId, itemId]);
    res.json({ success: true, favorited: false });
  } catch (e) {
    console.error('Remove favorite error:', e.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── DAILY USAGE ────────────────────────────────────────────────────────────

function getOrCreateDailyUsage(userId) {
  const today = new Date().toISOString().slice(0, 10);
  let record = getOne('SELECT * FROM daily_usage WHERE user_id = ? AND usage_date = ?', [userId, today]);
  if (!record) {
    runInsert(
      'INSERT INTO daily_usage (user_id, usage_date, post_count, view_count) VALUES (?, ?, 0, 0)',
      [userId, today]
    );
    record = { post_count: 0, view_count: 0 };
  }
  return record;
}

// Get daily usage stats for the logged-in user
app.get('/api/daily/usage', authMiddleware, (req, res) => {
  try {
    const record = getOrCreateDailyUsage(req.userId);
    res.json({
      postsUsed: record.post_count || 0,
      postsMax: 10,
      viewsUsed: record.view_count || 0,
      viewsMax: 30,
    });
  } catch (e) {
    console.error('Daily usage error:', e.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ── Commento-style item comments ──
app.get('/api/items/:id/comments', (req, res) => {
  try {
    const comments = getAll(
      `SELECT c.id, c.content, c.created_at, c.user_id, c.parent_id,
              u.username as user_name, u.avatar as user_avatar, u.color as user_color
       FROM item_comments c
       JOIN users u ON c.user_id = u.id
       WHERE c.item_id = ?
       ORDER BY c.created_at ASC`,
      [req.params.id]
    );
    res.json({ comments: comments || [] });
  } catch (e) {
    console.error('Get comments error:', e.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.post('/api/items/:id/comments', authMiddleware, (req, res) => {
  try {
    const { content, parentId } = req.body;
    const text = sanitizeHtml((content || '').trim());
    const maxLen = parentId ? 100 : 500;
    if (!text || text.length > maxLen) {
      return res.status(400).json({ error: text ? `Comment too long (max ${maxLen} chars)` : 'Content required' });
    }

    const item = getOne('SELECT id, seller_id, title FROM items WHERE id = ?', [req.params.id]);
    if (!item) return res.status(404).json({ error: 'Item not found' });

    const now = new Date().toISOString();
    const commentId = runInsert(
      'INSERT INTO item_comments (item_id, user_id, parent_id, content, created_at) VALUES (?,?,?,?,?)',
      [req.params.id, req.userId, parentId || null, text, now]
    );

    const commenter = getOne('SELECT username FROM users WHERE id = ?', [req.userId]);
    if (item.seller_id !== req.userId) {
      runAndSave(
        `INSERT INTO notifications (user_id, type, message, related_item_id, related_user_id, comment_id, created_at) VALUES (?,?,?,?,?,?,?)`,
        [item.seller_id, 'comment', `${commenter?.username || 'Someone'} commented on "${item.title}"`, item.id, req.userId, commentId, now]
      );
    }
    if (parentId) {
      const parent = getOne('SELECT user_id FROM item_comments WHERE id = ?', [parentId]);
      if (parent && parent.user_id !== req.userId && parent.user_id !== item.seller_id) {
        runAndSave(
          `INSERT INTO notifications (user_id, type, message, related_item_id, related_user_id, comment_id, created_at) VALUES (?,?,?,?,?,?,?)`,
          [parent.user_id, 'reply', `${commenter?.username || 'Someone'} replied to your comment`, item.id, req.userId, commentId, now]
        );
      }
    }

    res.json({ id: commentId, parent_id: parentId || null, created_at: now });
  } catch (e) {
    console.error('Add comment error:', e.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.delete('/api/comments/:id', authMiddleware, (req, res) => {
  try {
    const comment = getOne(
      `SELECT c.id, c.user_id, c.item_id, i.seller_id
       FROM item_comments c JOIN items i ON c.item_id = i.id WHERE c.id = ?`,
      [req.params.id]
    );
    if (!comment) return res.status(404).json({ error: 'Comment not found' });

    if (comment.user_id !== req.userId && comment.seller_id !== req.userId) {
      return res.status(403).json({ error: 'Not authorized' });
    }

    runAndSave('DELETE FROM item_comments WHERE id = ? OR parent_id = ?', [req.params.id, req.params.id]);
    runAndSave('DELETE FROM notifications WHERE comment_id = ?', [req.params.id]);
    res.json({ ok: true });
  } catch (e) {
    console.error('Delete comment error:', e.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── P2P CHAT ROUTES ───────────────────────────────────────────────────────

// Image message upload (max 5MB)
const imageUpload = multer({
  storage: storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB limit
  fileFilter: (req, file, cb) => {
    const allowedTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type. Allowed: JPG, PNG, GIF, WebP'));
    }
  }
});

app.post('/api/messages/image', authMiddleware, (req, res) => {
  imageUpload.single('image')(req, res, async (multerErr) => {
    try {
      if (multerErr) {
        if (multerErr.code === 'LIMIT_FILE_SIZE') {
          return res.status(400).json({ error: 'Image too large. Max size is 5MB.' });
        }
        return res.status(400).json({ error: multerErr.message || 'Image upload failed' });
      }
      const { to } = req.body;
      if (!to) return res.status(400).json({ error: 'Missing receiver' });
      if (!req.file) return res.status(400).json({ error: 'No image file provided' });
      if (parseInt(to) === parseInt(req.userId)) return res.status(400).json({ error: 'Cannot send message to yourself' });

      await normalizeImage(path.join(uploadsDir, req.file.filename));
      const imageUrl = `/uploads/${req.file.filename}`;
      const now = new Date().toISOString();

      const id = runInsert(
        'INSERT INTO messages (sender_id, receiver_id, content, created_at, type) VALUES (?,?,?,?,?)',
        [req.userId, to, imageUrl, now, 'image']
      );

      const sender = getOne('SELECT username, avatar, color FROM users WHERE id = ?', [req.userId]);

      const outMsg = {
        type: 'msg',
        id,
        from: req.userId,
        fromName: sender?.username || '?',
        fromAvatar: sender?.avatar || '',
        fromColor: sender?.color || '#555',
        content: imageUrl,
        mediaType: 'image',
        createdAt: now,
      };
      const peerWs = wsClients.get(parseInt(to));
      if (peerWs && peerWs.readyState === 1) {
        peerWs.send(JSON.stringify(outMsg));
      }

      res.json({ id, url: imageUrl, from: req.userId, to, created_at: now });
    } catch (e) {
      console.error('Image message error:', e.message);
      res.status(500).json({ error: e.message || 'Internal server error' });
    }
  });
});

app.post('/api/messages', authMiddleware, (req, res) => {
  try {
    const { to, content } = req.body;
    const text = sanitizeHtml(String(content || '').trim()).slice(0, 500);
    if (!to || !text) return res.status(400).json({ error: 'Invalid request' });

    const now = new Date().toISOString();
    const id = runInsert(
      'INSERT INTO messages (sender_id, receiver_id, content, created_at, type) VALUES (?,?,?,?,?)',
      [req.userId, to, text, now, 'text']
    );

    // Get sender info for WebSocket push
    const sender = getOne('SELECT username, avatar, color FROM users WHERE id = ?', [req.userId]);

    // Push to receiver via WebSocket if connected
    const outMsg = {
      type: 'msg',
      id,
      from: req.userId,
      fromName: sender?.username || '?',
      fromAvatar: sender?.avatar || '',
      fromColor: sender?.color || '#555',
      content: text,
      createdAt: now,
    };
    const peerWs = wsClients.get(parseInt(to));
    if (peerWs && peerWs.readyState === 1) {
      peerWs.send(JSON.stringify(outMsg));
    }

    res.json({ id, content: text, from: req.userId, to, created_at: now });
  } catch (e) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.get('/api/messages/unread', authMiddleware, (req, res) => {
  try {
    const row = getOne(
      `SELECT COUNT(*) as cnt FROM messages
       WHERE receiver_id = ? AND is_read = 0`,
      [req.userId]
    );
    res.json({ count: row?.cnt || 0 });
  } catch (e) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get user by UID (public endpoint for seller page routing)
app.get('/api/users/uid/:uid', (req, res) => {
  try {
    const user = getOne('SELECT id, username, avatar, color FROM users WHERE uid = ?', [req.params.uid]);
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json({ user: { id: user.id, name: user.username, avatar: user.avatar, color: user.color } });
  } catch (e) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get conversation list for current user
app.get('/api/chat/conversations', authMiddleware, (req, res) => {
  try {
    const convs = getAll(
      `SELECT DISTINCT
         CASE WHEN m.sender_id = ? THEN m.receiver_id ELSE m.sender_id END as peer_id,
         u.username as peer_name, u.avatar as peer_avatar, u.color as peer_color,
         (SELECT m2.content FROM messages m2
          WHERE (m2.sender_id = m.sender_id AND m2.receiver_id = m.receiver_id)
             OR (m2.sender_id = m.receiver_id AND m2.receiver_id = m.sender_id)
          ORDER BY m2.created_at DESC LIMIT 1) as last_msg,
         (SELECT m2.created_at FROM messages m2
          WHERE (m2.sender_id = m.sender_id AND m2.receiver_id = m.receiver_id)
             OR (m2.sender_id = m.receiver_id AND m2.receiver_id = m.sender_id)
          ORDER BY m2.created_at DESC LIMIT 1) as last_time,
         (SELECT COUNT(*) FROM messages m3
          WHERE m3.receiver_id = ? AND m3.is_read = 0 AND m3.sender_id = CASE WHEN m.sender_id = ? THEN m.receiver_id ELSE m.sender_id END
         ) as unread
       FROM messages m JOIN users u ON u.id = CASE WHEN m.sender_id = ? THEN m.receiver_id ELSE m.sender_id END
       WHERE m.sender_id = ? OR m.receiver_id = ?
       ORDER BY last_time DESC LIMIT 30`,
      [req.userId, req.userId, req.userId, req.userId, req.userId, req.userId]
    );
    res.json({ conversations: convs || [] });
  } catch (e) {
    console.error('Conversations error:', e.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.patch('/api/chat/:peerId/read', authMiddleware, (req, res) => {
  try {
    const peerId = parseInt(req.params.peerId);
    if (isNaN(peerId)) return res.status(400).json({ error: 'Invalid peer ID' });
    runAndSave(
      'UPDATE messages SET is_read = 1 WHERE receiver_id = ? AND sender_id = ? AND is_read = 0',
      [req.userId, peerId]
    );
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.get('/api/chat/:peerId', authMiddleware, (req, res) => {
  try {
    const peerId = parseInt(req.params.peerId);
    if (isNaN(peerId)) return res.status(400).json({ error: 'Invalid peer ID' });
    const msgs = getAll(
      `SELECT m.*, s.username as sender_name, s.avatar as sender_avatar, s.color as sender_color
       FROM messages m JOIN users s ON m.sender_id = s.id
       WHERE (m.sender_id = ? AND m.receiver_id = ?) OR (m.sender_id = ? AND m.receiver_id = ?)
       ORDER BY m.created_at ASC LIMIT 200`,
      [req.userId, peerId, peerId, req.userId]
    );
    res.json({ messages: msgs || [] });
  } catch (e) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get messages since a specific time (for polling)
app.get('/api/chat/:peerId/since/:since', authMiddleware, (req, res) => {
  try {
    const peerId = parseInt(req.params.peerId);
    const since = req.params.since;
    if (isNaN(peerId)) return res.status(400).json({ error: 'Invalid peer ID' });
    const msgs = getAll(
      `SELECT m.*, s.username as sender_name, s.avatar as sender_avatar, s.color as sender_color
       FROM messages m JOIN users s ON m.sender_id = s.id
       WHERE ((m.sender_id = ? AND m.receiver_id = ?) OR (m.sender_id = ? AND m.receiver_id = ?))
         AND m.created_at > ?
       ORDER BY m.created_at ASC`,
      [req.userId, peerId, peerId, req.userId, since]
    );
    res.json({ messages: msgs || [] });
  } catch (e) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── Notifications ──────────────────────────────────────────────────────────
app.get('/api/notifications', authMiddleware, (req, res) => {
  try {
    const notifs = getAll(
      'SELECT n.*, u.username as from_username, u.uid as from_uid, u.color as from_color ' +
      'FROM notifications n ' +
      'LEFT JOIN users u ON n.related_user_id = u.id ' +
      'WHERE n.user_id = ? ORDER BY n.created_at DESC LIMIT 50',
      [req.userId]
    );
    res.json({ notifications: notifs || [] });
  } catch (e) {
    console.error('Get notifications error:', e.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.get('/api/notifications/unread-count', authMiddleware, (req, res) => {
  try {
    const row = getOne('SELECT COUNT(*) as cnt FROM notifications WHERE user_id = ? AND is_read = 0', [req.userId]);
    res.json({ count: row ? row.cnt : 0 });
  } catch (e) {
    console.error('Unread count error:', e.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.patch('/api/notifications/:id/read', authMiddleware, (req, res) => {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) return res.status(400).json({ error: 'Invalid notification ID' });
    runAndSave('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?', [id, req.userId]);
    res.json({ success: true });
  } catch (e) {
    console.error('Mark notification read error:', e.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.patch('/api/notifications/read-all', authMiddleware, (req, res) => {
  try {
    runAndSave('UPDATE notifications SET is_read = 1 WHERE user_id = ?', [req.userId]);
    res.json({ success: true });
  } catch (e) {
    console.error('Mark all notifications read error:', e.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── GLOBAL ERROR HANDLER ──────────────────────────────────────────────────
app.use((err, req, res, next) => {
  logger.error('[GlobalError]', { message: err.message, stack: err.stack });
  if (err instanceof multer.MulterError) {
    return res.status(400).json({ error: `Upload error: ${err.message}` });
  }
  res.status(500).json({ error: 'Internal server error' });
});

// ─── GRACEFUL SHUTDOWN ─────────────────────────────────────────────────────
let server = null;
let httpsServer = null;

function shutdown(signal) {
  logger.info(`[${signal}] Shutting down gracefully...`);
  const closeAll = () => {
    const { syncDbBeforeOperation } = require('./db');
    syncDbBeforeOperation();
    logger.info('Database saved. Exiting.');
    process.exit(0);
  };

  let closed = 0;
  const total = (server ? 1 : 0) + (httpsServer ? 1 : 0);
  if (total === 0) return closeAll();

  const onClose = (name) => {
    logger.info(`${name} server closed`);
    closed++;
    if (closed >= total) closeAll();
  };

  if (server) server.close(() => onClose('HTTP'));
  if (httpsServer) httpsServer.close(() => onClose('HTTPS'));

  setTimeout(() => {
    logger.error('Forced shutdown after timeout');
    process.exit(1);
  }, 10000);
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

process.on('uncaughtException', (err) => {
  console.error('[UncaughtException]', err.message, err.stack);
  const { syncDbBeforeOperation } = require('./db');
  syncDbBeforeOperation();
  process.exit(1);
});

process.on('unhandledRejection', (reason) => {
  console.error('[UnhandledRejection]', reason);
});

// ── WebSocket setup (shared across HTTP & HTTPS) ──
const wsClients = new Map();

function setupWebSocket(httpServer) {
  const { WebSocketServer } = require('ws');
  const wss = new WebSocketServer({ server: httpServer, path: '/ws' });

  function getCookieFromHeader(header, name) {
    if (!header) return null;
    const match = header.split(';').map(c => c.trim()).find(c => c.startsWith(name + '='));
    return match ? match.slice(name.length + 1) : null;
  }

  const JWT_SECRET = process.env.JWT_SECRET;
  if (!JWT_SECRET) {
    console.error('FATAL: JWT_SECRET environment variable is required for WebSocket server');
    process.exit(1);
  }

  wss.on('connection', (ws, req) => {
    let userId = null;
    let authenticated = false;
    let authTimer = null;

    authTimer = setTimeout(() => {
      if (!authenticated) {
        try { ws.send(JSON.stringify({ type: 'auth_err', error: 'Authentication timeout' })); } catch {}
        try { ws.close(4001, 'Authentication required'); } catch {}
      }
    }, 10000);

    function tryAuth(token) {
      try {
        const jwt = require('jsonwebtoken');
        const payload = jwt.verify(token, JWT_SECRET);
        const user = getOne('SELECT token_version, banned FROM users WHERE id = ?', [payload.userId]);
        if (!user || user.token_version !== payload.tokenVersion) {
          return false;
        }
        if (user.banned) {
          ws.send(JSON.stringify({ type: 'auth_err', error: 'Account suspended' }));
          ws.close(4003, 'Account suspended');
          return false;
        }
        userId = payload.userId;
        wsClients.set(userId, ws);
        authenticated = true;
        if (authTimer) { clearTimeout(authTimer); authTimer = null; }
        ws.send(JSON.stringify({ type: 'auth_ok', userId }));
        return true;
      } catch {
        return false;
      }
    }

    try {
      const token = getCookieFromHeader(req.headers.cookie, 'ft_token');
      if (token) { tryAuth(token); }
    } catch { }

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString());
        if (msg.type === 'auth') {
          if (tryAuth(msg.token)) return;
          ws.send(JSON.stringify({ type: 'auth_err', error: 'Invalid or expired token' }));
          return;
        }
        if (!authenticated) { ws.send(JSON.stringify({ type: 'err', error: 'Not authenticated' })); return; }
        if (msg.type === 'msg') {
          const { to, content } = msg;
          if (!to || !content) return;
          const text = sanitizeHtml(String(content).trim()).slice(0, 500);
          if (!text) return;
          const now = new Date().toISOString();
          const insertId = runInsert(
            'INSERT INTO messages (sender_id, receiver_id, content, created_at, type) VALUES (?,?,?,?,?)',
            [userId, to, text, now, 'text']
          );
          const sender = getOne('SELECT username, avatar, color FROM users WHERE id = ?', [userId]);
          const outMsg = {
            type: 'msg',
            id: insertId,
            from: userId,
            fromName: sender?.username || '?',
            fromAvatar: sender?.avatar || '',
            fromColor: sender?.color || '#555',
            content: text,
            createdAt: now,
          };
          const peerWs = wsClients.get(to);
          if (peerWs && peerWs.readyState === 1) {
            peerWs.send(JSON.stringify(outMsg));
          }
          ws.send(JSON.stringify(outMsg));
        }
      } catch {}
    });

    ws.on('close', () => {
      if (userId) wsClients.delete(userId);
    });
  });
}

// Initialize DB and start server(s)
getDb().then(() => {
  // ── HTTP server (primary) ──
  server = http.createServer(app);
  server.listen(PORT, () => {
    console.log(`FunOshi HTTP server on port ${PORT}`);
  });

  // ── HTTPS server (optional, for valid SSL certs only) ──
  if (SSL_AVAILABLE) {
    try {
      const sslOptions = {
        key: fs.readFileSync(path.join(SSL_DIR, 'key.pem')),
        cert: fs.readFileSync(path.join(SSL_DIR, 'cert.pem')),
      };
      httpsServer = https.createServer(sslOptions, app);
      httpsServer.listen(HTTPS_PORT, () => {
        console.log(`FunOshi HTTPS server on port ${HTTPS_PORT}`);
      });
    } catch (e) {
      console.error('Failed to start HTTPS server:', e.message);
    }
  }

  // Auto-clean old chat messages (30 days)
  const cleanMessages = () => {
    try {
      const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
      runAndSave('DELETE FROM messages WHERE created_at < ?', [cutoff]);
    } catch {}
  };
  cleanMessages();
  setInterval(cleanMessages, 60 * 60 * 1000);

  // ── WebSocket on both servers ──
  setupWebSocket(server);
  if (httpsServer) setupWebSocket(httpsServer);
}).catch((err) => {
  console.error('Failed to initialize database:', err);
  process.exit(1);
});
