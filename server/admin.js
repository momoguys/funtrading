const { getOne, getAll, runAndSave, runInsert } = require('./db');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { escapeLike } = require('./validate');
const { revokeUserTokens } = require('./auth');

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  console.error('FATAL: JWT_SECRET environment variable is required');
  process.exit(1);
}
const JWT_EXPIRES_IN = '24h';

function auditLog(action, details, adminUser, adminRole) {
  const now = new Date().toISOString();
  console.log(`[AUDIT] ${now} | ${adminRole || 'admin'} | ${adminUser} | ${action} | ${JSON.stringify(details)}`);
}

function setupAdminRoutes(app) {
  // ── Admin Auth Middleware ──
  const adminAuth = (req, res, next) => {
    let token = null;
    if (req.cookies && req.cookies['admin_token']) {
      token = req.cookies['admin_token'];
    }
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
      if (decoded.role !== 'admin' && decoded.role !== 'super_admin') {
        return res.status(403).json({ error: 'Forbidden' });
      }
      req.adminUser = decoded.email;
      req.adminRole = decoded.role;
      next();
    } catch (e) {
      return res.status(401).json({ error: 'Invalid or expired token' });
    }
  };

  // ── Super Admin Only Middleware ──
  const superAdminOnly = (req, res, next) => {
    if (req.adminRole !== 'super_admin') {
      return res.status(403).json({ error: 'Super admin only' });
    }
    next();
  };

  // ── Admin Login ──
  app.post('/api/admin/login', async (req, res) => {
    try {
      const { email, password } = req.body;
      if (!email || !password) {
        return res.status(401).json({ error: 'Email and password are required' });
      }
      const admin = getOne('SELECT * FROM admins WHERE email = ?', [email]);
      if (!admin || !(await bcrypt.compare(password, admin.password_hash))) {
        return res.status(401).json({ error: 'Invalid email or password' });
      }
      const token = jwt.sign({ role: admin.role, email: admin.email }, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
      runAndSave('UPDATE admins SET last_login_at = ? WHERE id = ?', [new Date().toISOString(), admin.id]);
      res.cookie('admin_token', token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'strict',
        maxAge: 24 * 60 * 60 * 1000,
      });
      res.json({ email: admin.email, role: admin.role });
    } catch (e) {
      console.error('Admin login error:', e.message);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // ── Admin Logout ──
  app.post('/api/admin/logout', (req, res) => {
    res.clearCookie('admin_token');
    res.json({ success: true });
  });

  // ── Verify token ──
  app.get('/api/admin/verify', adminAuth, (req, res) => {
    res.json({ email: req.adminUser, role: req.adminRole });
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
      const { search, page = 1, limit = 20, banned } = req.query;
      const offset = (parseInt(page) - 1) * parseInt(limit);

      let whereClause = 'WHERE 1=1';
      const params = [];
      if (search) {
        whereClause += ' AND (username LIKE ? OR email LIKE ? OR uid LIKE ?)';
        const s = `%${escapeLike(search)}%`;
        params.push(s, s, s);
      }
      if (banned !== undefined && banned !== '') {
        whereClause += ` AND banned = ?`;
        params.push(banned === 'true' ? 1 : 0);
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
          banned: !!u.banned,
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
      auditLog('UPDATE_USER_VERIFIED', { userId, verified }, req.adminUser, req.adminRole);
      runAndSave('UPDATE users SET verified = ? WHERE id = ?', [verified ? 1 : 0, userId]);
      res.json({ success: true, verified });
    } catch (e) {
      console.error('Update user verified error:', e.message);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // ── Ban/Unban User ──
  app.patch('/api/admin/users/:id/ban', adminAuth, (req, res) => {
    try {
      const userId = req.params.id;
      const { banned } = req.body;
      if (typeof banned !== 'boolean') {
        return res.status(400).json({ error: 'banned must be a boolean' });
      }
      auditLog(banned ? 'BAN_USER' : 'UNBAN_USER', { userId }, req.adminUser, req.adminRole);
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
      auditLog('DELETE_USER', { userId }, req.adminUser, req.adminRole);
      revokeUserTokens(userId);
      runAndSave('DELETE FROM users WHERE id = ?', [userId]);
      res.json({ success: true });
    } catch (e) {
      console.error('Delete user error:', e.message);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // ── Full User Edit ──
  app.put('/api/admin/users/:id', adminAuth, (req, res) => {
    try {
      const userId = req.params.id;
      const { username, email, region, bio, fb, line, ig, tg, color, verified, banned } = req.body;
      
      const updates = [];
      const params = [];
      
      if (username !== undefined) { updates.push('username = ?'); params.push(username); }
      if (email !== undefined) { updates.push('email = ?'); params.push(email); }
      if (region !== undefined) { updates.push('region = ?'); params.push(region); }
      if (bio !== undefined) { updates.push('bio = ?'); params.push(bio); }
      if (fb !== undefined) { updates.push('fb = ?'); params.push(fb); }
      if (line !== undefined) { updates.push('line = ?'); params.push(line); }
      if (ig !== undefined) { updates.push('ig = ?'); params.push(ig); }
      if (tg !== undefined) { updates.push('tg = ?'); params.push(tg); }
      if (color !== undefined) { updates.push('color = ?'); params.push(color); }
      if (verified !== undefined) { updates.push('verified = ?'); params.push(verified ? 1 : 0); }
      if (banned !== undefined) { 
        updates.push('banned = ?'); 
        params.push(banned ? 1 : 0);
        if (banned) revokeUserTokens(userId);
      }
      
      if (updates.length === 0) {
        return res.status(400).json({ error: 'No fields to update' });
      }
      
      params.push(userId);
      auditLog('UPDATE_USER', { userId, fields: updates.map(u => u.split('=')[0].trim()) }, req.adminUser, req.adminRole);
      runAndSave(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`, params);
      res.json({ success: true });
    } catch (e) {
      console.error('Update user error:', e.message);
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
      auditLog('UPDATE_ITEM_STATUS', { itemId: req.params.id, status }, req.adminUser, req.adminRole);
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
      auditLog('DELETE_ITEM', { itemId }, req.adminUser, req.adminRole);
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
      auditLog('DELETE_REVIEW', { reviewId }, req.adminUser, req.adminRole);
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
      auditLog('CREATE_TAG', { slug, group, nameEn }, req.adminUser, req.adminRole);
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
      auditLog('UPDATE_TAG', { oldSlug, newSlug, group, nameEn }, req.adminUser, req.adminRole);

      if (newSlug && newSlug !== oldSlug) {
        runAndSave(
          'UPDATE canonical_tags SET slug = ?, "group" = ?, name_en = ?, synonyms = ? WHERE slug = ?',
          [newSlug, group, nameEn, JSON.stringify(synonyms || []), oldSlug]
        );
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
      auditLog('DELETE_TAG', { slug }, req.adminUser, req.adminRole);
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
      auditLog('CREATE_IP', { slug, nameEn }, req.adminUser, req.adminRole);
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
      auditLog('UPDATE_IP', { oldSlug, newSlug, nameEn }, req.adminUser, req.adminRole);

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
      auditLog('DELETE_IP', { slug }, req.adminUser, req.adminRole);
      runAndSave('DELETE FROM characters WHERE ip_slug = ?', [slug]);
      runAndSave('DELETE FROM ips WHERE slug = ?', [slug]);
      res.json({ success: true });
    } catch (e) {
      console.error('Delete IP error:', e.message);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // ── Characters CRUD ──
  app.post('/api/admin/ips/:ipSlug/characters', adminAuth, (req, res) => {
    try {
      const { slug, nameEn, nameZh, nameVi, aliases } = req.body;
      const ipSlug = req.params.ipSlug;
      if (!slug || !nameEn) {
        return res.status(400).json({ error: 'slug and nameEn are required' });
      }
      auditLog('CREATE_CHAR', { ipSlug, charSlug: slug, nameEn }, req.adminUser, req.adminRole);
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
      auditLog('UPDATE_CHAR', { ipSlug, charSlug, newSlug, nameEn }, req.adminUser, req.adminRole);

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
      auditLog('DELETE_CHAR', { ipSlug, charSlug }, req.adminUser, req.adminRole);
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

  // ── Admin Accounts Management (Super Admin Only) ──
  app.get('/api/admin/admins', adminAuth, superAdminOnly, (req, res) => {
    try {
      const admins = getAll('SELECT id, email, role, created_at, last_login_at FROM admins ORDER BY id DESC');
      res.json({ admins: admins.map(a => ({
        id: a.id,
        email: a.email,
        role: a.role,
        createdAt: a.created_at,
        lastLoginAt: a.last_login_at || '',
      }))});
    } catch (e) {
      console.error('Admin get admins error:', e.message);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  app.post('/api/admin/admins', adminAuth, superAdminOnly, async (req, res) => {
    try {
      const { email, password, role = 'admin' } = req.body;
      if (!email || !password) {
        return res.status(400).json({ error: 'email and password are required' });
      }
      if (!['admin', 'super_admin'].includes(role)) {
        return res.status(400).json({ error: 'Invalid role' });
      }
      const existing = getOne('SELECT id FROM admins WHERE email = ?', [email]);
      if (existing) {
        return res.status(400).json({ error: 'Email already exists' });
      }
      const passwordHash = await bcrypt.hash(password, 12);
      auditLog('CREATE_ADMIN', { email, role }, req.adminUser, req.adminRole);
      const id = runInsert(
        'INSERT INTO admins (email, password_hash, role, created_at) VALUES (?,?,?,?)',
        [email, passwordHash, role, new Date().toISOString()]
      );
      res.json({ success: true, id });
    } catch (e) {
      console.error('Create admin error:', e.message);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  app.put('/api/admin/admins/:id', adminAuth, superAdminOnly, async (req, res) => {
    try {
      const adminId = req.params.id;
      const { email, password, role } = req.body;
      const existing = getOne('SELECT * FROM admins WHERE id = ?', [adminId]);
      if (!existing) {
        return res.status(404).json({ error: 'Admin not found' });
      }
      if (existing.role === 'super_admin' && req.adminUser !== existing.email) {
        return res.status(403).json({ error: 'Cannot modify another super admin' });
      }
      const updates = [];
      const params = [];
      if (email !== undefined && email !== existing.email) {
        const checkEmail = getOne('SELECT id FROM admins WHERE email = ? AND id != ?', [email, adminId]);
        if (checkEmail) {
          return res.status(400).json({ error: 'Email already exists' });
        }
        updates.push('email = ?');
        params.push(email);
      }
      if (password !== undefined && password) {
        updates.push('password_hash = ?');
        params.push(await bcrypt.hash(password, 12));
      }
      if (role !== undefined && role !== existing.role) {
        if (!['admin', 'super_admin'].includes(role)) {
          return res.status(400).json({ error: 'Invalid role' });
        }
        updates.push('role = ?');
        params.push(role);
      }
      if (updates.length === 0) {
        return res.status(400).json({ error: 'No fields to update' });
      }
      params.push(adminId);
      auditLog('UPDATE_ADMIN', { adminId, fields: updates.map(u => u.split('=')[0].trim()) }, req.adminUser, req.adminRole);
      runAndSave(`UPDATE admins SET ${updates.join(', ')} WHERE id = ?`, params);
      res.json({ success: true });
    } catch (e) {
      console.error('Update admin error:', e.message);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  app.delete('/api/admin/admins/:id', adminAuth, superAdminOnly, (req, res) => {
    try {
      const adminId = req.params.id;
      const existing = getOne('SELECT * FROM admins WHERE id = ?', [adminId]);
      if (!existing) {
        return res.status(404).json({ error: 'Admin not found' });
      }
      if (existing.role === 'super_admin') {
        return res.status(403).json({ error: 'Cannot delete super admin' });
      }
      auditLog('DELETE_ADMIN', { adminId, email: existing.email }, req.adminUser, req.adminRole);
      runAndSave('DELETE FROM admins WHERE id = ?', [adminId]);
      res.json({ success: true });
    } catch (e) {
      console.error('Delete admin error:', e.message);
      res.status(500).json({ error: 'Internal server error' });
    }
  });
}

module.exports = { setupAdminRoutes };
