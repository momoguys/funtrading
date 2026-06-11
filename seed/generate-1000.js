const path = require('path');
const fs = require('fs');
const initSqlJs = require('sql.js');

// ── Data pools ──
const types = ['立牌', '吧唧', '卡牌', '公仔', '玩偶', '画集', '场刊', '文具', '挂件', '手办', '亚克力', '徽章', '海报', '明信片', '钥匙扣', '手链', '项链', '戒指', 'T恤', '卫衣', '帽子', '同人志', '灯牌', '盲盒', '贴纸', '扇子', '布贴', '手机壳', '杯垫', '杯具', '帆布袋', '鼠标垫', '抱枕', '毯子', '行李牌', '文件夹'];

const conditions = [
  { key: 'brand_new', text: '全新未拆' },
  { key: 'like_new', text: '全新' },
  { key: 'excellent', text: '9成新' },
  { key: 'very_good', text: '8成新' },
  { key: 'good', text: '良品' },
  { key: 'fair', text: '7成新' },
  { key: 'used', text: '6成新' },
  { key: 'psa10', text: 'PSA 10' },
  { key: 'psa9', text: 'PSA 9' },
  { key: 'psa8', text: 'PSA 8' },
];

const deliveryOptions = ['面交/郵寄', '郵寄', '面交', '面交/超取', '郵寄/超取', '超取', '國際運送'];

const colorPalettes = [
  ['#4c1d95','#7c3aed'], ['#991b1b','#ef4444'], ['#065f46','#059669'],
  ['#164e63','#0284c7'], ['#7f1d1d','#dc2626'], ['#1e1b4b','#4338ca'],
  ['#701a75','#a21caf'], ['#78350f','#d97706'], ['#7c1d1d','#b91c1c'],
  ['#0c4a6e','#0369a1'], ['#312e81','#6d28d9'], ['#3b0764','#9333ea'],
  ['#064e3b','#10b981'], ['#713f12','#ca8a04'], ['#431407','#ea580c'],
  ['#500724','#db2777'], ['#172554','#2563eb'], ['#042f2e','#14b8a6'],
];

const categories = [
  'cards','photocards','album-cards','polaroids','trading-cards','shikishi',
  'dolls-plush','cotton-dolls','plushies','doll-accessories',
  'badges-pins','can-badges','enamel-pins','glitter-badges',
  'charms-keyrings','acrylic-charms','metal-keyrings','bag-charms',
  'standees-figures','acrylic-standees','figures','blindbox-arttoys',
  'fan-goods','lightsticks','slogans-banners','hand-fans',
  'apparel','tees-hoodies','cosplay-costume','headwear',
  'jewelry','necklaces','bracelets','earrings','rings',
  'albums-print','albums','photobooks','posters','postcards','doujinshi',
  'bags-storage','ita-bags','toploaders-sleeves','binders-display',
  'other'
];

const ipChars = [
  { ip: 'jjk', ipName: '咒術廻戰', chars: [{ slug: 'gojo', name: '五条悟' }, { slug: 'itadori', name: '虎杖悠仁' }] },
  { ip: 'genshin', ipName: '原神', chars: [{ slug: 'zhongli', name: '钟离' }, { slug: 'raiden', name: '雷电将军' }] },
  { ip: 'blackpink', ipName: 'BLACKPINK', chars: [{ slug: 'jisoo', name: 'Jisoo' }, { slug: 'jennie', name: 'Jennie' }, { slug: 'rose', name: 'Rosé' }, { slug: 'lisa', name: 'Lisa' }] },
  { ip: 'hololive', ipName: 'hololive', chars: [{ slug: 'gawr-gura', name: 'Gawr Gura' }] },
  { ip: 'atvncg', ipName: 'ATVNCG', chars: [] },
  { ip: 'atsh', ipName: 'ATSH', chars: [] },
  // Extra IPs for variety
  { ip: 'demon-slayer', ipName: '鬼滅之刃', chars: [{ slug: 'tanjiro', name: '炭治郎' }, { slug: 'nezuko', name: '禰豆子' }] },
  { ip: 'spy-family', ipName: 'SPY×FAMILY', chars: [{ slug: 'anya', name: '阿尼亞' }, { slug: 'lloyd', name: '洛伊德' }] },
  { ip: 'chainsaw-man', ipName: '鏈鋸人', chars: [{ slug: 'pochita', name: '波奇塔' }, { slug: 'denji', name: '淀治' }] },
  { ip: 'mha', ipName: '我的英雄學院', chars: [{ slug: 'deku', name: '綠谷出久' }, { slug: 'bakugo', name: '爆豪勝己' }] },
  { ip: 'aot', ipName: '進擊的巨人', chars: [{ slug: 'eren', name: '艾連' }, { slug: 'mikasa', name: '米卡莎' }, { slug: 'levi', name: '里維' }] },
  { ip: 'blue-lock', ipName: '藍色監獄', chars: [{ slug: 'isagi', name: '潔世一' }, { slug: 'rin', name: '糸師凜' }] },
  { ip: 'nijisanji', ipName: 'Nijisanji', chars: [{ slug: 'kuzuha', name: '葛葉' }, { slug: 'kanae', name: '叶' }] },
  { ip: 'jojo', ipName: 'JOJO奇妙冒險', chars: [{ slug: 'jotaro', name: '承太郎' }, { slug: 'dio', name: 'DIO' }] },
  { ip: 'pokemon', ipName: '寶可夢', chars: [{ slug: 'pikachu', name: '皮卡丘' }, { slug: 'charizard', name: '噴火龍' }] },
  { ip: 'ygo', ipName: '遊戲王', chars: [{ slug: 'yugi', name: '武藤遊戲' }, { slug: 'kaiba', name: '海馬瀨人' }] },
];

const allTags = [
  { slug: 'official', name: '官方正版' }, { slug: 'fanmade', name: '同人' },
  { slug: 'handmade', name: '手作' }, { slug: 'goods', name: '谷子' },
  { slug: 'birthday', name: '生日应援' }, { slug: 'comeback', name: '回归' },
  { slug: 'limited', name: '限定' }, { slug: 'rare', name: '稀有' },
  { slug: 'grail', name: '圣杯' }, { slug: 'signed', name: '签名' },
  { slug: 'sealed', name: '未拆' }, { slug: 'pob', name: '特典' },
  { slug: 'lucky-draw', name: '抽奖' }, { slug: 'ita', name: '痛文化' },
  { slug: 'deco', name: '改造' }, { slug: 'tour', name: '场贩' },
  { slug: 'fansign', name: '签售' }, { slug: 'fanmeeting', name: '见面会' },
  { slug: 'fukubukuro', name: '福袋' },
];

const titles = [
  '{ip} {char} {type} 豪華版',
  '{char} {type} 限定版',
  '{ip} 官方 {type}',
  '{char} × {type} 組合套組',
  '{ip} {type} 珍藏版',
  '{ip} {char} Q版 {type}',
  '{char} 生日限定 {type}',
  '{ip} 新年限定 {type}',
  '{char} 亞克力 {type} 系列',
  '{ip} {type} 活動限定',
  '{char} {type} 初回限定',
  '{ip} 動畫第二期紀念 {type}',
  '{char} {type} 同人周邊',
  '{ip} 全員集合 {type}',
  '{char} {type} 復刻版',
];

const descTemplates = [
  '購入後收藏至今未使用，品相極佳，包裝完整。',
  '僅開箱檢查未展示，附原廠收納袋/盒。',
  '限量商品，正版認證，有原廠防偽標籤。',
  '二手品項，使用痕跡輕微，功能正常，附所有配件。',
  '日版官方授權正品，數量有限，售完為止。',
  '活動限定周邊，目前已絕版，值得收藏。',
  '全新未拆封，原廠包裝完整，適合送禮。',
  '已拆檢品相，無明顯瑕疵，角落輕微磨損。',
  'PSA評級認證，卡片保存良好，附評級框。',
  '同人創作周邊，品質精美，限量販售。',
  '官方直營店購入，正版保證。',
  '收納展示品，無使用痕跡，品相如新。',
  '現場活動購買，附活動限定特典。',
  '預購限定版本，已絕版不再生產。',
];

function rnd(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
function rndInt(min, max) { return Math.floor(Math.random() * (max - min + 1)) + min; }
function rndDate(daysBack) {
  const d = new Date();
  d.setDate(d.getDate() - Math.floor(Math.random() * daysBack));
  return d.toISOString();
}
function rndPrice() {
  const prices = [80, 100, 120, 150, 180, 200, 220, 250, 280, 300, 320, 350, 380, 400, 420, 450, 480, 500, 520, 550, 580, 600, 650, 680, 700, 750, 800, 850, 880, 900, 950, 1000, 1200, 1500, 1800, 2000, 2500, 3000, 3500, 4000, 5000, 5500, 6000, 8000, 10000, 12800];
  return rnd(prices);
}

function genTitle(ipName, charName, type) {
  const tpl = rnd(titles);
  return tpl.replace('{ip}', ipName).replace('{char}', charName).replace('{type}', type);
}

function genDescription() {
  return rnd(descTemplates);
}

async function main() {
  const SQL = await initSqlJs();
  const dbPath = path.join(__dirname, '..', 'server', 'data.db');

  if (!fs.existsSync(dbPath)) {
    console.error('DB not found at', dbPath);
    process.exit(1);
  }

  const buffer = fs.readFileSync(dbPath);
  const db = new SQL.Database(buffer);

  // Enable foreign keys
  db.run('PRAGMA foreign_keys = ON');

  // Get existing users
  const users = [];
  db.exec('SELECT id FROM users').forEach(r => r.values.forEach(v => users.push(v[0])));
  if (users.length === 0) {
    console.error('No users found. Seed demo data first.');
    db.close();
    process.exit(1);
  }
  console.log(`Using ${users.length} sellers (IDs: ${users.join(',')})`);

  // Get current max item id for PID generation
  let maxId = 0;
  try {
    const r = db.exec('SELECT MAX(id) FROM items');
    if (r.length > 0 && r[0].values[0][0]) maxId = r[0].values[0][0];
  } catch(e) {}

  const now = new Date().toISOString();
  const stmt = db.prepare(
    `INSERT INTO items (seller_id, type, series, character_name, title, description, tags, condition, price, currency, price_value, delivery, quantity, gradient, images, height, created_at, status, pid, category_slug, ip_slug, character_slug, officiality, condition_key, tag_slugs)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
  );

  const batch = 100;
  let count = 0;

  for (let i = 0; i < 1000; i++) {
    const sellerId = rnd(users);
    const type = rnd(types);

    // Pick IP and optionally character
    const ipEntry = rnd(ipChars);
    const ipSlug = ipEntry.ip;
    const ipName = ipEntry.ipName;
    const char = ipEntry.chars.length > 0 ? rnd(ipEntry.chars) : null;
    const charName = char ? char.name : '';
    const charSlug = char ? char.slug : '';

    const series = ipName;
    const title = genTitle(ipName, charName || ipName, type);
    const description = genDescription();

    // Random 1-5 tags
    const nTags = rndInt(1, 5);
    const pickedTags = [];
    const used = new Set();
    for (let j = 0; j < nTags; j++) {
      const t = rnd(allTags);
      if (!used.has(t.slug)) {
        pickedTags.push(t.slug);
        used.add(t.slug);
      }
    }

    // Pick 1-3 free-text tags (IP name, character name, maybe condition words)
    const freeTags = [];
    freeTags.push(ipName);
    if (charName) freeTags.push(charName);
    if (Math.random() > 0.5) freeTags.push(rnd(['限定', '稀有', '特典', '收藏', '日版', '官方']));
    if (Math.random() > 0.7) freeTags.push(rnd(['盲盒', '絕版', '限量', '親簽']));
    const tagsArr = JSON.stringify(freeTags);

    const cond = rnd(conditions);
    const condition = cond.text;
    const conditionKey = cond.key;

    const priceValue = rndPrice();
    const currency = '₫';
    const priceText = `${currency}${priceValue}`;

    // For VND, bump the value (keeping comment for reference)
    const delivery = rnd(deliveryOptions);
    const gradient = JSON.stringify(rnd(colorPalettes));
    const height = rndInt(180, 320);
    const createdAt = rndDate(180);

    const categorySlug = rnd(categories);
    const officiality = Math.random() > 0.2 ? 'official' : 'fanmade';
    const tagSlugs = JSON.stringify(pickedTags);

    const params = [
      sellerId, type, series, charName, title, description, tagsArr,
      condition, priceText, currency, priceValue, delivery, 1, gradient,
      '[]', height, createdAt, 'active', '', categorySlug, ipSlug,
      charSlug, officiality, conditionKey, tagSlugs
    ];

    stmt.bind(params);
    stmt.step();
    stmt.reset();

    count++;

    if (count % batch === 0) {
      console.log(`Generated ${count} / 1000 items...`);
    }
  }

  stmt.free();

  // Save DB
  const data = db.export();
  fs.writeFileSync(dbPath, Buffer.from(data));

  // Now auto-generate PID for all items missing one
  db.exec("UPDATE items SET pid = 'PID' || SUBSTR('000000' || id, -6, 6) WHERE pid = '' OR pid IS NULL");

  const finalData = db.export();
  fs.writeFileSync(dbPath, Buffer.from(finalData));

  // Verify
  const check = db.exec('SELECT COUNT(*) FROM items');
  const total = check[0].values[0][0];
  console.log(`\nDone! Total items in DB: ${total}`);

  db.close();
}

main().catch(e => { console.error(e); process.exit(1); });
