const path = require('path');
const fs = require('fs');
const initSqlJs = require('sql.js');

// ══════════════════════════════════════════════════════
// 500-item Vietnamese (VND) seed generator
// 400 single items + 100 combo items (20 combos × 5)
// ══════════════════════════════════════════════════════

const DB_PATH = path.join(__dirname, '..', 'server', 'data.db');

// ── Get available images from public/uploads ──
const uploadsDir = path.join(__dirname, '..', 'public', 'uploads');
const availableImages = [];
function scanUploads(dir) {
  const files = fs.readdirSync(dir);
  for (const file of files) {
    const fullPath = path.join(dir, file);
    const stat = fs.statSync(fullPath);
    if (stat.isDirectory()) {
      scanUploads(fullPath);
    } else if (file.match(/\.(jpg|jpeg|png|gif|webp)$/i)) {
      availableImages.push('/uploads/' + file);
    }
  }
}
scanUploads(uploadsDir);
console.log(`Found ${availableImages.length} available images`);

// ── Types (Vietnamese) ──
const types = [
  'Photocard', 'Can badge', 'Standee acrylic', 'Thú nhồi bông',
  'Doll bông', 'Trading card', 'Móc khóa', 'Pin men',
  'Poster', 'Photobook', 'Lightstick', 'Blind box',
  'Shikishi', 'Doujinshi', 'Túi ita', 'Vòng tay',
  'Dây chuyền', 'Áo thun', 'Hoodie', 'Album',
  'Slogan', 'Figure', 'Bông tai', 'Nhẫn',
  'Charm acrylic', 'Cosplay', 'Quạt cổ vũ', 'Toploader',
  'Bộ sticker', 'Polaroid', 'Ly', 'Túi canvas',
  'Gối ôm', 'Lót chuột', 'Ốp điện thoại', 'Quần áo doll',
];

// ── Conditions (Vietnamese) ──
const conditions = [
  { key: 'sealed', label: 'Mới chưa khui' },
  { key: 'brand_new', label: 'Mới 100%' },
  { key: 'like_new', label: 'Như mới' },
  { key: 'very_good', label: 'Rất tốt' },
  { key: 'good', label: 'Tốt' },
  { key: 'fair', label: 'Khá' },
  { key: 'used', label: 'Đã qua sử dụng' },
];

// ── Delivery (Vietnamese) ──
const deliveryOptions = [
  'Gặp mặt / Gửi bưu điện',
  'Gửi bưu điện',
  'Gặp mặt trực tiếp',
  'Gửi bưu điện / COD',
  'Ship quốc tế',
];

// ── Color palettes ──
const colorPalettes = [
  ['#4c1d95','#7c3aed'], ['#991b1b','#ef4444'], ['#065f46','#059669'],
  ['#164e63','#0284c7'], ['#7f1d1d','#dc2626'], ['#1e1b4b','#4338ca'],
  ['#701a75','#a21caf'], ['#78350f','#d97706'], ['#7c1d1d','#b91c1c'],
  ['#0c4a6e','#0369a1'], ['#312e81','#6d28d9'], ['#3b0764','#9333ea'],
  ['#064e3b','#10b981'], ['#713f12','#ca8a04'], ['#431407','#ea580c'],
  ['#500724','#db2777'], ['#172554','#2563eb'], ['#042f2e','#14b8a6'],
  ['#1a1a2e','#e94560'], ['#0f3460','#f39c12'], ['#2d3436','#636e72'],
  ['#6c5ce7','#a29bfe'], ['#d63031','#ff7675'], ['#00b894','#55efc4'],
];

// ── Categories ──
const categories = [
  'photocards','album-cards','polaroids','trading-cards','shikishi',
  'cotton-dolls','plushies','doll-accessories',
  'can-badges','enamel-pins','glitter-badges',
  'acrylic-charms','metal-keyrings','bag-charms',
  'acrylic-standees','figures','blindbox-arttoys',
  'lightsticks','slogans-banners','hand-fans',
  'tees-hoodies','cosplay-costume','headwear',
  'necklaces','bracelets','earrings','rings',
  'albums','photobooks','posters','postcards','doujinshi',
  'ita-bags','toploaders-sleeves','binders-display',
  'other'
];

// ── IPs ──
const ipEntries = [
  { slug: 'jjk', domain: 'anime',
    chars: [
      { slug: 'gojo', name: 'Gojo Satoru' },
      { slug: 'itadori', name: 'Itadori Yuji' },
      { slug: 'megumi', name: 'Fushiguro Megumi' },
      { slug: 'nobara', name: 'Kugisaki Nobara' },
    ]
  },
  { slug: 'genshin', domain: 'game',
    chars: [
      { slug: 'zhongli', name: 'Zhongli' },
      { slug: 'raiden', name: 'Raiden Shogun' },
      { slug: 'hutao', name: 'Hu Tao' },
      { slug: 'venti', name: 'Venti' },
      { slug: 'nahida', name: 'Nahida' },
    ]
  },
  { slug: 'blackpink', domain: 'kpop',
    chars: [
      { slug: 'jisoo', name: 'Jisoo' },
      { slug: 'jennie', name: 'Jennie' },
      { slug: 'rose', name: 'Rosé' },
      { slug: 'lisa', name: 'Lisa' },
    ]
  },
  { slug: 'hololive', domain: 'vtuber',
    chars: [
      { slug: 'gura', name: 'Gawr Gura' },
      { slug: 'pekora', name: 'Usada Pekora' },
      { slug: 'marine', name: 'Houshou Marine' },
      { slug: 'suisei', name: 'Hoshimachi Suisei' },
    ]
  },
  { slug: 'demon-slayer', domain: 'anime',
    chars: [
      { slug: 'tanjiro', name: 'Kamado Tanjiro' },
      { slug: 'nezuko', name: 'Kamado Nezuko' },
      { slug: 'rengoku', name: 'Rengoku Kyojuro' },
    ]
  },
  { slug: 'chainsaw-man', domain: 'anime',
    chars: [
      { slug: 'makima', name: 'Makima' },
      { slug: 'denji', name: 'Denji' },
      { slug: 'power', name: 'Power' },
    ]
  },
  { slug: 'bts', domain: 'kpop',
    chars: [
      { slug: 'jungkook', name: 'Jungkook' },
      { slug: 'v', name: 'V (Taehyung)' },
      { slug: 'jimin', name: 'Jimin' },
    ]
  },
  { slug: 'pokemon', domain: 'game',
    chars: [
      { slug: 'pikachu', name: 'Pikachu' },
      { slug: 'eevee', name: 'Eevee' },
      { slug: 'mewtwo', name: 'Mewtwo' },
      { slug: 'charizard', name: 'Charizard' },
    ]
  },
  { slug: 'atvncg', domain: 'vpop',
    chars: [
      { slug: 'chi-pu', name: 'Chi Pu' },
      { slug: 'son-tung', name: 'Sơn Tùng M-TP' },
      { slug: 'amee', name: 'AMEE' },
    ]
  },
  { slug: 'atsh', domain: 'vpop',
    chars: [
      { slug: 'hoang-thuy-linh', name: 'Hoàng Thùy Linh' },
      { slug: 'den-vau', name: 'Đen Vâu' },
      { slug: 'minh-hang', name: 'Minh Hằng' },
    ]
  },
  { slug: 'naruto', domain: 'anime',
    chars: [
      { slug: 'naruto', name: 'Naruto Uzumaki' },
      { slug: 'sasuke', name: 'Sasuke Uchiha' },
      { slug: 'sakura', name: 'Sakura Haruno' },
    ]
  },
  { slug: 'attack-on-titan', domain: 'anime',
    chars: [
      { slug: 'eren', name: 'Eren Yeager' },
      { slug: 'mikasa', name: 'Mikasa Ackerman' },
      { slug: 'armin', name: 'Armin Arlert' },
    ]
  },
  { slug: 'one-piece', domain: 'anime',
    chars: [
      { slug: 'luffy', name: 'Monkey D. Luffy' },
      { slug: 'zoro', name: 'Roronoa Zoro' },
      { slug: 'nami', name: 'Nami' },
    ]
  },
  { slug: 'stray-kids', domain: 'kpop',
    chars: [
      { slug: 'bangchan', name: 'Bang Chan' },
      { slug: 'lee-know', name: 'Lee Know' },
      { slug: 'changbin', name: 'Changbin' },
    ]
  },
  { slug: 'newjeans', domain: 'kpop',
    chars: [
      { slug: 'minji', name: 'Minji' },
      { slug: 'hanni', name: 'Hanni' },
      { slug: 'danielle', name: 'Danielle' },
    ]
  },
];

// ── Tag slugs ──
const tagSlugs = [
  'official','fanmade','handmade',
  'goods','birthday','comeback','fansign','fanmeeting','tour','pob','lucky-draw','fukubukuro',
  'limited','rare','grail','signed',
  'ita','deco','sealed'
];

// ── Vietnamese cities & addresses ──
const cities = [
  { name: 'TP. Hồ Chí Minh', streets: [
    '123 Nguyễn Huệ, Q.1', '456 Lê Lợi, Q.1', '78 Đồng Khởi, Q.1', '22 Hai Bà Trưng, Q.1',
    '890 Cách Mạng Tháng 8, Q.3', '45 Võ Văn Tần, Q.3', '67 Nguyễn Đình Chiểu, Q.3',
    '100 Lê Văn Sỹ, Q.Tân Bình', '234 Trường Chinh, Q.Tân Bình', '56 Cộng Hòa, Q.Tân Bình',
    '12 Quang Trung, Q.Gò Vấp', '34 Nguyễn Văn Lượng, Q.Gò Vấp',
    '78 Nguyễn Trãi, Q.5', '90 Trần Hưng Đạo, Q.5',
    '200 Tôn Đức Thắng, Q.7', '88 Nguyễn Thị Thập, Q.7',
    '15 Phan Xích Long, Q.Phú Nhuận',
    '300 Nguyễn Thị Minh Khai, Q.Bình Thạnh', '14 Phạm Viết Chánh, Q.Bình Thạnh',
  ]},
  { name: 'Hà Nội', streets: [
    '45 Phố Huế, Q.Hai Bà Trưng', '78 Bà Triệu, Q.Hai Bà Trưng', '120 Trần Đại Nghĩa, Q.Hai Bà Trưng',
    '56 Cầu Giấy, Q.Cầu Giấy', '88 Trần Thái Tông, Q.Cầu Giấy',
    '34 Kim Mã, Q.Ba Đình', '67 Đội Cấn, Q.Ba Đình',
    '12 Chùa Bộc, Q.Đống Đa', '90 Tây Sơn, Q.Đống Đa', '23 Nguyễn Lương Bằng, Q.Đống Đa',
    '100 Phạm Hùng, Q.Nam Từ Liêm', '45 Mễ Trì, Q.Nam Từ Liêm',
    '78 Lạc Long Quân, Q.Tây Hồ', '12 Xuân Diệu, Q.Tây Hồ',
    '56 Phan Đình Phùng, Q.Hoàn Kiếm', '34 Hàng Bông, Q.Hoàn Kiếm',
  ]},
  { name: 'Đà Nẵng', streets: [
    '123 Nguyễn Văn Linh, Q.Hải Châu', '45 Trần Phú, Q.Hải Châu', '78 Bạch Đằng, Q.Hải Châu',
    '56 Ngũ Hành Sơn, Q.Ngũ Hành Sơn', '88 Lê Văn Hiến, Q.Ngũ Hành Sơn',
    '34 Lê Duẩn, Q.Thanh Khê', '67 Điện Biên Phủ, Q.Thanh Khê',
    '12 Phạm Văn Đồng, Q.Sơn Trà', '23 Hoàng Sa, Q.Sơn Trà',
    '100 Nguyễn Tất Thành, Q.Liên Chiểu', '45 Tôn Đức Thắng, Q.Liên Chiểu',
  ]},
  { name: 'Hải Phòng', streets: [
    '123 Lạch Tray, Q.Ngô Quyền', '45 Văn Cao, Q.Ngô Quyền', '78 Lê Lợi, Q.Ngô Quyền',
    '56 Tô Hiệu, Q.Lê Chân', '88 Nguyễn Công Trứ, Q.Lê Chân',
    '34 Trần Nguyên Hãn, Q.Hồng Bàng', '67 Quang Trung, Q.Hồng Bàng',
    '12 Phạm Văn Đồng, Q.Kiến An',
  ]},
  { name: 'Cần Thơ', streets: [
    '123 Nguyễn Trãi, Q.Ninh Kiều', '45 Hòa Bình, Q.Ninh Kiều', '78 Mậu Thân, Q.Ninh Kiều',
    '56 30/4, Q.Ninh Kiều', '88 3/2, Q.Ninh Kiều',
    '34 Lê Bình, Q.Cái Răng', '67 Võ Nguyên Giáp, Q.Cái Răng',
    '12 Cách Mạng Tháng 8, Q.Bình Thủy',
  ]},
  { name: 'Huế', streets: [
    '123 Lê Lợi, TP.Huế', '45 Nguyễn Huệ, TP.Huế', '78 Bà Triệu, TP.Huế',
    '56 Điện Biên Phủ, TP.Huế', '88 Mai Thúc Loan, TP.Huế',
    '34 Lý Thường Kiệt, TP.Huế', '67 Hùng Vương, TP.Huế',
  ]},
  { name: 'Nha Trang', streets: [
    '123 Trần Phú, TP.Nha Trang', '45 Nguyễn Thị Minh Khai, TP.Nha Trang', '78 Lê Thánh Tôn, TP.Nha Trang',
    '56 Nguyễn Thiện Thuật, TP.Nha Trang', '88 Phạm Văn Đồng, TP.Nha Trang',
    '34 2/4, TP.Nha Trang', '67 Yersin, TP.Nha Trang',
  ]},
  { name: 'Đà Lạt', streets: [
    '123 Trần Hưng Đạo, TP.Đà Lạt', '45 Nguyễn Văn Cừ, TP.Đà Lạt', '78 Phan Đình Phùng, TP.Đà Lạt',
    '56 Bùi Thị Xuân, TP.Đà Lạt', '88 Phù Đổng Thiên Vương, TP.Đà Lạt',
    '34 Nguyễn Chí Thanh, TP.Đà Lạt',
  ]},
  { name: 'Vũng Tàu', streets: [
    '123 Trần Phú, TP.Vũng Tàu', '45 Lê Hồng Phong, TP.Vũng Tàu', '78 Ba Cu, TP.Vũng Tàu',
    '56 Nguyễn An Ninh, TP.Vũng Tàu', '88 Thống Nhất, TP.Vũng Tàu',
    '34 Hoàng Hoa Thám, TP.Vũng Tàu',
  ]},
  { name: 'Biên Hòa', streets: [
    '123 Phạm Văn Thuận, TP.Biên Hòa', '45 Nguyễn Ái Quốc, TP.Biên Hòa', '78 Hà Huy Giáp, TP.Biên Hòa',
    '56 Đồng Khởi, TP.Biên Hòa', '88 Võ Thị Sáu, TP.Biên Hòa',
    '34 Nguyễn Văn Trị, TP.Biên Hòa',
  ]},
];

// ── Utility functions ──
function randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function pickN(arr, n) {
  const shuffled = [...arr].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, n);
}

function genGroupId() {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let id = 'GRP';
  for (let i = 0; i < 24; i++) {
    id += chars[Math.floor(Math.random() * chars.length)];
  }
  return id;
}

function genPrice() {
  const prices = [
    20000, 35000, 50000, 75000, 100000, 150000, 180000, 200000,
    250000, 300000, 350000, 400000, 450000, 500000, 550000, 600000,
    700000, 800000, 900000, 1000000, 1200000, 1500000, 1800000,
    2000000, 2500000, 3000000, 3500000, 4200000, 5000000,
  ];
  return pick(prices);
}

function genImages(count) {
  if (availableImages.length === 0) return '[]';
  const selected = pickN(availableImages, Math.min(count, availableImages.length));
  return JSON.stringify(selected);
}

function genTitle(ipName, charName, type) {
  const templates = [
    '{char} {type} - Hàng Hiếm',
    '{ip} {type} {char} Chính Hãng',
    '{type} {char} - Bản Giới Hạn',
    '{char} {type} - Like New',
    '{ip} {type} - {char} Ver.',
    '{type} {char} - Siêu Phẩm',
    '{char} {type} - VIP Edition',
    '{type} {char} {ip} - Săn Sale',
    '{char} {type} - Full Set',
    '{ip} {type} Bản Đặc Biệt - {char}',
    '{type} {char} - Mint Condition',
    '{char} {type} - Event Limited',
    '{type} {char} - Fan-made Cao Cấp',
    '{ip} {type} - Phiên Bản Tour',
    '{char} {type} - POB Độc Quyền',
  ];
  const tpl = pick(templates);
  return tpl
    .replace('{ip}', ipName)
    .replace('{char}', charName)
    .replace('{type}', type);
}

function genDesc() {
  const templates = [
    'Hàng chính hãng, còn nguyên bao bì.',
    'Bộ sưu tập phiên bản giới hạn. Không thể bỏ lỡ!',
    'Tình trạng cực tốt, bảo quản kỹ trong sleeve.',
    'Săn sale được giá tốt, chia sẻ lại cho mọi người.',
    'Nhập từ Nhật về, cam kết authentic.',
    'Hàng fan-made chất lượng cao, in sắc nét.',
    'Còn đầy đủ phụ kiện đi kèm, chưa qua sử dụng.',
    'Bán thanh lý bộ sưu tập cá nhân.',
    'Đặt riêng từ Hàn Quốc, hàng about 2 tuần mới về.',
    'Săn từ concert tour, có kèm receipt gốc.',
    'Hàng POB độc quyền, không bán đại trà.',
    'Bảo quản trong tủ kính, không trầy xước.',
    'Inbox để được gửi video chi tiết sản phẩm.',
    'Bao test, bao check trước khi nhận hàng.',
    'Hàng order từ Nhật, ship về mất 3-4 tuần.',
    'Phiên bản first press, còn kèm bonus card.',
    'Chất lượng tuyệt vời, giá rẻ hơn thị trường.',
    'Bộ đầy đủ, không thiếu món nào.',
    'Hàng mua dư nên bán lại, chưa khui seal.',
    'Nhiệt tình tư vấn, giao hàng nhanh.',
    'Hàng factory sealed, mint condition.',
    'Có bill gốc + tag đầy đủ.',
    'Bán lẻ từng món hoặc nguyên set đều được.',
    'Giá tốt nhất thị trường, cam kết rẻ hơn shopee.',
    'Free ship nội thành, hỗ trợ COD toàn quốc.',
  ];
  const count = randInt(1, 3);
  const picked = pickN(templates, count);
  return picked.join(' ');
}

function genTags() {
  const count = randInt(0, 4);
  return JSON.stringify(pickN(tagSlugs, count));
}

function genCity() {
  const city = pick(cities);
  return { city: city.name, address: pick(city.streets) };
}

function formatPrice(price) {
  if (price >= 1000000) {
    return `${(price / 1000000).toFixed(price % 1000000 === 0 ? 0 : 1)}tr ₫`;
  }
  if (price >= 1000) {
    return `${(price / 1000).toFixed(0)}K ₫`;
  }
  return `${price} ₫`;
}

// ═══════════════════════════════════════════════
// Main generation
// ═══════════════════════════════════════════════

async function main() {
  const SQL = await initSqlJs();
  
  // Check if database exists
  if (!fs.existsSync(DB_PATH)) {
    console.error(`Database not found at ${DB_PATH}`);
    process.exit(1);
  }
  
  const buf = fs.readFileSync(DB_PATH);
  const db = new SQL.Database(buf);

  const now = new Date().toISOString();
  const expiryDefault = new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString();

  // Get all sellers
  const sellerRes = db.exec('SELECT id FROM users');
  const allSellers = [];
  if (sellerRes.length > 0) {
    for (const row of sellerRes[0].values) {
      allSellers.push(row[0]);
    }
  }
  console.log(`Found ${allSellers.length} sellers: ${allSellers.join(', ')}`);

  if (allSellers.length === 0) {
    console.error('No sellers found in database!');
    process.exit(1);
  }

  // Clear existing items
  console.log('Clearing existing items...');
  db.run('DELETE FROM items');

  let totalItems = [];
  const MAX_IMG_HEIGHT = 350;
  const MIN_IMG_HEIGHT = 160;

  // ── Generate 400 single items ──
  console.log('Generating 400 single items...');
  for (let i = 0; i < 400; i++) {
    const sellerId = pick(allSellers);
    const type = pick(types);
    const ip = pick(ipEntries);
    const char = pick(ip.chars);
    const cond = pick(conditions);
    const price = genPrice();
    const category = pick(categories);
    const { city, address } = genCity();
    const gradient = pick(colorPalettes);
    const delivery = pick(deliveryOptions);
    const officiality = Math.random() > 0.15 ? 'official' : 'fanmade';
    const quantity = randInt(1, 5);
    const height = randInt(MIN_IMG_HEIGHT, MAX_IMG_HEIGHT);
    const imageCount = randInt(1, 4); // 1-4 images for single items

    totalItems.push({
      seller_id: sellerId,
      type: type,
      series: ip.slug,
      character_name: char.name,
      title: genTitle(ip.slug, char.name, type),
      description: genDesc(),
      tags: '[]',
      condition: cond.label,
      price: formatPrice(price),
      currency: 'VND',
      price_value: price,
      delivery: delivery,
      quantity: quantity,
      gradient: JSON.stringify(gradient),
      images: genImages(imageCount),
      height: height,
      created_at: now,
      status: 'active',
      pid: '',
      category_slug: category,
      ip_slug: ip.slug,
      character_slug: char.slug,
      officiality: officiality,
      condition_key: cond.key,
      tag_slugs: genTags(),
      city: city,
      address: address,
      pay_method: 'COD',
      expires_at: expiryDefault,
      refreshed_at: now,
      last_modified_at: now,
      combo_flag: 0,
      group_id: '',
    });
  }

  // ── Generate 100 combo items (20 combos × 5 items) ──
  console.log('Generating 100 combo items (20 combos × 5)...');
  for (let c = 0; c < 20; c++) {
    const groupId = genGroupId();
    const sellerId = pick(allSellers);
    const ip = pick(ipEntries);
    const { city, address } = genCity();
    const gradient = pick(colorPalettes);
    const delivery = pick(deliveryOptions);
    const category = pick(categories);
    const officiality = Math.random() > 0.1 ? 'official' : 'fanmade';
    const groupImageCount = randInt(1, 4); // 1-4 images for combo group

    const chars = pickN(ip.chars, Math.min(5, ip.chars.length));
    const comboChars = [];
    for (let j = 0; j < 5; j++) {
      comboChars.push(chars[j % chars.length]);
    }

    for (let k = 0; k < 5; k++) {
      const ch = comboChars[k];
      const type = pick(types);
      const cond = pick(conditions);
      const price = genPrice();
      const height = randInt(MIN_IMG_HEIGHT, MAX_IMG_HEIGHT);
      const quantity = randInt(1, 3);
      const imageCount = k === 0 ? groupImageCount : randInt(1, 4); // First item has group images

      totalItems.push({
        seller_id: sellerId,
        type: type,
        series: ip.slug,
        character_name: ch.name,
        title: genTitle(ip.slug, ch.name, type),
        description: genDesc(),
        tags: '[]',
        condition: cond.label,
        price: formatPrice(price),
        currency: 'VND',
        price_value: price,
        delivery: delivery,
        quantity: quantity,
        gradient: JSON.stringify(gradient),
        images: genImages(imageCount),
        height: height,
        created_at: now,
        status: 'active',
        pid: '',
        category_slug: category,
        ip_slug: ip.slug,
        character_slug: ch.slug,
        officiality: officiality,
        condition_key: cond.key,
        tag_slugs: genTags(),
        city: city,
        address: address,
        pay_method: 'COD',
        expires_at: expiryDefault,
        refreshed_at: now,
        last_modified_at: now,
        combo_flag: 1,
        group_id: groupId,
      });
    }
  }

  // ── Insert into database ──
  console.log(`Inserting ${totalItems.length} items...`);

  const insertSQL = `
    INSERT INTO items (
      seller_id, type, series, character_name, title, description,
      tags, condition, price, currency, price_value, delivery, quantity,
      gradient, images, height, created_at, status, pid,
      category_slug, ip_slug, character_slug, officiality, condition_key,
      tag_slugs, city, address, pay_method, expires_at, refreshed_at,
      last_modified_at, combo_flag, group_id
    ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,
              ?,?,?,?,?,
              ?,?,?,?,?,?,
              ?,?,?)
  `;

  const stmt = db.prepare(insertSQL);
  const insertedIds = [];

  for (const item of totalItems) {
    stmt.bind([
      item.seller_id, item.type, item.series, item.character_name,
      item.title, item.description,
      item.tags, item.condition, item.price, item.currency,
      item.price_value, item.delivery, item.quantity,
      item.gradient, item.images, item.height, item.created_at,
      item.status, item.pid,
      item.category_slug, item.ip_slug, item.character_slug,
      item.officiality, item.condition_key,
      item.tag_slugs, item.city, item.address, item.pay_method,
      item.expires_at, item.refreshed_at,
      item.last_modified_at, item.combo_flag, item.group_id,
    ]);
    stmt.step();
    insertedIds.push(db.exec('SELECT last_insert_rowid()')[0].values[0][0]);
    stmt.reset();
  }
  stmt.free();

  // Update PIDs and set combo items to CID
  const pidStmt = db.prepare("UPDATE items SET pid = ('PID' || SUBSTR('000000' || id, -6, 6)) WHERE combo_flag = 0 OR combo_flag IS NULL");
  for (const id of insertedIds) {
    pidStmt.bind([id]);
    pidStmt.step();
    pidStmt.reset();
  }
  pidStmt.free();

  const cidStmt = db.prepare("UPDATE items SET pid = ('CID' || SUBSTR('000000' || id, -6, 6)) WHERE combo_flag = 1");
  for (const id of insertedIds) {
    cidStmt.bind([id]);
    cidStmt.step();
    cidStmt.reset();
  }
  cidStmt.free();

  // Save
  const data = db.export();
  const buffer = Buffer.from(data);
  fs.writeFileSync(DB_PATH, buffer);
  console.log(`Done! Inserted ${insertedIds.length} items.`);

  // Show stats
  const comboRes = db.exec("SELECT COUNT(*) FROM items WHERE combo_flag=1");
  const singleRes = db.exec("SELECT COUNT(*) FROM items WHERE combo_flag=0 AND group_id=''");
  const groupRes = db.exec("SELECT COUNT(DISTINCT group_id) FROM items WHERE group_id != ''");
  const totalRes = db.exec("SELECT COUNT(*) FROM items");

  console.log(`Total items in DB: ${totalRes[0].values[0][0]}`);
  console.log(`Single items: ${singleRes[0].values[0][0]}`);
  console.log(`Combo items: ${comboRes[0].values[0][0]}`);
  console.log(`Combo groups: ${groupRes[0].values[0][0]}`);

  db.close();
}

main().catch((e) => {
  console.error('Error:', e);
  process.exit(1);
});