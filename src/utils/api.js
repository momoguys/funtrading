const API_BASE = '/api';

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
  return data;
}

export const api = {
  // Auth
  register: (body) => request('/auth/register', { method: 'POST', body: JSON.stringify(body) }),
  login: (body) => request('/auth/login', { method: 'POST', body: JSON.stringify(body) }),
  logout: () => request('/auth/logout', { method: 'POST' }),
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
  createItem: (body) => request('/items', { method: 'POST', body: JSON.stringify(body) }),
  updateItem: (id, body) => request(`/items/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteItem: (id) => request(`/items/${id}`, { method: 'DELETE' }),
  updateItemStatus: (id, status, reason) => request(`/items/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status, reason }) }),
  refreshItem: (id) => request(`/items/${id}/refresh`, { method: 'POST' }),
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

  // Favorites
  getFavorites: () => request('/favorites'),
  addFavorite: (itemId) => request('/favorites', { method: 'POST', body: JSON.stringify({ itemId }) }),
  removeFavorite: (itemId) => request(`/favorites/${itemId}`, { method: 'DELETE' }),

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
