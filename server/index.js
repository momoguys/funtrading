require('dotenv').config();

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const cookieParser = require('cookie-parser');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const sharp = require('sharp');
const bcrypt = require('bcryptjs');
const { getDb, runAndSave, getOne, getAll, runInsert } = require('./db');
const { generateToken, authMiddleware } = require('./auth');
const { setupAdminRoutes } = require('./admin');

const app = express();
const PORT = process.env.PORT || 3001;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

// ── Security Middleware ──
const isProduction = IS_PRODUCTION;
app.use(helmet({
  contentSecurityPolicy: isProduction ? {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
      scriptSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", "data:", "https:"],
      connectSrc: ["'self'"],
      fontSrc: ["'self'", "https://fonts.gstatic.com"],
      objectSrc: ["'none'"],
      mediaSrc: ["'self'"],
      frameSrc: ["'none'"],
    },
  } : false,
  crossOriginResourcePolicy: { policy: "cross-origin" },
  hsts: isProduction ? { maxAge: 15552000, includeSubDomains: false } : false,
}));

// Cookie parser (needed for req.cookies)
app.use(cookieParser());

// CORS: restrict in production
const corsOriginsRaw = (process.env.CORS_ORIGINS || '').trim();
const allowedOrigins = IS_PRODUCTION
  ? (corsOriginsRaw === '*' || !corsOriginsRaw)
    ? (() => { console.warn('[Security] Wildcard CORS blocked in production. Set CORS_ORIGINS to specific domain(s).'); return false; })()
    : corsOriginsRaw.split(',').map(s => s.trim())
  : true;
app.use(cors({ origin: allowedOrigins, credentials: true }));

// Body parser with size limit
app.use(express.json({ limit: '1mb' }));

// ── Rate Limiting ──
// Global rate limiter — skip for local dev / localhost
const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 200,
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
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many auth attempts, please try again later.' },
});
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);
app.use('/api/admin/login', authLimiter);

// Setup admin routes
setupAdminRoutes(app);

// Serve uploaded files (primary: server writes here)
const uploadsDir = path.join(__dirname, '..', 'public', 'uploads');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });
app.use('/uploads', express.static(uploadsDir));

// Also serve static assets from the original uploads folder
const origUploads = path.join(__dirname, '..', 'uploads');
if (fs.existsSync(origUploads)) {
  app.use('/static-assets', express.static(origUploads));
}

// Serve built frontend (dist/) for production
const distDir = path.join(__dirname, '..', 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('/admin', (req, res) => {
    const adminHtml = path.join(distDir, 'admin.html');
    if (fs.existsSync(adminHtml)) {
      res.sendFile(adminHtml);
    } else {
      res.status(404).send('Admin page not built');
    }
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
    const { email, username, password, region } = req.body;
    if (!email || !username || !password) return res.status(400).json({ error: 'Missing required fields' });

    const existing = getOne('SELECT id FROM users WHERE email = ?', [email]);
    if (existing) return res.status(400).json({ error: 'Email already registered' });

    const hash = bcrypt.hashSync(password, 10);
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
    const token = generateToken(user.id);
    const u = formatUser(user);
    
    res.cookie('ft_token', token, {
      httpOnly: true,
      secure: IS_PRODUCTION,
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000
    });
    
    res.json({ user: u });
  } catch (e) {
    console.error('Register error:', e.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.post('/api/auth/login', (req, res) => {
  try {
    const { email, password } = req.body;
    const user = getOne('SELECT * FROM users WHERE email = ?', [email]);
    if (!user || !bcrypt.compareSync(password, user.password_hash)) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }
    const token = generateToken(user.id);
    
    res.cookie('ft_token', token, {
      httpOnly: true,
      secure: IS_PRODUCTION,
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000
    });
    
    res.json({ user: formatUser(user) });
  } catch (e) {
    console.error('Login error:', e.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.post('/api/auth/logout', (req, res) => {
  res.clearCookie('ft_token');
  res.json({ success: true });
});

app.get('/api/auth/me', authMiddleware, (req, res) => {
  const user = getOne('SELECT * FROM users WHERE id = ?', [req.userId]);
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json({ user: formatUser(user) });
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

    if (name && name !== currentUser.username) {
      const lastUpdate = currentUser.name_updated_at ? new Date(currentUser.name_updated_at) : null;
      const now = new Date();
      const thirtyDays = 30 * 24 * 60 * 60 * 1000;
      if (lastUpdate && (now - lastUpdate) < thirtyDays) {
        const remaining = Math.ceil((thirtyDays - (now - lastUpdate)) / (24 * 60 * 60 * 1000));
        return res.status(400).json({ error: `Nickname can only be changed once every 30 days. ${remaining} day(s) remaining.`, daysRemaining: remaining });
      }
    }

    const nameUpdatedAt = (name && name !== currentUser.username) ? new Date().toISOString() : currentUser.name_updated_at;

    runAndSave(
      'UPDATE users SET username = ?, bio = ?, fb = ?, line = ?, ig = ?, tg = ?, name_updated_at = ? WHERE id = ?',
      [name || currentUser.username, bio || '', fb || '', line || '', ig || '', tg || '', nameUpdatedAt, req.userId]
    );
    const user = getOne('SELECT * FROM users WHERE id = ?', [req.userId]);
    res.json({ user: formatUser(user) });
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
    const { type, search, seller_id, status, category, ip } = req.query;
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
    if (category) { query += ' AND i.category_slug = ?'; params.push(category); }
    if (ip) { query += ' AND i.ip_slug = ?'; params.push(ip); }
    if (search) {
      const s = `%${search}%`;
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
    query += ' ORDER BY i.created_at DESC';

    const rows = getAll(query, params);
    res.json({ items: rows.map(formatItem) });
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
             u.created_at as seller_since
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
    const body = req.body;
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
          const itemTitle = idx === 0 ? title : (ci.name || `Item ${idx + 1}`);
          const itemPrice = idx === 0 ? price : (ci.price || price);
          const itemPriceValue = idx === 0 ? (priceValue || 0) : (ci.priceValue || 0);
          const itemCurrency = idx === 0 ? (currency || '₫') : (ci.currency || currency || '₫');
          const h = 180 + Math.floor(Math.random() * 120);
          const id = runInsert(
            `INSERT INTO items (seller_id, type, series, character_name, title, description, tags, "condition", price, currency, price_value, delivery, quantity, gradient, height, created_at, last_modified_at, expires_at, category_slug, ip_slug, character_slug, officiality, condition_key, tag_slugs, city, address, pay_method, group_id, combo_flag) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [req.userId, type, series || '', ci.characterName || character || '', itemTitle, (idx === 0 ? (desc || '') : (ci.desc || '')), JSON.stringify(tags || []), ci.condition || condition || '', itemPrice, itemCurrency, itemPriceValue, delivery || '', ci.quantity || 1, JSON.stringify(gradient || ['#333','#555']), h, now, now, expiry,
             categorySlug || '', ipSlug || '', characterSlug || '', officiality || 'official', ci.conditionKey || conditionKey || '', JSON.stringify(tagSlugs || []), body.city || '', body.address || '', body.payMethod || '', groupId, 1]
          );
          const pid = `PID${String(id).padStart(6, '0')}`;
          runAndSave('UPDATE items SET pid = ? WHERE id = ?', [pid, id]);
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
          const h = 180 + Math.floor(Math.random() * 120);
          const vTags = v.tags || tags || [];
          const vCond = v.condition || condition || '';
          const vCondKey = v.conditionKey || conditionKey || '';
          const vPrice = v.price || price || '';
          const vCurrency = v.currency || currency || '₫';
          const vPriceValue = v.priceValue !== undefined ? v.priceValue : (priceValue || 0);
          const vQty = v.quantity || 1;
          const id = runInsert(
            `INSERT INTO items (seller_id, type, series, character_name, title, description, tags, "condition", price, currency, price_value, delivery, quantity, gradient, height, created_at, last_modified_at, expires_at, category_slug, ip_slug, character_slug, officiality, condition_key, tag_slugs, city, address, pay_method, group_id, combo_flag) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [req.userId, type, series || '', v.characterName || character || '', v.name || title, v.desc || desc || '', JSON.stringify(vTags), vCond, vPrice, vCurrency, vPriceValue, delivery || '', vQty, JSON.stringify(gradient || ['#333','#555']), h, now, now, expiry,
             categorySlug || '', ipSlug || '', characterSlug || '', officiality || 'official', vCondKey, JSON.stringify(tagSlugs || []), body.city || '', body.address || '', body.payMethod || '', groupId, 0]
          );
          const pid = `PID${String(id).padStart(6, '0')}`;
          runAndSave('UPDATE items SET pid = ? WHERE id = ?', [pid, id]);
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
    runAndSave('UPDATE items SET pid = ? WHERE id = ?', [pid, id]);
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

    const { type, series, character, title, desc, tags, condition, price, currency, priceValue, delivery, quantity, gradient,
            categorySlug, ipSlug, characterSlug, officiality, conditionKey, tagSlugs } = req.body;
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
      trackChange('price', item.price, newPrice);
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

app.delete('/api/items/:id', authMiddleware, (req, res) => {
  try {
    const item = getOne('SELECT * FROM items WHERE id = ? AND seller_id = ?', [req.params.id, req.userId]);
    if (!item) return res.status(403).json({ error: 'Not your item' });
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

app.post('/api/items/:id/images', authMiddleware, upload.single('image'), async (req, res) => {
  try {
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

// ─── USER / SELLER ROUTES ──────────────────────────────────────────────────

app.get('/api/users/:id', (req, res) => {
  try {
    const user = getOne('SELECT id, username, region, bio, avatar, color, verified, rating, review_count, fb, line, ig, tg, created_at FROM users WHERE id = ?', [req.params.id]);
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json({ user: formatUser(user) });
  } catch (e) {
    console.error('Get user error:', e.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.get('/api/users/:id/items', (req, res) => {
  try {
    const rows = getAll(`
      SELECT i.*, u.username as seller_name, u.uid as seller_uid, u.color as seller_color, u.rating as seller_rating,
             u.review_count as seller_review_count, u.verified as seller_verified,
             u.fb as seller_fb, u.line as seller_line, u.ig as seller_ig, u.tg as seller_tg
      FROM items i JOIN users u ON i.seller_id = u.id
      WHERE i.seller_id = ?
      ORDER BY i.created_at DESC
    `, [req.params.id]);
    res.json({ items: rows.map(formatItem) });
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

    const now = new Date().toISOString();
    const reviewer = getOne('SELECT username FROM users WHERE id = ?', [req.userId]);
    runAndSave(
      'INSERT INTO reviews (seller_id, reviewer_id, reviewer_name, rating, comment, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      [sellerId, req.userId, reviewer.username, rating, comment || '', now]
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

function formatUser(u) {
  return {
    id: u.id, uid: u.uid || '', email: u.email, name: u.username, region: u.region, bio: u.bio || '',
    avatar: u.avatar || '', color: u.color, verified: !!u.verified,
    rating: u.rating || 0, reviewCount: u.review_count || 0,
    fb: u.fb || '', line: u.line || '', ig: u.ig || '', tg: u.tg || '',
    i: u.username ? u.username.charAt(0).toUpperCase() : '?',
    initials: u.username ? u.username.charAt(0).toUpperCase() : '?',
    createdAt: u.created_at,
    since: u.created_at ? u.created_at.slice(0, 7) : '',
    nameUpdatedAt: u.name_updated_at || '',
  };
}

function formatItem(row) {
  return {
    id: row.id,
    pid: row.pid || '',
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
    const text = (content || '').trim();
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

    runAndSave('DELETE FROM item_comments WHERE id = ?', [req.params.id]);
    res.json({ ok: true });
  } catch (e) {
    console.error('Delete comment error:', e.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── P2P CHAT ROUTES ───────────────────────────────────────────────────────

app.post('/api/messages', authMiddleware, (req, res) => {
  try {
    const { to, content } = req.body;
    const text = String(content || '').trim().slice(0, 500);
    if (!to || !text) return res.status(400).json({ error: 'Invalid request' });

    const now = new Date().toISOString();
    const id = runInsert(
      'INSERT INTO messages (sender_id, receiver_id, content, created_at) VALUES (?,?,?,?)',
      [req.userId, to, text, now]
    );
    res.json({ id, content: text, from: req.userId, to, created_at: now });
  } catch (e) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.get('/api/messages/unread', authMiddleware, (req, res) => {
  try {
    const row = getOne(
      `SELECT COUNT(*) as cnt FROM messages
       WHERE receiver_id = ? AND created_at > COALESCE(
         (SELECT created_at FROM messages WHERE sender_id = ? ORDER BY created_at DESC LIMIT 1),
         '1970-01-01'
       )`,
      [req.userId, req.userId]
    );
    res.json({ count: row?.cnt || 0 });
  } catch (e) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.get('/api/users/uid/:uid', authMiddleware, (req, res) => {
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
      [req.userId, req.userId, req.userId, req.userId, req.userId]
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

// ─── GLOBAL ERROR HANDLER ──────────────────────────────────────────────────
app.use((err, req, res, next) => {
  console.error('[GlobalError]', err.message || err);
  if (err instanceof multer.MulterError) {
    return res.status(400).json({ error: `Upload error: ${err.message}` });
  }
  res.status(500).json({ error: 'Internal server error' });
});

// ─── GRACEFUL SHUTDOWN ─────────────────────────────────────────────────────
let server = null;

function shutdown(signal) {
  console.log(`[${signal}] Shutting down gracefully...`);
  if (server) {
    server.close(() => {
      console.log('HTTP server closed');
      const { flushDb } = require('./db');
      flushDb();
      console.log('Database saved. Exiting.');
      process.exit(0);
    });
    setTimeout(() => {
      console.error('Forced shutdown after timeout');
      process.exit(1);
    }, 10000);
  } else {
    const { flushDb } = require('./db');
    flushDb();
    process.exit(0);
  }
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

process.on('uncaughtException', (err) => {
  console.error('[UncaughtException]', err.message, err.stack);
  const { flushDb } = require('./db');
  flushDb();
  process.exit(1);
});

process.on('unhandledRejection', (reason) => {
  console.error('[UnhandledRejection]', reason);
});

// Initialize DB and start server
getDb().then(() => {
  server = app.listen(PORT, () => {
    console.log(`FunOshi server running on http://localhost:${PORT}`);
  });

  // Auto-clean old chat messages (30 days)
  const cleanMessages = () => {
    try {
      const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
      runAndSave('DELETE FROM messages WHERE created_at < ?', [cutoff]);
    } catch {}
  };
  cleanMessages();
  setInterval(cleanMessages, 60 * 60 * 1000);

  // ── WebSocket server for P2P chat ──
  const { WebSocketServer } = require('ws');
  const wss = new WebSocketServer({ server, path: '/ws' });
  const clients = new Map();

  function getCookieFromHeader(header, name) {
    if (!header) return null;
    const match = header.split(';').map(c => c.trim()).find(c => c.startsWith(name + '='));
    return match ? match.slice(name.length + 1) : null;
  }

  wss.on('connection', (ws, req) => {
    let userId = null;

    try {
      const token = getCookieFromHeader(req.headers.cookie, 'ft_token');
      if (token) {
        const jwt = require('jsonwebtoken');
        const JWT_SECRET = process.env.JWT_SECRET || 'funoshi_secret_key_2024';
        const payload = jwt.verify(token, JWT_SECRET);
        userId = payload.userId;
        clients.set(userId, ws);
        ws.send(JSON.stringify({ type: 'auth_ok', userId }));
      }
    } catch { }

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString());
        if (msg.type === 'auth') {
          try {
            const jwt = require('jsonwebtoken');
            const JWT_SECRET = process.env.JWT_SECRET || 'funoshi_secret_key_2024';
            const payload = jwt.verify(msg.token, JWT_SECRET);
            userId = payload.userId;
            clients.set(userId, ws);
            ws.send(JSON.stringify({ type: 'auth_ok', userId }));
          } catch { ws.send(JSON.stringify({ type: 'auth_err', error: 'Invalid token' })); }
          return;
        }
        if (!userId) { ws.send(JSON.stringify({ type: 'err', error: 'Not authenticated' })); return; }
        if (msg.type === 'msg') {
          const { to, content } = msg;
          if (!to || !content) return;
          const text = String(content).trim().slice(0, 500);
          if (!text) return;
          const now = new Date().toISOString();
          const insertId = runInsert(
            'INSERT INTO messages (sender_id, receiver_id, content, created_at) VALUES (?,?,?,?)',
            [userId, to, text, now]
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
          const peerWs = clients.get(to);
          if (peerWs && peerWs.readyState === 1) {
            peerWs.send(JSON.stringify(outMsg));
          }
          ws.send(JSON.stringify(outMsg));
        }
      } catch {}
    });

    ws.on('close', () => {
      if (userId) clients.delete(userId);
    });
  });
}).catch((err) => {
  console.error('Failed to initialize database:', err);
  process.exit(1);
});
