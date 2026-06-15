const { getOne, getAll, runAndSave } = require('./db');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { escapeLike } = require('./validate');
const { revokeUserTokens } = require('./auth');

const ADMIN_USERNAME = process.env.ADMIN_USERNAME;
if (!ADMIN_USERNAME) {
  console.error('FATAL: ADMIN_USERNAME environment variable is required');
  process.exit(1);
}
// Admin password hash — MUST be set via ADMIN_PASSWORD (bcrypt hash) or ADMIN_PASSWORD_PLAIN (will be hashed on startup)
const ADMIN_PASSWORD_PLAIN = process.env.ADMIN_PASSWORD_PLAIN;
const ADMIN_PASSWORD_HASH = process.env.ADMIN_PASSWORD || (ADMIN_PASSWORD_PLAIN ? bcrypt.hashSync(ADMIN_PASSWORD_PLAIN, 12) : null);

if (!ADMIN_PASSWORD_HASH) {
  console.error('FATAL: ADMIN_PASSWORD or ADMIN_PASSWORD_PLAIN environment variable is required');
  process.exit(1);
}

// JWT_SECRET must be set via environment variable in production
const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  console.error('FATAL: JWT_SECRET environment variable is required');
  process.exit(1);
}
const JWT_EXPIRES_IN = '24h';

// Audit log helper
function auditLog(action, details, adminUser) {
  const now = new Date().toISOString();
  console.log(`[AUDIT] ${now} | ${adminUser} | ${action} | ${JSON.stringify(details)}`);
}

function setupAdminRoutes(app) {
  // ── Admin Login ──
  app.post('/api/admin/login', async (req, res) => {
    try {
      const { username, password } = req.body;
      if (!username || !password) {
        return res.status(401).json({ error: 'Invalid credentials' });
      }
      if (username !== ADMIN_USERNAME || !(await bcrypt.compare(password, ADMIN_PASSWORD_HASH))) {
        return res.status(401).json({ error: 'Invalid credentials' });
      }
      const token = jwt.sign({ role: 'admin', username }, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
      
      // Set httpOnly cookie
      res.cookie('admin_token', token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'strict',
        maxAge: 24 * 60 * 60 * 1000 // 24 hours
      });
      
      res.json({ username });
    } catch (e) {
      console.error('Admin login error:', e.message);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // ── Admin Auth Middleware ──
  const adminAuth = (req, res, next) => {
    // Try to get token from cookie first, then from Authorization header
    let token = null;
    
    // Check cookie (parsed by cookie-parser middleware)
    if (req.cookies && req.cookies['admin_token']) {
      token = req.cookies['admin_token'];
    }
    
    // Fallback to Authorization header
    if (!token) {
      const authHeader = req.headers.authorization;
      if (authHeader && authHeader.startsWith('Bearer ')) {
        token = authHeader.slice(7);
      }
    }
    
    if (!token) {
      return res.status(401).json({ error: 'No token provided' });
    }
    
    try {
      const decoded = jwt.verify(token, JWT_SECRET);
      if (decoded.role !== 'admin') return res.status(403).json({ error: 'Forbidden' });
      req.adminUser = decoded.username;
      next();
    } catch (e) {
      return res.status(401).json({ error: 'Invalid or expired token' });
    }
  };

  // ── Admin Logout ──
  app.post('/api/admin/logout', (req, res) => {
    res.clearCookie('admin_token');
    res.json({ success: true });
  });

  // ── Verify token ──
  app.get('/api/admin/verify', adminAuth, (req, res) => {
    res.json({ username: req.adminUser });
  });

  // ── Dashboard Stats ──
  app.get('/api/admin/stats', adminAuth, (req, res) => {
    try {
      const userCount = getOne('SELECT COUNT(*) as count FROM users');
      const itemCount = getOne('SELECT COUNT(*) as count FROM items');
      const activeItemCount = getOne("SELECT COUNT(*) as count FROM items WHERE status = 'active'");
      const soldItemCount = getOne("SELECT COUNT(*) as count FROM items WHERE status = 'sold'");
      const delistedItemCount = getOne("SELECT COUNT(*) as count FROM items WHERE status = 'delisted'");
      const reviewCount = getOne('SELECT COUNT(*) as count FROM reviews');
      const favoriteCount = getOne('SELECT COUNT(*) as count FROM favorites');
      const todayViews = getOne("SELECT COALESCE(SUM(view_count),0) as count FROM daily_usage WHERE usage_date = date('now','localtime')");
      const todayPosts = getOne("SELECT COALESCE(SUM(post_count),0) as count FROM daily_usage WHERE usage_date = date('now','localtime')");

      res.json({
        users: userCount?.count || 0,
        items: itemCount?.count || 0,
        activeItems: activeItemCount?.count || 0,
        soldItems: soldItemCount?.count || 0,
        delistedItems: delistedItemCount?.count || 0,
        reviews: reviewCount?.count || 0,
        favorites: favoriteCount?.count || 0,
        todayViews: todayViews?.count || 0,
        todayPosts: todayPosts?.count || 0,
      });
    } catch (e) {
      console.error('Admin stats error:', e.message);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // ── All Users ──
  app.get('/api/admin/users', adminAuth, (req, res) => {
    try {
      const { search, page = 1, limit = 20 } = req.query;
      const offset = (parseInt(page) - 1) * parseInt(limit);

      let whereClause = 'WHERE 1=1';
      const params = [];
      if (search) {
        whereClause += ' AND (username LIKE ? OR email LIKE ? OR uid LIKE ?)';
        const s = `%${escapeLike(search)}%`;
        params.push(s, s, s);
      }

      const countRow = getOne(`SELECT COUNT(*) as total FROM users ${whereClause}`, params);
      const users = getAll(
        `SELECT u.*, (SELECT COUNT(*) FROM items WHERE seller_id = u.id) as item_count FROM users u ${whereClause} ORDER BY u.id DESC LIMIT ? OFFSET ?`,
        [...params, parseInt(limit), offset]
      );

      res.json({
        users: users.map(u => ({
          id: u.id,
          uid: u.uid || '',
          email: u.email,
          username: u.username,
          region: u.region || '',
          bio: u.bio || '',
          avatar: u.avatar || '',
          fb: u.fb || '',
          line: u.line || '',
          ig: u.ig || '',
          tg: u.tg || '',
          color: u.color,
          verified: !!u.verified,
          rating: u.rating || 0,
          reviewCount: u.review_count || 0,
          itemCount: u.item_count || 0,
          createdAt: u.created_at,
          nameUpdatedAt: u.name_updated_at || '',
        })),
        total: countRow?.total || 0,
      });
    } catch (e) {
      console.error('Admin users error:', e.message);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // ── Update User Verified Status ──
  app.put('/api/admin/users/:id/verified', adminAuth, (req, res) => {
    try {
      const userId = req.params.id;
      const { verified } = req.body;
      
      if (typeof verified !== 'boolean') {
        return res.status(400).json({ error: 'verified must be a boolean' });
      }
      
      auditLog('UPDATE_USER_VERIFIED', { userId, verified }, req.adminUser);
      runAndSave('UPDATE users SET verified = ? WHERE id = ?', [verified ? 1 : 0, userId]);
      res.json({ success: true, verified });
    } catch (e) {
      console.error('Update user verified error:', e.message);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // ── Ban/Unban User (invalidates all tokens) ──
  app.patch('/api/admin/users/:id/ban', adminAuth, (req, res) => {
    try {
      const userId = req.params.id;
      const { banned } = req.body;
      
      if (typeof banned !== 'boolean') {
        return res.status(400).json({ error: 'banned must be a boolean' });
      }
      
      auditLog(banned ? 'BAN_USER' : 'UNBAN_USER', { userId }, req.adminUser);
      // Increment token_version to invalidate all existing sessions
      if (banned) {
        revokeUserTokens(userId);
      }
      runAndSave('UPDATE users SET banned = ? WHERE id = ?', [banned ? 1 : 0, userId]);
      res.json({ success: true, banned });
    } catch (e) {
      console.error('Ban user error:', e.message);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // ── Delete User ──
  app.delete('/api/admin/users/:id', adminAuth, (req, res) => {
    try {
      const userId = req.params.id;
      auditLog('DELETE_USER', { userId }, req.adminUser);
      // Revoke all tokens before deleting
      revokeUserTokens(userId);
      runAndSave('DELETE FROM users WHERE id = ?', [userId]);
      res.json({ success: true });
    } catch (e) {
      console.error('Delete user error:', e.message);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // ── All Items ──
  app.get('/api/admin/items', adminAuth, (req, res) => {
    try {
      const { search, status, type, page = 1, limit = 20 } = req.query;
      const offset = (parseInt(page) - 1) * parseInt(limit);

      let whereClause = 'WHERE 1=1';
      const params = [];
      if (search) {
        whereClause += ' AND (i.title LIKE ? OR i.pid LIKE ? OR i.series LIKE ? OR i.description LIKE ? OR i.type LIKE ? OR i.character_name LIKE ? OR i.tags LIKE ? OR i.condition LIKE ? OR u.username LIKE ?)';
        const s = `%${escapeLike(search)}%`;
        params.push(s, s, s, s, s, s, s, s, s);
      }
      if (status) {
        whereClause += ' AND i.status = ?';
        params.push(status);
      }
      if (type) {
        whereClause += ' AND i.type = ?';
        params.push(type);
      }

      const countRow = getOne(`SELECT COUNT(*) as total FROM items i JOIN users u ON i.seller_id = u.id ${whereClause}`, params);
      const items = getAll(
        `SELECT i.*, u.username as seller_name, u.uid as seller_uid, u.email as seller_email FROM items i JOIN users u ON i.seller_id = u.id ${whereClause} ORDER BY i.id DESC LIMIT ? OFFSET ?`,
        [...params, parseInt(limit), offset]
      );

      res.json({
        items: items.map(i => ({
          id: i.id,
          pid: i.pid || '',
          sellerId: i.seller_id,
          sellerName: i.seller_name,
          sellerUid: i.seller_uid || '',
          sellerEmail: i.seller_email,
          type: i.type,
          series: i.series,
          character: i.character_name,
          title: i.title,
          desc: i.description,
          tags: JSON.parse(i.tags || '[]'),
          condition: i.condition,
          price: i.price,
          currency: i.currency,
          priceValue: i.price_value,
          delivery: i.delivery,
          quantity: i.quantity,
          images: JSON.parse(i.images || '[]'),
          status: i.status || 'active',
          delistReason: i.delist_reason || '',
          delistAt: i.delist_at || '',
          createdAt: i.created_at,
        })),
        total: countRow?.total || 0,
      });
    } catch (e) {
      console.error('Admin items error:', e.message);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // ── Update Item Status ──
  app.patch('/api/admin/items/:id', adminAuth, (req, res) => {
    try {
      const { status } = req.body;
      if (!['active', 'sold', 'delisted'].includes(status)) {
        return res.status(400).json({ error: 'Invalid status' });
      }
      auditLog('UPDATE_ITEM_STATUS', { itemId: req.params.id, status }, req.adminUser);
      runAndSave('UPDATE items SET status = ? WHERE id = ?', [status, req.params.id]);
      res.json({ success: true });
    } catch (e) {
      console.error('Admin update item error:', e.message);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // ── Delete Item ──
  app.delete('/api/admin/items/:id', adminAuth, (req, res) => {
    try {
      const itemId = req.params.id;
      auditLog('DELETE_ITEM', { itemId }, req.adminUser);
      runAndSave('DELETE FROM items WHERE id = ?', [itemId]);
      res.json({ success: true });
    } catch (e) {
      console.error('Delete item error:', e.message);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // ── All Reviews ──
  app.get('/api/admin/reviews', adminAuth, (req, res) => {
    try {
      const { page = 1, limit = 20 } = req.query;
      const offset = (parseInt(page) - 1) * parseInt(limit);

      const countRow = getOne('SELECT COUNT(*) as total FROM reviews');
      const reviews = getAll(
        `SELECT r.*, su.username as seller_name, ru.username as reviewer_name FROM reviews r 
         LEFT JOIN users su ON r.seller_id = su.id 
         LEFT JOIN users ru ON r.reviewer_id = ru.id 
         ORDER BY r.created_at DESC LIMIT ? OFFSET ?`,
        [parseInt(limit), offset]
      );

      res.json({ reviews, total: countRow?.total || 0 });
    } catch (e) {
      console.error('Admin reviews error:', e.message);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // ── Delete Review ──
  app.delete('/api/admin/reviews/:id', adminAuth, (req, res) => {
    try {
      const reviewId = req.params.id;
      auditLog('DELETE_REVIEW', { reviewId }, req.adminUser);
      runAndSave('DELETE FROM reviews WHERE id = ?', [reviewId]);
      res.json({ success: true });
    } catch (e) {
      console.error('Delete review error:', e.message);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // ── Daily Usage ──
  app.get('/api/admin/usage', adminAuth, (req, res) => {
    try {
      const { days = 30 } = req.query;
      const rows = getAll(
        `SELECT usage_date, SUM(post_count) as posts, SUM(view_count) as views 
         FROM daily_usage 
         WHERE usage_date >= date('now','localtime', ?) 
         GROUP BY usage_date ORDER BY usage_date DESC`,
        [`-${parseInt(days)} days`]
      );
      res.json({ usage: rows });
    } catch (e) {
      console.error('Admin usage error:', e.message);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // ── Price History ──
  app.get('/api/admin/price-history', adminAuth, (req, res) => {
    try {
      const { page = 1, limit = 50 } = req.query;
      const offset = (parseInt(page) - 1) * parseInt(limit);
      const countRow = getOne('SELECT COUNT(*) as total FROM price_history');
      const rows = getAll(
        `SELECT ph.*, i.title as item_title, i.pid as item_pid FROM price_history ph 
         JOIN items i ON ph.item_id = i.id 
         ORDER BY ph.changed_at DESC LIMIT ? OFFSET ?`,
        [parseInt(limit), offset]
      );
      res.json({ history: rows, total: countRow?.total || 0 });
    } catch (e) {
      console.error('Admin price history error:', e.message);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // ── Tags CRUD ──
  app.get('/api/admin/tags', adminAuth, (req, res) => {
    try {
      const tags = getAll('SELECT * FROM canonical_tags ORDER BY "group", slug');
      res.json({ tags: tags.map(t => ({
        slug: t.slug,
        group: t.group,
        nameEn: t.name_en,
        synonyms: JSON.parse(t.synonyms || '[]'),
      }))});
    } catch (e) {
      console.error('Admin get tags error:', e.message);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  app.post('/api/admin/tags', adminAuth, (req, res) => {
    try {
      const { slug, group, nameEn, synonyms } = req.body;
      if (!slug || !group || !nameEn) {
        return res.status(400).json({ error: 'slug, group, and nameEn are required' });
      }
      auditLog('CREATE_TAG', { slug, group, nameEn }, req.adminUser);
      runAndSave(
        'INSERT INTO canonical_tags (slug, "group", name_en, synonyms) VALUES (?,?,?,?)',
        [slug, group, nameEn, JSON.stringify(synonyms || [])]
      );
      res.json({ success: true });
    } catch (e) {
      console.error('Create tag error:', e.message);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  app.put('/api/admin/tags/:slug', adminAuth, (req, res) => {
    try {
      const { group, nameEn, synonyms, newSlug } = req.body;
      const oldSlug = req.params.slug;
      auditLog('UPDATE_TAG', { oldSlug, newSlug, group, nameEn }, req.adminUser);

      if (newSlug && newSlug !== oldSlug) {
        // Rename slug
        runAndSave(
          'UPDATE canonical_tags SET slug = ?, "group" = ?, name_en = ?, synonyms = ? WHERE slug = ?',
          [newSlug, group, nameEn, JSON.stringify(synonyms || []), oldSlug]
        );
        // Update items that reference the old slug
        const items = getAll('SELECT id, tag_slugs FROM items WHERE tag_slugs LIKE ?', [`%${escapeLike(oldSlug)}%`]);
        for (const item of items) {
          const slugs = JSON.parse(item.tag_slugs || '[]');
          const updated = slugs.map(s => s === oldSlug ? newSlug : s);
          runAndSave('UPDATE items SET tag_slugs = ? WHERE id = ?', [JSON.stringify(updated), item.id]);
        }
      } else {
        runAndSave(
          'UPDATE canonical_tags SET "group" = ?, name_en = ?, synonyms = ? WHERE slug = ?',
          [group, nameEn, JSON.stringify(synonyms || []), oldSlug]
        );
      }
      res.json({ success: true });
    } catch (e) {
      console.error('Update tag error:', e.message);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  app.delete('/api/admin/tags/:slug', adminAuth, (req, res) => {
    try {
      const slug = req.params.slug;
      auditLog('DELETE_TAG', { slug }, req.adminUser);
      // Remove tag from items that reference it
      const items = getAll('SELECT id, tag_slugs FROM items WHERE tag_slugs LIKE ?', [`%${escapeLike(slug)}%`]);
      for (const item of items) {
        const slugs = JSON.parse(item.tag_slugs || '[]');
        const updated = slugs.filter(s => s !== slug);
        runAndSave('UPDATE items SET tag_slugs = ? WHERE id = ?', [JSON.stringify(updated), item.id]);
      }
      runAndSave('DELETE FROM canonical_tags WHERE slug = ?', [slug]);
      res.json({ success: true });
    } catch (e) {
      console.error('Delete tag error:', e.message);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // ── IPs CRUD ──
  app.get('/api/admin/ips', adminAuth, (req, res) => {
    try {
      const ips = getAll('SELECT * FROM ips ORDER BY domain, name_en');
      const result = ips.map(ip => {
        const chars = getAll('SELECT * FROM characters WHERE ip_slug = ? ORDER BY name_en', [ip.slug]);
        return {
          slug: ip.slug,
          domain: ip.domain,
          nameEn: ip.name_en,
          nameZh: ip.name_zh,
          nameVi: ip.name_vi,
          aliases: JSON.parse(ip.aliases || '[]'),
          characters: chars.map(c => ({
            slug: c.slug,
            nameEn: c.name_en,
            nameZh: c.name_zh,
            nameVi: c.name_vi,
            aliases: JSON.parse(c.aliases || '[]'),
          })),
        };
      });
      res.json({ ips: result });
    } catch (e) {
      console.error('Admin get IPs error:', e.message);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  app.post('/api/admin/ips', adminAuth, (req, res) => {
    try {
      const { slug, domain, nameEn, nameZh, nameVi, aliases } = req.body;
      if (!slug || !nameEn) {
        return res.status(400).json({ error: 'slug and nameEn are required' });
      }
      auditLog('CREATE_IP', { slug, nameEn }, req.adminUser);
      runAndSave(
        'INSERT INTO ips (slug, domain, name_en, name_zh, name_vi, aliases) VALUES (?,?,?,?,?,?)',
        [slug, domain || '', nameEn, nameZh || '', nameVi || '', JSON.stringify(aliases || [])]
      );
      res.json({ success: true });
    } catch (e) {
      console.error('Create IP error:', e.message);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  app.put('/api/admin/ips/:slug', adminAuth, (req, res) => {
    try {
      const { domain, nameEn, nameZh, nameVi, aliases, newSlug } = req.body;
      const oldSlug = req.params.slug;
      auditLog('UPDATE_IP', { oldSlug, newSlug, nameEn }, req.adminUser);

      if (newSlug && newSlug !== oldSlug) {
        runAndSave('UPDATE characters SET ip_slug = ? WHERE ip_slug = ?', [newSlug, oldSlug]);
        runAndSave(
          'UPDATE ips SET slug = ?, domain = ?, name_en = ?, name_zh = ?, name_vi = ?, aliases = ? WHERE slug = ?',
          [newSlug, domain || '', nameEn, nameZh || '', nameVi || '', JSON.stringify(aliases || []), oldSlug]
        );
      } else {
        runAndSave(
          'UPDATE ips SET domain = ?, name_en = ?, name_zh = ?, name_vi = ?, aliases = ? WHERE slug = ?',
          [domain || '', nameEn, nameZh || '', nameVi || '', JSON.stringify(aliases || []), oldSlug]
        );
      }
      res.json({ success: true });
    } catch (e) {
      console.error('Update IP error:', e.message);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  app.delete('/api/admin/ips/:slug', adminAuth, (req, res) => {
    try {
      const slug = req.params.slug;
      auditLog('DELETE_IP', { slug }, req.adminUser);
      runAndSave('DELETE FROM characters WHERE ip_slug = ?', [slug]);
      runAndSave('DELETE FROM ips WHERE slug = ?', [slug]);
      res.json({ success: true });
    } catch (e) {
      console.error('Delete IP error:', e.message);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // ── Characters CRUD (nested under IP) ──
  app.post('/api/admin/ips/:ipSlug/characters', adminAuth, (req, res) => {
    try {
      const { slug, nameEn, nameZh, nameVi, aliases } = req.body;
      const ipSlug = req.params.ipSlug;
      if (!slug || !nameEn) {
        return res.status(400).json({ error: 'slug and nameEn are required' });
      }
      auditLog('CREATE_CHAR', { ipSlug, charSlug: slug, nameEn }, req.adminUser);
      runAndSave(
        'INSERT INTO characters (slug, ip_slug, name_en, name_zh, name_vi, aliases) VALUES (?,?,?,?,?,?)',
        [slug, ipSlug, nameEn, nameZh || '', nameVi || '', JSON.stringify(aliases || [])]
      );
      res.json({ success: true });
    } catch (e) {
      console.error('Create character error:', e.message);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  app.put('/api/admin/ips/:ipSlug/characters/:charSlug', adminAuth, (req, res) => {
    try {
      const { ipSlug, charSlug } = req.params;
      const { nameEn, nameZh, nameVi, aliases, newSlug } = req.body;
      auditLog('UPDATE_CHAR', { ipSlug, charSlug, newSlug, nameEn }, req.adminUser);

      if (newSlug && newSlug !== charSlug) {
        runAndSave('DELETE FROM characters WHERE slug = ? AND ip_slug = ?', [charSlug, ipSlug]);
        runAndSave(
          'INSERT INTO characters (slug, ip_slug, name_en, name_zh, name_vi, aliases) VALUES (?,?,?,?,?,?)',
          [newSlug, ipSlug, nameEn, nameZh || '', nameVi || '', JSON.stringify(aliases || [])]
        );
      } else {
        runAndSave(
          'UPDATE characters SET name_en = ?, name_zh = ?, name_vi = ?, aliases = ? WHERE slug = ? AND ip_slug = ?',
          [nameEn, nameZh || '', nameVi || '', JSON.stringify(aliases || []), charSlug, ipSlug]
        );
      }
      res.json({ success: true });
    } catch (e) {
      console.error('Update character error:', e.message);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  app.delete('/api/admin/ips/:ipSlug/characters/:charSlug', adminAuth, (req, res) => {
    try {
      const { ipSlug, charSlug } = req.params;
      auditLog('DELETE_CHAR', { ipSlug, charSlug }, req.adminUser);
      runAndSave('DELETE FROM characters WHERE slug = ? AND ip_slug = ?', [charSlug, ipSlug]);
      res.json({ success: true });
    } catch (e) {
      console.error('Delete character error:', e.message);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // ── Edit History ──
  app.get('/api/admin/edit-history', adminAuth, (req, res) => {
    try {
      const { page = 1, limit = 50 } = req.query;
      const offset = (parseInt(page) - 1) * parseInt(limit);
      const countRow = getOne('SELECT COUNT(*) as total FROM edit_history');
      const rows = getAll(
        `SELECT eh.*, i.title as item_title, i.pid as item_pid FROM edit_history eh 
         JOIN items i ON eh.item_id = i.id 
         ORDER BY eh.changed_at DESC LIMIT ? OFFSET ?`,
        [parseInt(limit), offset]
      );
      res.json({ history: rows, total: countRow?.total || 0 });
    } catch (e) {
      console.error('Admin edit history error:', e.message);
      res.status(500).json({ error: 'Internal server error' });
    }
  });
}

module.exports = { setupAdminRoutes };
