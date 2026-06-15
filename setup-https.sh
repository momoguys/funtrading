#!/bin/bash
# 在服务器上生成自签名 SSL 证书并配置 HTTPS
set -e

# 从环境变量或 .env 文件读取配置
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENV_FILE="${SCRIPT_DIR}/.env"

# 加载 .env 文件（如果存在）
if [ -f "$ENV_FILE" ]; then
  export $(grep -v '^#' "$ENV_FILE" | grep -v '^$' | xargs)
fi

APP_DIR="${APP_DIR:-/opt/funoshi}"
SERVER_IP="${SERVER_IP:-8.213.222.70}"

cd "$APP_DIR"

echo "==> 1. 生成自签名 SSL 证书..."
mkdir -p ssl
openssl req -x509 -nodes -days 365 -newkey rsa:2048 \
  -keyout ssl/key.pem \
  -out ssl/cert.pem \
  -subj "/C=CN/ST=Beijing/L=Beijing/O=FunOshi/CN=${SERVER_IP}" \
  -addext "subjectAltName=IP:${SERVER_IP}"

echo "==> 2. 备份原 server/index.js..."
cp server/index.js server/index.js.bak

echo "==> 3. 修改服务器支持 HTTPS..."
cat > server/index-https.js << 'ENDSCRIPT'
require('dotenv').config();

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const cookieParser = require('cookie-parser');
const path = require('path');
const fs = require('fs');
const https = require('https');
const http = require('http');
const multer = require('multer');
const sharp = require('sharp');
const bcrypt = require('bcryptjs');
const { getDb, runAndSave, getOne, getAll, runInsert } = require('./db');
const { generateToken, authMiddleware } = require('./auth');
const { setupAdminRoutes } = require('./admin');

const app = express();
const PORT = process.env.PORT || 3001;
const HTTPS_PORT = process.env.HTTPS_PORT || 3443;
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
  hsts: false,
}));

app.use(cookieParser());

const corsOriginsRaw = (process.env.CORS_ORIGINS || '').trim();
const allowedOrigins = IS_PRODUCTION
  ? (corsOriginsRaw === '*' || !corsOriginsRaw) ? '*' : corsOriginsRaw.split(',').map(s => s.trim())
  : true;
app.use(cors({ origin: allowedOrigins }));

app.use(express.json({ limit: '1mb' }));

// Rate limiting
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

setupAdminRoutes(app);

const uploadsDir = path.join(__dirname, '..', 'public', 'uploads');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });
app.use('/uploads', express.static(uploadsDir));

const origUploads = path.join(__dirname, '..', 'uploads');
if (fs.existsSync(origUploads)) {
  app.use('/static-assets', express.static(origUploads));
}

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
const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!file.mimetype.startsWith('image/')) {
      return cb(new Error('Only image files are allowed'), false);
    }
    cb(null, true);
  },
});

async function normalizeImage(filePath, maxDim = 1200, quality = 80) {
  try {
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
  } catch (e) {
    console.error('Image normalize error:', e.message);
  }
}

// ─── AUTH ROUTES ───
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
    res.cookie('ft_token', token, {
      httpOnly: true,
      secure: IS_PRODUCTION,
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000
    });
    res.json({ user: formatUser(user) });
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

// ─── ITEM ROUTES ───
app.get('/api/items', (req, res) => {
  try {
    const { type, search, seller_id, status, category, ip, city: cityFilter } = req.query;
    let query = `
      SELECT i.*, u.username as seller_name, u.uid as seller_uid, u.color as seller_color, u.rating as seller_rating, 
             u.review_count as seller_review_count, u.verified as seller_verified,
             u.fb as seller_fb, u.line as seller_line, u.ig as seller_ig, u.tg as seller_tg
      FROM items i JOIN users u ON i.seller_id = u.id
      WHERE 1=1
    `;
    const params = [];
    if (status) { query += ' AND i.status = ?'; params.push(status); }
    else if (!seller_id) { query += " AND i.status = 'active'"; }
    if (type) { query += ' AND i.type = ?'; params.push(type); }
    if (category) { query += ' AND i.category_slug = ?'; params.push(category); }
    if (ip) { query += ' AND i.ip_slug = ?'; params.push(ip); }
    if (cityFilter) { query += ' AND i.city = ?'; params.push(cityFilter); }
    if (search) {
      const s = `%${search}%`;
      query += ` AND (
        i.title LIKE ? OR i.series LIKE ? OR i.pid LIKE ? OR i.description LIKE ?
        OR i.type LIKE ? OR i.character_name LIKE ? OR i.tags LIKE ? OR i.condition LIKE ?
        OR i.category_slug IN (SELECT slug FROM categories WHERE name_en LIKE ? OR name_zh LIKE ? OR name_vi LIKE ?)
        OR i.ip_slug IN (SELECT slug FROM ips WHERE name_en LIKE ? OR name_zh LIKE ? OR name_vi LIKE ?)
        OR i.ip_slug IN (SELECT ip_slug FROM characters WHERE name_en LIKE ? OR name_zh LIKE ? OR name_vi LIKE ?)
      )`;
      params.push(s, s, s, s, s, s, s, s, s, s, s, s, s, s, s, s, s);
      const matchingTags = getAll("SELECT DISTINCT slug FROM canonical_tags WHERE name_en LIKE ? OR synonyms LIKE ?", [s, s]);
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

app.post('/api/items', authMiddleware, (req, res) => {
  try {
    const { type, series, character, title, desc, tags, condition, price, currency, priceValue, delivery, quantity, gradient,
            categorySlug, ipSlug, characterSlug, officiality, conditionKey, tagSlugs, city, address, payMethod } = req.body;
    if (!type || !title || !price) return res.status(400).json({ error: 'Missing required fields' });
    const today = new Date().toISOString().slice(0, 10);
    const usage = getOrCreateDailyUsage(req.userId);
    if ((usage.post_count || 0) >= 10) {
      return res.status(400).json({ error: 'Daily post limit reached (10/day)', limitReached: true });
    }
    const now = new Date().toISOString();
    const h = 180 + Math.floor(Math.random() * 120);
    const id = runInsert(
      'INSERT INTO items (seller_id, type, series, character_name, title, description, tags, condition, price, currency, price_value, delivery, quantity, gradient, height, created_at, last_modified_at, category_slug, ip_slug, character_slug, officiality, condition_key, tag_slugs, city, address, pay_method) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [req.userId, type, series || '', character || '', title, desc || '', JSON.stringify(tags || []), condition || '', price, currency || '₫', priceValue || 0, delivery || '', quantity || 1, JSON.stringify(gradient || ['#333', '#555']), h, now, now,
       categorySlug || '', ipSlug || '', characterSlug || '', officiality || 'official', conditionKey || '', JSON.stringify(tagSlugs || []), city || '', address || '', payMethod || '']
    );
    const pid = `PID${String(id).padStart(6, '0')}`;
    runAndSave('UPDATE items SET pid = ? WHERE id = ?', [pid, id]);
    runAndSave('UPDATE daily_usage SET post_count = post_count + 1 WHERE user_id = ? AND usage_date = ?', [req.userId, today]);
    const item = getOne('SELECT * FROM items WHERE id = ?', [id]);
    res.status(201).json({ item: formatItem(item) });
  } catch (e) {
    console.error('Create item error:', e.message);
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
            categorySlug, ipSlug, characterSlug, officiality, conditionKey, tagSlugs, city, address, payMethod } = req.body;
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
    if (descChanged) { trackChange('description', item.description, desc); }
    if (priceChanged || descChanged) {
      runAndSave('UPDATE items SET last_modified_at = ? WHERE id = ?', [now, req.params.id]);
    }
    if (title !== undefined && title !== item.title) { trackChange('title', item.title, title); }
    if (type !== undefined && type !== item.type) { trackChange('type', item.type, type); }
    if (condition !== undefined && condition !== item.condition) { trackChange('condition', item.condition, condition); }
    runAndSave(
      'UPDATE items SET type=?, series=?, character_name=?, title=?, description=?, tags=?, condition=?, price=?, currency=?, price_value=?, delivery=?, quantity=?, gradient=?, category_slug=?, ip_slug=?, character_slug=?, officiality=?, condition_key=?, tag_slugs=?, city=?, address=?, pay_method=? WHERE id=?',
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
       city !== undefined ? city : (item.city || ''),
       address !== undefined ? address : (item.address || ''),
       payMethod !== undefined ? payMethod : (item.pay_method || ''),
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

app.get('/api/items/:id/price-history', (req, res) => {
  try {
    const rows = getAll('SELECT * FROM price_history WHERE item_id = ? ORDER BY changed_at DESC', [req.params.id]);
    res.json({ history: rows });
  } catch (e) {
    console.error('Price history error:', e.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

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

// ─── USER / SELLER ROUTES ───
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

// ─── REVIEW ROUTES ───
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

// ─── HELPERS ───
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
    id: row.id, pid: row.pid || '', sellerId: row.seller_id,
    type: row.type, series: row.series, character: row.character_name,
    title: row.title, desc: row.description,
    tags: JSON.parse(row.tags || '[]'), cond: row.condition, condition: row.condition,
    price: row.price, currency: row.currency, priceValue: row.price_value,
    delivery: row.delivery, quantity: row.quantity,
    g: JSON.parse(row.gradient || '["#333","#555"]'), gradient: JSON.parse(row.gradient || '["#333","#555"]'),
    images: JSON.parse(row.images || '[]'), h: row.height || 210,
    status: row.status || 'active', delistReason: row.delist_reason || '', delistAt: row.delist_at || '',
    createdAt: row.created_at, lastModifiedAt: row.last_modified_at || '',
    categorySlug: row.category_slug || '', ipSlug: row.ip_slug || '', characterSlug: row.character_slug || '',
    officiality: row.officiality || 'official', conditionKey: row.condition_key || '',
    tagSlugs: JSON.parse(row.tag_slugs || '[]'),
    city: row.city || '', address: row.address || '', payMethod: row.pay_method || '',
    seller: {
      id: row.seller_id, uid: row.seller_uid || '', name: row.seller_name,
      color: row.seller_color, r: row.seller_rating || 0, rating: row.seller_rating || 0,
      n: row.seller_review_count || 0, reviewCount: row.seller_review_count || 0,
      v: !!row.seller_verified, verified: !!row.seller_verified,
      i: row.seller_name ? row.seller_name.charAt(0).toUpperCase() : '?',
      initials: row.seller_name ? row.seller_name.charAt(0).toUpperCase() : '?',
      fb: row.seller_fb || '', line: row.seller_line || '', ig: row.seller_ig || '', tg: row.seller_tg || '',
    },
  };
}

// ─── CATEGORIES / IPs / TAGS ROUTES ───
app.get('/api/categories', (req, res) => {
  try {
    const cats = getAll('SELECT * FROM categories ORDER BY sort_order');
    res.json({ categories: cats.map(c => ({
      slug: c.slug, parent: c.parent || null, sortOrder: c.sort_order, icon: c.icon,
      nameEn: c.name_en, nameZh: c.name_zh, nameVi: c.name_vi,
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
        slug: ip.slug, domain: ip.domain,
        nameEn: ip.name_en, nameZh: ip.name_zh, nameVi: ip.name_vi,
        aliases: JSON.parse(ip.aliases || '[]'),
        characters: chars.map(ch => ({
          slug: ch.slug, nameEn: ch.name_en, nameZh: ch.name_zh, nameVi: ch.name_vi,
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
      slug: t.slug, group: t.group, nameEn: t.name_en,
      synonyms: JSON.parse(t.synonyms || '[]'),
    }))});
  } catch (e) {
    console.error('Get tags error:', e.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── FAVORITES ROUTES ───
app.get('/api/favorites', authMiddleware, (req, res) => {
  try {
    const rows = getAll('SELECT f.item_id FROM favorites f WHERE f.user_id = ? ORDER BY f.created_at DESC', [req.userId]);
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
    runAndSave('INSERT INTO favorites (user_id, item_id, created_at) VALUES (?, ?, ?)', [req.userId, itemId, new Date().toISOString()]);
    res.json({ success: true, favorited: true });
  } catch (e) {
    console.error('Add favorite error:', e.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.delete('/api/favorites/:itemId', authMiddleware, (req, res) => {
  try {
    runAndSave('DELETE FROM favorites WHERE user_id = ? AND item_id = ?', [req.userId, req.params.itemId]);
    res.json({ success: true, favorited: false });
  } catch (e) {
    console.error('Remove favorite error:', e.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── DAILY USAGE ───
function getOrCreateDailyUsage(userId) {
  const today = new Date().toISOString().slice(0, 10);
  let record = getOne('SELECT * FROM daily_usage WHERE user_id = ? AND usage_date = ?', [userId, today]);
  if (!record) {
    runInsert('INSERT INTO daily_usage (user_id, usage_date, post_count, view_count) VALUES (?, ?, 0, 0)', [userId, today]);
    record = { post_count: 0, view_count: 0 };
  }
  return record;
}

app.get('/api/daily/usage', authMiddleware, (req, res) => {
  try {
    const record = getOrCreateDailyUsage(req.userId);
    res.json({ postsUsed: record.post_count || 0, postsMax: 10, viewsUsed: record.view_count || 0, viewsMax: 30 });
  } catch (e) {
    console.error('Daily usage error:', e.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Initialize DB and start HTTPS server
getDb().then(() => {
  const sslOptions = {
    key: fs.readFileSync(path.join(__dirname, '..', 'ssl', 'key.pem')),
    cert: fs.readFileSync(path.join(__dirname, '..', 'ssl', 'cert.pem')),
  };
  https.createServer(sslOptions, app).listen(HTTPS_PORT, () => {
    console.log(`FunOshi HTTPS server running on https://localhost:${HTTPS_PORT}`);
  });
  // Also keep HTTP for backward compatibility
  http.createServer(app).listen(PORT, () => {
    console.log(`FunOshi HTTP server running on http://localhost:${PORT}`);
  });
}).catch((err) => {
  console.error('Failed to initialize database:', err);
  process.exit(1);
});
ENDSCRIPT

echo "==> 4. 停止旧服务，启动新 HTTPS 服务..."
pkill -f 'node server/index.js' || true
sleep 1
# 复制并启动新版本
cp server/index-https.js server/index.js
nohup node server/index.js > /var/log/funoshi.log 2>&1 &
sleep 2

echo "==> 5. 检查服务状态..."
ps aux | grep 'node server' | grep -v grep

echo ""
echo "============================================"
echo "  HTTPS 部署完成！"
echo "  HTTP:  http://${SERVER_IP}:3001"
echo "  HTTPS: https://${SERVER_IP}:3443"
echo ""
echo "  访问 HTTPS 时浏览器会提示不安全，"
echo "  点击「高级」→「继续访问」即可。"
echo "============================================"
