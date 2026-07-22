import React, { useState, useEffect, useCallback } from 'react';
import { api } from '../utils/api';
import { useAuth } from '../utils/AuthContext';

function fmtVND(p) {
  const n = Number(p);
  if (isNaN(n)) return p;
  if (n >= 1000000) { const v = n / 1000000; return v % 1 === 0 ? v + 'tr' : v.toFixed(1).replace(/\.0$/, '') + 'tr'; }
  if (n >= 1000) { const v = n / 1000; return v % 1 === 0 ? v + 'K' : v.toFixed(1).replace(/\.0$/, '') + 'K'; }
  return p;
}

function formatPrice(item, lang) {
  const raw = item.price;
  if (!raw || String(raw).trim() === '') return '—';
  const curr = item.curr;
  if (curr === 0) return fmtVND(raw) + '₫';
  if (curr === 1) return 'NT$' + raw;
  if (curr === 2) return '$' + raw;
  return raw;
}

export default function MobileProfile({ lang, tx, onView, user, onEditItem, refreshSignal, onLangChange, onShowFav }) {
  const { logout } = useAuth();
  const [myItems, setMyItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('active'); // active, sold, delisted
  const [loggingOut, setLoggingOut] = useState(false);

  const handleLogout = async () => {
    setLoggingOut(true);
    try { await logout(); } catch (e) { console.error('Logout failed:', e); }
    finally { setLoggingOut(false); }
  };

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    api.getSellerItems(user.id).then(d => {
      setMyItems(d.items || []);
    }).catch(() => {}).finally(() => setLoading(false));
  }, [user, refreshSignal]);

  const filtered = myItems.filter(item => {
    if (tab === 'active') return item.status !== 'sold' && item.status !== 'delisted';
    if (tab === 'sold') return item.status === 'sold';
    if (tab === 'delisted') return item.status === 'delisted';
    return true;
  });

  const LANGS = [
    { code: 'zh', label: '中文' },
    { code: 'vi', label: 'Tiếng Việt' },
    { code: 'en', label: 'English' },
    { code: 'th', label: 'ไทย' },
  ];

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column', background: 'var(--bg)' }}>
      <div style={{ flex: 1, overflowY: 'auto', WebkitOverflowScrolling: 'touch' }}>
        {/* Profile header */}
        <div style={{ padding: '20px 16px', textAlign: 'center' }}>
          <div style={{
            width: '72px', height: '72px', borderRadius: '50%', margin: '0 auto 12px',
            background: 'var(--s2)', overflow: 'hidden',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: '32px', fontWeight: 700, color: 'var(--t2)',
          }}>
            {user?.avatar ? (
              <img src={user.avatar} alt={user.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            ) : (
              (user?.name || user?.displayName || '?').charAt(0).toUpperCase()
            )}
          </div>
          <h2 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--t1)', margin: '0 0 4px' }}>
            {user?.name || user?.displayName || 'User'}
          </h2>
          <div style={{ fontSize: '12px', color: 'var(--t3)' }}>UID: {user?.uid || '—'}</div>
          {user?.email && (
            <div style={{ fontSize: '12px', color: 'var(--t3)', marginTop: '4px', fontFamily: 'monospace' }}>
              {user.email}
            </div>
          )}
          {user?.bio && <p style={{ fontSize: '13px', color: 'var(--t2)', marginTop: '8px', lineHeight: 1.5 }}>{user.bio}</p>}
        </div>

        {/* Language selector */}
        <div style={{ padding: '0 16px 16px' }}>
          <div style={{ fontSize: '12px', color: 'var(--t3)', marginBottom: '6px' }}>{lang === 'zh' ? '语言' : lang === 'vi' ? 'Ngôn ngữ' : 'Language'}</div>
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            {LANGS.map(l => (
              <button key={l.code} onClick={() => onLangChange(l.code)}
                style={{
                  padding: '5px 12px', borderRadius: '99px',
                  background: lang === l.code ? 'var(--pink)' : 'var(--s2)',
                  color: lang === l.code ? '#fff' : 'var(--t2)',
                  border: 'none', fontSize: '12px', fontWeight: 600, cursor: 'pointer',
                }}>{l.label}</button>
            ))}
          </div>
        </div>

        {/* Menu: Favorites + Logout */}
        <div style={{ padding: '0 16px 16px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {onShowFav && (
            <button onClick={onShowFav} style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '14px 16px', background: 'var(--s1)', borderRadius: '12px', border: 'none', color: 'var(--t1)', fontSize: '14px', fontWeight: 600, cursor: 'pointer', textAlign: 'left', width: '100%', boxSizing: 'border-box' }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--t2)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" /></svg>
              {lang === 'zh' ? '我的收藏' : lang === 'vi' ? 'Yêu thích' : 'Favorites'}
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--t3)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ marginLeft: 'auto' }}><polyline points="9 18 15 12 9 6" /></svg>
            </button>
          )}
          <button onClick={handleLogout} disabled={loggingOut} style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '14px 16px', background: 'var(--s1)', borderRadius: '12px', border: 'none', color: '#ff5050', fontSize: '14px', fontWeight: 600, cursor: loggingOut ? 'default' : 'pointer', textAlign: 'left', width: '100%', boxSizing: 'border-box', opacity: loggingOut ? 0.6 : 1 }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><polyline points="16 17 21 12 16 7" /><line x1="21" y1="12" x2="9" y2="12" /></svg>
            {loggingOut ? '...' : (lang === 'zh' ? '退出登录' : lang === 'vi' ? 'Đăng xuất' : 'Log out')}
          </button>
        </div>

        {/* My items tabs */}
        <div style={{ display: 'flex', borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
          {[
            { key: 'active', label: lang === 'zh' ? '在售' : lang === 'vi' ? 'Đang bán' : 'Active' },
            { key: 'sold', label: lang === 'zh' ? '已售' : lang === 'vi' ? 'Đã bán' : 'Sold' },
            { key: 'delisted', label: lang === 'zh' ? '已下架' : lang === 'vi' ? 'Đã gỡ' : 'Delisted' },
          ].map(t => (
            <button key={t.key} onClick={() => setTab(t.key)}
              style={{
                flex: 1, padding: '10px', background: 'none', border: 'none',
                color: tab === t.key ? 'var(--pink)' : 'var(--t3)',
                fontSize: '13px', fontWeight: 600, cursor: 'pointer',
                borderBottom: tab === t.key ? '2px solid var(--pink)' : '2px solid transparent',
              }}>{t.label}</button>
          ))}
        </div>

        {/* Items list */}
        <div style={{ padding: '12px 16px 80px' }}>
          {loading && (
            <div style={{ textAlign: 'center', padding: '20px' }}>
              <div style={{ width: '28px', height: '28px', margin: '0 auto', border: '3px solid rgba(255,255,255,0.06)', borderTopColor: 'var(--pink)', borderRadius: '50%', animation: 'spin 0.7s linear infinite' }} />
            </div>
          )}
          {!loading && filtered.length === 0 && (
            <div style={{ textAlign: 'center', padding: '40px', color: 'var(--t3)', fontSize: '14px' }}>—</div>
          )}
          {!loading && filtered.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {filtered.map(item => (
                <div key={item.id} onClick={() => onView(item)}
                  style={{
                    display: 'flex', gap: '10px', padding: '10px',
                    background: 'var(--s1)', borderRadius: '10px',
                    border: '1px solid rgba(255,255,255,0.04)', cursor: 'pointer',
                  }}>
                  <div style={{ width: '56px', height: '56px', borderRadius: '8px', overflow: 'hidden', flexShrink: 0, background: 'var(--s2)' }}>
                    {item.images?.[0] ? <img src={item.images[0]} alt={item.title} style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', fontSize: '20px', opacity: 0.3 }}>📦</div>}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--t1)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.title}</div>
                    <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--pink)' }}>{formatPrice(item, lang)}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
