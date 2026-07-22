// SEO-friendly URL slug utilities

// Generate a clean URL slug from text
export function slugify(text) {
  if (!text) return '';
  return text
    .toString()
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '-')           // Replace spaces with -
    .replace(/[^\w\-]+/g, '')       // Remove non-word chars
    .replace(/\-\-+/g, '-')          // Replace multiple - with single -
    .replace(/^-+/, '')              // Trim - from start
    .replace(/-+$/, '');             // Trim - from end
}

// Generate item slug: /[lang]/[ip]/[category]/[title-slug]-[id]
export function generateItemSlug(item, lang = 'en') {
  if (!item) return '';
  
  const ipSlug = item.ipSlug || 'unknown-ip';
  const categorySlug = item.categorySlug || 'other';
  const titleSlug = slugify(item.title || 'item');
  const itemId = item.id || item.pid || '';
  
  return `/${lang}/${ipSlug}/${categorySlug}/${titleSlug}-${itemId}`;
}

// Parse item slug back to components
export function parseItemSlug(slug) {
  // Expected format: /[lang]/[ip]/[category]/[title]-[id]
  const parts = slug.split('/').filter(Boolean);
  if (parts.length < 4) return null;
  
  const [lang, ipSlug, categorySlug, ...titleParts] = parts;
  const titleAndId = titleParts.join('/');
  const idMatch = titleAndId.match(/-(\d+)$/);
  
  if (!idMatch) return null;
  
  const id = idMatch[1];
  const titleSlug = titleAndId.slice(0, -(idMatch[0].length));
  
  return {
    lang,
    ipSlug,
    categorySlug,
    titleSlug,
    id: parseInt(id, 10) || id
  };
}

// Generate full item URL
export function getItemUrl(item, lang = 'en') {
  return generateItemSlug(item, lang);
}

// Route constants
export const ROUTES = {
  HOME: (lang = 'vi') => `/${lang}`,
  POST: (lang = 'vi') => `/${lang}/post`,
  PROFILE: (lang = 'vi') => `/${lang}/profile`,
  AUTH: (lang = 'vi') => `/${lang}/auth`,
  SELLER: (lang = 'vi', sellerId) => `/${lang}/seller/${sellerId}`,
  ARCHIVE: (lang = 'vi') => `/${lang}/archive`,
  TERMS: (lang = 'vi') => `/${lang}/terms`,
  PRIVACY: (lang = 'vi') => `/${lang}/privacy`,
  VERSIONS: (lang = 'vi') => `/${lang}/versions`,
  CHAT: (lang = 'vi') => `/${lang}/chat`,
  ITEM: (item, lang = 'vi') => item ? generateItemSlug(item, lang) : `/${lang}/item`,
};

// Check if path is a valid language path
export const SUPPORTED_LANGS = ['vi', 'zh', 'en', 'th'];
export function getLangFromPath(pathname) {
  const parts = pathname.split('/').filter(Boolean);
  if (parts.length > 0 && SUPPORTED_LANGS.includes(parts[0])) {
    return parts[0];
  }
  return null;
}

// Extract page from pathname
export function getPageFromPath(pathname) {
  const parts = pathname.split('/').filter(Boolean);
  
  // /[lang]/page or /[lang]/page/id
  if (parts.length < 2) {
    return { page: 'home', params: {} };
  }
  
  const [, page, ...rest] = parts;
  
  switch (page) {
    case 'post':
      return { page: 'post', params: {} };
    case 'profile':
      return { page: 'profile', params: {} };
    case 'auth':
      return { page: 'auth', params: {} };
    case 'seller':
      return { page: 'seller', params: { sellerId: rest[0] } };
    case 'archive':
      return { page: 'archive', params: {} };
    case 'terms':
      return { page: 'terms', params: {} };
    case 'privacy':
      return { page: 'privacy', params: {} };
    case 'versions':
      return { page: 'versions', params: {} };
    case 'chat':
      return { page: 'chat', params: {} };
    case 'item':
      // Legacy support
      return { page: 'item', params: {} };
    default:
      // It's an item detail page (ip/category/title-id)
      return { page: 'item', params: { slug: pathname } };
  }
}
