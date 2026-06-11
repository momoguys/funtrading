import React, { useState, useRef, useCallback, useEffect, Suspense, lazy } from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import R from './i18n';
import { AuthProvider, useAuth } from './utils/AuthContext';
import { api } from './utils/api';
import { validate, required, isPrice } from './utils/validate';
import AppHeader from './components/Header';
import Footer from './components/Footer';

// Lazy-loaded page components — only loaded when navigated to
const HomePage = lazy(() => import('./components/HomePage'));
const ItemPage = lazy(() => import('./components/ItemPage'));
const SellerPage = lazy(() => import('./components/SellerPage'));
const ProfilePage = lazy(() => import('./components/ProfilePage'));
const AuthPage = lazy(() => import('./components/AuthPage'));
const PostPage = lazy(() => import('./components/PostPage'));
const ArchivePage = lazy(() => import('./components/ArchivePage'));

// Shared loading skeleton for lazy pages
const PageLoader = () => (
  <div style={{
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    height: '60vh', color: 'var(--t3)', fontSize: 14, flexDirection: 'column', gap: 12,
  }}>
    <div style={{
      width: 32, height: 32, border: '3px solid rgba(255,255,255,0.06)',
      borderTopColor: 'var(--pink)', borderRadius: '50%',
      animation: 'spin 0.7s linear infinite',
    }} />
    Loading...
  </div>
);

/* ── Price Edit Modal ── */
function PriceEditModal({ item, tx, onClose, onSaved }) {
  const rawPrice = String(item.price || '').replace(/[^0-9.]/g, '');
  const [price, setPrice] = useState(rawPrice);
  const [currency, setCurrency] = useState(item.currency && ['VND', 'NT$', 'USD'].indexOf(item.currency) >= 0 ? ['VND', 'NT$', 'USD'].indexOf(item.currency) : 0);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    setError('');
    const pr = validate(price, [required, isPrice], tx);
    if (!pr.valid) { setError(pr.error); return; }
    try {
      setSaving(true);
      const cur = tx.curr[currency];
      const priceStr = currency === 0 ? `${price} ${cur}` : `${cur}${price}`;
      const data = await api.updateItem(item.id, {
        price: priceStr,
        currency: cur,
        priceValue: parseFloat(price) || 0,
      });
      onSaved && onSaved(data.item);
      onClose();
      window.location.reload();
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)', padding: '20px', animation: 'fadeIn 0.25s cubic-bezier(0.33, 1, 0.68, 1)' }} onClick={onClose}>
      <div style={{ background: '#1a1a1e', border: '1px solid var(--bd)', borderRadius: '20px', padding: '28px 24px', maxWidth: '380px', width: '100%', animation: 'scaleIn 0.3s cubic-bezier(0.33, 1, 0.68, 1)' }} onClick={(e) => e.stopPropagation()}>
        <div style={{ fontSize: '18px', fontWeight: '800', marginBottom: '20px' }}>{tx.editPriceTitle}</div>
        <div style={{ marginBottom: '14px' }}>
          <label style={{ display: 'block', fontSize: '11px', fontWeight: '700', color: 'var(--t2)', marginBottom: '7px', letterSpacing: '0.06em', textTransform: 'uppercase' }}>{tx.editPriceLabel}</label>
          <div style={{ display: 'flex', gap: '8px' }}>
            <select value={currency} onChange={(e) => setCurrency(+e.target.value)} style={{ padding: '10px', background: 'var(--s2)', border: '1px solid var(--bd)', borderRadius: '10px', fontSize: '14px', color: 'var(--t1)', outline: 'none', fontFamily: 'inherit', cursor: 'pointer' }}>
              {tx.curr.map((c, i) => <option key={i} value={i}>{c}</option>)}
            </select>
            <input value={price} onChange={(e) => setPrice(e.target.value)} type="text" inputMode="decimal" placeholder={tx.pricePh} style={{ flex: 1, padding: '10px 12px', background: 'var(--s2)', border: `1px solid ${error ? 'rgba(220,38,38,0.5)' : 'var(--bd)'}`, borderRadius: '10px', fontSize: '14px', color: 'var(--t1)', outline: 'none', fontFamily: 'inherit' }} />
          </div>
          {error && <div style={{ fontSize: '11px', color: '#fca5a5', marginTop: '6px' }}>{error}</div>}
        </div>
        <div style={{ fontSize: '11px', color: 'var(--t3)', marginBottom: '16px' }}>{tx.price || 'Giá hiện tại'}: {item.price}</div>
        <div style={{ display: 'flex', gap: '8px' }}>
          <button onClick={onClose} style={{ flex: 1, padding: '11px', background: 'rgba(255,255,255,0.06)', border: '1px solid var(--bd)', borderRadius: '11px', color: 'var(--t2)', fontSize: '13px', fontWeight: '600', cursor: 'pointer' }}>{tx.cancel || 'Cancel'}</button>
          <button onClick={handleSave} disabled={saving} style={{ flex: 1, padding: '11px', background: 'var(--pink)', border: 'none', borderRadius: '11px', color: '#fff', fontSize: '13px', fontWeight: '700', cursor: 'pointer', opacity: saving ? 0.6 : 1 }}>{saving ? '...' : tx.editPriceBtn}</button>
        </div>
      </div>
    </div>
  );
}

/* ── Description Edit Modal ── */
function DescEditModal({ item, tx, onClose, onSaved }) {
  const [desc, setDesc] = useState(item.desc || '');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    setError('');
    if (!desc.trim()) { setError(tx.valRequired); return; }
    try {
      setSaving(true);
      const data = await api.updateItem(item.id, { desc: desc.trim() });
      onSaved && onSaved(data.item);
      onClose();
      window.location.reload();
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)', padding: '20px', animation: 'fadeIn 0.25s cubic-bezier(0.33, 1, 0.68, 1)' }} onClick={onClose}>
      <div style={{ background: '#1a1a1e', border: '1px solid var(--bd)', borderRadius: '20px', padding: '28px 24px', maxWidth: '420px', width: '100%', animation: 'scaleIn 0.3s cubic-bezier(0.33, 1, 0.68, 1)' }} onClick={(e) => e.stopPropagation()}>
        <div style={{ fontSize: '18px', fontWeight: '800', marginBottom: '20px' }}>{tx.editDescTitle}</div>
        <div style={{ marginBottom: '14px' }}>
          <label style={{ display: 'block', fontSize: '11px', fontWeight: '700', color: 'var(--t2)', marginBottom: '7px', letterSpacing: '0.06em', textTransform: 'uppercase' }}>{tx.editDescLabel}</label>
          <textarea value={desc} onChange={(e) => setError('') || setDesc(e.target.value)} rows={5} maxLength={1000} style={{ width: '100%', padding: '10px 12px', background: 'var(--s2)', border: `1px solid ${error ? 'rgba(220,38,38,0.5)' : 'var(--bd)'}`, borderRadius: '10px', fontSize: '14px', color: 'var(--t1)', outline: 'none', fontFamily: 'inherit', resize: 'vertical', boxSizing: 'border-box' }} />
          {error && <div style={{ fontSize: '11px', color: '#fca5a5', marginTop: '6px' }}>{error}</div>}
        </div>
        <div style={{ display: 'flex', gap: '8px' }}>
          <button onClick={onClose} style={{ flex: 1, padding: '11px', background: 'rgba(255,255,255,0.06)', border: '1px solid var(--bd)', borderRadius: '11px', color: 'var(--t2)', fontSize: '13px', fontWeight: '600', cursor: 'pointer' }}>{tx.cancel || 'Cancel'}</button>
          <button onClick={handleSave} disabled={saving} style={{ flex: 1, padding: '11px', background: 'var(--pink)', border: 'none', borderRadius: '11px', color: '#fff', fontSize: '13px', fontWeight: '700', cursor: 'pointer', opacity: saving ? 0.6 : 1 }}>{saving ? '...' : tx.editDescBtn}</button>
        </div>
      </div>
    </div>
  );
}

/* ── Delist Modal ── */
function DelistModal({ item, tx, onClose, onDelisted }) {
  const [reason, setReason] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [confirmed, setConfirmed] = useState(false);

  const handleDelist = async () => {
    if (!confirmed) return;
    try {
      setSaving(true);
      setError('');
      const data = await api.updateItemStatus(item.id, 'delisted', tx.delistReasons[reason]);
      onDelisted && onDelisted(data.item);
      onClose();
      window.location.reload();
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)', padding: '20px', animation: 'fadeIn 0.25s cubic-bezier(0.33, 1, 0.68, 1)' }} onClick={onClose}>
      <div style={{ background: '#1a1a1e', border: '1px solid var(--bd)', borderRadius: '20px', padding: '28px 24px', maxWidth: '380px', width: '100%', animation: 'scaleIn 0.3s cubic-bezier(0.33, 1, 0.68, 1)' }} onClick={(e) => e.stopPropagation()}>
        <div style={{ fontSize: '18px', fontWeight: '800', marginBottom: '6px' }}>{tx.delistTitle}</div>
        <div style={{ fontSize: '13px', color: 'var(--t3)', marginBottom: '16px' }}>{item.title}</div>

        {/* ⚠️ Warning — cannot be restored */}
        <div style={{
          fontSize: '13px', color: '#f59e0b', marginBottom: '18px',
          padding: '12px 14px', background: 'rgba(245,158,11,0.08)',
          border: '1px solid rgba(245,158,11,0.2)', borderRadius: '10px',
          display: 'flex', alignItems: 'flex-start', gap: '8px', lineHeight: 1.5,
        }}>
          <span style={{ fontSize: '16px', flexShrink: 0 }}>⚠️</span>
          {tx.delistedCannotRestore || 'Delisted items cannot be restored.'}
        </div>

        <div style={{ marginBottom: '16px' }}>
          <label style={{ display: 'block', fontSize: '11px', fontWeight: '700', color: 'var(--t2)', marginBottom: '9px', letterSpacing: '0.06em', textTransform: 'uppercase' }}>{tx.delistReasonLabel}</label>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {tx.delistReasons.map((r, i) => (
              <button key={i} onClick={() => setReason(i)} style={{
                padding: '10px 14px', textAlign: 'left',
                background: reason === i ? 'rgba(255,0,144,0.12)' : 'var(--s2)',
                border: `1.5px solid ${reason === i ? 'var(--pink)' : 'var(--bd)'}`,
                borderRadius: '10px', fontSize: '13px', fontWeight: reason === i ? '700' : '500',
                color: reason === i ? 'var(--pink)' : 'var(--t2)', cursor: 'pointer', transition: 'all 0.15s'
              }}>{r}</button>
            ))}
          </div>
        </div>

        {/* Confirmation checkbox */}
        <label style={{
          display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '16px',
          cursor: 'pointer', padding: '10px 14px',
          background: confirmed ? 'rgba(220,38,38,0.06)' : 'rgba(255,255,255,0.03)',
          border: `1.5px solid ${confirmed ? 'rgba(220,38,38,0.3)' : 'rgba(255,255,255,0.08)'}`,
          borderRadius: '10px', transition: 'all 0.2s',
        }}>
          <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)}
            style={{ width: '16px', height: '16px', accentColor: '#dc2626', cursor: 'pointer', flexShrink: 0 }} />
          <span style={{ fontSize: '13px', color: confirmed ? '#ff8f9a' : 'var(--t3)', transition: 'color 0.2s', userSelect: 'none' }}>
            {tx.delistCheckbox || 'I understand this action cannot be undone.'}
          </span>
        </label>

        {error && <div style={{ fontSize: '12px', color: '#fca5a5', marginBottom: '12px', padding: '8px 12px', background: 'rgba(220,38,38,0.1)', borderRadius: '8px' }}>{error}</div>}
        <div style={{ display: 'flex', gap: '8px' }}>
          <button onClick={onClose} style={{ flex: 1, padding: '11px', background: 'rgba(255,255,255,0.06)', border: '1px solid var(--bd)', borderRadius: '11px', color: 'var(--t2)', fontSize: '13px', fontWeight: '600', cursor: 'pointer' }}>{tx.cancel || 'Cancel'}</button>
          <button onClick={handleDelist} disabled={saving || !confirmed} style={{ flex: 1, padding: '11px', background: '#dc2626', border: 'none', borderRadius: '11px', color: '#fff', fontSize: '13px', fontWeight: '700', cursor: confirmed && !saving ? 'pointer' : 'not-allowed', opacity: confirmed && !saving ? 1 : 0.4 }}>{saving ? '...' : tx.delistBtn}</button>
        </div>
      </div>
    </div>
  );
}

/* ── App ── */
function App() {
  const { user } = useAuth();
  const [page, setPage] = useState('home');
  const [lang, setLang] = useState(() => {
    try {
      const saved = localStorage.getItem('ft_lang');
      if (saved) return saved;
      const nav = navigator.language || '';
      if (/^vi\b/i.test(nav)) return 'vi';
      if (/^zh\b/i.test(nav)) return 'zh';
      return 'en';
    } catch { return 'vi'; }
  });
  const [selItem, setSelItem] = useState(null);
  const [selSeller, setSelSeller] = useState(null);
  const [prevPage, setPrevPage] = useState('home');
  const [search, setSearch] = useState('');
  const [editItem, setEditItem] = useState(null);
  const [delistItem, setDelistItem] = useState(null);
  const [descEditItem, setDescEditItem] = useState(null);
  const [favIds, setFavIds] = useState([]);
  const [categories, setCategories] = useState([]);
  const [ips, setIps] = useState([]);
  const [tagDefs, setTagDefs] = useState([]);
  const tx = R[lang];

  // Load seed data (categories, IPs, tags) on mount
  useEffect(() => {
    api.getCategories().then(d => setCategories(d.categories || [])).catch(() => {});
    api.getIps().then(d => setIps(d.ips || [])).catch(() => {});
    api.getTags().then(d => setTagDefs(d.tags || [])).catch(() => {});
  }, []);

  const pushPage = useCallback((p, state = null) => {
    setPrevPage(page);
    setPage(p);
    if (p === 'home') setSearch('');
    window.history.pushState({ page: p, ...state }, '', `#${p}`);
  }, [page]);

  const replacePage = useCallback((p) => {
    setPage(p);
    window.history.replaceState({ page: p }, '', `#${p}`);
  }, []);

  // Guard protected pages: redirect to auth if not logged in
  useEffect(() => {
    if (!user && (page === 'item' || page === 'post')) {
      replacePage('auth');
    }
  }, [user, page]);

  // Persist language preference
  useEffect(() => {
    try { localStorage.setItem('ft_lang', lang); } catch {}
  }, [lang]);

  // Handle browser back/forward
  useEffect(() => {
    const onPop = (e) => {
      if (e.state && e.state.page) {
        setPage(e.state.page);
        if (e.state.item) setSelItem(e.state.item);
        if (e.state.seller) setSelSeller(e.state.seller);
      } else {
        setPage('home');
      }
    };
    window.addEventListener('popstate', onPop);
    // Init history entry for home
    if (!window.history.state || !window.history.state.page) {
      window.history.replaceState({ page: 'home' }, '', '#home');
    }
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // Load favorites when user is logged in
  useEffect(() => {
    if (user) {
      api.getFavorites().then(d => setFavIds(d.favorites || [])).catch(() => {});
    } else {
      setFavIds([]);
    }
  }, [user]);

  const toggleFav = useCallback(async (itemId) => {
    if (!user) return;
    try {
      if (favIds.includes(itemId)) {
        await api.removeFavorite(itemId);
        setFavIds(prev => prev.filter(id => id !== itemId));
      } else {
        await api.addFavorite(itemId);
        setFavIds(prev => [...prev, itemId]);
      }
    } catch (e) {
      console.error('Toggle favorite failed:', e);
    }
  }, [user, favIds]);

  const nav = (p) => {
    if (p === 'post' && !user) { pushPage('auth'); return; }
    pushPage(p);
  };
  const openItem = (item) => {
    if (!user) { pushPage('auth'); return; }
    setSelItem(item);
    pushPage('item', { item });
  };
  const openSeller = (seller) => { setSelSeller(seller); pushPage('seller', { seller }); };
  const goBack = () => { window.history.back(); };

  const handleEditItem = useCallback((item) => setEditItem(item), []);
  const handleDelistItem = useCallback((item) => setDelistItem(item), []);
  const handleDescEditItem = useCallback((item) => setDescEditItem(item), []);
  const handleItemSaved = useCallback((updated) => { setSelItem(updated); }, []);
  const handleItemDelisted = useCallback((updated) => { setSelItem(updated); }, []);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', overflow: 'hidden' }}>
      <AppHeader page={page} setPage={nav} lang={lang} setLang={setLang} tx={tx} search={search} onSearch={setSearch} />
      <div style={{ flex: 1, overflowY: 'auto' }}>
        <Suspense fallback={<PageLoader />}>
        {page === 'home'    && <HomePage    lang={lang} tx={tx} onView={openItem} onViewSeller={openSeller} onEditItem={handleEditItem} onDelistItem={handleDelistItem} onDescEdit={handleDescEditItem} search={search} onSearch={setSearch} onPost={() => nav('post')} favIds={favIds} onToggleFav={toggleFav} categories={categories} ips={ips} tagDefs={tagDefs} />}
        {page === 'item'    && selItem      && <ItemPage    item={selItem} tx={tx} onBack={goBack} onViewSeller={openSeller} onView={openItem} onEditItem={handleEditItem} onDelistItem={handleDelistItem} onDescEdit={handleDescEditItem} favIds={favIds} onToggleFav={toggleFav} ips={ips} categories={categories} tagDefs={tagDefs} lang={lang} />}
        {page === 'seller'  && selSeller    && <SellerPage  seller={selSeller} tx={tx} onBack={goBack} onView={openItem} />}
        {page === 'post'    && <PostPage    lang={lang} tx={tx} onViewBrowse={() => nav('home')} categories={categories} ips={ips} tagDefs={tagDefs} />}
        {page === 'profile' && <ProfilePage lang={lang} tx={tx} onEditItem={handleEditItem} onDelistItem={handleDelistItem} onView={openItem} onGoHome={() => replacePage('home')} />}
        {page === 'archive' && <ArchivePage tx={tx} onView={openItem} />}
        {page === 'auth'    && <AuthPage    lang={lang} tx={tx} setPage={nav} />}
        </Suspense>
      </div>
      {/* Footer — fixed position, show/hide on scroll */}
      <Footer tx={tx} />
      {editItem && <PriceEditModal item={editItem} tx={tx} onClose={() => setEditItem(null)} onSaved={handleItemSaved} />}
      {delistItem && <DelistModal item={delistItem} tx={tx} onClose={() => setDelistItem(null)} onDelisted={handleItemDelisted} />}
      {descEditItem && <DescEditModal item={descEditItem} tx={tx} onClose={() => setDescEditItem(null)} onSaved={handleItemSaved} />}
    </div>
  );
}

/* ── Root ── */
function Root() {
  return (
    <AuthProvider>
      <App />
    </AuthProvider>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(<Root />);
