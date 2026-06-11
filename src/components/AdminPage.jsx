import React, { useState, useEffect, useCallback, useRef } from 'react';

const API = ''; // same origin

function AdminPage() {
  const [token, setToken] = useState(null); // null = checking, 'loggedIn' = logged in, '' = not logged in
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [tab, setTab] = useState('dashboard');

  // Check if already logged in
  useEffect(() => {
    fetch('/api/admin/verify', { credentials: 'include' })
      .then(r => {
        if (r.ok) return r.json();
        throw new Error('Not logged in');
      })
      .then(d => {
        setToken('loggedIn');
        setUsername(d.username);
      })
      .catch(() => {
        setToken('');
      });
  }, []);

  // Login
  const doLogin = async (e) => {
    e.preventDefault();
    setLoginError('');
    try {
      const r = await fetch(`${API}/api/admin/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ username, password }),
      });
      const d = await r.json();
      if (!r.ok) { setLoginError(d.error); return; }
      setToken('loggedIn');
      setUsername(d.username);
    } catch { setLoginError('Network error'); }
  };

  const doLogout = async () => {
    try {
      await fetch('/api/admin/logout', { method: 'POST', credentials: 'include' });
    } catch { /* ignore */ }
    setToken('');
    setUsername('');
  };

  if (token === null) {
    return <div style={{padding: 40, textAlign: 'center', color: '#888'}}>Loading...</div>;
  }

  if (!token) {
    return (
      <div style={styles.loginPage}>
        <div style={styles.loginCard}>
          <h1 style={styles.loginTitle}>FunTrading Admin</h1>
          <form onSubmit={doLogin} style={styles.form}>
            <input value={username} onChange={e => setUsername(e.target.value)} placeholder="Username" style={styles.input} autoFocus />
            <input value={password} onChange={e => setPassword(e.target.value)} type="password" placeholder="Password" style={styles.input} />
            {loginError && <div style={styles.error}>{loginError}</div>}
            <button type="submit" style={styles.btn}>Sign In</button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div style={styles.container}>
      <header style={styles.header}>
        <span style={styles.brand}>FunTrading Admin</span>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          {TABS.map(t => (
            <button key={t.id} onClick={() => setTab(t.id)} style={{ ...styles.tabBtn, ...(tab === t.id ? styles.tabActive : {}) }}>{t.label}</button>
          ))}
          <button onClick={doLogout} style={styles.logoutBtn}>Logout</button>
        </div>
      </header>
      <main style={styles.main}>
        {tab === 'dashboard' && <Dashboard />}
        {tab === 'users' && <UsersPanel />}
        {tab === 'items' && <ItemsPanel />}
        {tab === 'reviews' && <ReviewsPanel />}
        {tab === 'history' && <HistoryPanel />}
        {tab === 'usage' && <UsagePanel />}
        {tab === 'tags' && <TagsPanel />}
        {tab === 'ips' && <IpsPanel />}
      </main>
    </div>
  );
}

const TABS = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'users', label: 'Users' },
  { id: 'items', label: 'Items' },
  { id: 'reviews', label: 'Reviews' },
  { id: 'history', label: 'History' },
  { id: 'usage', label: 'Usage' },
  { id: 'tags', label: 'Tags' },
  { id: 'ips', label: 'IPs' },
];

// ── Dashboard ──
function Dashboard() {
  const [stats, setStats] = useState(null);
  useEffect(() => {
    fetch('/api/admin/stats', { credentials: 'include' })
      .then(r => r.json()).then(setStats);
  }, []);

  if (!stats) return <div>Loading...</div>;
  const cards = [
    { label: 'Total Users', value: stats.users, color: '#8b5cf6' },
    { label: 'Total Items', value: stats.items, color: '#3b82f6' },
    { label: 'Active Items', value: stats.activeItems, color: '#10b981' },
    { label: 'Sold Items', value: stats.soldItems, color: '#f59e0b' },
    { label: 'Delisted Items', value: stats.delistedItems, color: '#6b7280' },
    { label: 'Reviews', value: stats.reviews, color: '#ec4899' },
    { label: 'Favorites', value: stats.favorites, color: '#ef4444' },
    { label: 'Today Views', value: stats.todayViews, color: '#06b6d4' },
    { label: 'Today Posts', value: stats.todayPosts, color: '#84cc16' },
  ];
  return (
    <div>
      <h2 style={styles.sectionTitle}>Dashboard</h2>
      <div style={styles.cardGrid}>
        {cards.map(c => (
          <div key={c.label} style={{ ...styles.card, borderTop: `3px solid ${c.color}` }}>
            <div style={styles.cardValue}>{c.value}</div>
            <div style={styles.cardLabel}>{c.label}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Users Panel ──
function UsersPanel() {
  const [users, setUsers] = useState([]);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [selected, setSelected] = useState(null);
  const limit = 20;

  const fetchUsers = useCallback(() => {
    const p = new URLSearchParams({ page, limit, search });
    fetch(`/api/admin/users?${p}`, { credentials: 'include' })
      .then(r => r.json()).then(d => { setUsers(d.users); setTotal(d.total); });
  }, [page, search]);

  useEffect(() => { fetchUsers(); }, [fetchUsers]);

  const delUser = async (id) => {
    if (!confirm('Delete this user and all their items?')) return;
    await fetch(`/api/admin/users/${id}`, { method: 'DELETE', credentials: 'include' });
    fetchUsers();
  };

  return (
    <div>
      <h2 style={styles.sectionTitle}>Users ({total})</h2>
      <div style={{ display: 'flex', gap: 12, marginBottom: 16 }}>
        <input placeholder="Search users..." value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} style={styles.searchInput} />
      </div>
      <Table>
        <thead><tr>
          <Th>ID</Th><Th>UID</Th><Th>Username</Th><Th>Email</Th><Th>Region</Th><Th>Items</Th><Th>Rating</Th><Th>Created</Th><Th>Actions</Th>
        </tr></thead>
        <tbody>
          {users.map(u => (
            <tr key={u.id} style={{ cursor: 'pointer' }} onClick={() => setSelected(selected?.id === u.id ? null : u)}>
              <Td>{u.id}</Td><Td style={{ fontFamily: 'monospace', fontSize: 12 }}>{u.uid}</Td>
              <Td style={{ fontWeight: 700 }}>{u.username}</Td><Td style={{ fontSize: 12 }}>{u.email}</Td>
              <Td>{u.region}</Td><Td>{u.itemCount}</Td>
              <Td>{u.rating ? `${u.rating} (${u.reviewCount})` : '-'}</Td>
              <Td style={{ fontSize: 11 }}>{u.createdAt?.slice(0, 10)}</Td>
              <Td>
                <button onClick={e => { e.stopPropagation(); delUser(u.id); }} style={styles.dangerBtn}>Del</button>
              </Td>
            </tr>
          ))}
        </tbody>
      </Table>
      {selected && <UserDetail user={selected} />}
      <Pagination page={page} total={total} limit={limit} onPage={setPage} />
    </div>
  );
}

function UserDetail({ user }) {
  const [verified, setVerified] = useState(user.verified || false);
  const [updating, setUpdating] = useState(false);

  // Sync verified state when user prop changes
  useEffect(() => {
    setVerified(user.verified || false);
  }, [user.verified]);

  const toggleVerified = async () => {
    setUpdating(true);
    try {
      const res = await fetch(`/api/admin/users/${user.id}/verified`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ verified: !verified }),
      });
      if (res.ok) {
        setVerified(!verified);
      }
    } catch (e) {
      console.error('Failed to update verified:', e);
    } finally {
      setUpdating(false);
    }
  };

  return (
    <div style={{ ...styles.card, marginTop: 16, padding: 20 }}>
      <h3 style={{ margin: '0 0 12px 0' }}>{user.username} Details</h3>
      <div style={styles.detailGrid}>
        <div><b>ID:</b> {user.id}</div>
        <div><b>UID:</b> {user.uid}</div>
        <div><b>Email:</b> {user.email}</div>
        <div><b>Region:</b> {user.region || '-'}</div>
        <div><b>Bio:</b> {user.bio || '-'}</div>
        <div><b>Verified:</b> 
          <button 
            onClick={toggleVerified} 
            disabled={updating}
            style={{
              ...styles.actionBtn,
              background: verified ? 'rgba(34,197,94,0.1)' : 'rgba(239,68,68,0.1)',
              color: verified ? '#22c55e' : '#ef4444',
              border: `1px solid ${verified ? 'rgba(34,197,94,0.3)' : 'rgba(239,68,68,0.3)'}`,
            }}
          >
            {verified ? 'Yes' : 'No'} {updating ? '...' : ''}
          </button>
        </div>
        <div><b>Rating:</b> {user.rating} ({user.reviewCount} reviews)</div>
        <div><b>Items:</b> {user.itemCount}</div>
        <div><b>FB:</b> {user.fb || '-'}</div>
        <div><b>Line:</b> {user.line || '-'}</div>
        <div><b>IG:</b> {user.ig || '-'}</div>
        <div><b>TG:</b> {user.tg || '-'}</div>
        <div><b>Created:</b> {user.createdAt}</div>
      </div>
    </div>
  );
}

// ── Items Panel ──
function ItemsPanel({ token }) {
  const [items, setItems] = useState([]);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const limit = 20;

  const fetchItems = useCallback(() => {
    const p = new URLSearchParams({ page, limit, search, status });
    fetch(`/api/admin/items?${p}`, { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.json()).then(d => { setItems(d.items); setTotal(d.total); });
  }, [token, page, search, status]);

  useEffect(() => { fetchItems(); }, [fetchItems]);

  const updateStatus = async (id, s) => {
    await fetch(`/api/admin/items/${id}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ status: s }),
    });
    fetchItems();
  };

  const delItem = async (id) => {
    if (!confirm('Delete this item?')) return;
    await fetch(`/api/admin/items/${id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
    fetchItems();
  };

  const statusColors = { active: '#10b981', sold: '#f59e0b', delisted: '#6b7280' };

  return (
    <div>
      <h2 style={styles.sectionTitle}>Items ({total})</h2>
      <div style={{ display: 'flex', gap: 12, marginBottom: 16, flexWrap: 'wrap' }}>
        <input placeholder="Search items..." value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} style={styles.searchInput} />
        <select value={status} onChange={e => { setStatus(e.target.value); setPage(1); }} style={styles.select}>
          <option value="">All Status</option>
          <option value="active">Active</option>
          <option value="sold">Sold</option>
          <option value="delisted">Delisted</option>
        </select>
      </div>
      <div style={{ overflowX: 'auto' }}>
      <Table>
        <thead><tr>
          <Th>ID</Th><Th>PID</Th><Th>Title</Th><Th>Type</Th><Th>Price</Th><Th>Seller</Th><Th>Status</Th><Th>Images</Th><Th>Created</Th><Th>Actions</Th>
        </tr></thead>
        <tbody>
          {items.map(i => (
            <tr key={i.id}>
              <Td>{i.id}</Td><Td style={{ fontFamily: 'monospace', fontSize: 11 }}>{i.pid}</Td>
              <Td style={{ fontWeight: 700, maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{i.title}</Td>
              <Td>{i.type}</Td><Td style={{ fontWeight: 700 }}>{i.price}</Td>
              <Td style={{ fontSize: 12 }}>{i.sellerName} ({i.sellerUid})</Td>
              <Td><span style={{ padding: '2px 8px', borderRadius: 99, fontSize: 11, fontWeight: 700, background: statusColors[i.status] + '22', color: statusColors[i.status], border: `1px solid ${statusColors[i.status]}44` }}>{i.status}</span></Td>
              <Td>{i.images?.length || 0} pics</Td>
              <Td style={{ fontSize: 11 }}>{i.createdAt?.slice(0, 10)}</Td>
              <Td>
                <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                  <select onChange={e => updateStatus(i.id, e.target.value)} value={i.status} style={{ fontSize: 11, padding: '2px 4px', borderRadius: 4, border: '1px solid #333', background: '#1a1a2e', color: '#e0e0e0' }}>
                    <option value="active">Active</option>
                    <option value="sold">Sold</option>
                    <option value="delisted">Delisted</option>
                  </select>
                  <button onClick={() => delItem(i.id)} style={styles.dangerBtn}>Del</button>
                </div>
              </Td>
            </tr>
          ))}
        </tbody>
      </Table>
      </div>
      <Pagination page={page} total={total} limit={limit} onPage={setPage} />
    </div>
  );
}

// ── Reviews Panel ──
function ReviewsPanel({ token }) {
  const [reviews, setReviews] = useState([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const limit = 20;

  const fetchReviews = useCallback(() => {
    fetch(`/api/admin/reviews?page=${page}&limit=${limit}`, { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.json()).then(d => { setReviews(d.reviews); setTotal(d.total); });
  }, [token, page]);

  useEffect(() => { fetchReviews(); }, [fetchReviews]);

  const delReview = async (id) => {
    if (!confirm('Delete this review?')) return;
    await fetch(`/api/admin/reviews/${id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
    fetchReviews();
  };

  return (
    <div>
      <h2 style={styles.sectionTitle}>Reviews ({total})</h2>
      <Table>
        <thead><tr>
          <Th>ID</Th><Th>Seller</Th><Th>Reviewer</Th><Th>Rating</Th><Th>Comment</Th><Th>Date</Th><Th>Actions</Th>
        </tr></thead>
        <tbody>
          {reviews.map(r => (
            <tr key={r.id}>
              <Td>{r.id}</Td><Td>{r.seller_name}</Td><Td>{r.reviewer_name}</Td>
              <Td>{'★'.repeat(r.rating)}{'☆'.repeat(5 - r.rating)}</Td>
              <Td style={{ maxWidth: 300, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.comment}</Td>
              <Td style={{ fontSize: 11 }}>{r.created_at?.slice(0, 10)}</Td>
              <Td><button onClick={() => delReview(r.id)} style={styles.dangerBtn}>Del</button></Td>
            </tr>
          ))}
        </tbody>
      </Table>
      <Pagination page={page} total={total} limit={limit} onPage={setPage} />
    </div>
  );
}

// ── History Panel ──
function HistoryPanel({ token }) {
  const [tab, setTab] = useState('price');
  const [data, setData] = useState([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const limit = 50;

  useEffect(() => {
    const ep = tab === 'price' ? 'price-history' : 'edit-history';
    fetch(`/api/admin/${ep}?page=${page}&limit=${limit}`, { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.json()).then(d => { setData(d.history); setTotal(d.total); });
  }, [token, tab, page]);

  return (
    <div>
      <h2 style={styles.sectionTitle}>History ({total})</h2>
      <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
        {['price', 'edit'].map(t => (
          <button key={t} onClick={() => { setTab(t); setPage(1); }} style={{ ...styles.tabBtn, ...(tab === t ? styles.tabActive : {}) }}>
            {t === 'price' ? 'Price History' : 'Edit History'}
          </button>
        ))}
      </div>
      <div style={{ overflowX: 'auto' }}>
      <Table>
        <thead><tr>
          <Th>ID</Th><Th>Item</Th>
          {tab === 'price' ? <><Th>Old Price</Th><Th>New Price</Th></> : <><Th>Field</Th><Th>Old Value</Th><Th>New Value</Th></>}
          <Th>Date</Th>
        </tr></thead>
        <tbody>
          {data.map(h => (
            <tr key={h.id}>
              <Td>{h.id}</Td>
              <Td style={{ fontSize: 12 }}>{h.item_title} <span style={{ color: '#888', fontFamily: 'monospace' }}>{h.item_pid}</span></Td>
              {tab === 'price' ? (
                <><Td style={{ textDecoration: 'line-through', color: '#888' }}>{h.old_price}</Td><Td style={{ fontWeight: 700, color: '#10b981' }}>{h.new_price}</Td></>
              ) : (
                <><Td>{h.field_name}</Td><Td style={{ maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{h.old_value}</Td><Td style={{ maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{h.new_value}</Td></>
              )}
              <Td style={{ fontSize: 11 }}>{h.changed_at?.slice(0, 16)}</Td>
            </tr>
          ))}
        </tbody>
      </Table>
      </div>
      <Pagination page={page} total={total} limit={limit} onPage={setPage} />
    </div>
  );
}

// ── Usage Panel ──
function UsagePanel({ token }) {
  const [usage, setUsage] = useState([]);
  const [days, setDays] = useState(30);
  useEffect(() => {
    fetch(`/api/admin/usage?days=${days}`, { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.json()).then(d => setUsage(d.usage));
  }, [token, days]);

  const maxViews = Math.max(...usage.map(u => u.views), 1);
  const maxPosts = Math.max(...usage.map(u => u.posts), 1);

  return (
    <div>
      <h2 style={styles.sectionTitle}>Daily Usage</h2>
      <div style={{ marginBottom: 16 }}>
        <select value={days} onChange={e => setDays(Number(e.target.value))} style={styles.select}>
          <option value={7}>Last 7 days</option>
          <option value={30}>Last 30 days</option>
          <option value={90}>Last 90 days</option>
        </select>
      </div>
      <div style={{ overflowX: 'auto' }}>
      <Table>
        <thead><tr>
          <Th>Date</Th><Th>Views</Th><Th>Posts</Th>
        </tr></thead>
        <tbody>
          {usage.map(u => (
            <tr key={u.usage_date}>
              <Td>{u.usage_date}</Td>
              <Td>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <div style={{ flex: 1, height: 6, background: '#222', borderRadius: 3, overflow: 'hidden' }}>
                    <div style={{ width: `${(u.views / maxViews) * 100}%`, height: '100%', background: '#06b6d4', borderRadius: 3 }} />
                  </div>
                  <span style={{ fontSize: 12, minWidth: 30 }}>{u.views}</span>
                </div>
              </Td>
              <Td>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <div style={{ flex: 1, height: 6, background: '#222', borderRadius: 3, overflow: 'hidden' }}>
                    <div style={{ width: `${(u.posts / maxPosts) * 100}%`, height: '100%', background: '#84cc16', borderRadius: 3 }} />
                  </div>
                  <span style={{ fontSize: 12, minWidth: 30 }}>{u.posts}</span>
                </div>
              </Td>
            </tr>
          ))}
        </tbody>
      </Table>
      </div>
    </div>
  );
}

// ── IPs Panel ──
function IpsPanel({ token }) {
  const [ips, setIps] = useState([]);
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState({});
  const [editing, setEditing] = useState(null); // slug being edited, or 'new'
  const [newRow, setNewRow] = useState({ slug: '', domain: '', nameEn: '', nameZh: '', nameVi: '', aliases: '' });
  const [editRow, setEditRow] = useState({ slug: '', domain: '', nameEn: '', nameZh: '', nameVi: '', aliases: '' });
  const [charForm, setCharForm] = useState({ slug: '', nameEn: '', nameZh: '', nameVi: '', aliases: '' });
  const [showCharForm, setShowCharForm] = useState(null);
  const [editChar, setEditChar] = useState(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const fetchIps = useCallback(() => {
    fetch('/api/admin/ips', { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.json()).then(d => setIps(d.ips || []));
  }, [token]);

  useEffect(() => { fetchIps(); }, []);

  const DOMAINS = [
    { key: 'kpop', label: 'K-Pop', color: '#ec4899' },
    { key: 'vpop', label: 'V-Pop', color: '#f59e0b' },
    { key: 'anime', label: 'Anime', color: '#3b82f6' },
    { key: 'game', label: 'Game', color: '#10b981' },
    { key: 'vtuber', label: 'VTuber', color: '#8b5cf6' },
  ];
  const domainMap = Object.fromEntries(DOMAINS.map(d => [d.key, d]));

  const q = query.toLowerCase().trim();
  const filtered = !q ? ips : ips.filter(ip =>
    ip.slug.toLowerCase().includes(q) ||
    ip.nameEn.toLowerCase().includes(q) ||
    (ip.nameZh || '').toLowerCase().includes(q) ||
    (ip.nameVi || '').toLowerCase().includes(q) ||
    (ip.aliases || []).some(a => a.toLowerCase().includes(q))
  );

  const toggleChars = (slug) => setExpanded(p => ({ ...p, [slug]: !p[slug] }));

  const startNew = () => {
    setEditing('new');
    setNewRow({ slug: '', domain: '', nameEn: '', nameZh: '', nameVi: '', aliases: '' });
    setError('');
  };

  const startEdit = (ip) => {
    setEditing(ip.slug);
    setEditRow({ slug: ip.slug, domain: ip.domain, nameEn: ip.nameEn, nameZh: ip.nameZh, nameVi: ip.nameVi, aliases: (ip.aliases || []).join(', ') });
    setError('');
  };

  const cancelEdit = () => { setEditing(null); setError(''); };

  const saveNew = async () => {
    if (!newRow.slug || !newRow.nameEn) { setError('Slug and Name EN are required'); return; }
    setSaving(true);
    const aliasesArr = newRow.aliases.split(',').map(s => s.trim()).filter(Boolean);
    try {
      const r = await fetch('/api/admin/ips', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ slug: newRow.slug, domain: newRow.domain, nameEn: newRow.nameEn, nameZh: newRow.nameZh, nameVi: newRow.nameVi, aliases: aliasesArr }),
      });
      const d = await r.json();
      if (!r.ok) { setError(d.error); setSaving(false); return; }
      setEditing(null); fetchIps();
    } catch { setError('Network error'); }
    setSaving(false);
  };

  const saveEdit = async () => {
    if (!editRow.nameEn) { setError('Name EN is required'); return; }
    setSaving(true);
    const aliasesArr = editRow.aliases.split(',').map(s => s.trim()).filter(Boolean);
    try {
      const r = await fetch(`/api/admin/ips/${encodeURIComponent(editing)}`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ domain: editRow.domain, nameEn: editRow.nameEn, nameZh: editRow.nameZh, nameVi: editRow.nameVi, aliases: aliasesArr, newSlug: editRow.slug !== editing ? editRow.slug : undefined }),
      });
      const d = await r.json();
      if (!r.ok) { setError(d.error); setSaving(false); return; }
      setEditing(null); fetchIps();
    } catch { setError('Network error'); }
    setSaving(false);
  };

  const deleteIp = async (slug) => {
    if (!confirm(`Delete IP "${slug}" and all its characters?`)) return;
    await fetch(`/api/admin/ips/${encodeURIComponent(slug)}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
    fetchIps();
  };

  const resetCharForm = () => { setCharForm({ slug: '', nameEn: '', nameZh: '', nameVi: '', aliases: '' }); setEditChar(null); setError(''); };

  const saveChar = async (e) => {
    e.preventDefault();
    setError('');
    const ipSlug = showCharForm;
    const aliasesArr = charForm.aliases.split(',').map(s => s.trim()).filter(Boolean);
    const payload = { nameEn: charForm.nameEn, nameZh: charForm.nameZh, nameVi: charForm.nameVi, aliases: aliasesArr };
    try {
      let r;
      if (editChar) {
        payload.newSlug = charForm.slug !== editChar.slug ? charForm.slug : undefined;
        r = await fetch(`/api/admin/ips/${encodeURIComponent(ipSlug)}/characters/${encodeURIComponent(editChar.slug)}`, {
          method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify(payload),
        });
      } else {
        payload.slug = charForm.slug;
        r = await fetch(`/api/admin/ips/${encodeURIComponent(ipSlug)}/characters`, {
          method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify(payload),
        });
      }
      const d = await r.json();
      if (!r.ok) { setError(d.error); return; }
      setShowCharForm(null); resetCharForm(); fetchIps();
    } catch { setError('Network error'); }
  };

  const deleteChar = async (ipSlug, charSlug) => {
    if (!confirm(`Delete character "${charSlug}"?`)) return;
    await fetch(`/api/admin/ips/${encodeURIComponent(ipSlug)}/characters/${encodeURIComponent(charSlug)}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
    fetchIps();
  };

  const tdStyle = { padding: '8px 10px', verticalAlign: 'middle', fontSize: 12 };
  const inputSmall = {
    padding: '5px 8px', borderRadius: 6, border: '1px solid rgba(255,255,255,0.1)',
    background: 'rgba(255,255,255,0.04)', color: '#fff', fontSize: 12, width: '100%', boxSizing: 'border-box', outline: 'none',
  };
  const selectSmall = { ...inputSmall, cursor: 'pointer' };

  const handleNewRowKey = (e) => {
    if (e.key === 'Enter' && e.ctrlKey) saveNew();
  };

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
        <h2 style={{ ...styles.sectionTitle, marginBottom: 0, flex: 1 }}>IPs / Works ({ips.length})</h2>
        <div style={{ position: 'relative' }}>
          <span style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: '#666', fontSize: 12, zIndex: 1 }}>&#128269;</span>
          <input value={query} onChange={e => setQuery(e.target.value)}
            placeholder="Filter..."
            style={{ padding: '7px 12px 7px 28px', borderRadius: 8, border: '1px solid rgba(255,255,255,0.1)', background: 'rgba(255,255,255,0.04)', color: '#fff', fontSize: 12, width: 180, outline: 'none' }}
          />
        </div>
      </div>

      {/* Domain suggestions */}
      <datalist id="domain-list-edit">
        {DOMAINS.map(d => <option key={d.key} value={d.key}>{d.label}</option>)}
      </datalist>
      <datalist id="domain-list-new">
        {DOMAINS.map(d => <option key={d.key} value={d.key}>{d.label}</option>)}
      </datalist>

      {/* ── Table ── */}
      <div style={{ overflowX: 'auto' }}>
        <table style={{
          width: '100%', borderCollapse: 'collapse', fontSize: 12,
          background: 'rgba(255,255,255,0.02)', borderRadius: 12, overflow: 'hidden',
        }}>
          <thead>
            <tr style={{
              background: 'rgba(255,255,255,0.04)', borderBottom: '1px solid rgba(255,255,255,0.08)',
              position: 'sticky', top: 0, zIndex: 1,
            }}>
              <th style={{ ...tdStyle, width: 90, textAlign: 'left', color: '#888', fontWeight: 700, fontSize: 10, textTransform: 'uppercase' }}>Domain</th>
              <th style={{ ...tdStyle, width: 120, textAlign: 'left', color: '#888', fontWeight: 700, fontSize: 10, textTransform: 'uppercase' }}>Slug</th>
              <th style={{ ...tdStyle, width: 130, textAlign: 'left', color: '#888', fontWeight: 700, fontSize: 10, textTransform: 'uppercase' }}>Name EN</th>
              <th style={{ ...tdStyle, width: 100, textAlign: 'left', color: '#888', fontWeight: 700, fontSize: 10, textTransform: 'uppercase' }}>Name ZH</th>
              <th style={{ ...tdStyle, width: 100, textAlign: 'left', color: '#888', fontWeight: 700, fontSize: 10, textTransform: 'uppercase' }}>Name VI</th>
              <th style={{ ...tdStyle, textAlign: 'left', color: '#888', fontWeight: 700, fontSize: 10, textTransform: 'uppercase' }}>Aliases</th>
              <th style={{ ...tdStyle, width: 60, textAlign: 'center', color: '#888', fontWeight: 700, fontSize: 10, textTransform: 'uppercase' }}>Chars</th>
              <th style={{ ...tdStyle, width: 100, textAlign: 'center', color: '#888', fontWeight: 700, fontSize: 10, textTransform: 'uppercase' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map(ip => {
              const isOpen = expanded[ip.slug] || false;
              const isEditing = editing === ip.slug;
              const row = isEditing ? editRow : ip;
              const dInfo = domainMap[ip.domain];
              return (
                <React.Fragment key={ip.slug}>
                  <tr style={{
                    borderBottom: '1px solid rgba(255,255,255,0.03)',
                    background: isEditing ? 'rgba(139,92,246,0.06)' : 'transparent',
                  }}>
                    {/* Domain */}
                    <td style={tdStyle}>
                      {isEditing ? (
                        <input value={editRow.domain} onChange={e => setEditRow({ ...editRow, domain: e.target.value })} style={inputSmall} placeholder="key" list="domain-list-edit" />
                      ) : (
                        dInfo ? <span style={{ padding: '2px 8px', borderRadius: 99, fontSize: 10, fontWeight: 700, background: `${dInfo.color}18`, color: dInfo.color }}>{dInfo.label}</span> : (ip.domain ? <code style={{ fontSize: 10, color: '#888' }}>{ip.domain}</code> : <span style={{ color: '#555' }}>--</span>)
                      )}
                    </td>
                    {/* Slug */}
                    <td style={tdStyle}>
                      {isEditing ? (
                        <input value={editRow.slug} onChange={e => setEditRow({ ...editRow, slug: e.target.value })} style={inputSmall} placeholder="slug" />
                      ) : (
                        <code style={{ fontSize: 11, color: '#888', background: 'rgba(255,255,255,0.03)', padding: '2px 6px', borderRadius: 4 }}>{ip.slug}</code>
                      )}
                    </td>
                    {/* Name EN */}
                    <td style={tdStyle}>
                      {isEditing ? (
                        <input value={editRow.nameEn} onChange={e => setEditRow({ ...editRow, nameEn: e.target.value })} style={inputSmall} placeholder="required" />
                      ) : (
                        <span style={{ color: '#fff', fontWeight: 600 }}>{ip.nameEn}</span>
                      )}
                    </td>
                    {/* Name ZH */}
                    <td style={tdStyle}>
                      {isEditing ? (
                        <input value={editRow.nameZh} onChange={e => setEditRow({ ...editRow, nameZh: e.target.value })} style={inputSmall} placeholder="optional" />
                      ) : (
                        <span style={{ color: ip.nameZh ? '#ccc' : '#444' }}>{ip.nameZh || '--'}</span>
                      )}
                    </td>
                    {/* Name VI */}
                    <td style={tdStyle}>
                      {isEditing ? (
                        <input value={editRow.nameVi} onChange={e => setEditRow({ ...editRow, nameVi: e.target.value })} style={inputSmall} placeholder="optional" />
                      ) : (
                        <span style={{ color: ip.nameVi ? '#ccc' : '#444' }}>{ip.nameVi || '--'}</span>
                      )}
                    </td>
                    {/* Aliases */}
                    <td style={tdStyle}>
                      {isEditing ? (
                        <input value={editRow.aliases} onChange={e => setEditRow({ ...editRow, aliases: e.target.value })} style={inputSmall} placeholder="comma, separated" />
                      ) : (
                        <div style={{ display: 'flex', gap: 3, flexWrap: 'wrap' }}>
                          {(ip.aliases || []).length === 0 ? (
                            <span style={{ color: '#444' }}>--</span>
                          ) : (
                            (ip.aliases || []).map((a, i) => (
                              <span key={i} style={{ fontSize: 10, color: '#aaa', background: 'rgba(139,92,246,0.06)', padding: '1px 6px', borderRadius: 99 }}>{a}</span>
                            ))
                          )}
                        </div>
                      )}
                    </td>
                    {/* Characters count */}
                    <td style={{ ...tdStyle, textAlign: 'center' }}>
                      <button onClick={() => toggleChars(ip.slug)} style={{
                        padding: '2px 10px', borderRadius: 99, border: '1px solid rgba(255,255,255,0.08)',
                        background: isOpen ? 'rgba(255,255,255,0.06)' : 'transparent',
                        color: isOpen ? '#fff' : '#888', fontSize: 11, cursor: 'pointer', fontWeight: 600,
                      }}>
                        {ip.characters.length}
                      </button>
                    </td>
                    {/* Actions */}
                    <td style={{ ...tdStyle, textAlign: 'center' }}>
                      <div style={{ display: 'flex', gap: 4, justifyContent: 'center' }}>
                        {isEditing ? (
                          <>
                            <button onClick={saveEdit} disabled={saving} style={{
                              padding: '4px 10px', borderRadius: 5, border: 'none', background: '#7c3aed', color: '#fff', fontSize: 11, fontWeight: 600, cursor: 'pointer',
                            }}>{saving ? '...' : 'Save'}</button>
                            <button onClick={cancelEdit} style={{
                              padding: '4px 10px', borderRadius: 5, border: '1px solid rgba(255,255,255,0.1)', background: 'transparent', color: '#888', fontSize: 11, cursor: 'pointer',
                            }}>Cancel</button>
                          </>
                        ) : (
                          <>
                            <button onClick={() => startEdit(ip)} style={{
                              padding: '4px 10px', borderRadius: 5, border: '1px solid rgba(255,255,255,0.1)', background: 'rgba(255,255,255,0.03)', color: '#aaa', fontSize: 11, cursor: 'pointer',
                            }}>Edit</button>
                            <button onClick={() => deleteIp(ip.slug)} style={{ ...styles.dangerBtn, padding: '4px 8px', fontSize: 11 }}>Del</button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>

                  {/* Characters sub-rows */}
                  {isOpen && (
                    <tr>
                      <td colSpan={8} style={{ padding: '0 10px 10px 20px', background: 'rgba(255,255,255,0.01)' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 0 4px' }}>
                          <span style={{ fontSize: 11, color: '#888', fontWeight: 600 }}>Characters</span>
                          <button onClick={() => { resetCharForm(); setShowCharForm(ip.slug); }}
                            style={{ padding: '3px 10px', borderRadius: 5, border: '1px solid rgba(16,185,129,0.3)', background: 'rgba(16,185,129,0.08)', color: '#10b981', fontSize: 10, fontWeight: 600, cursor: 'pointer' }}>
                            + Add
                          </button>
                        </div>
                        {ip.characters.length === 0 ? (
                          <div style={{ color: '#555', fontSize: 11, padding: '6px 0' }}>No characters yet.</div>
                        ) : (
                          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                            <thead>
                              <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.03)' }}>
                                <th style={{ ...tdStyle, fontSize: 10, color: '#666', width: 120 }}>Slug</th>
                                <th style={{ ...tdStyle, fontSize: 10, color: '#666', width: 120 }}>Name EN</th>
                                <th style={{ ...tdStyle, fontSize: 10, color: '#666', width: 100 }}>Name ZH</th>
                                <th style={{ ...tdStyle, fontSize: 10, color: '#666', width: 100 }}>Name VI</th>
                                <th style={{ ...tdStyle, fontSize: 10, color: '#666' }}>Aliases</th>
                                <th style={{ ...tdStyle, fontSize: 10, color: '#666', width: 80, textAlign: 'center' }}>Actions</th>
                              </tr>
                            </thead>
                            <tbody>
                              {ip.characters.map(ch => (
                                <tr key={ch.slug} style={{ borderBottom: '1px solid rgba(255,255,255,0.01)' }}>
                                  <td style={tdStyle}><code style={{ fontSize: 10, color: '#888', background: 'rgba(255,255,255,0.02)', padding: '2px 5px', borderRadius: 3 }}>{ch.slug}</code></td>
                                  <td style={tdStyle}><span style={{ color: '#ddd', fontWeight: 600 }}>{ch.nameEn}</span></td>
                                  <td style={tdStyle}><span style={{ color: ch.nameZh ? '#bbb' : '#444' }}>{ch.nameZh || '--'}</span></td>
                                  <td style={tdStyle}><span style={{ color: ch.nameVi ? '#bbb' : '#444' }}>{ch.nameVi || '--'}</span></td>
                                  <td style={tdStyle}>
                                    <div style={{ display: 'flex', gap: 3, flexWrap: 'wrap' }}>
                                      {(ch.aliases || []).length === 0 ? <span style={{ color: '#444' }}>--</span> : (ch.aliases || []).map((a, i) => (
                                        <span key={i} style={{ fontSize: 9, color: '#888', background: 'rgba(139,92,246,0.05)', padding: '1px 5px', borderRadius: 99 }}>{a}</span>
                                      ))}
                                    </div>
                                  </td>
                                  <td style={{ ...tdStyle, textAlign: 'center' }}>
                                    <div style={{ display: 'flex', gap: 3, justifyContent: 'center' }}>
                                      <button onClick={() => { setEditChar({ slug: ch.slug, ipSlug: ip.slug, ...ch }); setCharForm({ slug: ch.slug, nameEn: ch.nameEn, nameZh: ch.nameZh, nameVi: ch.nameVi, aliases: (ch.aliases || []).join(', ') }); setShowCharForm(ip.slug); }}
                                        style={{ padding: '2px 8px', borderRadius: 4, border: '1px solid rgba(255,255,255,0.06)', background: 'transparent', color: '#888', fontSize: 10, cursor: 'pointer' }}>Edit</button>
                                      <button onClick={() => deleteChar(ip.slug, ch.slug)}
                                        style={{ padding: '2px 8px', borderRadius: 4, border: '1px solid rgba(255,68,68,0.15)', background: 'rgba(255,68,68,0.04)', color: '#ff6666', fontSize: 10, cursor: 'pointer' }}>Del</button>
                                    </div>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        )}
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              );
            })}

            {/* ── New Row (always at bottom) ── */}
            <tr style={{ borderTop: '2px solid rgba(255,255,255,0.08)', background: 'rgba(16,185,129,0.03)' }}>
              <td style={tdStyle}>
                <input value={newRow.domain} onChange={e => setNewRow({ ...newRow, domain: e.target.value })} onKeyDown={handleNewRowKey} style={inputSmall} placeholder="key" list="domain-list-new" />
              </td>
              <td style={tdStyle}>
                <input value={newRow.slug} onChange={e => setNewRow({ ...newRow, slug: e.target.value })} onKeyDown={handleNewRowKey} style={inputSmall} placeholder="slug *" />
              </td>
              <td style={tdStyle}>
                <input value={newRow.nameEn} onChange={e => setNewRow({ ...newRow, nameEn: e.target.value })} onKeyDown={handleNewRowKey} style={inputSmall} placeholder="name *" />
              </td>
              <td style={tdStyle}>
                <input value={newRow.nameZh} onChange={e => setNewRow({ ...newRow, nameZh: e.target.value })} onKeyDown={handleNewRowKey} style={{ ...inputSmall, color: '#aaa' }} placeholder="可选" />
              </td>
              <td style={tdStyle}>
                <input value={newRow.nameVi} onChange={e => setNewRow({ ...newRow, nameVi: e.target.value })} onKeyDown={handleNewRowKey} style={{ ...inputSmall, color: '#aaa' }} placeholder="optional" />
              </td>
              <td style={tdStyle}>
                <input value={newRow.aliases} onChange={e => setNewRow({ ...newRow, aliases: e.target.value })} onKeyDown={handleNewRowKey} style={{ ...inputSmall, color: '#aaa' }} placeholder="逗号分隔" />
              </td>
              <td style={{ ...tdStyle, textAlign: 'center', color: '#444' }}>--</td>
              <td style={{ ...tdStyle, textAlign: 'center' }}>
                <button onClick={saveNew} disabled={saving} style={{
                  padding: '5px 14px', borderRadius: 6, border: 'none', background: '#10b981', color: '#fff', fontSize: 11, fontWeight: 700, cursor: 'pointer',
                }}>{saving ? '...' : 'Add'}</button>
              </td>
            </tr>
            {error && (
              <tr>
                <td colSpan={8} style={{ padding: '8px 10px', color: '#ff4444', fontSize: 11 }}>{error}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {filtered.length === 0 && ips.length > 0 && (
        <div style={{ textAlign: 'center', padding: 24, color: '#666', fontSize: 12 }}>No IPs match the filter.</div>
      )}

      {ips.length === 0 && (
        <div style={{ textAlign: 'center', padding: 40, color: '#888' }}>No IPs yet. Use the row below to add.</div>
      )}

      {/* Character Form Modal */}
      {showCharForm && (
        <div style={modalOverlay} onClick={() => setShowCharForm(null)}>
          <div style={modalCard} onClick={e => e.stopPropagation()}>
            <h3 style={{ margin: '0 0 16px 0', color: '#fff', fontSize: 16 }}>{editChar ? 'Edit Character' : `Add Character to "${showCharForm}"`}</h3>
            <form onSubmit={saveChar} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <label style={labelStyle}>Slug <span style={{ color: '#ff4444' }}>*</span>
                <input value={charForm.slug} onChange={e => setCharForm({ ...charForm, slug: e.target.value })} style={styles.input} required placeholder="e.g. jisoo" />
              </label>
              <label style={labelStyle}>Name (EN) <span style={{ color: '#ff4444' }}>*</span>
                <input value={charForm.nameEn} onChange={e => setCharForm({ ...charForm, nameEn: e.target.value })} style={styles.input} required placeholder="e.g. Jisoo" />
              </label>
              <label style={labelStyle}>Name (ZH) <input value={charForm.nameZh} onChange={e => setCharForm({ ...charForm, nameZh: e.target.value })} style={styles.input} placeholder="e.g. 智秀" /></label>
              <label style={labelStyle}>Name (VI) <input value={charForm.nameVi} onChange={e => setCharForm({ ...charForm, nameVi: e.target.value })} style={styles.input} /></label>
              <label style={labelStyle}>Aliases (comma separated)
                <input value={charForm.aliases} onChange={e => setCharForm({ ...charForm, aliases: e.target.value })} style={styles.input} placeholder="e.g. Jisoo, 지수" />
              </label>
              {error && <div style={styles.error}>{error}</div>}
              <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                <button type="submit" style={{ ...styles.btn, flex: 1, padding: '10px', fontSize: 14 }}>Save</button>
                <button type="button" onClick={() => setShowCharForm(null)} style={{ ...styles.logoutBtn, flex: 1, marginLeft: 0 }}>Cancel</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Tags Panel ──
function TagsPanel({ token }) {
  const [tags, setTags] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [editTag, setEditTag] = useState(null);
  const [form, setForm] = useState({ slug: '', group: '', nameEn: '', synonyms: '' });
  const [error, setError] = useState('');
  const [expanded, setExpanded] = useState({});

  const fetchTags = useCallback(() => {
    fetch('/api/admin/tags', { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.json()).then(d => setTags(d.tags || []));
  }, [token]);

  useEffect(() => { fetchTags(); }, [fetchTags]);

  const resetForm = () => {
    setForm({ slug: '', group: '', nameEn: '', synonyms: '' });
    setEditTag(null);
    setError('');
  };

  const openCreate = () => {
    resetForm();
    setShowForm(true);
  };

  const openEdit = (tag) => {
    setEditTag(tag);
    setForm({
      slug: tag.slug,
      group: tag.group,
      nameEn: tag.nameEn,
      synonyms: (tag.synonyms || []).join(', '),
    });
    setShowForm(true);
  };

  const saveTag = async (e) => {
    e.preventDefault();
    setError('');
    const synonymsArr = form.synonyms.split(',').map(s => s.trim()).filter(Boolean);
    const payload = {
      group: form.group,
      nameEn: form.nameEn,
      synonyms: synonymsArr,
    };

    try {
      if (editTag) {
        payload.newSlug = form.slug !== editTag.slug ? form.slug : undefined;
        const r = await fetch(`/api/admin/tags/${encodeURIComponent(editTag.slug)}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify(payload),
        });
        const d = await r.json();
        if (!r.ok) { setError(d.error); return; }
      } else {
        payload.slug = form.slug;
        const r = await fetch('/api/admin/tags', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify(payload),
        });
        const d = await r.json();
        if (!r.ok) { setError(d.error); return; }
      }
      setShowForm(false);
      resetForm();
      fetchTags();
    } catch (err) {
      setError('Network error');
    }
  };

  const deleteTag = async (slug) => {
    if (!confirm(`Delete tag "${slug}"? This will also remove it from all items.`)) return;
    await fetch(`/api/admin/tags/${encodeURIComponent(slug)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    fetchTags();
  };

  const toggleGroup = (g) => setExpanded(prev => ({ ...prev, [g]: !prev[g] }));

  const TAG_GROUPS = [
    { key: 'type', label: '类型 (Type)', color: '#8b5cf6' },
    { key: 'scene', label: '场景 (Scene)', color: '#3b82f6' },
    { key: 'rarity', label: '稀有度 (Rarity)', color: '#f59e0b' },
    { key: 'culture', label: '文化 (Culture)', color: '#10b981' },
    { key: 'state', label: '状态 (State)', color: '#ec4899' },
  ];

  const tagsByGroup = {};
  for (const t of tags) {
    const g = t.group || 'other';
    if (!tagsByGroup[g]) tagsByGroup[g] = [];
    tagsByGroup[g].push(t);
  }

  const groupOrder = [...TAG_GROUPS.map(g => g.key), 'other'];
  const sortedGroups = groupOrder.filter(g => tagsByGroup[g]);

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
        <h2 style={styles.sectionTitle}>Tags ({tags.length})</h2>
        <button onClick={openCreate} style={{ ...styles.btn, padding: '8px 20px', fontSize: 13, width: 'auto' }}>+ Add Tag</button>
      </div>

      {/* Form Modal */}
      {showForm && (
        <div style={modalOverlay} onClick={() => setShowForm(false)}>
          <div style={modalCard} onClick={e => e.stopPropagation()}>
            <h3 style={{ margin: '0 0 16px 0', color: '#fff', fontSize: 16 }}>{editTag ? 'Edit Tag' : 'New Tag'}</h3>
            <form onSubmit={saveTag} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <label style={labelStyle}>
                Group <span style={{ color: '#ff4444' }}>*</span>
                <select value={form.group} onChange={e => setForm({ ...form, group: e.target.value })} style={styles.input} required>
                  <option value="">-- Select group --</option>
                  {TAG_GROUPS.map(g => <option key={g.key} value={g.key}>{g.label}</option>)}
                </select>
              </label>
              <label style={labelStyle}>
                Slug <span style={{ color: '#ff4444' }}>*</span>
                <input
                  value={form.slug}
                  onChange={e => setForm({ ...form, slug: e.target.value })}
                  style={styles.input} required
                  placeholder="e.g. official, limited-edition"
                />
              </label>
              <label style={labelStyle}>
                Name (English) <span style={{ color: '#ff4444' }}>*</span>
                <input
                  value={form.nameEn}
                  onChange={e => setForm({ ...form, nameEn: e.target.value })}
                  style={styles.input} required
                  placeholder="e.g. Official, Limited Edition"
                />
              </label>
              <label style={labelStyle}>
                Synonyms (comma separated)
                <input
                  value={form.synonyms}
                  onChange={e => setForm({ ...form, synonyms: e.target.value })}
                  style={styles.input}
                  placeholder="e.g. 官方, 正版, chính hãng"
                />
              </label>
              {error && <div style={styles.error}>{error}</div>}
              <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                <button type="submit" style={{ ...styles.btn, flex: 1, padding: '10px', fontSize: 14 }}>Save</button>
                <button type="button" onClick={() => setShowForm(false)} style={{ ...styles.logoutBtn, flex: 1, marginLeft: 0 }}>Cancel</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Tag List grouped by group */}
      {sortedGroups.map(groupKey => {
        const groupInfo = TAG_GROUPS.find(g => g.key === groupKey) || { key: groupKey, label: groupKey, color: '#6b7280' };
        const groupTags = tagsByGroup[groupKey];
        const isOpen = expanded[groupKey] !== false; // default open
        return (
          <div key={groupKey} style={{ marginBottom: 16, ...styles.card, padding: 0, overflow: 'hidden' }}>
            <div
              onClick={() => toggleGroup(groupKey)}
              style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                padding: '14px 18px', cursor: 'pointer',
                background: `${groupInfo.color}11`, borderBottom: isOpen ? '1px solid rgba(255,255,255,0.06)' : 'none',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ width: 8, height: 8, borderRadius: '50%', background: groupInfo.color }} />
                <span style={{ fontWeight: 700, color: '#fff', fontSize: 14 }}>{groupInfo.label}</span>
                <span style={{ color: '#888', fontSize: 12, background: 'rgba(255,255,255,0.06)', padding: '2px 8px', borderRadius: 99 }}>
                  {groupTags.length} tags
                </span>
              </div>
              <span style={{ color: '#888', fontSize: 16, transition: 'transform 0.2s', transform: isOpen ? 'rotate(90deg)' : 'rotate(0)' }}>&#9654;</span>
            </div>
            {isOpen && (
              <div style={{ padding: '8px 0' }}>
                {groupTags.map(tag => (
                  <div key={tag.slug} style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                    padding: '10px 18px',
                    borderBottom: '1px solid rgba(255,255,255,0.02)',
                  }}>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: 600, color: '#fff', fontSize: 13 }}>{tag.nameEn}</div>
                      <div style={{ display: 'flex', gap: 8, marginTop: 4, flexWrap: 'wrap' }}>
                        <code style={{ fontSize: 11, color: '#888', background: 'rgba(255,255,255,0.04)', padding: '1px 6px', borderRadius: 4 }}>{tag.slug}</code>
                        {(tag.synonyms || []).map((s, i) => (
                          <span key={i} style={{ fontSize: 11, color: '#aaa', background: 'rgba(255,0,144,0.08)', padding: '1px 8px', borderRadius: 99 }}>
                            {s}
                          </span>
                        ))}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button onClick={() => openEdit(tag)} style={{
                        padding: '4px 12px', borderRadius: 6, border: '1px solid rgba(255,255,255,0.1)',
                        background: 'rgba(255,255,255,0.04)', color: '#aaa', fontSize: 11, fontWeight: 600, cursor: 'pointer',
                      }}>Edit</button>
                      <button onClick={() => deleteTag(tag.slug)} style={styles.dangerBtn}>Del</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}

      {sortedGroups.length === 0 && (
        <div style={{ textAlign: 'center', padding: 40, color: '#888' }}>No tags yet. Click "+ Add Tag" to create one.</div>
      )}
    </div>
  );
}

// ── Reusable Components ──
function Table({ children }) {
  return <table style={styles.table}>{children}</table>;
}
function Th({ children, style: s }) {
  return <th style={{ ...styles.th, ...s }}>{children}</th>;
}
function Td({ children, style: s }) {
  return <td style={{ ...styles.td, ...s }}>{children}</td>;
}

function Pagination({ page, total, limit, onPage }) {
  const totalPages = Math.ceil(total / limit);
  if (totalPages <= 1) return null;
  return (
    <div style={{ display: 'flex', justifyContent: 'center', gap: 8, marginTop: 16, alignItems: 'center' }}>
      <button disabled={page <= 1} onClick={() => onPage(page - 1)} style={styles.pageBtn}>&laquo; Prev</button>
      <span style={{ fontSize: 13, color: '#aaa' }}>Page {page} / {totalPages}</span>
      <button disabled={page >= totalPages} onClick={() => onPage(page + 1)} style={styles.pageBtn}>Next &raquo;</button>
    </div>
  );
}

// ── Styles ──
const styles = {
  loginPage: {
    minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center',
    background: 'linear-gradient(135deg, #0a0a1a 0%, #1a0a2e 50%, #0a1628 100%)',
  },
  loginCard: {
    background: 'rgba(255,255,255,0.04)', backdropFilter: 'blur(20px)',
    border: '1px solid rgba(255,255,255,0.08)', borderRadius: 20, padding: '40px 36px',
    width: 360, maxWidth: '90vw',
  },
  loginTitle: {
    fontSize: 22, fontWeight: 800, color: '#fff', marginBottom: 28, textAlign: 'center',
    letterSpacing: '-0.02em',
  },
  form: { display: 'flex', flexDirection: 'column', gap: 14 },
  input: {
    padding: '12px 16px', borderRadius: 12, border: '1px solid rgba(255,255,255,0.12)',
    background: 'rgba(255,255,255,0.06)', color: '#fff', fontSize: 14, outline: 'none',
  },
  btn: {
    padding: '12px', borderRadius: 12, border: 'none',
    background: 'linear-gradient(135deg, #ff0080, #8b5cf6)', color: '#fff',
    fontSize: 15, fontWeight: 700, cursor: 'pointer',
  },
  error: { color: '#ff4444', fontSize: 13, textAlign: 'center' },
  container: {
    minHeight: '100vh', background: '#0a0a12', color: '#e0e0e0', fontFamily: '-apple-system,BlinkMacSystemFont,sans-serif',
  },
  header: {
    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
    padding: '14px 24px', background: 'rgba(255,255,255,0.03)',
    borderBottom: '1px solid rgba(255,255,255,0.06)', flexWrap: 'wrap', gap: 12,
  },
  brand: { fontSize: 16, fontWeight: 800, color: '#ff0080', letterSpacing: '-0.02em' },
  tabBtn: {
    padding: '6px 14px', borderRadius: 8, border: '1px solid transparent',
    background: 'transparent', color: '#999', fontSize: 13, fontWeight: 600,
    cursor: 'pointer', transition: 'all 0.15s',
  },
  tabActive: {
    background: 'rgba(255,0,144,0.15)', color: '#ff0080',
    border: '1px solid rgba(255,0,144,0.25)',
  },
  logoutBtn: {
    padding: '6px 14px', borderRadius: 8, border: '1px solid rgba(255,255,255,0.1)',
    background: 'rgba(255,255,255,0.05)', color: '#aaa', fontSize: 12, fontWeight: 600,
    cursor: 'pointer', marginLeft: 8,
  },
  main: { padding: '24px', maxWidth: 1400, margin: '0 auto' },
  sectionTitle: { fontSize: 20, fontWeight: 800, marginBottom: 20, color: '#fff' },
  cardGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(180px,1fr))', gap: 14 },
  card: {
    background: 'rgba(255,255,255,0.03)', borderRadius: 14, padding: 18,
    border: '1px solid rgba(255,255,255,0.06)',
  },
  cardValue: { fontSize: 32, fontWeight: 800, color: '#fff' },
  cardLabel: { fontSize: 12, color: '#888', marginTop: 4, textTransform: 'uppercase', letterSpacing: '0.05em' },
  searchInput: {
    padding: '8px 14px', borderRadius: 10, border: '1px solid rgba(255,255,255,0.1)',
    background: 'rgba(255,255,255,0.04)', color: '#fff', fontSize: 13, outline: 'none',
    minWidth: 200,
  },
  select: {
    padding: '8px 12px', borderRadius: 10, border: '1px solid rgba(255,255,255,0.1)',
    background: 'rgba(255,255,255,0.04)', color: '#fff', fontSize: 13, outline: 'none',
  },
  table: {
    width: '100%', borderCollapse: 'collapse', fontSize: 13,
    background: 'rgba(255,255,255,0.02)', borderRadius: 12, overflow: 'hidden',
  },
  th: {
    padding: '10px 12px', textAlign: 'left', fontWeight: 700, color: '#888',
    borderBottom: '1px solid rgba(255,255,255,0.06)', fontSize: 11,
    textTransform: 'uppercase', letterSpacing: '0.05em',
  },
  td: {
    padding: '10px 12px', borderBottom: '1px solid rgba(255,255,255,0.03)',
    color: '#ccc',
  },
  dangerBtn: {
    padding: '3px 10px', borderRadius: 6, border: '1px solid rgba(255,68,68,0.3)',
    background: 'rgba(255,68,68,0.1)', color: '#ff4444', fontSize: 11, fontWeight: 600,
    cursor: 'pointer',
  },
  pageBtn: {
    padding: '6px 14px', borderRadius: 8, border: '1px solid rgba(255,255,255,0.1)',
    background: 'rgba(255,255,255,0.05)', color: '#aaa', fontSize: 12, fontWeight: 600,
    cursor: 'pointer',
  },
  detailGrid: {
    display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(200px,1fr))',
    gap: 8, fontSize: 13, lineHeight: 1.8,
  },
};

const modalOverlay = {
  position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
  background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(4px)',
  display: 'flex', alignItems: 'center', justifyContent: 'center',
  zIndex: 1000,
};

const modalCard = {
  background: '#1a1a2e', borderRadius: 16, padding: '28px 24px',
  border: '1px solid rgba(255,255,255,0.08)',
  width: 420, maxWidth: '90vw', maxHeight: '80vh', overflowY: 'auto',
};

const labelStyle = {
  display: 'flex', flexDirection: 'column', gap: 4,
  fontSize: 12, color: '#888', fontWeight: 600,
  textTransform: 'uppercase', letterSpacing: '0.05em',
};

export default AdminPage;
