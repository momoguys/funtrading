const API_BASE = '/api';

async function request(path, options = {}) {
  const headers = { ...options.headers };
  if (options.body && !(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }
  const res = await fetch(`${API_BASE}${path}`, { 
    ...options, 
    headers,
    credentials: 'include' // Include cookies for httpOnly auth
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Request failed');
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
  getItem: (id) => request(`/items/${id}`),
  createItem: (body) => request('/items', { method: 'POST', body: JSON.stringify(body) }),
  updateItem: (id, body) => request(`/items/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteItem: (id) => request(`/items/${id}`, { method: 'DELETE' }),
  updateItemStatus: (id, status, reason) => request(`/items/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status, reason }) }),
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

  // Data-driven: categories, IPs, tags
  getCategories: () => request('/categories'),
  getIps: () => request('/ips'),
  getTags: () => request('/tags'),
};
