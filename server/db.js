const initSqlJs = require('sql.js');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

// Database path configurable via environment variable DB_PATH
const DB_PATH = process.env.DB_PATH || path.join(__dirname, 'data.db');

// ── Seed data from JSON files ──
function loadSeed(file) {
  const fp = path.join(__dirname, '..', 'seed', file);
  if (fs.existsSync(fp)) {
    try { return JSON.parse(fs.readFileSync(fp, 'utf-8')); } catch { return null; }
  }
  return null;
}
const SEED_CATEGORIES = loadSeed('categories.json');
const SEED_TAGS = loadSeed('tags.json');
const SEED_IPS = loadSeed('ips.json');

let db = null;
let saveTimer = null;
let savePending = false;

// Debounced async save — avoids blocking event loop on every write
function saveDb() {
  if (!db) return;
  savePending = true;
  if (saveTimer) return; // already scheduled
  saveTimer = setTimeout(() => {
    saveTimer = null;
    savePending = false;
    try {
      const data = db.export();
      fs.writeFile(DB_PATH, Buffer.from(data), (err) => {
        if (err) console.error('[DB] Async write failed:', err.message);
      });
    } catch (e) {
      console.error('[DB] Export/save failed:', e.message);
    }
  }, 50); // Debounce 50ms — batches rapid writes
}

// Force synchronous save (for shutdown, init)
function saveDbSync() {
  if (!db) return;
  if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; savePending = false; }
  try {
    const data = db.export();
    fs.writeFileSync(DB_PATH, Buffer.from(data));
  } catch (e) {
    console.error('[DB] Sync write failed:', e.message);
  }
}

// Sync pending database changes before important operations (e.g., shutdown, backup)
function syncDbBeforeOperation() {
  if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
  if (savePending) { saveDbSync(); savePending = false; }
}

async function getDb() {
  if (db) return db;

  const SQL = await initSqlJs();
  if (fs.existsSync(DB_PATH)) {
    const fileBuffer = fs.readFileSync(DB_PATH);
    db = new SQL.Database(fileBuffer);
  } else {
    db = new SQL.Database();
  }

  db.run('PRAGMA foreign_keys = ON');
  db.run('PRAGMA journal_mode = WAL');     // Write-Ahead Logging — better concurrency
  db.run('PRAGMA synchronous = NORMAL');   // Safer than OFF, faster than FULL
  db.run('PRAGMA busy_timeout = 3000');    // Wait up to 3s on lock

  // Create tables
  db.run(`CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT UNIQUE NOT NULL,
    username TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    region TEXT DEFAULT '',
    bio TEXT DEFAULT '',
    avatar TEXT DEFAULT '',
    fb TEXT DEFAULT '',
    line TEXT DEFAULT '',
    ig TEXT DEFAULT '',
    tg TEXT DEFAULT '',
    color TEXT DEFAULT '#10b981',
    verified INTEGER DEFAULT 0,
    rating REAL DEFAULT 0,
    review_count INTEGER DEFAULT 0,
    created_at TEXT DEFAULT '',
    name_updated_at TEXT DEFAULT ''
  )`);

  const itemTableSQL = [
    'CREATE TABLE IF NOT EXISTS items (',
    'id INTEGER PRIMARY KEY AUTOINCREMENT,',
    'seller_id INTEGER NOT NULL,',
    'type TEXT NOT NULL,',
    "series TEXT DEFAULT '',",
    "character_name TEXT DEFAULT '',",
    'title TEXT NOT NULL,',
    "description TEXT DEFAULT '',",
    "tags TEXT DEFAULT '[]',",
    "condition TEXT DEFAULT '',",
    'price TEXT NOT NULL,',
    "currency TEXT DEFAULT 'VND',",
    'price_value REAL DEFAULT 0,',
    "delivery TEXT DEFAULT '',",
    'quantity INTEGER DEFAULT 1,',
    "gradient TEXT DEFAULT '[]',",
    "images TEXT DEFAULT '[]',",
    'height INTEGER DEFAULT 210,',
    "created_at TEXT DEFAULT '',",
    'FOREIGN KEY (seller_id) REFERENCES users(id) ON DELETE CASCADE',
    ')'
  ].join('\n');
  db.run(itemTableSQL);

  db.run(`CREATE TABLE IF NOT EXISTS daily_usage (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    usage_date TEXT NOT NULL,
    post_count INTEGER DEFAULT 0,
    view_count INTEGER DEFAULT 0,
    UNIQUE(user_id, usage_date),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`);

  // Migration: add status column to items if it doesn't exist
  try {
    db.run("ALTER TABLE items ADD COLUMN status TEXT DEFAULT 'active'");
  } catch (e) { /* column exists */ }

  db.run(`CREATE TABLE IF NOT EXISTS price_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    item_id INTEGER NOT NULL,
    old_price TEXT,
    old_price_value REAL,
    new_price TEXT NOT NULL,
    new_price_value REAL NOT NULL,
    changed_at TEXT NOT NULL,
    FOREIGN KEY (item_id) REFERENCES items(id) ON DELETE CASCADE
  )`);

  // Migration: add uid column to users
  try {
    db.run('ALTER TABLE users ADD COLUMN uid TEXT DEFAULT \'\'');
  } catch (e) { /* column exists */ }

  // Migration: add pid column to items
  try {
    db.run('ALTER TABLE items ADD COLUMN pid TEXT DEFAULT \'\'');
  } catch (e) { /* column exists */ }

  // Migration: add status column to items if it doesn't exist
  try {
    db.run("ALTER TABLE items ADD COLUMN status TEXT DEFAULT 'active'");
  } catch (e) { /* column exists */ }

  // Migration: add delist_reason column to items
  try {
    db.run("ALTER TABLE items ADD COLUMN delist_reason TEXT DEFAULT ''");
  } catch (e) { /* column exists */ }

  // Migration: add delist_at column to items
  try {
    db.run("ALTER TABLE items ADD COLUMN delist_at TEXT DEFAULT ''");
  } catch (e) { /* column exists */ }

  // Migration: add group_id column for batch-created items
  try {
    db.run("ALTER TABLE items ADD COLUMN group_id TEXT DEFAULT ''");
  } catch (e) { /* column exists */ }

  // Migration: add share_code column (encrypted short code for direct links)
  try {
    db.run("ALTER TABLE items ADD COLUMN share_code TEXT DEFAULT ''");
  } catch (e) { /* column exists */ }

  // Edit history table (tracks all field changes, not just price)
  db.run(`CREATE TABLE IF NOT EXISTS edit_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    item_id INTEGER NOT NULL,
    field_name TEXT NOT NULL,
    old_value TEXT DEFAULT '',
    new_value TEXT NOT NULL,
    changed_at TEXT NOT NULL,
    FOREIGN KEY (item_id) REFERENCES items(id) ON DELETE CASCADE
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS reviews (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    seller_id INTEGER NOT NULL,
    reviewer_id INTEGER NOT NULL,
    reviewer_name TEXT NOT NULL,
    rating INTEGER NOT NULL CHECK(rating >= 1 AND rating <= 5),
    comment TEXT DEFAULT '',
    created_at TEXT DEFAULT '',
    FOREIGN KEY (seller_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (reviewer_id) REFERENCES users(id) ON DELETE CASCADE
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS favorites (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    item_id INTEGER NOT NULL,
    created_at TEXT DEFAULT '',
    UNIQUE(user_id, item_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (item_id) REFERENCES items(id) ON DELETE CASCADE
  )`);

  // ── Commento-style item comments ──
  db.run(`CREATE TABLE IF NOT EXISTS item_comments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    item_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    parent_id INTEGER DEFAULT NULL,
    content TEXT NOT NULL,
    created_at TEXT DEFAULT '',
    FOREIGN KEY (item_id) REFERENCES items(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (parent_id) REFERENCES item_comments(id) ON DELETE CASCADE
  )`);
  try { db.run('ALTER TABLE item_comments ADD COLUMN parent_id INTEGER DEFAULT NULL'); } catch (e) { /* exists */ }

  // ── P2P Chat messages ──
  db.run(`CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sender_id INTEGER NOT NULL,
    receiver_id INTEGER NOT NULL,
    content TEXT NOT NULL,
    is_read INTEGER DEFAULT 0,
    created_at TEXT DEFAULT '',
    FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (receiver_id) REFERENCES users(id) ON DELETE CASCADE
  )`);
  try { db.run('ALTER TABLE messages ADD COLUMN is_read INTEGER DEFAULT 0'); } catch (e) { /* exists */ }
  try { db.run("ALTER TABLE messages ADD COLUMN type TEXT DEFAULT 'text'"); } catch (e) { /* exists */ }

  // ── Novu-style in-app notifications ──
  db.run(`CREATE TABLE IF NOT EXISTS notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    type TEXT NOT NULL DEFAULT 'comment',
    message TEXT NOT NULL DEFAULT '',
    related_item_id INTEGER,
    related_user_id INTEGER,
    comment_id INTEGER,
    is_read INTEGER DEFAULT 0,
    created_at TEXT DEFAULT '',
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`);
  try { db.run('ALTER TABLE notifications ADD COLUMN comment_id INTEGER'); } catch (e) { /* exists */ }

  // ── Seed tables: categories, ips, characters, canonical_tags ──
  db.run(`CREATE TABLE IF NOT EXISTS categories (
    slug TEXT PRIMARY KEY,
    parent TEXT DEFAULT '',
    sort_order INTEGER DEFAULT 0,
    icon TEXT DEFAULT '',
    name_en TEXT DEFAULT '',
    name_zh TEXT DEFAULT '',
    name_vi TEXT DEFAULT ''
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS ips (
    slug TEXT PRIMARY KEY,
    domain TEXT DEFAULT '',
    name_en TEXT DEFAULT '',
    name_zh TEXT DEFAULT '',
    name_vi TEXT DEFAULT '',
    aliases TEXT DEFAULT '[]'
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS characters (
    slug TEXT NOT NULL,
    ip_slug TEXT NOT NULL,
    name_en TEXT DEFAULT '',
    name_zh TEXT DEFAULT '',
    name_vi TEXT DEFAULT '',
    aliases TEXT DEFAULT '[]',
    PRIMARY KEY (slug, ip_slug),
    FOREIGN KEY (ip_slug) REFERENCES ips(slug) ON DELETE CASCADE
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS canonical_tags (
    slug TEXT PRIMARY KEY,
    "group" TEXT DEFAULT '',
    name_en TEXT DEFAULT '',
    synonyms TEXT DEFAULT '[]'
  )`);

  // ── Admin accounts table ──
  db.run(`CREATE TABLE IF NOT EXISTS admins (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT DEFAULT 'admin',
    created_at TEXT DEFAULT '',
    last_login_at TEXT DEFAULT ''
  )`);

  // ── Seed categories / ips / tags from JSON files ──
  // Only seed if tables are empty
  const catCount = db.exec('SELECT COUNT(*) as cnt FROM categories');
  const hasCats = catCount.length > 0 && catCount[0].values[0][0] > 0;

  if (!hasCats && SEED_CATEGORIES) {
    const catStmt = db.prepare('INSERT OR REPLACE INTO categories (slug, parent, sort_order, icon, name_en, name_zh, name_vi) VALUES (?,?,?,?,?,?,?)');
    for (const c of SEED_CATEGORIES.categories) {
      catStmt.bind([c.slug, c.parent || '', c.sort_order || 0, c.icon || '', c.name_en || '', c.name_zh || '', c.name_vi || '']);
      catStmt.step();
      catStmt.reset();
    }
    catStmt.free();
    console.log('Seeded', SEED_CATEGORIES.categories.length, 'categories');
  }

  const ipCount = db.exec('SELECT COUNT(*) as cnt FROM ips');
  const hasIps = ipCount.length > 0 && ipCount[0].values[0][0] > 0;

  if (!hasIps && SEED_IPS) {
    const ipStmt = db.prepare('INSERT OR REPLACE INTO ips (slug, domain, name_en, name_zh, name_vi, aliases) VALUES (?,?,?,?,?,?)');
    const charStmt = db.prepare('INSERT OR REPLACE INTO characters (slug, ip_slug, name_en, name_zh, name_vi, aliases) VALUES (?,?,?,?,?,?)');
    for (const ip of SEED_IPS.ips) {
      ipStmt.bind([ip.slug, ip.domain || '', ip.name_en || '', ip.name_zh || '', ip.name_vi || '', JSON.stringify(ip.aliases || [])]);
      ipStmt.step();
      ipStmt.reset();
      for (const ch of (ip.characters || [])) {
        charStmt.bind([ch.slug, ip.slug, ch.name_en || '', ch.name_zh || '', ch.name_vi || '', JSON.stringify(ch.aliases || [])]);
        charStmt.step();
        charStmt.reset();
      }
    }
    ipStmt.free();
    charStmt.free();
    console.log('Seeded', SEED_IPS.ips.length, 'IPs');
  }

  const tagCount = db.exec('SELECT COUNT(*) as cnt FROM canonical_tags');
  const hasTags = tagCount.length > 0 && tagCount[0].values[0][0] > 0;

  if (!hasTags && SEED_TAGS) {
    const tagStmt = db.prepare('INSERT OR REPLACE INTO canonical_tags (slug, \"group\", name_en, synonyms) VALUES (?,?,?,?)');
    for (const t of SEED_TAGS.tags) {
      tagStmt.bind([t.slug, t.group || '', t.name_en || '', JSON.stringify(t.synonyms || [])]);
      tagStmt.step();
      tagStmt.reset();
    }
    tagStmt.free();
    console.log('Seeded', SEED_TAGS.tags.length, 'tags');
  }

  // ── Migration: add new item columns ──
  try { db.run("ALTER TABLE items ADD COLUMN category_slug TEXT DEFAULT ''"); } catch (e) { /* exists */ }
  try { db.run("ALTER TABLE items ADD COLUMN ip_slug TEXT DEFAULT ''"); } catch (e) { /* exists */ }
  try { db.run("ALTER TABLE items ADD COLUMN character_slug TEXT DEFAULT ''"); } catch (e) { /* exists */ }
  try { db.run("ALTER TABLE items ADD COLUMN officiality TEXT DEFAULT 'official'"); } catch (e) { /* exists */ }
  try { db.run("ALTER TABLE items ADD COLUMN condition_key TEXT DEFAULT ''"); } catch (e) { /* exists */ }
  try { db.run("ALTER TABLE items ADD COLUMN tag_slugs TEXT DEFAULT '[]'"); } catch (e) { /* exists */ }
  try { db.run("ALTER TABLE items ADD COLUMN city TEXT DEFAULT ''"); } catch (e) { /* exists */ }
  try { db.run("ALTER TABLE items ADD COLUMN address TEXT DEFAULT ''"); } catch (e) { /* exists */ }
  try { db.run("ALTER TABLE items ADD COLUMN pay_method TEXT DEFAULT ''"); } catch (e) { /* exists */ }
  try { db.run("ALTER TABLE items ADD COLUMN expires_at TEXT DEFAULT ''"); } catch (e) { /* exists */ }
  try { db.run("ALTER TABLE items ADD COLUMN refreshed_at TEXT DEFAULT ''"); } catch (e) { /* exists */ }
  try { db.run("ALTER TABLE items ADD COLUMN last_modified_at TEXT DEFAULT ''"); } catch (e) { /* exists */ }
  try { db.run("ALTER TABLE items ADD COLUMN combo_flag INTEGER DEFAULT 0"); } catch (e) { /* exists */ }

  // Seed demo data
  const result = db.exec('SELECT COUNT(*) as count FROM users');
  const userCount = result.length > 0 ? result[0].values[0][0] : 0;

  // Migration: add name_updated_at column if it doesn't exist
  try {
    db.run('ALTER TABLE users ADD COLUMN name_updated_at TEXT DEFAULT \'\'');
  } catch (e) {
    // Column already exists, ignore
  }

  // Migration: add token_version column if it doesn't exist
  try {
    db.run('ALTER TABLE users ADD COLUMN token_version INTEGER DEFAULT 0');
  } catch (e) {
    // Column already exists, ignore
  }

  // Migration: add banned column if it doesn't exist
  try {
    db.run('ALTER TABLE users ADD COLUMN banned INTEGER DEFAULT 0');
  } catch (e) {
    // Column already exists, ignore
  }

  // Migration: add last_seen column for online status
  try {
    db.run('ALTER TABLE users ADD COLUMN last_seen TEXT DEFAULT ""');
  } catch (e) {
    // Column already exists, ignore
  }

  if (userCount === 0) {
    const bcrypt = require('bcryptjs');
    const hash = bcrypt.hashSync('Asdf@1234', 12);
    const now = new Date().toISOString();

    // Insert 8 demo users
    const userData = [
      ['sakura@test.com', 'SakuraGoods', hash, 'Taiwan', '專注販售高品質二手周邊', '#e056a0', 1, 4.9, 203, 'fb.me/SakuraGoods', '@sakura_merch', '', ''],
      ['otaku@test.com', 'OtakuCircle', hash, 'Taiwan', '各類動漫周邊應有盡有', '#8b5cf6', 1, 4.7, 89, 'fb.me/OtakuCircle88', '@otaku_circle', '', ''],
      ['haru@test.com', 'HaruMerch', hash, 'Taiwan', '每件商品都會仔細確認品相', '#10b981', 1, 5.0, 317, 'fb.me/HaruMerch', '@haru_merch', '', ''],
      ['vtuber@test.com', 'VTuberShop', hash, 'Taiwan', 'VTuber 周邊專門店', '#f59e0b', 1, 4.8, 156, 'fb.me/VTuberShopTW', '@vtuber_shop', '', ''],
      ['genshin@test.com', 'GenshinStore', hash, 'Vietnam', 'Genshin Impact merch', '#3b82f6', 0, 4.5, 45, 'fb.me/GenshinStore', '', '', ''],
      ['anime@test.com', 'AnimeFair', hash, 'Taiwan', '', '#06b6d4', 1, 4.6, 72, 'fb.me/AnimeFairTW', '@anime_fair', '', ''],
      ['card@test.com', 'CardHunter', hash, 'Taiwan', '卡牌收藏買賣專門', '#f59e0b', 1, 4.9, 441, 'fb.me/CardHunterTW', '@card_hunter', '', ''],
      ['ygo@test.com', 'YGOStation', hash, 'Taiwan', '遊戲王專門店', '#7c3aed', 1, 4.8, 289, 'fb.me/YGOStationTW', '@ygo_station', '', ''],
    ];

    const userSQL = 'INSERT INTO users (email, username, password_hash, region, bio, color, verified, rating, review_count, fb, line, ig, tg, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)';
    const userStmt = db.prepare(userSQL);
    for (const u of userData) {
      userStmt.bind([...u, now]);
      userStmt.step();
      userStmt.reset();
    }
    userStmt.free();

    // Verify users were inserted
    const checkUsers = db.exec('SELECT id, username FROM users ORDER BY id');
    if (checkUsers.length > 0) {
      const userIds = checkUsers[0].values.map(v => v[0]);
      console.log('Seeded users with IDs:', userIds);
    }

    // Insert 12 demo items
    const itemSQL = 'INSERT INTO items (seller_id, type, series, character_name, title, description, tags, condition, price, currency, price_value, delivery, quantity, gradient, height, created_at, expires_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)';
    const expiresAt = new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString();
    const itemData = [
      [1, '立牌', '咒術廻戰', '五条悟', '五条悟 亞克力立牌 豪華版', '日版官方正品，購入後放置展示未使用，包裝完整無缺，附原廠收納袋。', '["咒術廻戰","五条悟"]', '全新未拆', 'NT$380', 'NT$', 380, '面交/郵寄', 1, '["#4c1d95","#7c3aed"]', 210],
      [2, '吧唧', '鬼滅之刃', '炭治郎', '炭治郎 × 禰豆子 吧唧套組 × 3', '三枚一套，品相良好，無明顯刮傷，背面鬆緊夾具正常，附個別收納袋。', '["鬼滅之刃","炭治郎"]', '9成新', 'NT$250', 'NT$', 250, '面交/郵寄', 1, '["#991b1b","#ef4444"]', 265],
      [3, '卡牌', '原神', '胡桃', '原神 胡桃 生日限定 小卡套組', '官方生日限定周邊，全新未開封，附原廠信封袋。限量商品，正版認證。', '["原神","胡桃","限定"]', '全新', 'NT$150', 'NT$', 150, '面交/郵寄', 1, '["#065f46","#059669"]', 190],
      [4, '畫集', '進擊的巨人', '', '進擊の巨人 最終季 精裝畫集', '日版精裝版本，封膜完整未拆，內含作者親筆插圖，限量5000本。', '["進擊的巨人","畫集"]', '全新未拆', 'NT$680', 'NT$', 680, '面交/郵寄', 1, '["#164e63","#0284c7"]', 280],
      [5, '公仔', 'Hololive', '可莉', 'Hololive 可莉 官方周邊套組', '官方直銷周邊套組，含壓克力立牌、徽章、貼紙×3，原廠盒裝未拆封。', '["Hololive","可莉"]', '全新', 'NT$1200', 'NT$', 1200, '面交/郵寄', 1, '["#7f1d1d","#dc2626"]', 225],
      [6, '場刊', '藍色監獄', '潔世一', '藍色監獄 潔世一 場刊 親簽版', '2024年台北場刊，附潔世一角色聲優現場親筆簽名，品相良好無折痕。', '["藍色監獄","簽名"]', '良品', 'NT$450', 'NT$', 450, '面交/郵寄', 1, '["#1e1b4b","#4338ca"]', 295],
      [7, '玩偶', 'SPY×FAMILY', '阿尼亞', 'SPY×FAMILY 阿尼亞 Q版 玩偶', '正版授權Q版玩偶，高約20cm，材質柔軟，全新未拆標，含原廠包裝盒。', '["SPY×FAMILY","阿尼亞"]', '全新', 'NT$520', 'NT$', 520, '面交/郵寄', 1, '["#701a75","#a21caf"]', 220],
      [8, '公仔', '鏈鋸人', '波奇塔', '鏈鋸人 波奇塔 限量搪膠公仔', 'Wonder Festival 限定搪膠，全球限量500只，原廠封膜完整，附限量編號卡。', '["鏈鋸人","限量"]', '全新未開封', 'NT$890', 'NT$', 890, '面交/郵寄', 1, '["#78350f","#d97706"]', 260],
      [1, '卡牌', '寶可夢 TCG', '', '寶可夢 噴火龍 Base Set Holo', 'Base Set 初版Holo閃卡，PSA9級，附評級框，卡面光澤完整，角落輕微磨損。', '["寶可夢","噴火龍","Holo"]', 'PSA 9', 'NT$5500', 'NT$', 5500, '面交/郵寄', 1, '["#7c1d1d","#b91c1c"]', 240],
      [2, '卡牌', '遊戲王', '', '遊戲王 青眼白龍 1st Ed PSA10', 'PSA鑑定10分滿分，附原廠PSA評級框，1st Edition印刷，收藏級佳品。', '["遊戲王","PSA10","限量"]', 'PSA 10', 'NT$12800', 'NT$', 12800, '面交/郵寄', 1, '["#1e1a4e","#3730a3"]', 255],
      [3, '吧唧', '我的英雄學院', '', '我的英雄學院 吧唧盲盒全明星', '全明星系列盲盒未拆，共12款，隨機發貨。', '["我的英雄學院","盲盒"]', '全新', 'NT$200', 'NT$', 200, '面交/郵寄', 1, '["#0c4a6e","#0369a1"]', 200],
      [4, '文具', 'JOJO奇妙冒險', '', 'JOJO 承太郎 × DIO 雙面扇子', '2023年活動限定雙面印刷扇子，正面承太郎、背面DIO，使用痕跡輕微。', '["JOJO","限定"]', '7成新', 'NT$320', 'NT$', 320, '面交/郵寄', 1, '["#312e81","#6d28d9"]', 245],
    ];
    const itemStmt = db.prepare(itemSQL);
    for (const item of itemData) {
      itemStmt.bind([...item, now, expiresAt]);
      itemStmt.step();
      itemStmt.reset();
    }
    itemStmt.free();

    // Insert 8 demo reviews
    const reviewSQL = 'INSERT INTO reviews (seller_id, reviewer_id, reviewer_name, rating, comment, created_at) VALUES (?,?,?,?,?,?)';
    const reviewData = [
      [3, 1, 'Sakura_Fan', 5, '交易超順利，東西包裝非常好，完全符合描述，強烈推薦！'],
      [3, 2, 'OtakuKing88', 5, '賣家很有耐心，回覆迅速，物品與照片一致，下次還會來。'],
      [3, 4, 'MikaZuki', 4, '商品很不錯，等待時間稍長，但整體體驗滿意。'],
      [1, 6, 'AnimeFreak', 5, '包裝完美，商品如新，賣家態度很好，推薦！'],
      [1, 3, 'TabiTabi', 5, '已是第三次跟這個賣家購買，每次都很滿意。'],
      [7, 8, 'YGO_Master', 5, '卡況比預期好，評級確實，包裝嚴實，非常推薦！'],
      [7, 2, 'PokeFan99', 4, '商品品相良好，溝通順暢，唯有運費稍高。'],
      [8, 1, 'DuelKing', 5, '收到PSA10，品相完美，賣家包裝用心，大推！'],
    ];
    const reviewStmt = db.prepare(reviewSQL);
    for (const r of reviewData) {
      reviewStmt.bind([...r, now]);
      reviewStmt.step();
      reviewStmt.reset();
    }
    reviewStmt.free();

    saveDb();
    console.log('Demo data seeded successfully.');
  }

  // Seed super admin if no admins exist
  const adminCount = db.exec('SELECT COUNT(*) as count FROM admins');
  const hasAdmin = adminCount.length > 0 && adminCount[0].values[0][0] > 0;
  if (!hasAdmin) {
    const bcrypt = require('bcryptjs');
    const superAdminHash = bcrypt.hashSync('@ffstudio2026', 12);
    const now = new Date().toISOString();
    db.run(
      'INSERT INTO admins (email, password_hash, role, created_at) VALUES (?,?,?,?)',
      ['89394547@qq.com', superAdminHash, 'super_admin', now]
    );
    saveDb();
    console.log('Super admin seeded successfully (email: 89394547@qq.com)');
  }

  // Ensure all existing users have UID and items have PID
  try {
    const usersWithoutUid = db.exec("SELECT id FROM users WHERE uid = '' OR uid IS NULL");
    if (usersWithoutUid.length > 0) {
      const ids = usersWithoutUid[0].values;
      const stmt = db.prepare('UPDATE users SET uid = ? WHERE id = ?');
      for (const [id] of ids) {
        stmt.bind([`UID${String(id).padStart(6, '0')}`, id]);
        stmt.step();
        stmt.reset();
      }
      stmt.free();
    }
    const itemsWithoutPid = db.exec("SELECT id FROM items WHERE pid = '' OR pid IS NULL");
    if (itemsWithoutPid.length > 0) {
      const ids = itemsWithoutPid[0].values;
      const stmt = db.prepare('UPDATE items SET pid = ? WHERE id = ?');
      for (const [id] of ids) {
        stmt.bind([`PID${String(id).padStart(6, '0')}`, id]);
        stmt.step();
        stmt.reset();
      }
      stmt.free();
    }
    // Backfill share_code for existing items that don't have one
    const itemsWithoutShareCode = db.exec("SELECT id FROM items WHERE share_code = '' OR share_code IS NULL");
    if (itemsWithoutShareCode.length > 0) {
      const ids = itemsWithoutShareCode[0].values;
      const stmt = db.prepare('UPDATE items SET share_code = ? WHERE id = ?');
      for (const [id] of ids) {
        stmt.bind([generateShareCode(), id]);
        stmt.step();
        stmt.reset();
      }
      stmt.free();
      console.log(`Backfilled share_code for ${ids.length} items`);
    }
    saveDb();
  } catch (e) {
    console.error('Failed to generate UID/PID/share_code:', e);
  }

  return db;
}

function runAndSave(sql, params = []) {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  stmt.step();
  stmt.free();
  saveDb();
}

function getOne(sql, params = []) {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  let row = null;
  if (stmt.step()) {
    const cols = stmt.getColumnNames();
    const vals = stmt.get();
    row = {};
    cols.forEach((c, i) => { row[c] = vals[i]; });
  }
  stmt.free();
  return row;
}

function getAll(sql, params = []) {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const rows = [];
  const cols = stmt.getColumnNames();
  while (stmt.step()) {
    const vals = stmt.get();
    const row = {};
    cols.forEach((c, i) => { row[c] = vals[i]; });
    rows.push(row);
  }
  stmt.free();
  return rows;
}

function runInsert(sql, params = []) {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  stmt.step();
  stmt.free();
  const result = db.exec('SELECT last_insert_rowid()');
  saveDb();
  return result[0].values[0][0];
}

// Generate a random, unguessable share code (10 chars, base62, uniform distribution)
function generateShareCode() {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = crypto.randomBytes(10); // 10 bytes for 10 characters
  let code = '';
  for (let i = 0; i < 10; i++) {
    // Uniform distribution: reject values >= 248 to avoid modulo bias
    // 248 = floor(256 / 62) * 62 — safe max for uniform mod 62
    let b = bytes[i];
    while (b >= 248) {
      b = crypto.randomBytes(1)[0];
    }
    code += chars[b % chars.length];
  }
  return code;
}

module.exports = { getDb, runAndSave, getOne, getAll, runInsert, generateShareCode, saveDb, saveDbSync, syncDbBeforeOperation };
