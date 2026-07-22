const API_BASE = '/api';

// Simple in-memory cache for GET requests (short TTL to balance freshness vs. network)
const _cache = new Map();
const CACHE_TTL = 15000; // 15 seconds

// Fix Bug-P1-007: 缓存key绑定用户身份，避免跨账号数据污染
let _currentUserId = null;

function getCache(key) {
  const entry = _cache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.t > CACHE_TTL) {
    _cache.delete(key);
    return null;
  }
  return entry.v;
}

function setCache(key, value) {
  _cache.set(key, { v: value, t: Date.now() });
}

// Fix Bug-P1-001: 写操作后按前缀失效相关GET缓存
function invalidateCache(prefix) {
  if (!prefix) { _cache.clear(); return; }
  for (const key of [..._cache.keys()]) {
    if (key.startsWith(prefix)) _cache.delete(key);
  }
}

// Fix Bug-P1-007: 切换用户时清空全部缓存，防止跨账号数据残留
export function setCacheUser(uid) {
  if (_currentUserId !== uid) {
    _cache.clear();
    _currentUserId = uid;
  }
}

// Read CSRF token from cookie (httpOnly: false, readable by JS)
function getCsrfToken() {
  const match = document.cookie.match(/(?:^|;\s*)csrf_token=([^;]*)/);
  return match ? match[1] : '';
}

async function request(path, options = {}, retryCount = 0) {
  const headers = { ...options.headers };
  if (options.body && !(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }
  // CSRF token required for any mutating (non-GET) request
  const method = (options.method || 'GET').toUpperCase();
  const csrfToken = getCsrfToken();
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    headers['x-csrf-token'] = csrfToken;
  }
  // Cache GET requests to reduce network calls
  const cacheKey = method === 'GET' ? path : null;
  if (cacheKey) {
    const cached = getCache(cacheKey);
    if (cached) return cached;
  }
  let res;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers,
      credentials: 'include' // Include cookies for httpOnly auth
    });
  } catch (networkErr) {
    console.error(`[API] ${method} ${path} → network error`, networkErr);
    throw new Error('Network error, please check your connection and try again');
  }
  // Handle empty responses (e.g., 204 No Content) or non-JSON responses gracefully
  const text = await res.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch (parseErr) {
      console.error(`[API] ${method} ${path} → JSON parse failed`, text.slice(0, 200));
      throw new Error('Server returned an invalid response. Please try again.');
    }
  }
  if (!res.ok) {
    console.warn(`[API] ${method} ${path} → ${res.status}`, data?.error || '');
    if (res.status === 401) {
      // Cookie 已失效或不匹配，通知 AuthContext 登出
      window.dispatchEvent(new CustomEvent('funoshi-auth-fail', { detail: { path } }));
    }
    // Handle CSRF token failure - try to refresh and retry once
    if (res.status === 403 && data?.error?.includes('CSRF') && retryCount === 0) {
      console.log('[API] CSRF failed, refreshing token...');
      // First, make a GET request to refresh CSRF token
      await fetch(`${API_BASE}/auth/me`, { credentials: 'include' });
      // Retry the original request with the new token
      return request(path, options, retryCount + 1);
    }
    throw new Error(data?.error || 'Request failed');
  }
  if (cacheKey) setCache(cacheKey, data);
  return data;
}

export const api = {
  // Auth
  register: (body) => request('/auth/register', { method: 'POST', body: JSON.stringify(body) }),
  login: async (body) => { const r = await request('/auth/login', { method: 'POST', body: JSON.stringify(body) }); invalidateCache(); return r; },
  logout: async () => { const r = await request('/auth/logout', { method: 'POST' }); setCacheUser(null); invalidateCache(); return r; },
  me: () => request('/auth/me'),

  // Profile
  updateProfile: (body) => request('/auth/profile', { method: 'PUT', body: JSON.stringify(body) }),
  uploadAvatar: (file) => {
    const fd = new FormData();
    fd.append('avatar', file);
    return request('/auth/avatar', { method: 'POST', body: fd });
  },
  hasSocial: () => request('/auth/has-social'),

  // Items
  getItems: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/items${qs ? '?' + qs : ''}`);
  },
  getItemsPaginated: (params = {}) => {
    const { page = 1, limit = 20, ...rest } = params;
    const qs = new URLSearchParams({ ...rest, page, limit }).toString();
    return request(`/items${qs ? '?' + qs : ''}`);
  },
  getItem: (id) => request(`/items/${id}`),
  getItemByCode: (code) => request(`/items/by-code/${encodeURIComponent(code)}`),
  getItemGroup: (id) => request(`/items/${id}/group`),
  // Fix Bug-P1-001: 写操作成功后失效 /items 与 /users 缓存，保证列表立即刷新
  createItem: async (body) => { const r = await request('/items', { method: 'POST', body: JSON.stringify(body) }); invalidateCache('/items'); invalidateCache('/users/'); return r; },
  updateItem: async (id, body) => { const r = await request(`/items/${id}`, { method: 'PUT', body: JSON.stringify(body) }); invalidateCache('/items'); return r; },
  deleteItem: async (id) => { const r = await request(`/items/${id}`, { method: 'DELETE' }); invalidateCache('/items'); invalidateCache('/favorites'); return r; },
  updateItemStatus: async (id, status, reason) => { const r = await request(`/items/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status, reason }) }); invalidateCache('/items'); return r; },
  refreshItem: async (id) => { const r = await request(`/items/${id}/refresh`, { method: 'POST' }); invalidateCache('/items'); return r; },
  getPriceHistory: (id) => request(`/items/${id}/price-history`),
  getEditHistory: (id) => request(`/items/${id}/edit-history`),
  uploadItemImage: (id, file) => {
    const fd = new FormData();
    fd.append('image', file);
    return request(`/items/${id}/images`, { method: 'POST', body: fd });
  },

  // Reviews
  getSellerReviews: (sellerId) => request(`/reviews/seller/${sellerId}`),
  createReview: (body) => request('/reviews', { method: 'POST', body: JSON.stringify(body) }),

  // Daily limits
  getDailyUsage: () => request('/daily/usage'),
  trackView: () => request('/daily/view', { method: 'POST' }),

  // Seller
  getSeller: (id) => request(`/users/${id}`),
  getSellerItems: (id) => request(`/users/${id}/items`),
  getUserByUid: (uid) => request(`/users/uid/${encodeURIComponent(uid)}`),

  // Favorites
  getFavorites: () => request('/favorites'),
  addFavorite: async (itemId) => { const r = await request('/favorites', { method: 'POST', body: JSON.stringify({ itemId }) }); invalidateCache('/favorites'); return r; },
  removeFavorite: async (itemId) => { const r = await request(`/favorites/${itemId}`, { method: 'DELETE' }); invalidateCache('/favorites'); return r; },

  // Data-driven: categories, IPs, tags, cities
  getCategories: () => request('/categories'),
  getIps: () => request('/ips'),
  getTags: () => request('/tags'),
  getCities: () => request('/cities'),

  // Item comments (Commento-style)
  getComments: (itemId) => request(`/items/${itemId}/comments`),
  addComment: (itemId, content, parentId) => request(`/items/${itemId}/comments`, { method: 'POST', body: JSON.stringify({ content: content, parentId: parentId || null }) }),
  deleteComment: (commentId) => request(`/comments/${commentId}`, { method: 'DELETE' }),

  // Notifications (Novu-style)
  getNotifications: () => request('/notifications'),
  getUnreadCount: () => request('/notifications/unread-count'),
  markNotifRead: (id) => request(`/notifications/${id}/read`, { method: 'PATCH' }),
  markAllNotifRead: () => request('/notifications/read-all', { method: 'PATCH' }),

  // P2P Chat
  getMessages: (peerId) => request(`/chat/${peerId}`),
  getMessagesSince: (peerId, since) => request(`/chat/${peerId}/since/${encodeURIComponent(since)}`),
  getConversations: () => request('/chat/conversations'),
  sendMessage: (to, content) => request('/messages', { method: 'POST', body: JSON.stringify({ to, content }) }),
  sendImageMessage: (to, file) => {
    const fd = new FormData();
    fd.append('to', to);
    fd.append('image', file);
    return request('/messages/image', { method: 'POST', body: fd });
  },
  getUnreadMsgCount: () => request('/messages/unread'),
  markChatRead: (peerId) => request(`/chat/${peerId}/read`, { method: 'PATCH' }),
};
