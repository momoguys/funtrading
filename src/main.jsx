import React, { useState, useRef, useCallback, useEffect, Suspense, lazy } from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import R from './i18n';
import { AuthProvider, useAuth } from './utils/AuthContext';
import { api } from './utils/api';
import { validate, required, isPrice } from './utils/validate';
import AppHeader from './components/Header';
import Footer from './components/Footer';
import ErrorBoundary from './components/ErrorBoundary';
import ChatFAB from './components/ChatFAB';
import { useMedia } from './utils/useMedia';

// Lazy-loaded page components - only loaded when navigated to
const HomePage = lazy(() => import('./components/HomePage'));
const ItemPage = lazy(() => import('./components/ItemPage'));
const SellerPage = lazy(() => import('./components/SellerPage'));
const ProfilePage = lazy(() => import('./components/ProfilePage'));
const AuthPage = lazy(() => import('./components/AuthPage'));
const PostPage = lazy(() => import('./components/PostPage'));
const ArchivePage = lazy(() => import('./components/ArchivePage'));
const TermsPage = lazy(() => import('./components/TermsPage'));
const PrivacyPage = lazy(() => import('./components/PrivacyPage'));
const VersionHistoryPage = lazy(() => import('./components/VersionHistoryPage'));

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
  // Robust currency index resolution: map item.currency to tx.curr index (0=₫, 1=NT$, 2=USD)
  const initialCurrency = (() => {
    const cur = item.currency || '';
    // Direct match against tx.curr array
    const idx = (tx.curr || ['₫', 'NT$', 'USD']).indexOf(cur);
    if (idx >= 0) return idx;
    // Fallback: normalize common variants
    if (cur === '₫' || cur === 'VND') return 0;
    if (cur === 'NT$' || cur === 'TWD') return 1;
    if (cur === 'USD' || cur === '$') return 2;
    return 0;
  })();
  const [currency, setCurrency] = useState(initialCurrency);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  // Combo (group) items state
  const isCombo = !!item.groupId;
  const [groupItems, setGroupItems] = useState([]);
  const [groupPrices, setGroupPrices] = useState({});
  const [groupCurrencies, setGroupCurrencies] = useState({});
  const [groupLoading, setGroupLoading] = useState(false);

  useEffect(() => {
    if (!isCombo) return;
    setGroupLoading(true);
    api.getItemGroup(item.id).then((d) => {
      const items = d.items || [];
      setGroupItems(items);
      const prices = {};
      const curs = {};
      for (const gi of items) {
        prices[gi.id] = String(gi.price || '').replace(/[^0-9.]/g, '');
        const cur = gi.currency || '';
        let idx = (tx.curr || ['₫', 'NT$', 'USD']).indexOf(cur);
        if (idx < 0) {
          if (cur === '₫' || cur === 'VND') idx = 0;
          else if (cur === 'NT$' || cur === 'TWD') idx = 1;
          else if (cur === 'USD' || cur === '$') idx = 2;
          else idx = 0;
        }
        curs[gi.id] = idx;
      }
      setGroupPrices(prices);
      setGroupCurrencies(curs);
    }).catch(() => {}).finally(() => setGroupLoading(false));
  }, [isCombo, item.id]);

  const handleSave = async () => {
    setError('');
    if (isCombo) {
      // Save all combo items
      try {
        setSaving(true);
        const savedItems = [];
        for (const gi of groupItems) {
          const p = groupPrices[gi.id] || '';
          if (!p && p !== '0') continue;
          const ci = groupCurrencies[gi.id] || 0;
          const cur = tx.curr[ci];
          const priceStr = ci === 0 ? `${p} ${cur}` : `${cur}${p}`;
          const data = await api.updateItem(gi.id, {
            price: priceStr,
            currency: cur,
            priceValue: parseFloat(p) || 0,
          });
          if (data.item) savedItems.push(data.item);
        }
        onSaved && onSaved(savedItems[0]);
        onClose();
      } catch (e) {
        setError(e.message);
      } finally {
        setSaving(false);
      }
      return;
    }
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
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)', padding: '20px', animation: 'fadeIn 0.25s cubic-bezier(0.33, 1, 0.68, 1)' }} onClick={onClose}>
      <div style={{ background: '#1a1a1e', border: '1px solid var(--bd)', borderRadius: '20px', padding: '28px 24px', maxWidth: isCombo ? '460px' : '380px', width: '100%', maxHeight: '85vh', overflowY: 'auto', animation: 'scaleIn 0.3s cubic-bezier(0.33, 1, 0.68, 1)' }} onClick={(e) => e.stopPropagation()}>
        <div style={{ fontSize: '18px', fontWeight: '800', marginBottom: '20px' }}>{tx.editPriceTitle}{isCombo ? (tx.comboItems ? ` · ${tx.comboItems}` : ' · Combo') : ''}</div>
        {isCombo ? (
          groupLoading ? (
            <div style={{ padding: '20px', textAlign: 'center', color: 'var(--t3)', fontSize: '13px' }}>...</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {groupItems.map((gi, idx) => (
                <div key={gi.id} style={{ padding: '12px', background: 'var(--s2)', border: '1px solid var(--bd)', borderRadius: '12px' }}>
                  <div style={{ fontSize: '12px', fontWeight: '700', color: 'var(--t1)', marginBottom: '8px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    <span style={{ color: 'var(--t3)', marginRight: '6px' }}>#{idx + 1}</span>{gi.title}
                  </div>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <select value={groupCurrencies[gi.id] || 0} onChange={(e) => setGroupCurrencies(prev => ({ ...prev, [gi.id]: +e.target.value }))} style={{ padding: '8px', background: 'var(--s1)', border: '1px solid var(--bd)', borderRadius: '8px', fontSize: '13px', color: 'var(--t1)', outline: 'none', fontFamily: 'inherit', cursor: 'pointer' }}>
                      {tx.curr.map((c, i) => <option key={i} value={i}>{c}</option>)}
                    </select>
                    <input value={groupPrices[gi.id] || ''} onChange={(e) => setGroupPrices(prev => ({ ...prev, [gi.id]: e.target.value }))} type="text" inputMode="decimal" placeholder={tx.pricePh} style={{ flex: 1, padding: '8px 10px', background: 'var(--s1)', border: '1px solid var(--bd)', borderRadius: '8px', fontSize: '13px', color: 'var(--t1)', outline: 'none', fontFamily: 'inherit' }} />
                  </div>
                </div>
              ))}
              {error && <div style={{ fontSize: '11px', color: '#fca5a5' }}>{error}</div>}
            </div>
          )
        ) : (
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
        )}
        {!isCombo && <div style={{ fontSize: '11px', color: 'var(--t3)', marginBottom: '16px' }}>{tx.price || 'Giá hiện tại'}: {item.price}</div>}
        <div style={{ display: 'flex', gap: '8px', marginTop: '16px' }}>
          <button onClick={onClose} style={{ flex: 1, padding: '11px', background: 'rgba(255,255,255,0.06)', border: '1px solid var(--bd)', borderRadius: '12px', color: 'var(--t2)', fontSize: '13px', fontWeight: '600', cursor: 'pointer' }}>{tx.cancel || 'Cancel'}</button>
          <button onClick={handleSave} disabled={saving || (isCombo && groupLoading)} style={{ flex: 1, padding: '11px', background: 'var(--pink)', border: 'none', borderRadius: '12px', color: '#fff', fontSize: '13px', fontWeight: '700', cursor: 'pointer', opacity: (saving || (isCombo && groupLoading)) ? 0.6 : 1 }}>{saving ? '...' : tx.editPriceBtn}</button>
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
          <textarea value={desc} onChange={(e) => setError('') || setDesc(e.target.value)} rows={6} maxLength={1000} style={{ width: '100%', padding: '10px 12px', background: 'var(--s2)', border: `1px solid ${error ? 'rgba(220,38,38,0.5)' : 'var(--bd)'}`, borderRadius: '10px', fontSize: '14px', color: 'var(--t1)', outline: 'none', fontFamily: 'inherit', resize: 'vertical', boxSizing: 'border-box' }} />
          {error && <div style={{ fontSize: '11px', color: '#fca5a5', marginTop: '6px' }}>{error}</div>}
        </div>
        <div style={{ display: 'flex', gap: '8px' }}>
          <button onClick={onClose} style={{ flex: 1, padding: '11px', background: 'rgba(255,255,255,0.06)', border: '1px solid var(--bd)', borderRadius: '12px', color: 'var(--t2)', fontSize: '13px', fontWeight: '600', cursor: 'pointer' }}>{tx.cancel || 'Cancel'}</button>
          <button onClick={handleSave} disabled={saving} style={{ flex: 1, padding: '11px', background: 'var(--pink)', border: 'none', borderRadius: '12px', color: '#fff', fontSize: '13px', fontWeight: '700', cursor: 'pointer', opacity: saving ? 0.6 : 1 }}>{saving ? '...' : tx.editDescBtn}</button>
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

        {/* ⚠️ Warning - cannot be restored */}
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
          <button onClick={onClose} style={{ flex: 1, padding: '11px', background: 'rgba(255,255,255,0.06)', border: '1px solid var(--bd)', borderRadius: '12px', color: 'var(--t2)', fontSize: '13px', fontWeight: '600', cursor: 'pointer' }}>{tx.cancel || 'Cancel'}</button>
          <button onClick={handleDelist} disabled={saving || !confirmed} style={{ flex: 1, padding: '11px', background: '#dc2626', border: 'none', borderRadius: '12px', color: '#fff', fontSize: '13px', fontWeight: '700', cursor: confirmed && !saving ? 'pointer' : 'not-allowed', opacity: confirmed && !saving ? 1 : 0.4 }}>{saving ? '...' : tx.delistBtn}</button>
        </div>
      </div>
    </div>
  );
}

/* ── App ── */
function App() {
  const { user } = useAuth();
  const isMobile = useMedia('(max-width: 768px)');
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
  const [homeRefreshSignal, setHomeRefreshSignal] = useState(0);
  const [prevPage, setPrevPage] = useState('home');
  const [search, setSearch] = useState('');
  const [editItem, setEditItem] = useState(null);
  const [delistItem, setDelistItem] = useState(null);
  const [descEditItem, setDescEditItem] = useState(null);
  const [favIds, setFavIds] = useState([]);
  const [categories, setCategories] = useState([]);
  const [ips, setIps] = useState([]);
  const [tagDefs, setTagDefs] = useState([]);
  const [pendingShareCode, setPendingShareCode] = useState(null); // share code waiting for login
  const [homeTagFilter, setHomeTagFilter] = useState(null); // tag slug for direct nav from item detail
  const tx = R[lang];
  const scrollContainerRef = useRef(null);
  const scrollPositions = useRef({});
  const pageRef = useRef(page);
  useEffect(() => { pageRef.current = page; }, [page]);

  const saveScroll = useCallback(() => {
    if (scrollContainerRef.current) {
      scrollPositions.current[page] = scrollContainerRef.current.scrollTop;
    }
  }, [page]);

  // Restore scroll position when page changes
  useEffect(() => {
    if (!scrollContainerRef.current) return;
    const saved = scrollPositions.current[page];
    if (saved !== undefined && saved > 0) {
      // Double rAF ensures DOM is fully laid out
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          if (scrollContainerRef.current) {
            scrollContainerRef.current.scrollTop = saved;
          }
        });
      });
    } else {
      scrollContainerRef.current.scrollTop = 0;
    }
  }, [page]);

  // Load seed data (categories, IPs, tags) on mount
  useEffect(() => {
    api.getCategories().then(d => setCategories(d.categories || [])).catch(() => {});
    api.getIps().then(d => setIps(d.ips || [])).catch(() => {});
    api.getTags().then(d => setTagDefs(d.tags || [])).catch(() => {});
  }, []);

  // Build hash string for an item: #item/s/SHARECODE (encrypted, unguessable)
  const itemHash = useCallback((item) => {
    if (item.shareCode) return `item/s/${item.shareCode}`;
    return `item`;
  }, []);

  const pushPage = useCallback((p, state = null) => {
    saveScroll();
    setPrevPage(page);
    setPage(p);
    if (p === 'home') setSearch('');
    const hash = p === 'item' && state && state.item ? `#${itemHash(state.item)}` : `#${p}`;
    window.history.pushState({ page: p, ...state }, '', hash);
  }, [page, saveScroll, itemHash]);

  // Parse a direct-link hash like #item/s/SHARECODE
  const parseItemHash = useCallback((hash) => {
    const m = hash.match(/^#item\/s\/([a-zA-Z0-9]+)$/);
    if (!m) return null;
    return { code: m[1] };
  }, []);

  // Resolve direct link: fetch item by share_code, then navigate
  const resolveDirectLink = useCallback(async (parsed) => {
    try {
      const result = await api.getItemByCode(parsed.code);
      if (result && result.item) {
        setSelItem(result.item);
        if (!user) {
          // Not logged in: set pending state, show auth page, update URL
          setPendingShareCode(parsed.code);
          setPage('auth');
          window.history.replaceState({ page: 'auth' }, '', `#auth`);
        } else {
          setPage('item');
          window.history.replaceState({ page: 'item', item: result.item }, '', `#${itemHash(result.item)}`);
        }
      } else {
        setPage('home');
      }
    } catch (e) {
      console.error('Direct link resolve failed:', e);
      setPage('home');
    }
  }, [itemHash, user]);

  const replacePage = useCallback((p) => {
    setPage(p);
    window.history.replaceState({ page: p }, '', `#${p}`);
  }, []);

  // Guard protected pages: redirect to auth if not logged in
  // Skip guard when pendingShareCode is set (user clicked a share link, waiting for login)
  useEffect(() => {
    if (pendingShareCode) return; // don't guard while resolving share link
    if (!user && (page === 'item' || page === 'post')) {
      replacePage('auth');
    }
  }, [user, page, pendingShareCode]);

  // After login: if there's a pending share link, resolve it and go to item page
  useEffect(() => {
    if (user && pendingShareCode) {
      setPendingShareCode(null);
      api.getItemByCode(pendingShareCode).then(result => {
        if (result && result.item) {
          setSelItem(result.item);
          setPage('item');
          window.history.replaceState({ page: 'item', item: result.item }, '', `#${itemHash(result.item)}`);
        } else {
          setPage('home');
        }
      }).catch(() => setPage('home'));
    }
  }, [user, pendingShareCode, itemHash]);

  // Persist language preference
  useEffect(() => {
    try { localStorage.setItem('ft_lang', lang); } catch {}
  }, [lang]);

  // Handle browser back/forward and initial direct-link resolution
  useEffect(() => {
    // Check for direct link on initial mount
    const parsed = parseItemHash(window.location.hash);
    if (parsed) {
      resolveDirectLink(parsed).catch(e => {
        console.error('Direct link resolve failed:', e);
        setPage('home');
      });
    }

    const onPop = (e) => {
      // Save scroll using ref to avoid stale closure
      if (scrollContainerRef.current) {
        scrollPositions.current[pageRef.current] = scrollContainerRef.current.scrollTop;
      }
      if (e.state && e.state.page) {
        setPage(e.state.page);
        if (e.state.item) setSelItem(e.state.item);
        if (e.state.seller) setSelSeller(e.state.seller);
      } else {
        setPage('home');
      }
    };
    window.addEventListener('popstate', onPop);
    // Init history entry — skip if direct link already handled
    if (!parsed && (!window.history.state || !window.history.state.page)) {
      window.history.replaceState({ page: 'home' }, '', '#home');
    }
    return () => window.removeEventListener('popstate', onPop);
  }, [parseItemHash, resolveDirectLink]);

  // Load favorites when user is logged in
  useEffect(() => {
    if (user) {
      api.getFavorites().then(d => setFavIds(d.favorites || [])).catch(() => {});
    } else {
      setFavIds([]);
    }
  }, [user]);

  // 用 ref 追踪正在切换中的 itemId，避免抖动期间重复点击
  const favTogglingRef = useRef(new Set());
  const toggleFav = useCallback(async (itemId) => {
    if (!user) return;
    // 防抖：同一商品请求进行中时忽略后续点击
    if (favTogglingRef.current.has(itemId)) return;
    favTogglingRef.current.add(itemId);
    // 使用函数式更新获取当前状态，避免依赖favIds
    setFavIds(prev => {
      const isFav = prev.includes(itemId);
      // 乐观更新：立即改变 UI
      const newFavIds = isFav ? prev.filter(id => id !== itemId) : [...prev, itemId];
      // 异步更新服务器
      (async () => {
        try {
          if (isFav) {
            await api.removeFavorite(itemId);
          } else {
            await api.addFavorite(itemId);
          }
        } catch (e) {
          // 失败时回滚
          console.error('Toggle favorite failed:', e);
          setFavIds(prev => isFav ? [...prev, itemId] : prev.filter(id => id !== itemId));
        } finally {
          favTogglingRef.current.delete(itemId);
        }
      })();
      return newFavIds;
    });
  }, [user]);

  const nav = (p) => {
    if (p === 'post' && !user) { pushPage('auth'); return; }
    pushPage(p);
  };
  const onNav = (p) => {
    if (p === 'contact') { window.open('mailto:support@funoshi.com', '_blank'); return; }
    pushPage(p);
  };
  const openItem = (item) => {
    if (!user) { pushPage('auth'); return; }
    setSelItem(item);
    // Clear saved scroll position so the new item page starts at top
    delete scrollPositions.current['item'];
    pushPage('item', { item });
  };
  const openSeller = (seller) => { setSelSeller(seller); pushPage('seller', { seller }); };
  const goBack = () => { saveScroll(); window.history.back(); };
  const goHomeWithTag = useCallback((tagSlug) => {
    saveScroll();
    setHomeTagFilter(tagSlug);
    setPage('home');
    window.history.pushState({ page: 'home' }, '', '#home');
  }, [saveScroll]);

  const handleEditItem = useCallback((item) => setEditItem(item), []);
  const handleDelistItem = useCallback((item) => setDelistItem(item), []);
  const handleDescEditItem = useCallback((item) => setDescEditItem(item), []);
  const handleItemSaved = useCallback((updated) => {
    setSelItem(updated);
    setHomeRefreshSignal(s => s + 1);
  }, []);
  const handleItemDelisted = useCallback((updated) => { setSelItem(updated); }, []);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', overflow: 'hidden' }}>
      {/* Hide header on mobile for auth, item and post pages */}
      {!(isMobile && (page === 'auth' || page === 'item' || page === 'post')) && (
        <AppHeader page={page} setPage={nav} lang={lang} setLang={setLang} tx={tx} search={search} onSearch={setSearch} onViewItem={openItem} />
      )}
      <div ref={scrollContainerRef} style={{ flex: 1, overflowY: 'auto' }}>
        <Suspense fallback={<PageLoader />}>
        <div className="page-transition" style={{ display: page === 'home' ? undefined : 'none', height: '100%' }}>
          <HomePage lang={lang} setLang={setLang} tx={tx} onView={openItem} onViewSeller={openSeller} onEditItem={handleEditItem} onDelistItem={handleDelistItem} onDescEdit={handleDescEditItem} search={search} onSearch={setSearch} onPost={() => nav('post')} favIds={favIds} onToggleFav={toggleFav} categories={categories} ips={ips} tagDefs={tagDefs} initialTag={homeTagFilter} onTagApplied={() => setHomeTagFilter(null)} onNav={onNav} refreshSignal={homeRefreshSignal} />
        </div>
        {page === 'item'    && selItem      && <div key="item-page" className="page-transition"><ItemPage    item={selItem} tx={tx} onBack={goBack} onViewSeller={openSeller} onView={openItem} onEditItem={handleEditItem} onDelistItem={handleDelistItem} onDescEdit={handleDescEditItem} favIds={favIds} onToggleFav={toggleFav} ips={ips} categories={categories} tagDefs={tagDefs} lang={lang} onTagClick={goHomeWithTag} /></div>}
        {page === 'seller'  && selSeller    && <div key="seller-page" className="page-transition"><SellerPage  seller={selSeller} tx={tx} onBack={goBack} onView={openItem} /></div>}
        {page === 'post'    && <div key="post-page" className="page-transition"><PostPage    lang={lang} tx={tx} onViewBrowse={() => { setHomeRefreshSignal(s => s + 1); nav('home'); }} categories={categories} ips={ips} tagDefs={tagDefs} /></div>}
        {page === 'profile' && <div key="profile-page" className="page-transition"><ProfilePage lang={lang} tx={tx} onEditItem={handleEditItem} onDelistItem={handleDelistItem} onView={openItem} onGoHome={() => replacePage('home')} /></div>}
        {page === 'archive' && <div key="archive-page" className="page-transition"><ArchivePage tx={tx} onView={openItem} /></div>}
        {page === 'auth'    && <div key="auth-page" className="page-transition"><AuthPage    lang={lang} tx={tx} setPage={nav} /></div>}
        {page === 'terms'   && <div key="terms-page" className="page-transition"><TermsPage   lang={lang} onBack={() => replacePage('home')} /></div>}
        {page === 'privacy' && <div key="privacy-page" className="page-transition"><PrivacyPage lang={lang} onBack={() => replacePage('home')} /></div>}
        {page === 'versions' && <div key="versions-page" className="page-transition"><VersionHistoryPage lang={lang} onBack={() => replacePage('home')} /></div>}
        </Suspense>
      </div>
      {editItem && <PriceEditModal item={editItem} tx={tx} onClose={() => setEditItem(null)} onSaved={handleItemSaved} />}
      {delistItem && <DelistModal item={delistItem} tx={tx} onClose={() => setDelistItem(null)} onDelisted={handleItemDelisted} />}
      {descEditItem && <DescEditModal item={descEditItem} tx={tx} onClose={() => setDescEditItem(null)} onSaved={handleItemSaved} />}
      {/* Floating IM button */}
      <ChatFAB tx={tx} onNav={nav} page={page} />
    </div>
  );
}

/* ── Root ── */
function Root() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <App />
      </AuthProvider>
    </ErrorBoundary>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(<Root />);
