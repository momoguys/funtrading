const path = require('path');
const fs = require('fs');
const initSqlJs = require('sql.js');

// ═══════════════════════════════════════════
// 500-item multilingual seed generator
// ~167 vi / ~167 en / ~167 zh
// All items have city + address filled
// ═══════════════════════════════════════════

// ── Types (triple-language) ──
const types = [
  { en: 'Photocard',       zh: '小卡',       vi: 'Photocard'       },
  { en: 'Can Badge',        zh: '吧唧',       vi: 'Can badge'       },
  { en: 'Acrylic Standee',  zh: '亚克力立牌', vi: 'Standee acrylic' },
  { en: 'Plush Doll',       zh: '毛绒玩偶',   vi: 'Thú nhồi bông'   },
  { en: 'Cotton Doll',      zh: '棉花娃娃',   vi: 'Doll bông'       },
  { en: 'Trading Card',     zh: 'TCG卡片',    vi: 'Trading card'    },
  { en: 'Keychain',         zh: '钥匙扣',     vi: 'Móc khóa'        },
  { en: 'Enamel Pin',       zh: '金属徽章',   vi: 'Pin men'         },
  { en: 'Poster',            zh: '海报',       vi: 'Poster'          },
  { en: 'Photobook',        zh: '写真集',     vi: 'Photobook'       },
  { en: 'Lightstick',       zh: '应援棒',     vi: 'Lightstick'      },
  { en: 'Blind Box',        zh: '盲盒',       vi: 'Blind box'       },
  { en: 'Shikishi',         zh: '色纸',       vi: 'Shikishi'        },
  { en: 'Doujinshi',        zh: '同人志',     vi: 'Doujinshi'       },
  { en: 'Ita Bag',          zh: '痛包',       vi: 'Túi ita'         },
  { en: 'Bracelet',         zh: '手链',       vi: 'Vòng tay'        },
  { en: 'Necklace',         zh: '项链',       vi: 'Dây chuyền'      },
  { en: 'T-shirt',          zh: 'T恤',        vi: 'Áo thun'         },
  { en: 'Hoodie',           zh: '卫衣',       vi: 'Hoodie'          },
  { en: 'Album',            zh: '专辑',       vi: 'Album'           },
  { en: 'Slogan Banner',    zh: '手幅',       vi: 'Slogan'          },
  { en: 'Figure',           zh: '手办',       vi: 'Figure'          },
  { en: 'Earrings',         zh: '耳饰',       vi: 'Bông tai'        },
  { en: 'Ring',             zh: '戒指',       vi: 'Nhẫn'            },
  { en: 'Acrylic Charm',    zh: '亚克力挂件', vi: 'Charm acrylic'   },
  { en: 'Cosplay Costume',  zh: 'Cos服',      vi: 'Cosplay'         },
  { en: 'Hand Fan',         zh: '应援扇',     vi: 'Quạt cổ vũ'     },
  { en: 'Toploader',        zh: '卡砖',       vi: 'Toploader'       },
  { en: 'Sticker Set',      zh: '贴纸套装',   vi: 'Bộ sticker'     },
  { en: 'Polaroid',         zh: '拍立得',     vi: 'Polaroid'        },
  { en: 'Mug',              zh: '杯子',       vi: 'Ly'               },
  { en: 'Tote Bag',         zh: '帆布袋',     vi: 'Túi canvas'      },
  { en: 'Cushion',          zh: '抱枕',       vi: 'Gối ôm'           },
  { en: 'Mousepad',         zh: '鼠标垫',     vi: 'Lót chuột'       },
  { en: 'Phone Case',       zh: '手机壳',     vi: 'Ốp điện thoại'   },
  { en: 'Doll Clothes',     zh: '娃衣',       vi: 'Quần áo doll'    },
];

// ── Conditions ──
const conditions = [
  { key: 'sealed',    vi: 'Mới chưa khui',      en: 'Sealed',            zh: '全新未拆' },
  { key: 'brand_new', vi: 'Mới 100%',            en: 'Brand New',          zh: '全新'     },
  { key: 'like_new',  vi: 'Như mới',             en: 'Like New',           zh: '9.9成新' },
  { key: 'very_good', vi: 'Rất tốt',             en: 'Very Good',          zh: '9成新'   },
  { key: 'good',      vi: 'Tốt',                 en: 'Good',               zh: '8成新'   },
  { key: 'fair',      vi: 'Khá',                 en: 'Fair',               zh: '7成新'   },
  { key: 'used',      vi: 'Đã qua sử dụng',      en: 'Used',               zh: '有使用感' },
  { key: 'psa10',     vi: 'PSA 10',              en: 'PSA 10',             zh: 'PSA 10'  },
  { key: 'psa9',      vi: 'PSA 9',               en: 'PSA 9',              zh: 'PSA 9'   },
  { key: 'psa8',      vi: 'PSA 8',               en: 'PSA 8',              zh: 'PSA 8'   },
];

// ── Delivery ──
const deliveryOptions = [
  { vi: 'Gặp mặt / Gửi bưu điện',  en: 'Meetup / Shipping',      zh: '面交/邮寄'   },
  { vi: 'Gửi bưu điện',            en: 'Shipping only',          zh: '仅邮寄'       },
  { vi: 'Gặp mặt trực tiếp',       en: 'Meetup only',            zh: '仅面交'       },
  { vi: 'Gửi bưu điện / COD',     en: 'Shipping / COD',         zh: '邮寄/货到付款'},
  { vi: 'Ship quốc tế',            en: 'International shipping', zh: '国际运送'     },
];

// ── Color palettes ──
const colorPalettes = [
  ['#4c1d95','#7c3aed'], ['#991b1b','#ef4444'], ['#065f46','#059669'],
  ['#164e63','#0284c7'], ['#7f1d1d','#dc2626'], ['#1e1b4b','#4338ca'],
  ['#701a75','#a21caf'], ['#78350f','#d97706'], ['#7c1d1d','#b91c1c'],
  ['#0c4a6e','#0369a1'], ['#312e81','#6d28d9'], ['#3b0764','#9333ea'],
  ['#064e3b','#10b981'], ['#713f12','#ca8a04'], ['#431407','#ea580c'],
  ['#500724','#db2777'], ['#172554','#2563eb'], ['#042f2e','#14b8a6'],
];

// ── Categories (leaf slugs only) ──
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

// ── IPs with full multilingual names ──
const ipEntries = [
  { slug: 'jjk', domain: 'anime',
    en: 'Jujutsu Kaisen', zh: '咒术回战', vi: 'Jujutsu Kaisen',
    chars: [
      { slug: 'gojo', en: 'Gojo Satoru', zh: '五条悟', vi: 'Gojo Satoru' },
      { slug: 'itadori', en: 'Itadori Yuji', zh: '虎杖悠仁', vi: 'Itadori Yuji' },
      { slug: 'megumi', en: 'Fushiguro Megumi', zh: '伏黑惠', vi: 'Fushiguro Megumi' },
    ]
  },
  { slug: 'genshin', domain: 'game',
    en: 'Genshin Impact', zh: '原神', vi: 'Genshin Impact',
    chars: [
      { slug: 'zhongli', en: 'Zhongli', zh: '钟离', vi: 'Zhongli' },
      { slug: 'raiden', en: 'Raiden Shogun', zh: '雷电将军', vi: 'Raiden Shogun' },
      { slug: 'hutao', en: 'Hu Tao', zh: '胡桃', vi: 'Hu Tao' },
      { slug: 'venti', en: 'Venti', zh: '温迪', vi: 'Venti' },
    ]
  },
  { slug: 'blackpink', domain: 'kpop',
    en: 'BLACKPINK', zh: 'BLACKPINK', vi: 'BLACKPINK',
    chars: [
      { slug: 'jisoo', en: 'Jisoo', zh: 'Jisoo', vi: 'Jisoo' },
      { slug: 'jennie', en: 'Jennie', zh: 'Jennie', vi: 'Jennie' },
      { slug: 'rose', en: 'Rosé', zh: 'Rosé', vi: 'Rosé' },
      { slug: 'lisa', en: 'Lisa', zh: 'Lisa', vi: 'Lisa' },
    ]
  },
  { slug: 'hololive', domain: 'vtuber',
    en: 'hololive', zh: 'hololive', vi: 'hololive',
    chars: [
      { slug: 'gawr-gura', en: 'Gawr Gura', zh: 'Gawr Gura', vi: 'Gawr Gura' },
      { slug: 'mori-calliope', en: 'Mori Calliope', zh: '森美声', vi: 'Mori Calliope' },
      { slug: 'usada-pekora', en: 'Usada Pekora', zh: '兔田佩克拉', vi: 'Usada Pekora' },
    ]
  },
  { slug: 'demon-slayer', domain: 'anime',
    en: 'Demon Slayer', zh: '鬼灭之刃', vi: 'Thanh Gươm Diệt Quỷ',
    chars: [
      { slug: 'tanjiro', en: 'Kamado Tanjiro', zh: '灶门炭治郎', vi: 'Kamado Tanjiro' },
      { slug: 'nezuko', en: 'Kamado Nezuko', zh: '灶门祢豆子', vi: 'Kamado Nezuko' },
      { slug: 'rengoku', en: 'Rengoku Kyojuro', zh: '炼狱杏寿郎', vi: 'Rengoku Kyojuro' },
    ]
  },
  { slug: 'spy-family', domain: 'anime',
    en: 'SPY×FAMILY', zh: 'SPY×FAMILY', vi: 'SPY×FAMILY',
    chars: [
      { slug: 'anya', en: 'Anya Forger', zh: '阿尼亚', vi: 'Anya Forger' },
      { slug: 'lloyd', en: 'Loid Forger', zh: '洛伊德', vi: 'Loid Forger' },
      { slug: 'yor', en: 'Yor Forger', zh: '约尔', vi: 'Yor Forger' },
    ]
  },
  { slug: 'chainsaw-man', domain: 'anime',
    en: 'Chainsaw Man', zh: '链锯人', vi: 'Chainsaw Man',
    chars: [
      { slug: 'pochita', en: 'Pochita', zh: '波奇塔', vi: 'Pochita' },
      { slug: 'denji', en: 'Denji', zh: '淀治', vi: 'Denji' },
      { slug: 'makima', en: 'Makima', zh: '真纪真', vi: 'Makima' },
    ]
  },
  { slug: 'mha', domain: 'anime',
    en: 'My Hero Academia', zh: '我的英雄学院', vi: 'My Hero Academia',
    chars: [
      { slug: 'deku', en: 'Midoriya Izuku', zh: '绿谷出久', vi: 'Midoriya Izuku' },
      { slug: 'bakugo', en: 'Bakugo Katsuki', zh: '爆豪胜己', vi: 'Bakugo Katsuki' },
      { slug: 'todoroki', en: 'Todoroki Shoto', zh: '轰焦冻', vi: 'Todoroki Shoto' },
    ]
  },
  { slug: 'atvncg', domain: 'vpop',
    en: 'ATVNCG', zh: '披荆斩棘越南版', vi: 'Anh Trai Vượt Ngàn Chông Gai',
    chars: []
  },
  { slug: 'atsh', domain: 'vpop',
    en: 'ATSH', zh: '成团之夜越南', vi: 'Anh Trai Say Hi',
    chars: []
  },
  { slug: 'aot', domain: 'anime',
    en: 'Attack on Titan', zh: '进击的巨人', vi: 'Đại Chiến Titan',
    chars: [
      { slug: 'eren', en: 'Eren Yeager', zh: '艾伦·耶格尔', vi: 'Eren Yeager' },
      { slug: 'mikasa', en: 'Mikasa Ackerman', zh: '三笠·阿克曼', vi: 'Mikasa Ackerman' },
      { slug: 'levi', en: 'Levi Ackerman', zh: '利威尔', vi: 'Levi Ackerman' },
    ]
  },
  { slug: 'blue-lock', domain: 'anime',
    en: 'Blue Lock', zh: '蓝色监狱', vi: 'Blue Lock',
    chars: [
      { slug: 'isagi', en: 'Isagi Yoichi', zh: '洁世一', vi: 'Isagi Yoichi' },
      { slug: 'rin', en: 'Itoshi Rin', zh: '糸师凛', vi: 'Itoshi Rin' },
    ]
  },
  { slug: 'pokemon', domain: 'game',
    en: 'Pokémon', zh: '宝可梦', vi: 'Pokémon',
    chars: [
      { slug: 'pikachu', en: 'Pikachu', zh: '皮卡丘', vi: 'Pikachu' },
      { slug: 'charizard', en: 'Charizard', zh: '喷火龙', vi: 'Charizard' },
      { slug: 'eevee', en: 'Eevee', zh: '伊布', vi: 'Eevee' },
    ]
  },
  { slug: 'kny', domain: 'anime',
    en: 'Demon Slayer: Kimetsu', zh: '鬼灭之刃·刀匠村', vi: 'Thanh Gươm Diệt Quỷ',
    chars: [
      { slug: 'muichiro', en: 'Tokito Muichiro', zh: '时透无一郎', vi: 'Tokito Muichiro' },
      { slug: 'mitsuri', en: 'Kanroji Mitsuri', zh: '甘露寺蜜璃', vi: 'Kanroji Mitsuri' },
    ]
  },
  { slug: 'bts', domain: 'kpop',
    en: 'BTS', zh: '防弹少年团', vi: 'BTS',
    chars: [
      { slug: 'jungkook', en: 'Jungkook', zh: '柾国', vi: 'Jungkook' },
      { slug: 'v', en: 'V (Taehyung)', zh: '泰亨', vi: 'V (Taehyung)' },
      { slug: 'jimin', en: 'Jimin', zh: '朴智旻', vi: 'Jimin' },
    ]
  },
  { slug: 'nijisanji', domain: 'vtuber',
    en: 'Nijisanji', zh: '彩虹社', vi: 'Nijisanji',
    chars: [
      { slug: 'kuzuha', en: 'Kuzuha', zh: '葛叶', vi: 'Kuzuha' },
      { slug: 'kanae', en: 'Kanae', zh: '叶', vi: 'Kanae' },
    ]
  },
];

// ── Tag slugs ──
const allTagSlugs = [
  'official','fanmade','handmade','goods','birthday','comeback',
  'fansign','fanmeeting','tour','pob','lucky-draw','fukubukuro',
  'limited','rare','grail','signed','ita','deco','sealed'
];

// ── City data (ALL use English as canonical DB value for consistency) ──
const cityAddresses = {
  'HCM City': [
    '123 Nguyễn Huệ, District 1',
    '45 Lê Lợi, District 1',
    '78 Đồng Khởi, District 1',
    '12 Lý Tự Trọng, District 1',
    '200 Hai Bà Trưng, District 1',
    '88 Nguyễn Đình Chiểu, District 3',
    '56 Võ Văn Tần, District 3',
    '120 Cách Mạng Tháng 8, District 3',
    '33 Nguyễn Trãi, District 5',
    '15 Trần Hưng Đạo, District 5',
    '90 An Dương Vương, District 5',
    '22 Nguyễn Văn Linh, District 7',
    '10 Tân Phong, District 7',
    '66 Phạm Hùng, District 8',
    '77 Quang Trung, Gò Vấp District',
    '88 Phan Văn Trị, Gò Vấp District',
    '99 Nguyễn Văn Lượng, Gò Vấp District',
    '30 Nguyễn Thị Thập, District 7',
    '55 Lê Văn Việt, District 9',
    '40 Nguyễn Văn Cừ, District 5',
    '18 Phan Xích Long, Phú Nhuận District',
    '25 Trường Sa, Phú Nhuận District',
    '50 Nguyễn Văn Trỗi, Phú Nhuận District',
    '70 Cộng Hòa, Tân Bình District',
    '85 Trường Chinh, Tân Bình District',
    '100 Hoàng Văn Thụ, Tân Bình District',
    '35 Âu Cơ, Tân Phú District',
    '48 Lê Trọng Tấn, Tân Phú District',
    '62 Nguyễn Ảnh Thủ, District 12',
    '17 Hà Huy Giáp, District 12',
  ],
  'Hanoi': [
    '15 Hoàn Kiếm, Hoàn Kiếm District',
    '28 Bà Triệu, Hoàn Kiếm District',
    '40 Tràng Tiền, Hoàn Kiếm District',
    '52 Hàng Ngang, Hoàn Kiếm District',
    '66 Lý Thường Kiệt, Hoàn Kiếm District',
    '80 Phố Huế, Hai Bà Trưng District',
    '12 Bạch Mai, Hai Bà Trưng District',
    '34 Minh Khai, Hai Bà Trưng District',
    '56 Đại La, Hai Bà Trưng District',
    '18 Đội Cấn, Ba Đình District',
    '30 Kim Mã, Ba Đình District',
    '44 Giảng Võ, Ba Đình District',
    '22 Láng Hạ, Đống Đa District',
    '36 Tây Sơn, Đống Đa District',
    '50 Nguyễn Lương Bằng, Đống Đa District',
    '64 Xã Đàn, Đống Đa District',
    '10 Cầu Giấy, Cầu Giấy District',
    '24 Trần Duy Hưng, Cầu Giấy District',
    '38 Xuân Thủy, Cầu Giấy District',
    '52 Phạm Văn Đồng, Bắc Từ Liêm District',
    '66 Tố Hữu, Nam Từ Liêm District',
    '80 Mỹ Đình, Nam Từ Liêm District',
    '14 Nguyễn Văn Cừ, Long Biên District',
    '28 Ngô Gia Tự, Long Biên District',
    '42 Nguyễn Trãi, Thanh Xuân District',
    '56 Khuất Duy Tiến, Thanh Xuân District',
    '70 Lê Văn Lương, Thanh Xuân District',
    '84 Hoàng Quốc Việt, Cầu Giấy District',
    '98 Núi Trúc, Ba Đình District',
    '5 Tôn Đức Thắng, Đống Đa District',
  ],
  'Da Nang': [
    '12 Nguyễn Văn Linh, Hải Châu District',
    '34 Trần Phú, Hải Châu District',
    '56 Phan Châu Trinh, Hải Châu District',
    '78 Nguyễn Tất Thành, Thanh Khê District',
    '90 Hải Phòng, Thanh Khê District',
    '23 Hồ Xuân Hương, Ngũ Hành Sơn District',
    '45 Võ Nguyên Giáp, Sơn Trà District',
    '67 Trần Hưng Đạo, Sơn Trà District',
    '89 3 Tháng 2, Hải Châu District',
  ],
  'Hue': [
    '11 Trần Hưng Đạo, Phú Hòa Ward',
    '33 Nguyễn Huệ, Vĩnh Ninh Ward',
    '55 Bà Triệu, Xuân Phú Ward',
    '77 Lê Lợi, Phú Hội Ward',
    '99 Nguyễn Trãi, Tây Lộc Ward',
    '22 Hùng Vương, Phú Nhuận Ward',
    '44 Phan Đình Phùng, Thuận Lộc Ward',
  ],
  'Nha Trang': [
    '16 Trần Phú, Lộc Thọ Ward',
    '38 Nguyễn Thị Minh Khai, Lộc Thọ Ward',
    '60 Hùng Vương, Phước Hải Ward',
    '82 Lê Thánh Tôn, Tân Lập Ward',
    '14 Nguyễn Trãi, Phước Tân Ward',
    '36 Hoàng Hoa Thám, Phương Sài Ward',
  ],
  'Da Lat': [
    '20 Trần Quốc Toản, Ward 1',
    '42 Trương Công Định, Ward 1',
    '64 Nguyễn Văn Cừ, Ward 2',
    '86 Ba Tháng Hai, Ward 1',
    '10 Phan Đình Phùng, Ward 2',
    '32 Yersin, Ward 9',
    '54 Hồ Tùng Mậu, Ward 3',
  ],
  'Can Tho': [
    '25 Hùng Vương, Ninh Kiều District',
    '47 Nguyễn Trãi, Ninh Kiều District',
    '69 3 Tháng 2, Xuân Khánh Ward',
    '83 Lê Lợi, Cái Khế Ward',
    '15 Trần Văn Hoài, Xuân Khánh Ward',
    '37 Võ Văn Tần, Tân An Ward',
  ],
  'Hai Phong': [
    '30 Lạch Tray, Ngô Quyền District',
    '52 Hoàng Văn Thụ, Hồng Bàng District',
    '74 Đà Nẵng, Ngô Quyền District',
    '96 Lê Lợi, Ngô Quyền District',
    '18 Trần Phú, Ngô Quyền District',
    '40 Lương Khánh Thiện, Ngô Quyền District',
  ],
  'Vung Tau': [
    '22 Lê Hồng Phong, Ward 1',
    '44 Trần Phú, Ward 5',
    '66 Nguyễn An Ninh, Ward 7',
    '88 Phan Chu Trinh, Ward 2',
    '10 Thùy Vân, Ward 2',
    '32 Ba Cu, Ward 1',
  ],
};

const cityNames = Object.keys(cityAddresses); // ['HCM City','Hanoi','Da Nang',...]

// ── Title templates (triple-language) ──
const titleTemplates = {
  vi: [
    '{char} {type} - Hàng Limited',
    '{ip} {type} Chính Hãng',
    '{type} {char} Ver. Đặc Biệt',
    '{ip} {type} Full Set',
    '{char} × {type} Hộp Quà Tặng',
    '{type} {char} Phiên Bản Giới Hạn',
    '{ip} {type} Event 2024',
    '{char} {type} Sinh Nhật',
    '{type} {char} Limited Edition',
    '{ip} {type} Collectors Box',
    '{char} {type} Fanmade Cao Cấp',
    '{ip} {char} {type} Hàng Hiếm',
    '{type} {ip} Ver. Chibi',
    '{char} {type} Official Goods',
    '{ip} {type} Japanese Import',
  ],
  en: [
    '{char} {type} - Limited Edition',
    '{ip} Official {type}',
    '{type} {char} Special Ver.',
    '{ip} {type} Complete Set',
    '{char} × {type} Gift Box',
    '{type} {char} Rare Edition',
    '{ip} {type} Event 2024',
    '{char} Birthday {type}',
    '{type} {char} LE Sealed',
    '{ip} {type} Collectors Box',
    '{char} {type} Premium Fanmade',
    '{ip} {char} {type} Rare',
    '{type} {ip} Chibi Set',
    '{char} {type} Official Goods',
    '{ip} {type} Japan Import',
  ],
  zh: [
    '{char} {type} 限定版',
    '{ip} 官方 {type}',
    '{type} {char} 特别版',
    '{ip} {type} 全套装',
    '{char} × {type} 礼盒套装',
    '{type} {char} 稀有版',
    '{ip} {type} 2024活动限定',
    '{char} 生日 {type}',
    '{type} {char} 限量未拆',
    '{ip} {type} 收藏盒装',
    '{char} {type} 精品同人',
    '{ip} {char} {type} 稀有款',
    '{type} {ip} Q版套装',
    '{char} {type} 官方正品',
    '{ip} {type} 日版进口',
  ],
};

// ── Descriptions (triple-language, realistic) ──
const descTemplates = {
  vi: [
    'Hàng chính hãng, mua trực tiếp từ cửa hàng chính thức. Còn nguyên seal, chưa qua sử dụng.',
    'Đã kiểm tra kỹ, không trầy xước, phụ kiện đầy đủ. Giao hàng cẩn thận.',
    'Hàng limited chỉ có 500 bản. Bao bì còn đẹp, phù hợp sưu tầm.',
    'Nhập từ Nhật, hàng xách tay. Có tem chống giả của nhà sản xuất.',
    'Đã inspect từng chi tiết, chất lượng như hình. Sẵn sàng gửi video kiểm tra.',
    'Mua từ sự kiện fansign chính thức. Có kèm photocard bonus.',
    'Hàng secondhand nhưng bảo quản kỹ, không mùi, không ố vàng.',
    'Bộ sưu tập cá nhân, cần thanh lý. Giá tốt cho người yêu thích IP này.',
    'Hàng pre-order chính hãng, có bill đầy đủ. Đảm bảo authentic.',
    'Full set đầy đủ không thiếu miếng nào. Đóng gói bubble wrap cẩn thận.',
    'Mới mua đầu năm, chưa dùng tới. Còn hóa đơn mua hàng.',
    'Trao đổi trực tiếp nếu ở cùng khu vực. Hỗ trợ kiểm hàng trước khi nhận.',
    'Hàng săn sale từ cửa hàng flagship. Chất lượng đảm bảo 100%.',
    'Độ hiếm cao, hàng đã discontinued. Cơ hội tốt cho collector.',
  ],
  en: [
    'Official goods purchased directly from the brand store. Still sealed, never used.',
    'Thoroughly inspected, no scratches, all accessories included. Careful packaging guaranteed.',
    'Limited to only 500 pieces worldwide. Original packaging in mint condition, ideal for collectors.',
    'Imported from Japan, hand-carried. Comes with manufacturer authenticity sticker.',
    'Every detail inspected, condition as shown in photos. Can send additional verification video upon request.',
    'Bought at an official fansign event. Bonus photocard included.',
    'Secondhand but carefully stored, no odor, no yellowing. Great condition for its age.',
    'Personal collection, need to downsize. Great price for fans of this IP.',
    'Authentic pre-order goods with full purchase receipt. 100% authentic guarantee.',
    'Complete full set, nothing missing. Packed with bubble wrap for safe delivery.',
    'Bought early this year, never used. Original receipt available.',
    'Can do meetup if in the same area. Welcome to inspect before accepting.',
    'Flash sale from flagship store. 100% quality assurance.',
    'High rarity, item has been discontinued. Great opportunity for collectors.',
  ],
  zh: [
    '官方正品，从品牌店直购。全新未拆封，完美收藏品相。',
    '已仔细检查，无刮痕无瑕疵，配件齐全。发货包装严实。',
    '全球限量500份，原包装完好，收藏首选。',
    '日本进口，人肉带回。有原厂防伪标签，确保正品。',
    '逐一检查细节，品相如图。可发验证视频，欢迎咨询。',
    '官方签售活动现场购买，附赠特典小卡一张。',
    '二手但保存极好，无异味无发黄。品相超乎预期。',
    '个人收藏出让，诚意出售。价格公道，适合真爱粉。',
    '正品预定购入，有完整购买记录。保证100%正版。',
    '全套完整无缺件，气泡膜包裹发货，确保安全。',
    '年初购入未使用，附原购买凭证。',
    '同城可面交，支持当场验货。诚信交易。',
    '旗舰店活动抢购，品质100%保证。',
    '稀有度高，已停产绝版。收藏家不容错过的好机会。',
  ],
};

// ── Helper functions ──
function rnd(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
function rndInt(min, max) { return Math.floor(Math.random() * (max - min + 1)) + min; }
function rndDate(daysBack) {
  const d = new Date();
  d.setDate(d.getDate() - Math.floor(Math.random() * daysBack));
  return d.toISOString();
}
function rndPrice() {
  const prices = [80,100,120,150,180,200,220,250,280,300,320,350,380,400,420,450,480,500,520,550,580,600,650,680,700,750,800,850,880,900,950,1000,1200,1500,1800,2000,2500,3000,3500,4000,5000,5500,6000,8000,10000,12800];
  return rnd(prices);
}

function pickLang(i) {
  // Even-ish distribution: 0-166 vi, 167-333 en, 334-499 zh
  if (i < 167) return 'vi';
  if (i < 334) return 'en';
  return 'zh';
}

function genDescription(lang) {
  return rnd(descTemplates[lang]);
}

function genTitle(ipName, charName, typeName, lang) {
  const tpl = rnd(titleTemplates[lang]);
  return tpl.replace('{ip}', ipName).replace('{char}', charName || ipName).replace('{type}', typeName);
}

// Pick city with realistic distribution (use canonical English names)
function pickCityName() {
  const r = Math.random();
  if (r < 0.35) return 'HCM City';
  if (r < 0.65) return 'Hanoi';
  // Other cities
  const others = ['Da Nang','Hue','Nha Trang','Da Lat','Can Tho','Hai Phong','Vung Tau'];
  return others[Math.floor(Math.random() * others.length)];
}

function genAddress(cityName) {
  const addrs = cityAddresses[cityName];
  if (addrs && addrs.length > 0) return rnd(addrs);
  return 'Vietnam';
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
  db.run('PRAGMA foreign_keys = ON');

  // Get existing users
  const users = [];
  const result = db.exec('SELECT id FROM users ORDER BY id');
  if (result.length > 0) {
    result[0].values.forEach(v => users.push(v[0]));
  }
  if (users.length === 0) {
    console.error('No users found. Seed demo data first.');
    db.close();
    process.exit(1);
  }
  console.log(`Using ${users.length} sellers (IDs: ${users.join(',')})`);

  // ── Clear existing items to start fresh ──
  db.run('DELETE FROM items');
  db.run('DELETE FROM price_history');
  db.run('DELETE FROM edit_history');
  db.run('DELETE FROM favorites');
  console.log('Cleared existing items.');

  const now = new Date().toISOString();
  const stmt = db.prepare(
    `INSERT INTO items (seller_id, type, series, character_name, title, description, tags, condition, price, currency, price_value, delivery, quantity, gradient, images, height, created_at, status, pid, category_slug, ip_slug, character_slug, officiality, condition_key, tag_slugs, city, address)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
  );

  const TOTAL = 500;
  const batch = 50;
  let count = 0;

  for (let i = 0; i < TOTAL; i++) {
    const lang = pickLang(i);
    const sellerId = rnd(users);

    // Pick type
    const typeObj = rnd(types);
    const typeName = typeObj[lang] || typeObj.en;

    // Pick IP + character
    const ipObj = rnd(ipEntries);
    const ipSlug = ipObj.slug;
    const ipName = ipObj[lang] || ipObj.en;
    const char = ipObj.chars.length > 0 ? rnd(ipObj.chars) : null;
    const charName = char ? (char[lang] || char.en) : '';
    const charSlug = char ? char.slug : '';

    const series = ipName;
    const title = genTitle(ipName, charName, typeName, lang);
    const description = genDescription(lang);

    // Generate free-text tags in the item's language
    const freeTags = [ipName];
    if (charName) freeTags.push(charName);
    const tagExtras = {
      vi: ['Limited', 'Hiếm', 'Fullset', 'Chính hãng', 'Sưu tầm'],
      en: ['Limited', 'Rare', 'Fullset', 'Official', 'Collectible'],
      zh: ['限定', '稀有', '全套', '官方', '收藏'],
    };
    const extraPool = tagExtras[lang];
    const nExtra = rndInt(1, 3);
    const usedExtras = new Set();
    for (let j = 0; j < nExtra; j++) {
      const e = rnd(extraPool);
      if (!usedExtras.has(e)) { freeTags.push(e); usedExtras.add(e); }
    }
    const tagsArr = JSON.stringify(freeTags);

    // Pick condition in item's language
    const condObj = rnd(conditions);
    const condition = condObj[lang] || condObj.en;
    const conditionKey = condObj.key;

    // Price
    const priceValue = rndPrice();
    const currency = '₫';
    const priceText = `${currency}${priceValue}`;

    // Delivery
    const delObj = rnd(deliveryOptions);
    const delivery = delObj[lang] || delObj.en;

    const gradient = JSON.stringify(rnd(colorPalettes));
    const height = rndInt(180, 320);
    const createdAt = rndDate(180);

    // Category
    const categorySlug = rnd(categories);

    // Officiality
    const officiality = Math.random() > 0.18 ? 'official' : 'fanmade';

    // Tag slugs (canonical)
    const nTags = rndInt(1, 5);
    const pickedTags = [];
    const usedTags = new Set();
    for (let j = 0; j < nTags; j++) {
      const t = rnd(allTagSlugs);
      if (!usedTags.has(t)) { pickedTags.push(t); usedTags.add(t); }
    }
    const tagSlugs = JSON.stringify(pickedTags);

    // ── NEW: City & Address (all canonical English names) ──
    const cityName = pickCityName();
    const addressText = genAddress(cityName);

    const params = [
      sellerId, typeName, series, charName, title, description, tagsArr,
      condition, priceText, currency, priceValue, delivery, 1, gradient,
      '[]', height, createdAt, 'active', '',
      categorySlug, ipSlug, charSlug, officiality, conditionKey, tagSlugs,
      cityName, addressText  // city + address
    ];

    stmt.bind(params);
    stmt.step();
    stmt.reset();

    count++;

    if (count % batch === 0) {
      console.log(`Generated ${count} / ${TOTAL} items...`);
    }
  }

  stmt.free();

  // Generate PIDs
  db.exec("UPDATE items SET pid = 'PID' || SUBSTR('000000' || id, -6, 6) WHERE pid = '' OR pid IS NULL");

  // Save DB
  const data = db.export();
  fs.writeFileSync(dbPath, Buffer.from(data));

  // Verify
  const check = db.exec('SELECT COUNT(*) FROM items');
  const total = check[0].values[0][0];

  // Check city coverage
  const cityCheck = db.exec("SELECT COUNT(*) FROM items WHERE city != ''");
  const cityFilled = cityCheck[0].values[0][0];

  // Unique cities
  const distinctCities = db.exec("SELECT DISTINCT city FROM items ORDER BY city");
  const cityList = distinctCities[0].values.map(v => v[0]);

  console.log(`\nDone! Total items: ${total}`);
  console.log(`City filled: ${cityFilled} / ${total}`);
  console.log(`Cities: ${cityList.join(', ')}`);
  console.log(`~167 vi / ~167 en / ~166 zh`);

  // Show a few sample items
  const samples = db.exec("SELECT id, title, city, address FROM items ORDER BY id LIMIT 5");
  if (samples.length > 0) {
    console.log('\nSample items:');
    samples[0].values.forEach(r => {
      console.log(`  #${r[0]} | ${r[1].substring(0,45)} | ${r[2]} | ${r[3]}`);
    });
  }

  db.close();
}

main().catch(e => { console.error(e); process.exit(1); });
