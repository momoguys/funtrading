import React, { useState, useRef, useEffect, useCallback } from 'react';
import { api } from '../utils/api';
import { useAuth } from '../utils/AuthContext';
import { safeExternalUrl } from '../utils/safeUrl';

function buildFbUrl(v) {
  if (!v) return '';
  const s = String(v).trim();
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) return safeExternalUrl(s);
  return safeExternalUrl('https://facebook.com/' + s.replace(/^@/, ''));
}

function buildZaloUrl(v) {
  if (!v) return '';
  const s = String(v).trim();
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) return safeExternalUrl(s);
  const digits = s.replace(/\D/g, '');
  return digits ? safeExternalUrl('https://zalo.me/' + digits) : '';
}

function buildThreadsUrl(v) {
  if (!v) return '';
  const s = String(v).trim();
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) return safeExternalUrl(s);
  return safeExternalUrl('https://threads.net/@' + s.replace(/^@/, ''));
}

function buildWaUrl(v) {
  if (!v) return '';
  const s = String(v).trim();
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) return safeExternalUrl(s);
  const digits = s.replace(/\D/g, '');
  return digits ? safeExternalUrl('https://wa.me/' + digits) : '';
}

function fmtVND(p) {
  const n = Number(p);
  if (isNaN(n)) return p;
  if (n >= 1000000) { const v = n / 1000000; return v % 1 === 0 ? v + 'tr' : v.toFixed(1).replace(/\.0$/, '') + 'tr'; }
  if (n >= 1000) { const v = n / 1000; return v % 1 === 0 ? v + 'K' : v.toFixed(1).replace(/\.0$/, '') + 'K'; }
  return p;
}

function formatPrice(item, lang) {
  const raw = item.price;
  if (!raw || String(raw).trim() === '') return lang === 'zh' ? '待定' : lang === 'vi' ? 'Chưa xác định' : 'Pending';
  const curr = item.curr;
  if (curr === 0) return fmtVND(raw) + '₫';
  if (curr === 1) return 'NT$' + raw;
  if (curr === 2) return '$' + raw;
  return raw;
}

function timeAgo(dateStr) {
  if (!dateStr) return '';
  const diff = Date.now() - new Date(dateStr).getTime();
  const min = Math.floor(diff / 60000);
  const hr = Math.floor(diff / 3600000);
  const day = Math.floor(diff / 86400000);
  if (min < 60) return min + 'm';
  if (hr < 24) return hr + 'h';
  return day + 'd';
}

// Image gallery with swipe
function ImageGallery({ images, title }) {
  const [idx, setIdx] = useState(0);
  const [key, setKey] = useState(0);
  const touchStartX = useRef(0);
  const touchEndX = useRef(0);

  useEffect(() => {
    const onResize = () => setKey(prev => prev + 1);
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    };
  }, []);

  const onTouchStart = (e) => { touchStartX.current = e.touches[0].clientX; };
  const onTouchMove = (e) => { touchEndX.current = e.touches[0].clientX; };
  const onTouchEnd = () => {
    const diff = touchStartX.current - touchEndX.current;
    if (Math.abs(diff) > 40) {
      if (diff > 0 && idx < images.length - 1) setIdx(idx + 1);
      if (diff < 0 && idx > 0) setIdx(idx - 1);
    }
    touchStartX.current = 0;
    touchEndX.current = 0;
  };

  if (!images || images.length === 0) {
    return (
      <div style={{ width: '100%', paddingTop: '100%', position: 'relative', background: 'linear-gradient(145deg, #1c1c1e, #2a2a2e)' }}>
        <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '48px', opacity: 0.3 }}>📦</div>
      </div>
    );
  }

  return (
    <div key={key} onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd} style={{ position: 'relative', overflow: 'hidden' }}>
      <div style={{ display: 'flex', transition: 'transform 0.25s ease-out', transform: `translateX(-${idx * 100}%)` }}>
        {images.map((src, i) => (
          <div key={i} style={{ width: '100%', flexShrink: 0, position: 'relative' }}>
            <img src={src} alt={`${title}-${i}`} style={{ width: '100%', display: 'block', objectFit: 'cover' }} />
          </div>
        ))}
      </div>
      {images.length > 1 && (
        <>
          <div style={{ position: 'absolute', bottom: '8px', left: 0, right: 0, display: 'flex', justifyContent: 'center', gap: '4px' }}>
            {images.map((_, i) => (
              <div key={i} style={{ width: i === idx ? '16px' : '5px', height: '5px', borderRadius: '99px', transition: 'all 0.2s', background: i === idx ? '#fff' : 'rgba(255,255,255,0.4)' }} />
            ))}
          </div>
          <div style={{ position: 'absolute', top: '8px', right: '8px', background: 'rgba(0,0,0,0.5)', color: '#fff', fontSize: '11px', padding: '2px 8px', borderRadius: '99px', backdropFilter: 'blur(4px)' }}>
            {idx + 1}/{images.length}
          </div>
        </>
      )}
    </div>
  );
}

// Edit modal for owner
function EditModal({ item, tx, lang, categories, ips, onClose, onSaved }) {
  const [title, setTitle] = useState(item.title || '');
  const [desc, setDesc] = useState(item.desc || '');
  const [price, setPrice] = useState(String(item.price || '').replace(/[^0-9.]/g, ''));
  const [currency, setCurrency] = useState(item.curr ?? 0);
  const [ipSlug, setIpSlug] = useState(item.ipSlug || '');
  const [categorySlug, setCategorySlug] = useState(item.categorySlug || '');
  const [city, setCity] = useState(item.city || 'Other');
  const [qty, setQty] = useState(item.qty || 1);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSave = async () => {
    if (!title.trim()) { setError(tx.valRequired || 'Required'); return; }
    setSaving(true);
    setError('');
    try {
      const body = { title: title.trim(), desc: desc.trim(), price: price || '0', curr: currency, ipSlug, categorySlug, city, qty: parseInt(qty, 10) || 1 };
      const data = await api.updateItem(item.id, body);
      onSaved(data.item || { ...item, ...body });
      onClose();
    } catch (e) {
      setError(e.message || 'Failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div onClick={onClose} style={{ position: 'absolute', inset: 0, zIndex: 300, background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'flex-end' }}>
      <div onClick={e => e.stopPropagation()} style={{ width: '100%', background: 'var(--s1)', borderRadius: '16px 16px 0 0', padding: '20px 16px 32px', maxHeight: '85vh', overflowY: 'auto', animation: 'slideUp 0.25s ease-out' }}>
        <div style={{ width: '32px', height: '4px', background: 'var(--s2)', borderRadius: '99px', margin: '0 auto 16px' }} />
        <h3 style={{ fontSize: '16px', fontWeight: 700, color: 'var(--t1)', margin: '0 0 16px' }}>{tx.editItem || 'Edit'}</h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div>
            <label style={{ fontSize: '12px', color: 'var(--t2)', display: 'block', marginBottom: '4px' }}>{tx.titleL || 'Title'}</label>
            <input value={title} onChange={e => setTitle(e.target.value.slice(0, 80))} style={{ width: '100%', padding: '10px 12px', background: 'var(--s2)', border: '1px solid var(--bd)', borderRadius: '10px', color: 'var(--t1)', fontSize: '14px', outline: 'none', fontFamily: 'inherit', boxSizing: 'border-box' }} />
          </div>
          <div>
            <label style={{ fontSize: '12px', color: 'var(--t2)', display: 'block', marginBottom: '4px' }}>{tx.priceL || 'Price'}</label>
            <div style={{ display: 'flex', gap: '8px' }}>
              <input value={price} onChange={e => setPrice(e.target.value.replace(/[^0-9.]/g, ''))} inputMode="numeric" style={{ flex: 1, padding: '10px 12px', background: 'var(--s2)', border: '1px solid var(--bd)', borderRadius: '10px', color: 'var(--t1)', fontSize: '14px', outline: 'none', fontFamily: 'inherit' }} />
              <select value={currency} onChange={e => setCurrency(+e.target.value)} style={{ padding: '10px', background: 'var(--s2)', border: '1px solid var(--bd)', borderRadius: '10px', color: 'var(--t1)', fontSize: '14px', outline: 'none', fontFamily: 'inherit' }}>
                {(tx.curr || ['₫', 'NT$', 'USD']).map((c, i) => <option key={i} value={i}>{c}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label style={{ fontSize: '12px', color: 'var(--t2)', display: 'block', marginBottom: '4px' }}>{tx.sectionIPs || 'IP'}</label>
            <select value={ipSlug} onChange={e => setIpSlug(e.target.value)} style={{ width: '100%', padding: '10px 12px', background: 'var(--s2)', border: '1px solid var(--bd)', borderRadius: '10px', color: 'var(--t1)', fontSize: '14px', outline: 'none', fontFamily: 'inherit', boxSizing: 'border-box' }}>
              <option value="">—</option>
              {(ips || []).map(ip => <option key={ip.slug} value={ip.slug}>{lang === 'zh' ? ip.nameZh || ip.nameEn : lang === 'vi' ? ip.nameVi || ip.nameEn : ip.nameEn}</option>)}
            </select>
          </div>
          <div>
            <label style={{ fontSize: '12px', color: 'var(--t2)', display: 'block', marginBottom: '4px' }}>{tx.sectionCategories || 'Category'}</label>
            <select value={categorySlug} onChange={e => setCategorySlug(e.target.value)} style={{ width: '100%', padding: '10px 12px', background: 'var(--s2)', border: '1px solid var(--bd)', borderRadius: '10px', color: 'var(--t1)', fontSize: '14px', outline: 'none', fontFamily: 'inherit', boxSizing: 'border-box' }}>
              <option value="">—</option>
              {(categories || []).map(c => <option key={c.slug} value={c.slug}>{lang === 'zh' ? c.nameZh || c.nameEn : lang === 'vi' ? c.nameVi || c.nameEn : c.nameEn}</option>)}
            </select>
          </div>
          <div>
            <label style={{ fontSize: '12px', color: 'var(--t2)', display: 'block', marginBottom: '4px' }}>{tx.cityL || 'City'}</label>
            <select value={city} onChange={e => setCity(e.target.value)} style={{ width: '100%', padding: '10px 12px', background: 'var(--s2)', border: '1px solid var(--bd)', borderRadius: '10px', color: 'var(--t1)', fontSize: '14px', outline: 'none', fontFamily: 'inherit', boxSizing: 'border-box' }}>
              {Object.entries(tx.cities || { 'Other': 'Other' }).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          <div>
            <label style={{ fontSize: '12px', color: 'var(--t2)', display: 'block', marginBottom: '4px' }}>{tx.qtyL || 'Qty'}</label>
            <input value={qty} onChange={e => setQty(e.target.value.replace(/[^0-9]/g, ''))} inputMode="numeric" style={{ width: '100%', padding: '10px 12px', background: 'var(--s2)', border: '1px solid var(--bd)', borderRadius: '10px', color: 'var(--t1)', fontSize: '14px', outline: 'none', fontFamily: 'inherit', boxSizing: 'border-box' }} />
          </div>
          <div>
            <label style={{ fontSize: '12px', color: 'var(--t2)', display: 'block', marginBottom: '4px' }}>{tx.descL || 'Description'}</label>
            <textarea value={desc} onChange={e => setDesc(e.target.value.slice(0, 500))} rows={3} style={{ width: '100%', padding: '10px 12px', background: 'var(--s2)', border: '1px solid var(--bd)', borderRadius: '10px', color: 'var(--t1)', fontSize: '14px', outline: 'none', fontFamily: 'inherit', resize: 'none', boxSizing: 'border-box' }} />
          </div>
          {error && <div style={{ padding: '8px 12px', background: 'rgba(255,80,80,0.1)', borderRadius: '8px', color: '#ff5050', fontSize: '13px' }}>{error}</div>}
          <div style={{ display: 'flex', gap: '8px' }}>
            <button onClick={onClose} style={{ flex: 1, padding: '12px', borderRadius: '12px', background: 'var(--s2)', border: 'none', color: 'var(--t1)', fontSize: '15px', fontWeight: 600, cursor: 'pointer' }}>{tx.cancel || 'Cancel'}</button>
            <button onClick={handleSave} disabled={saving} style={{ flex: 2, padding: '12px', borderRadius: '12px', background: 'var(--pink)', border: 'none', color: '#fff', fontSize: '15px', fontWeight: 700, cursor: saving ? 'default' : 'pointer', opacity: saving ? 0.6 : 1 }}>{saving ? '...' : (tx.saveChanges || 'Save')}</button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function MobileItem({ item, tx, lang, onBack, onView, favIds, onToggleFav, categories, ips, tagDefs, user: userProp, onOpenChat }) {
  const { user: authUser } = useAuth();
  const user = userProp || authUser;
  const [detail, setDetail] = useState(item);
  const [groupItems, setGroupItems] = useState([]);
  const [loading, setLoading] = useState(!item?.id);
  const [showContact, setShowContact] = useState(false);
  const [showEdit, setShowEdit] = useState(false);
  const [showDelist, setShowDelist] = useState(false);
  const scrollRef = useRef(null);

  const isOwner = user && (String(detail?.sellerId) === String(user.id) || String(detail?.seller?.id) === String(user.id));
  const isFav = favIds && favIds.includes(detail?.id);
  const isSold = detail?.status === 'sold';
  const isDelisted = detail?.status === 'delisted';

  useEffect(() => {
    if (!item?.id) return;
    setLoading(true);
    api.getItem(item.id).then(d => {
      if (d.item) setDetail(d.item);
    }).catch(() => {}).finally(() => setLoading(false));
    if (item.groupId) {
      api.getItemGroup(item.id).then(d => setGroupItems(d.items || [])).catch(() => {});
    }
  }, [item?.id]);

  const handleFav = () => { if (!user) return; onToggleFav(detail.id); };

  const handleDelist = async (reason) => {
    try {
      await api.updateItemStatus(detail.id, 'delisted', reason);
      setDetail(prev => ({ ...prev, status: 'delisted' }));
      setShowDelist(false);
      // Fix Bug-P1-004: 状态变更后刷新 group 列表，delisted 商品立即从组视图剔除
      if (detail.groupId) {
        try {
          const gd = await api.getItemGroup(detail.id);
          setGroupItems(gd.items || []);
        } catch {}
      }
    } catch (e) { console.error('Delist failed:', e); }
  };

  const handleRefresh = async () => {
    try {
      const data = await api.refreshItem(detail.id);
      if (data.item) setDetail(data.item);
    } catch (e) { console.error('Refresh failed:', e); }
  };

  const seller = detail?.seller || detail?.s || {};
  const images = detail?.images || [];
  const tags = detail?.tagSlugs || detail?.tags || [];

  const ipObj = (ips || []).find(ip => ip.slug === detail?.ipSlug);
  const ipName = ipObj ? (lang === 'zh' ? ipObj.nameZh : lang === 'vi' ? ipObj.nameVi : ipObj.nameEn) || ipObj.nameEn : detail?.ipSlug;

  const catObj = (categories || []).find(c => c.slug === detail?.categorySlug);
  const catName = catObj ? (lang === 'zh' ? catObj.nameZh : lang === 'vi' ? catObj.nameVi : catObj.nameEn) || catObj.nameEn : detail?.categorySlug;

  const condIdx = detail?.cond ? parseInt(detail.cond, 10) : (detail?.condKey ? ['new','likeNew','good','used'].indexOf(detail.condKey) : 0);
  const condName = tx.conds?.[condIdx >= 0 ? condIdx : 0] || '';

  if (loading) {
    return (
      <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ width: '32px', height: '32px', border: '3px solid rgba(255,255,255,0.06)', borderTopColor: 'var(--pink)', borderRadius: '50%', animation: 'spin 0.7s linear infinite' }} />
      </div>
    );
  }

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column', background: 'var(--bg)' }}>
      {/* Top bar */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 12px', flexShrink: 0, background: 'var(--bg)', position: 'sticky', top: 0, zIndex: 10 }}>
        <button onClick={onBack} style={{ width: '36px', height: '36px', borderRadius: '50%', background: 'var(--s2)', border: 'none', color: 'var(--t1)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="15 18 9 12 15 6" /></svg>
        </button>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: '10px', color: 'var(--t3)' }}>{ipName} · {catName}</div>
        </div>
        {/* Owner actions */}
        {isOwner && !isDelisted && (
          <button onClick={() => setShowEdit(true)} style={{ width: '36px', height: '36px', borderRadius: '50%', background: 'var(--s2)', border: 'none', color: 'var(--t2)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" /><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" /></svg>
          </button>
        )}
      </div>

      {/* Scrollable content */}
      <div ref={scrollRef} style={{ flex: 1, overflowY: 'auto', WebkitOverflowScrolling: 'touch' }}>
        <ImageGallery images={images} title={detail?.title} />

        <div style={{ padding: '14px 16px 100px' }}>
          {/* Title + price */}
          <h1 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--t1)', margin: '0 0 8px', lineHeight: 1.4 }}>{detail?.title}</h1>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '24px', fontWeight: 800, color: 'var(--pink)' }}>{formatPrice(detail, lang)}</span>
            {detail?.qty > 1 && <span style={{ fontSize: '12px', color: 'var(--t3)' }}>· {lang === 'zh' ? `剩${detail.qty}件` : lang === 'vi' ? `còn ${detail.qty}` : `${detail.qty} left`}</span>}
            {isSold && <span style={{ fontSize: '11px', padding: '2px 8px', borderRadius: '99px', background: 'rgba(255,80,80,0.15)', color: '#ff5050', fontWeight: 600 }}>{tx.statusSold || 'Sold'}</span>}
            {isDelisted && <span style={{ fontSize: '11px', padding: '2px 8px', borderRadius: '99px', background: 'rgba(255,255,255,0.06)', color: 'var(--t3)', fontWeight: 600 }}>{tx.statusDelisted || 'Delisted'}</span>}
          </div>

          {/* Tags */}
          {tags.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginBottom: '12px' }}>
              {tags.slice(0, 8).map((t, i) => {
                const td = (tagDefs || []).find(d => d.slug === t || d.nameEn === t);
                const name = td ? (lang === 'zh' ? td.nameZh || td.nameEn : lang === 'vi' ? td.nameVi || td.nameEn : td.nameEn) : t;
                return <span key={i} style={{ fontSize: '11px', padding: '3px 8px', borderRadius: '99px', background: 'var(--s2)', color: 'var(--t2)' }}>{name}</span>;
              })}
            </div>
          )}

          {/* Description */}
          {detail?.desc && (
            <div style={{ padding: '12px', background: 'var(--s1)', borderRadius: '10px', marginBottom: '12px', fontSize: '14px', color: 'var(--t2)', lineHeight: 1.6, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{detail.desc}</div>
          )}

          {/* Item attributes */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '12px' }}>
            {condName && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px' }}>
                <span style={{ fontSize: '14px' }}>🏷️</span><span style={{ color: 'var(--t3)', minWidth: '60px' }}>{tx.condL || 'Condition'}</span>
                <span style={{ color: 'var(--t1)' }}>{condName}</span>
              </div>
            )}
            {detail?.city && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px' }}>
                <span style={{ fontSize: '14px' }}>📍</span><span style={{ color: 'var(--t3)', minWidth: '60px' }}>{tx.cityL || 'City'}</span>
                <span style={{ color: 'var(--t1)' }}>{detail.city}</span>
                {detail.address && <span style={{ color: 'var(--t3)' }}>· {detail.address}</span>}
              </div>
            )}
            {detail?.delivery && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px' }}>
                <span style={{ fontSize: '14px' }}>🚚</span><span style={{ color: 'var(--t3)', minWidth: '60px' }}>{tx.shipL || 'Delivery'}</span>
                <span style={{ color: 'var(--t1)' }}>{detail.delivery}</span>
              </div>
            )}
            {detail?.payMethod && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px' }}>
                <span style={{ fontSize: '14px' }}>💳</span><span style={{ color: 'var(--t3)', minWidth: '60px' }}>{tx.payMethodL || 'Payment'}</span>
                <span style={{ color: 'var(--t1)' }}>{detail.payMethod}</span>
              </div>
            )}
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px' }}>
              <span style={{ fontSize: '14px' }}>🕐</span><span style={{ color: 'var(--t3)', minWidth: '60px' }}>{lang === 'zh' ? '发布' : lang === 'vi' ? 'Đăng' : 'Posted'}</span>
              <span style={{ color: 'var(--t1)' }}>{timeAgo(detail?.lastModifiedAt || detail?.createdAt)}</span>
            </div>
            {detail?.pid && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px' }}>
                <span style={{ fontSize: '14px' }}>🆔</span><span style={{ color: 'var(--t3)', minWidth: '60px' }}>PID</span>
                <span style={{ color: 'var(--t3)', fontFamily: 'monospace' }}>{detail.pid}</span>
              </div>
            )}
          </div>

          {/* Owner actions: refresh + delist */}
          {isOwner && !isDelisted && (
            <div style={{ display: 'flex', gap: '8px', marginBottom: '12px' }}>
              <button onClick={handleRefresh} style={{ flex: 1, padding: '8px', borderRadius: '8px', background: 'var(--s2)', border: 'none', color: 'var(--t2)', fontSize: '12px', fontWeight: 600, cursor: 'pointer' }}>
                {tx.refreshBtn || '🔄 Refresh'}
              </button>
              <button onClick={() => setShowDelist(true)} style={{ flex: 1, padding: '8px', borderRadius: '8px', background: 'var(--s2)', border: 'none', color: '#ff5050', fontSize: '12px', fontWeight: 600, cursor: 'pointer' }}>
                {tx.delistItem || 'Delist'}
              </button>
            </div>
          )}

          {/* Combo items */}
          {groupItems.length > 1 && (
            <div style={{ marginBottom: '16px' }}>
              <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--t1)', marginBottom: '8px' }}>
                {lang === 'zh' ? `Combo ${groupItems.length}件` : lang === 'vi' ? `Combo ${groupItems.length} món` : `Combo ${groupItems.length} items`}
              </div>
              <div style={{ display: 'flex', gap: '8px', overflowX: 'auto', WebkitOverflowScrolling: 'touch', scrollbarWidth: 'thin', scrollbarColor: 'rgba(255,0,144,0.3) transparent' }}>
                {groupItems.map((gi, i) => (
                  <div key={gi.id || i} onClick={() => onView(gi)} style={{ flexShrink: 0, width: '100px', cursor: 'pointer', background: 'var(--s1)', borderRadius: '8px', overflow: 'hidden', border: gi.id === detail?.id ? '1px solid var(--pink)' : '1px solid rgba(255,255,255,0.05)' }}>
                    <div style={{ width: '100%', height: '100px', overflow: 'hidden', background: 'var(--s2)' }}>
                      {gi.images?.[0] ? <img src={gi.images[0]} alt={gi.title} style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', fontSize: '24px', opacity: 0.3 }}>📦</div>}
                    </div>
                    <div style={{ padding: '4px 6px' }}>
                      <div style={{ fontSize: '11px', color: 'var(--t1)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{gi.title}</div>
                      <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--pink)' }}>{formatPrice(gi, lang)}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Seller card */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '12px', background: 'var(--s1)', borderRadius: '10px' }}>
            <div style={{ width: '44px', height: '44px', borderRadius: '50%', background: 'var(--s2)', overflow: 'hidden', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px', fontWeight: 700, color: 'var(--t2)' }}>
              {seller.avatar ? <img src={seller.avatar} alt={seller.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : (seller.name || seller.displayName || '?').charAt(0).toUpperCase()}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--t1)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{seller.name || seller.displayName || 'Seller'}</div>
              <div style={{ fontSize: '11px', color: 'var(--t3)' }}>{seller.uid ? `UID: ${seller.uid}` : ''}</div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom action bar */}
      <div style={{ flexShrink: 0, padding: '8px 12px', background: 'rgba(20,20,22,0.95)', backdropFilter: 'blur(20px)', borderTop: '1px solid rgba(255,255,255,0.06)', paddingBottom: 'calc(8px + env(safe-area-inset-bottom, 0px))', display: 'flex', gap: '8px', alignItems: 'center' }}>
        <button onClick={handleFav} style={{ width: '44px', height: '44px', borderRadius: '12px', background: 'var(--s2)', border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill={isFav ? '#ff0090' : 'none'} stroke={isFav ? '#ff0090' : 'var(--t2)'} strokeWidth="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" /></svg>
        </button>
        {!isOwner ? (
          <>
            {/* Chat button */}
            <button onClick={() => {
              const peerId = seller.id || seller.uid;
              if (!peerId) return;
              // Fix #3: 优先使用内部导航（不产生浏览器历史记录），避免下拉/后退异常返回详情页
              if (onOpenChat) {
                onOpenChat(peerId, {
                  id: peerId,
                  name: seller.name || seller.displayName || '',
                  avatar: seller.avatar || '',
                  uid: seller.uid || '',
                });
              } else {
                // 降级：整页跳转
                window.location.href = `/mobile?chat=${peerId}`;
              }
            }} style={{ width: '44px', height: '44px', borderRadius: '12px', background: 'var(--s2)', border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--t2)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg>
            </button>
            {/* Contact button */}
            <button onClick={() => setShowContact(true)} style={{ flex: 1, height: '44px', borderRadius: '12px', background: 'var(--pink)', border: 'none', color: '#fff', fontSize: '15px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" /></svg>
              {tx.contact || 'Contact'}
            </button>
          </>
        ) : (
          <div style={{ flex: 1, height: '44px', borderRadius: '12px', background: 'var(--s2)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '14px', color: 'var(--t3)' }}>
            {lang === 'zh' ? '这是你的商品' : lang === 'vi' ? 'Sản phẩm của bạn' : 'Your item'}
          </div>
        )}
      </div>

      {/* Contact bottom sheet */}
      {showContact && (
        <div onClick={() => setShowContact(false)} style={{ position: 'absolute', inset: 0, zIndex: 200, background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'flex-end' }}>
          <div onClick={e => e.stopPropagation()} style={{ width: '100%', background: 'var(--s1)', borderRadius: '16px 16px 0 0', padding: '20px 16px 32px', animation: 'slideUp 0.25s ease-out' }}>
            <div style={{ width: '32px', height: '4px', background: 'var(--s2)', borderRadius: '99px', margin: '0 auto 16px' }} />
            <h3 style={{ fontSize: '16px', fontWeight: 700, color: 'var(--t1)', margin: '0 0 12px' }}>{tx.contact || 'Contact Seller'}</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {seller.fb && buildFbUrl(seller.fb) && <a href={buildFbUrl(seller.fb)} target="_blank" rel="noopener noreferrer" style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '12px', background: 'var(--s2)', borderRadius: '10px', textDecoration: 'none', color: 'var(--t1)' }}><span style={{ fontSize: '20px' }}>📘</span><span style={{ fontSize: '14px' }}>Facebook</span></a>}
              {seller.ig && buildZaloUrl(seller.ig) && <a href={buildZaloUrl(seller.ig)} target="_blank" rel="noopener noreferrer" style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '12px', background: 'var(--s2)', borderRadius: '10px', textDecoration: 'none', color: 'var(--t1)' }}><span style={{ fontSize: '20px' }}>💬</span><span style={{ fontSize: '14px' }}>Zalo</span></a>}
              {seller.line && buildThreadsUrl(seller.line) && <a href={buildThreadsUrl(seller.line)} target="_blank" rel="noopener noreferrer" style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '12px', background: 'var(--s2)', borderRadius: '10px', textDecoration: 'none', color: 'var(--t1)' }}><span style={{ fontSize: '20px' }}>🧵</span><span style={{ fontSize: '14px' }}>Threads</span></a>}
              {seller.tg && buildWaUrl(seller.tg) && <a href={buildWaUrl(seller.tg)} target="_blank" rel="noopener noreferrer" style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '12px', background: 'var(--s2)', borderRadius: '10px', textDecoration: 'none', color: 'var(--t1)' }}><span style={{ fontSize: '20px' }}>📱</span><span style={{ fontSize: '14px' }}>WhatsApp</span></a>}
              {!seller.fb && !seller.ig && !seller.line && !seller.tg && <div style={{ padding: '16px', textAlign: 'center', color: 'var(--t3)', fontSize: '14px' }}>{lang === 'zh' ? '卖家未设置联系方式' : lang === 'vi' ? 'Chưa có thông tin liên hệ' : 'No contact info available'}</div>}
            </div>
          </div>
        </div>
      )}

      {/* Edit modal */}
      {showEdit && <EditModal item={detail} tx={tx} lang={lang} categories={categories} ips={ips} onClose={() => setShowEdit(false)} onSaved={(updated) => setDetail(updated)} />}

      {/* Delist modal */}
      {showDelist && (
        <div onClick={() => setShowDelist(false)} style={{ position: 'absolute', inset: 0, zIndex: 300, background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'flex-end' }}>
          <div onClick={e => e.stopPropagation()} style={{ width: '100%', background: 'var(--s1)', borderRadius: '16px 16px 0 0', padding: '20px 16px 32px', animation: 'slideUp 0.25s ease-out' }}>
            <div style={{ width: '32px', height: '4px', background: 'var(--s2)', borderRadius: '99px', margin: '0 auto 16px' }} />
            <h3 style={{ fontSize: '16px', fontWeight: 700, color: 'var(--t1)', margin: '0 0 12px' }}>{tx.delistTitle || 'Delist Item'}</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '16px' }}>
              {(tx.delistReasons || ['Sold', 'No longer selling', 'Incorrect info', 'Other']).map((reason, i) => (
                <button key={i} onClick={() => handleDelist(reason)} style={{ padding: '12px', background: 'var(--s2)', border: 'none', borderRadius: '10px', color: 'var(--t1)', fontSize: '14px', textAlign: 'left', cursor: 'pointer' }}>{reason}</button>
              ))}
            </div>
            <button onClick={() => setShowDelist(false)} style={{ width: '100%', padding: '12px', borderRadius: '12px', background: 'var(--s2)', border: 'none', color: 'var(--t2)', fontSize: '15px', fontWeight: 600, cursor: 'pointer' }}>{tx.cancel || 'Cancel'}</button>
          </div>
        </div>
      )}

      <style>{`@keyframes slideUp { from { transform: translateY(100%); } to { transform: translateY(0); } } @keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
