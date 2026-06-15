import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { api } from '../utils/api';
// (EMAP removed - using fallback emoji)
import { CondBadge, TrustBadge, PinkBtn, GhostBtn, SafetyModal } from './SharedUI';
import { useAuth } from '../utils/AuthContext';
import { OFFICIALITY_STYLE } from '../i18n';

// Generate up to 6 images for display
function buildGalleryImages(item, g) {
  const images = [];
  const realImages = item.images || [];
  const count = Math.min(realImages.length || 1, 6);
  for (let i = 0; i < count; i++) {
    if (realImages[i]) {
      images.push({ type: 'image', src: realImages[i], index: i });
    }
  }
  if (images.length === 0) {
    images.push({ type: 'gradient', colors: [g[0], g[1]], index: 0 });
  }
  return images;
}

// Format price for group items (similar to MerchCard.jsx logic)
function fmtVND(p) {
  const n = Number(p);
  if (isNaN(n)) return p;
  if (n >= 1000000) {
    const v = n / 1000000;
    return v % 1 === 0 ? v + 'trM' : v.toFixed(1).replace(/\.0$/, '') + 'trM';
  }
  if (n >= 1000) {
    const v = n / 1000;
    return v % 1 === 0 ? v + 'K' : v.toFixed(1).replace(/\.0$/, '') + 'K';
  }
  return p;
}

function formatGroupItemPrice(price, curr) {
  const raw = price;
  if (curr === 0) return fmtVND(raw) + ' ₫';
  if (curr === 1) return 'NT$ ' + raw;
  if (curr === 2) return '$ ' + raw;
  return raw;
}

export default function ItemPage({ item, tx, onBack, onViewSeller, onView, onEditItem, onDelistItem, onDescEdit, favIds, onToggleFav, categories, ips, tagDefs, lang, onTagClick }) {
  const { user } = useAuth();
  const [modal, setModal] = useState(false);
  const [seller, setSeller] = useState(null);
  const [similar, setSimilar] = useState([]);
  const [activeImg, setActiveImg] = useState(0);
  const [priceHistory, setPriceHistory] = useState([]);
  const [editHistory, setEditHistory] = useState([]);
  const [groupItems, setGroupItems] = useState([]);
  const [activeGroupItem, setActiveGroupItem] = useState(null); // currently viewed variant
  // Inline edit state for group items: { itemId: { price: '', desc: '', saving: false } }
  const [groupEditState, setGroupEditState] = useState({});
  const [editingGroupId, setEditingGroupId] = useState(null); // which group item's field is being edited: 'price' | 'desc' | null
  const autoTimer = useRef(null);

  // Active display item (current group variant or the main item)
  const displayItem = activeGroupItem || item;
  const actualG = displayItem.g || displayItem.gradient || item.g || item.gradient || ['#333', '#555'];
  const galleryImages = buildGalleryImages(displayItem, actualG);
  const imgCount = galleryImages.length;

  const g = displayItem.g || displayItem.gradient || ['#333', '#555'];

  // ── Lookup maps for data-driven display ──
  const catMap = useMemo(() => {
    const m = {};
    (categories || []).forEach(c => { m[c.slug] = c; });
    return m;
  }, [categories]);
  const ipMap = useMemo(() => {
    const m = {};
    (ips || []).forEach(ip => { m[ip.slug] = ip; });
    return m;
  }, [ips]);
  const tagMap = useMemo(() => {
    const m = {};
    (tagDefs || []).forEach(t => { m[t.slug] = t; });
    return m;
  }, [tagDefs]);

  const getName = (obj, fieldEn, fieldZh, fieldVi) => {
    if (!obj) return '';
    if (lang === 'vi') return obj[fieldVi] || obj[fieldEn] || '';
    if (lang === 'zh') return obj[fieldZh] || obj[fieldEn] || '';
    return obj[fieldEn] || '';
  };

  // Build category chain: "Parent > Child" or just the category name
  const catDisplay = useMemo(() => {
    const cat = catMap[item.categorySlug];
    if (!cat) return item.type || '—';
    const name = getName(cat, 'nameEn', 'nameZh', 'nameVi');
    if (cat.parent) {
      const parent = catMap[cat.parent];
      if (parent) return `${getName(parent, 'nameEn', 'nameZh', 'nameVi')} · ${name}`;
    }
    return name;
  }, [item.categorySlug, item.type, catMap, lang]);

  const ipDisplay = useMemo(() => {
    const ip = ipMap[item.ipSlug];
    return ip ? getName(ip, 'nameEn', 'nameZh', 'nameVi') : '';
  }, [item.ipSlug, ipMap, lang]);

  const characterDisplay = useMemo(() => {
    if (!item.characterSlug || !item.ipSlug) return item.character || '';
    const ip = ipMap[item.ipSlug];
    if (!ip) return item.character || '';
    const ch = (ip.characters || []).find(c => c.slug === item.characterSlug);
    return ch ? getName(ch, 'nameEn', 'nameZh', 'nameVi') : item.character || '';
  }, [item.characterSlug, item.ipSlug, item.character, ipMap, lang]);

  const officialityStyle = OFFICIALITY_STYLE[item.officiality];
  const officialityLabel = officialityStyle
    ? (lang === 'zh' ? officialityStyle.label_zh : lang === 'vi' ? officialityStyle.label_vi : officialityStyle.label_en)
    : '';

  // Resolve tagSlugs to display names, fall back to free-text tags
  const resolvedTags = useMemo(() => {
    const slugs = item.tagSlugs || [];
    const freeTags = item.tags || [];
    const names = slugs.map(s => {
      const td = tagMap[s];
      return td ? getName(td, 'nameEn', 'nameZh', 'nameVi') || td.nameEn : s;
    });
    // If no slug-based tags, show free-text tags
    if (names.length === 0) return freeTags;
    return names;
  }, [item.tagSlugs, item.tags, tagMap, lang]);

  const goNext = useCallback(() => setActiveImg(i => (i + 1) % imgCount), [imgCount]);
  const goPrev = useCallback(() => setActiveImg(i => (i - 1 + imgCount) % imgCount), [imgCount]);

  // Auto-rotate every 10s
  useEffect(() => {
    autoTimer.current = setInterval(goNext, 10000);
    return () => clearInterval(autoTimer.current);
  }, [goNext]);

  // Reset timer on manual navigation
  const handleManualNav = (fn) => {
    clearInterval(autoTimer.current);
    fn();
    autoTimer.current = setInterval(goNext, 10000);
  };
  const isOwner = user && (item.sellerId === user.id);
  const isDelisted = item.status === 'delisted';
  const isSold = item.status === 'sold';
  const isInactive = isDelisted || isSold;
  const isFav = favIds && favIds.includes(item.id);

  // Build shareable direct link (uses encrypted shareCode — unguessable)
  const shareUrl = item.shareCode
    ? `${window.location.origin}${window.location.pathname}#item/s/${item.shareCode}`
    : `${window.location.origin}${window.location.pathname}`;
  const [copied, setCopied] = useState(false);

  const handleCopyLink = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback for older browsers
      const ta = document.createElement('textarea');
      ta.value = shareUrl;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }, [shareUrl]);

  useEffect(() => {
    if (item.sellerId) {
      Promise.all([
        api.getSellerItems(item.sellerId).then((d) => setSimilar((d.items || []).filter((m) => m.id !== item.id && (!item.groupId || m.group_id !== item.groupId)).slice(0, 4))),
        api.getSeller(item.sellerId).then((d) => setSeller(d.user)),
      ]).catch(() => {});
    }
    // Load group items
    if (item.groupId) {
      api.getItemGroup(item.id).then((d) => setGroupItems(d.items || [])).catch(() => {});
    }
    // Load price history and edit history
    api.getPriceHistory(item.id).then((d) => setPriceHistory(d.history || [])).catch(() => {});
    api.getEditHistory(item.id).then((d) => setEditHistory(d.history || [])).catch(() => {});
  }, [item]);

  // Inline edit handlers for group items
  const startGroupEdit = useCallback((gi, field) => {
    setEditingGroupId(gi.id);
    setGroupEditState(prev => ({
      ...prev,
      [gi.id]: {
        price: field === 'price' ? String(gi.price || '').replace(/[^0-9.]/g, '') : (prev[gi.id]?.price || ''),
        desc: field === 'desc' ? (gi.desc || gi.description || '') : (prev[gi.id]?.desc || ''),
        saving: false,
      },
    }));
  }, []);

  const cancelGroupEdit = useCallback(() => { setEditingGroupId(null); }, []);

  const saveGroupEdit = useCallback(async (gi) => {
    const state = groupEditState[gi.id];
    if (!state) return;
    try {
      setGroupEditState(prev => ({ ...prev, [gi.id]: { ...prev[gi.id], saving: true } }));
      // Determine currency from item
      let priceStr;
      if (gi.currency === '₫') priceStr = `${state.price} ₫`;
      else if (gi.currency === 'NT$') priceStr = `NT$${state.price}`;
      else if (gi.currency === '$' || gi.currency === 'USD') priceStr = `$${state.price}`;
      else priceStr = `${state.price} ${gi.currency || ''}`.trim();

      await api.updateItem(gi.id, {
        ...(state.price !== undefined && state.price !== '' ? { price: priceStr, priceValue: parseFloat(state.price) || 0 } : {}),
        ...(state.desc !== undefined ? { desc: state.desc.trim() } : {}),
      });
      // Update local data
      setGroupItems(prev => prev.map(m => m.id === gi.id ? { ...m, ...(state.price ? { price: priceStr } : {}), ...(state.desc !== undefined ? { desc: state.desc.trim(), description: state.desc.trim() } : {}) } : m));
      setEditingGroupId(null);
    } catch (e) {
      console.error('Failed to save group item edit:', e);
      setGroupEditState(prev => ({ ...prev, [gi.id]: { ...prev[gi.id], saving: false } }));
    }
  }, [groupEditState]);

  const updateGroupEditField = useCallback((itemId, field, value) => {
    setGroupEditState(prev => ({ ...prev, [itemId]: { ...prev[itemId], [field]: value } }));
  }, []);

  // Merge price and edit history, sort by time desc
  const allHistory = [
    ...priceHistory.map((ph) => ({ type: 'price', field: 'price', oldVal: ph.old_price, newVal: ph.new_price, time: ph.changed_at })),
    ...editHistory.map((eh) => ({ type: 'edit', field: eh.field_name, oldVal: eh.old_value, newVal: eh.new_value, time: eh.changed_at })),
  ].sort((a, b) => new Date(b.time) - new Date(a.time));

  // Loading state
  if (!seller) {
    return (
      <div style={{ animation: 'fadeIn 0.25s ease' }}>
        <div style={{ maxWidth: '960px', margin: '0 auto', padding: '28px 24px', textAlign: 'center', color: 'var(--t3)' }}>
          <div style={{ fontSize: '24px', marginBottom: '12px', marginTop: '60px' }}>Loading...</div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ animation: 'fadeIn 0.25s ease' }}>
      <div style={{ maxWidth: '960px', margin: '0 auto', padding: '28px 24px' }}>
        {/* Back button + type/cond badges */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px' }}>
          <button onClick={onBack}
            onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.12)'; e.currentTarget.style.color = 'var(--t1)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.06)'; e.currentTarget.style.color = 'var(--t2)'; }}
            style={{ padding: '7px 14px', background: 'rgba(255,255,255,0.06)', border: '1px solid var(--bd)', borderRadius: '99px', color: 'var(--t2)', fontSize: '13px', fontWeight: '600', cursor: 'pointer', transition: 'all 0.15s' }}>{tx.back}</button>
          <div style={{ display: 'flex', gap: '8px' }}>
            <div style={{ padding: '4px 11px', background: 'var(--s2)', borderRadius: '99px', fontSize: '10px', fontWeight: '700', color: 'var(--t2)', border: '1px solid var(--bd)' }}>{item.type}</div>
            <CondBadge cond={item.cond || item.condition} />
          </div>
        </div>

        {/* ── Taobao-style Gallery: thumbnails left + large image right ── */}
        <div style={{ marginBottom: '32px', display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
          {/* Left: vertical thumbnail strip */}
          <div style={{
            flexShrink: 0, width: '72px',
            display: 'flex', flexDirection: 'column', gap: '8px',
          }}>
            {galleryImages.map((img, i) => (
              <div key={i}
                onClick={() => handleManualNav(() => setActiveImg(i))}
                style={{
                  width: '72px', height: '72px',
                  borderRadius: '8px', overflow: 'hidden',
                  cursor: 'pointer', position: 'relative',
                  border: i === activeImg ? '2px solid var(--pink)' : '1px solid var(--bd)',
                  transition: 'border-color 0.2s, opacity 0.2s',
                  opacity: i === activeImg ? 1 : 0.5,
                }}
                onMouseEnter={(e) => {
                  if (i !== activeImg) { e.currentTarget.style.opacity = '0.75'; e.currentTarget.style.borderColor = 'rgba(255,0,144,0.3)'; }
                }}
                onMouseLeave={(e) => {
                  if (i !== activeImg) { e.currentTarget.style.opacity = '0.5'; e.currentTarget.style.borderColor = 'var(--bd)'; }
                }}
              >
                {img.type === 'image' ? (
                  <img src={img.src} alt={`${i + 1}`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                ) : (
                  <div style={{ width: '100%', height: '100%', background: `linear-gradient(135deg,${img.colors[0]},${img.colors[1]})`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <span style={{ fontSize: '16px', opacity: 0.2 }}>📦</span>
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Right: main large image — 1:1, same height as thumbnails */}
          <div style={{
            flex: '1 1 0', minWidth: 0,
            aspectRatio: '1 / 1', maxHeight: '456px',
            background: `linear-gradient(135deg,${galleryImages[activeImg].colors?.[0] || g[0]},${galleryImages[activeImg].colors?.[1] || g[1]})`,
            borderRadius: '14px', overflow: 'hidden', position: 'relative',
          }}>
            {galleryImages[activeImg].type === 'image' ? (
              <img src={galleryImages[activeImg].src} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            ) : (
              <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '72px', opacity: 0.08 }}>
                📦
              </div>
            )}
            {/* Counter badge */}
            <div style={{
              position: 'absolute', bottom: '12px', right: '12px',
              padding: '4px 10px', background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(10px)',
              borderRadius: '99px', fontSize: '11px', fontWeight: '600',
              color: 'rgba(255,255,255,0.9)', border: '1px solid rgba(255,255,255,0.12)',
            }}>
              {activeImg + 1}/{imgCount}
            </div>
            {/* Prev/Next arrows */}
            {imgCount > 1 && (<>
              <button onClick={() => handleManualNav(goPrev)}
                onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(0,0,0,0.65)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(0,0,0,0.35)'; }}
                style={{
                  position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)',
                  width: '34px', height: '34px', borderRadius: '50%',
                  background: 'rgba(0,0,0,0.35)', backdropFilter: 'blur(8px)',
                  border: '1px solid rgba(255,255,255,0.1)', color: '#fff',
                  fontSize: '16px', cursor: 'pointer', display: 'flex',
                  alignItems: 'center', justifyContent: 'center', transition: 'background 0.2s',
                }}>‹</button>
              <button onClick={() => handleManualNav(goNext)}
                onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(0,0,0,0.65)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(0,0,0,0.35)'; }}
                style={{
                  position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)',
                  width: '34px', height: '34px', borderRadius: '50%',
                  background: 'rgba(0,0,0,0.35)', backdropFilter: 'blur(8px)',
                  border: '1px solid rgba(255,255,255,0.1)', color: '#fff',
                  fontSize: '16px', cursor: 'pointer', display: 'flex',
                  alignItems: 'center', justifyContent: 'center', transition: 'background 0.2s',
                }}>›</button>
            </>)}
          </div>
        </div>

        {/* Content area */}
        <div style={{ display: 'flex', gap: '28px', flexWrap: 'wrap', alignItems: 'flex-start' }}>
          {/* Left column: title, tags, description */}
          <div style={{ flex: '1 1 340px', minWidth: 0 }}>
            <div style={{ fontSize: '11px', fontWeight: '800', color: 'var(--pink)', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: '6px' }}>{item.series}</div>
            <h1 style={{ fontSize: '24px', fontWeight: '800', lineHeight: 1.3, marginBottom: '8px', letterSpacing: '-0.01em' }}>{item.title}</h1>
            {item.pid && <div style={{ fontSize: '11px', color: 'var(--t3)', marginBottom: '12px', fontFamily: 'monospace', opacity: 0.6 }}>{item.pid}</div>}

            {/* ── Data-driven metadata bar ── */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '16px', alignItems: 'center' }}>
              {/* Category */}
              <span style={{
                fontSize: '11px', fontWeight: '600', color: '#e2e8f0',
                background: 'rgba(99,102,241,0.12)', border: '1px solid rgba(99,102,241,0.2)',
                padding: '3px 10px', borderRadius: '99px',
              }}>{catDisplay}</span>
              {/* IP */}
              {ipDisplay && (
                <span style={{
                  fontSize: '11px', fontWeight: '600', color: '#93c5fd',
                  background: 'rgba(59,130,246,0.1)', border: '1px solid rgba(59,130,246,0.18)',
                  padding: '3px 10px', borderRadius: '99px',
                }}>{ipDisplay}</span>
              )}
              {/* Character */}
              {characterDisplay && (
                <span style={{
                  fontSize: '11px', fontWeight: '600', color: '#c4b5fd',
                  background: 'rgba(139,92,246,0.1)', border: '1px solid rgba(139,92,246,0.18)',
                  padding: '3px 10px', borderRadius: '99px',
                }}>{characterDisplay}</span>
              )}
              {/* Officiality */}
              {officialityStyle && (
                <span style={{
                  fontSize: '11px', fontWeight: '600', color: officialityStyle.c,
                  background: officialityStyle.bg, border: `1px solid ${officialityStyle.b}`,
                  padding: '3px 10px', borderRadius: '99px',
                }}>{officialityLabel}</span>
              )}
            </div>

            {/* Tags from tagDefs / free-text */}
            {resolvedTags.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px', marginBottom: '18px' }}>
                {resolvedTags.map((t, i) => {
                  const slug = (item.tagSlugs || [])[i] || '';
                  const clickable = !!onTagClick && !!slug;
                  return clickable ? (
                    <button
                      key={i}
                      onClick={() => onTagClick(slug)}
                      onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,0,144,0.22)'; e.currentTarget.style.borderColor = 'rgba(255,0,144,0.45)'; e.currentTarget.style.color = '#ff40b0'; }}
                      onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(255,0,144,0.1)'; e.currentTarget.style.borderColor = 'rgba(255,0,144,0.22)'; e.currentTarget.style.color = 'var(--pink)'; }}
                      onMouseDown={(e) => { e.currentTarget.style.transform = 'scale(0.95)'; }}
                      onMouseUp={(e) => { e.currentTarget.style.transform = 'scale(1)'; }}
                      style={{
                        fontSize: '12px', color: 'var(--pink)', background: 'rgba(255,0,144,0.1)',
                        padding: '4px 11px', borderRadius: '99px', border: '1px solid rgba(255,0,144,0.22)',
                        cursor: 'pointer', transition: 'all 0.15s', fontFamily: 'inherit',
                      }}
                    >{t.startsWith('#') ? t : `#${t}`}</button>
                  ) : (
                    <span key={i} style={{ fontSize: '12px', color: 'var(--pink)', background: 'rgba(255,0,144,0.1)', padding: '4px 11px', borderRadius: '99px', border: '1px solid rgba(255,0,144,0.22)' }}>
                      {t.startsWith('#') ? t : `#${t}`}
                    </span>
                  );
                })}
              </div>
            )}
            <div style={{ background: 'var(--s1)', border: '1px solid var(--bd)', borderRadius: '14px', padding: '16px 18px', marginBottom: '18px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
                <div style={{ fontSize: '11px', fontWeight: '700', color: 'var(--t2)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>{tx.descL || '描述'}</div>
                {isOwner && !isDelisted && (
                  <button onClick={() => onDescEdit && onDescEdit(item)}
                    onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(59,130,246,0.2)'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(59,130,246,0.08)'; }}
                    style={{ padding: '3px 10px', background: 'rgba(59,130,246,0.08)', border: '1px solid rgba(59,130,246,0.22)', borderRadius: '6px', color: '#60a5fa', fontSize: '10px', fontWeight: '600', cursor: 'pointer', transition: 'all 0.15s' }}
                  >{tx.editDesc || '編輯'}</button>
                )}
              </div>
              {/* Main description */}
              {displayItem.desc ? (
                <div style={{ fontSize: '14px', color: 'rgba(255,255,255,0.75)', lineHeight: 1.8, marginBottom: groupItems.length > 0 ? '16px' : '0' }}>{displayItem.desc}</div>
              ) : (
                groupItems.length === 0 && <div style={{ fontSize: '14px', color: 'rgba(255,255,255,0.75)', lineHeight: 1.8 }}>—</div>
              )}
              {/* Combo items - flat, equal display with inline edit */}
              {groupItems.length > 0 && (
                <>
                  {(displayItem.desc || groupItems.length > 0) && (
                    <div style={{ height: '1px', background: 'var(--bd)', margin: '12px 0 14px' }} />
                  )}
                  <div style={{ fontSize: '10.5px', fontWeight: '700', color: 'var(--pink)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '10px' }}>
                    {lang === 'zh' ? `包含 ${groupItems.length} 件商品` : lang === 'vi' ? `${groupItems.length} sản phẩm` : `${groupItems.length} Items`}
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    {groupItems.map((gi) => {
                      const isEditing = editingGroupId === gi.id;
                      const edit = groupEditState[gi.id] || {};
                      return (
                        <div key={gi.id}
                          style={{
                            background: isEditing ? 'rgba(255,0,144,0.04)' : 'var(--s2)',
                            border: `1px solid ${isEditing ? 'rgba(255,0,144,0.25)' : 'var(--bd)'}`,
                            borderRadius: '10px',
                            padding: isEditing ? '14px 16px' : '10px 12px',
                            transition: 'all 0.2s ease',
                          }}
                        >
                          {/* Row layout: thumbnail + info + actions */}
                          <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
                            {/* Thumbnail */}
                            <div style={{ width: '64px', height: '64px', borderRadius: '8px', overflow: 'hidden', flexShrink: 0, background: 'var(--s3)' }}>
                              {gi.images && gi.images[0] ? (
                                <img src={gi.images[0]} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                              ) : (
                                <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px', opacity: 0.2 }}>📦</div>
                              )}
                            </div>
                            {/* Info area */}
                            <div style={{ flex: 1, minWidth: 0 }}>
                              {/* Title row */}
                              <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px', flexWrap: 'wrap', marginBottom: '3px' }}>
                                <span style={{ fontSize: '13px', fontWeight: '700', color: 'var(--t1)' }}>{gi.title || `#${gi.id}`}</span>
                                {/* Price: editable or display */}
                                {isOwner && !isDelisted && isEditing ? (
                                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                    <input
                                      value={edit.price ?? ''}
                                      onChange={(e) => updateGroupEditField(gi.id, 'price', e.target.value)}
                                      type="text"
                                      inputMode="decimal"
                                      placeholder="Price"
                                      onKeyDown={(e) => e.key === 'Enter' && saveGroupEdit(gi)}
                                      autoFocus
                                      style={{
                                        width: '90px', padding: '2px 6px', fontSize: '13px', fontWeight: '700',
                                        color: 'var(--pink)', background: 'var(--s3)', border: '1px solid rgba(255,0,144,0.4)',
                                        borderRadius: '5px', outline: 'none', fontFamily: 'inherit',
                                      }}
                                    />
                                    <button onClick={() => saveGroupEdit(gi)} disabled={edit.saving}
                                      style={{ padding: '2px 8px', fontSize: '10px', fontWeight: '700', color: '#fff', background: 'var(--pink)', border: 'none', borderRadius: '5px', cursor: edit.saving ? 'not-allowed' : 'pointer', opacity: edit.saving ? 0.6 : 1 }}
                                    >{edit.saving ? '...' : (lang === 'vi' ? 'Lưu' : 'Save')}</button>
                                  </span>
                                ) : (
                                  <span style={{ fontSize: '13px', fontWeight: '800', color: 'var(--pink)', cursor: isOwner && !isDelisted ? 'pointer' : 'default' }}
                                    onClick={isOwner && !isDelisted ? () => startGroupEdit(gi, 'price') : undefined}
                                    title={isOwner && !isDelisted ? (lang === 'vi' ? 'Sửa giá' : 'Click to edit price') : ''}
                                  >{formatGroupItemPrice(gi.price, gi.curr)}</span>
                                )}
                              </div>
                              {/* Condition badge */}
                              {(gi.cond || gi.condition) && (
                                <div style={{ marginBottom: '3px' }}><CondBadge cond={gi.cond || gi.condition} /></div>
                              )}
                              {/* Description: editable or display */}
                              {isOwner && !isDelisted && isEditing ? (
                                <div style={{ marginTop: '4px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                  <textarea
                                    value={edit.desc ?? ''}
                                    onChange={(e) => updateGroupEditField(gi.id, 'desc', e.target.value)}
                                    placeholder="Description..."
                                    rows={2}
                                    maxLength={500}
                                    style={{
                                      width: '100%', padding: '6px 8px', fontSize: '11.5px',
                                      color: 'var(--t1)', background: 'var(--s3)',
                                      border: '1px solid rgba(59,130,246,0.4)', borderRadius: '6px',
                                      outline: 'none', fontFamily: 'inherit', resize: 'vertical', lineHeight: 1.5,
                                    }}
                                  />
                                  <div style={{ display: 'flex', gap: '4px', justifyContent: 'flex-end' }}>
                                    <button onClick={cancelGroupEdit}
                                      style={{ padding: '4px 10px', fontSize: '11px', color: 'var(--t3)', background: 'transparent', border: '1px solid var(--bd)', borderRadius: '5px', cursor: 'pointer', transition: 'all 0.15s' }}>
                                      {tx.cancel || 'Cancel'}</button>
                                    <button onClick={() => saveGroupEdit(gi)} disabled={edit.saving}
                                      style={{ padding: '4px 12px', fontSize: '11px', fontWeight: '600', color: '#fff', background: '#3b82f6', border: 'none', borderRadius: '5px', cursor: edit.saving ? 'not-allowed' : 'pointer', opacity: edit.saving ? 0.6 : 1, transition: 'all 0.15s' }}>
                                      {edit.saving ? '...' : (lang === 'vi' ? 'Lưu' : tx.save || 'Save')}</button>
                                  </div>
                                </div>
                              ) : (
                                (gi.desc || gi.description) && (
                                  <div style={{
                                    fontSize: '11.5px', color: 'var(--t3)', marginTop: '4px', lineHeight: 1.5,
                                    position: 'relative',
                                  }}>
                                    {gi.desc || gi.description}
                                    {/* Inline edit icon for description - only owner sees this */}
                                    {isOwner && !isDelisted && (
                                      <button onClick={() => startGroupEdit(gi, 'desc')}
                                        onMouseEnter={(e) => { e.currentTarget.style.color = '#60a5fa'; e.currentTarget.style.opacity = '1'; }}
                                        onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--t3)'; e.currentTarget.style.opacity = '0'; }}
                                        style={{
                                          marginLeft: '4px', padding: '1px 4px', background: 'none', border: 'none',
                                          color: 'var(--t3)', fontSize: '9px', cursor: 'pointer',
                                          opacity: 0, transition: 'all 0.15s',
                                        }}
                                      >
                                        ✎
                                      </button>
                                    )}
                                  </div>
                                )
                              )}
                              {!isEditing && (gi.desc || gi.description) === undefined && isOwner && !isDelisted && (
                                <button onClick={() => startGroupEdit(gi, 'desc')}
                                  style={{
                                    marginTop: '4px', padding: '2px 8px', background: 'none', border: '1px dashed var(--bd)',
                                    color: 'var(--t3)', fontSize: '10px', borderRadius: '5px', cursor: 'pointer', transition: 'all 0.15s',
                                    opacity: 0, alignSelf: 'flex-start',
                                    // Show on parent hover via CSS-like approach using onMouseEnter/Leave
                                  }}
                                >
                                  + {lang === 'vi' ? 'Thêm mô tả' : lang === 'zh' ? '添加描述' : 'Add desc'}
                                </button>
                              )}
                            </div>
                            {/* Action buttons column for non-editing state */}
                            {isOwner && !isDelisted && !isEditing && (
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', flexShrink: 0, paddingTop: '2px' }}>
                                <button onClick={() => startGroupEdit(gi, 'price')}
                                  onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,0,144,0.12)'; e.currentTarget.style.borderColor = 'rgba(255,0,144,0.35)'; }}
                                  onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(255,0,144,0.06)'; e.currentTarget.style.borderColor = 'rgba(255,0,144,0.22)'; }}
                                  style={{
                                    padding: '3px 8px', background: 'rgba(255,0,144,0.06)', border: '1px solid rgba(255,0,144,0.22)',
                                    borderRadius: '5px', color: 'var(--pink)', fontSize: '9.5px', fontWeight: '700',
                                    cursor: 'pointer', transition: 'all 0.15s', whiteSpace: 'nowrap',
                                  }}
                                >{lang === 'vi' ? 'Sửa giá' : 'Edit Price'}</button>
                                <button onClick={() => startGroupEdit(gi, 'desc')}
                                  onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(59,130,246,0.12)'; e.currentTarget.style.borderColor = 'rgba(59,130,246,0.35)'; }}
                                  onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(59,130,246,0.06)'; e.currentTarget.style.borderColor = 'rgba(59,130,246,0.22)'; }}
                                  style={{
                                    padding: '3px 8px', background: 'rgba(59,130,246,0.06)', border: '1px solid rgba(59,130,246,0.22)',
                                    borderRadius: '5px', color: '#60a5fa', fontSize: '9.5px', fontWeight: '700',
                                    cursor: 'pointer', transition: 'all 0.15s', whiteSpace: 'nowrap',
                                  }}
                                >{lang === 'vi' ? 'Sửa mô tả' : 'Edit Desc'}</button>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Right column: price, seller, contact */}
          <div style={{ flex: '0 0 280px', minWidth: '240px' }}>
            <div style={{ background: 'var(--s1)', border: '1px solid var(--bd)', borderRadius: '16px', padding: '20px', marginBottom: '14px' }}>
              {/* Group variant selector */}
              {groupItems.length > 1 && (
                <div style={{ marginBottom: '14px' }}>
                  <div style={{ fontSize: '10px', fontWeight: '700', color: 'var(--t2)', marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                    {lang === 'zh' ? '價格變體' : lang === 'vi' ? 'Biến thể giá' : 'Price Variants'}
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                    {groupItems.map((gi) => {
                      const isActive = (activeGroupItem && activeGroupItem.id === gi.id) || (!activeGroupItem && gi.id === item.id);
                      return (
                        <button key={gi.id}
                          onClick={() => setActiveGroupItem(gi.id === item.id ? null : gi)}
                          style={{
                            padding: '5px 10px', background: isActive ? 'rgba(255,0,144,0.12)' : 'var(--s2)',
                            border: `1px solid ${isActive ? 'var(--pink)' : 'var(--bd)'}`,
                            borderRadius: '8px', cursor: 'pointer', fontSize: '12px', fontWeight: isActive ? '700' : '500',
                            color: isActive ? 'var(--pink)' : 'var(--t2)', transition: 'all 0.15s',
                          }}>
                          {gi.price}
                        </button>
                      );
                    })}
                  </div>
                  <div style={{ height: '1px', background: 'var(--bd)', margin: '12px 0' }} />
                </div>
              )}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                <div style={{ fontSize: '28px', fontWeight: '800', letterSpacing: '-0.02em' }}>{displayItem.price}</div>
                {user && !isOwner && (
                  <button onClick={() => onToggleFav && onToggleFav(item.id)}
                    onMouseEnter={(e) => { e.currentTarget.style.transform = 'scale(1.1)'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.transform = 'scale(1)'; }}
                    title={isFav ? tx.favRemove : tx.favAdd}
                    style={{
                      width: '34px', height: '34px', borderRadius: '50%',
                      background: isFav ? 'rgba(255,0,144,0.18)' : 'rgba(255,255,255,0.06)',
                      border: `1.5px solid ${isFav ? 'rgba(255,0,144,0.35)' : 'var(--bd)'}`,
                      color: isFav ? '#ff0080' : 'var(--t3)',
                      fontSize: '16px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
                      transition: 'all 0.15s', flexShrink: 0
                    }}>
                    {isFav ? '♥' : '♡'}
                  </button>
                )}
              </div>
              <CondBadge cond={displayItem.cond || displayItem.condition} />
              {isFav && (
                <span style={{ display: 'inline-block', marginTop: '6px', fontSize: '10px', fontWeight: '700', color: '#ff0080', background: 'rgba(255,0,144,0.1)', padding: '3px 8px', borderRadius: '99px', border: '1px solid rgba(255,0,144,0.22)' }}>{tx.favTag}</span>
              )}
              {isInactive && (
                <div style={{ marginTop: '8px', padding: '5px 10px', background: 'rgba(156,163,175,0.12)', border: '1px solid rgba(156,163,175,0.25)', borderRadius: '8px', fontSize: '11px', fontWeight: '700', color: 'var(--t2)', display: 'inline-block' }}>
                  {isDelisted ? tx.statusDelisted : tx.statusSold}
                </div>
              )}
              {/* Shareable link */}
              <div style={{ marginTop: '10px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <button onClick={handleCopyLink}
                  onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(59,130,246,0.15)'; e.currentTarget.style.borderColor = 'rgba(59,130,246,0.35)'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(59,130,246,0.06)'; e.currentTarget.style.borderColor = 'rgba(59,130,246,0.18)'; }}
                  style={{
                    padding: '5px 10px', background: copied ? 'rgba(34,197,94,0.15)' : 'rgba(59,130,246,0.06)',
                    border: `1px solid ${copied ? 'rgba(34,197,94,0.3)' : 'rgba(59,130,246,0.18)'}`,
                    borderRadius: '7px', color: copied ? '#4ade80' : '#60a5fa',
                    fontSize: '11px', fontWeight: '600', cursor: 'pointer',
                    transition: 'all 0.2s', display: 'flex', alignItems: 'center', gap: '5px',
                  }}
                >
                  {copied ? '✓ Copied' : '🔗 Share Link'}
                </button>
                <span style={{
                  fontSize: '10px', color: 'var(--t3)', opacity: 0.6,
                  fontFamily: 'monospace', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1, minWidth: 0,
                }}>
                  {item.shareCode ? `S/${item.shareCode}` : (item.groupId ? `CID:${item.groupId}` : `PID:${item.pid || ''}`)}
                </span>
              </div>
              {isDelisted && item.delistReason && (
                <div style={{ marginTop: '6px', fontSize: '11px', color: 'var(--t3)' }}>{tx.delistReasonLabel}: {item.delistReason}</div>
              )}
              {isDelisted && (
                <div style={{ marginTop: '4px', fontSize: '10px', color: 'var(--t3)', opacity: 0.7 }}>{tx.delistedCannotRestore || '已下架商品無法恢復'}</div>
              )}
              <div style={{ height: '1px', background: 'var(--bd)', margin: '14px 0' }} />
              <div style={{ fontSize: '11px', fontWeight: '700', color: 'var(--t2)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '10px' }}>{tx.sellerInfo || '賣家資訊'}</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '12px', cursor: 'pointer' }} onClick={() => onViewSeller(seller)}>
                <div style={{ width: '40px', height: '40px', borderRadius: '50%', background: seller.c || seller.color || '#333', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: '13px', fontWeight: '800' }}>
                  {seller.i || seller.initials || seller.name?.charAt(0) || '?'}
                </div>
                <div>
                  <div style={{ fontSize: '14px', fontWeight: '700', marginBottom: '3px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span>{seller.name}</span>
                    {seller.uid && <span style={{ fontSize: '10px', color: 'var(--t3)', fontFamily: 'monospace', opacity: 0.5, fontWeight: '500' }}>{seller.uid}</span>}
                    {seller.verified && (
                      <span style={{ fontSize: '10px', fontWeight: '700', color: 'var(--pink)', background: 'rgba(255,0,144,0.1)', padding: '2px 7px', borderRadius: '99px', border: '1px solid rgba(255,0,144,0.25)' }}>{tx.verified}</span>
                    )}
                  </div>
                  <TrustBadge s={seller} vTx={tx.verified} />
                </div>
              </div>
              {isOwner && !isInactive && (
                <div style={{ display: 'flex', gap: '5px', marginBottom: '8px' }}>
                  <button onClick={() => onEditItem && onEditItem(item)}
                    onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,0,144,0.2)'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(255,0,144,0.08)'; }}
                    style={{ flex: 1, padding: '8px 0', background: 'rgba(255,0,144,0.08)', border: '1px solid rgba(255,0,144,0.22)', borderRadius: '8px', color: 'var(--pink)', fontSize: '12px', fontWeight: '600', cursor: 'pointer', transition: 'all 0.15s' }}
                  >{tx.editPrice || '改價'}</button>
                  <button onClick={() => onDescEdit && onDescEdit(item)}
                    onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(59,130,246,0.2)'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(59,130,246,0.08)'; }}
                    style={{ flex: 1, padding: '8px 0', background: 'rgba(59,130,246,0.08)', border: '1px solid rgba(59,130,246,0.22)', borderRadius: '8px', color: '#60a5fa', fontSize: '12px', fontWeight: '600', cursor: 'pointer', transition: 'all 0.15s' }}
                  >{tx.editDesc || '編輯描述'}</button>
                  <button onClick={() => onDelistItem && onDelistItem(item)}
                    onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(156,163,175,0.15)'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(156,163,175,0.06)'; }}
                    style={{ flex: 1, padding: '8px 0', background: 'rgba(156,163,175,0.06)', border: '1px solid rgba(156,163,175,0.18)', borderRadius: '8px', color: 'var(--t2)', fontSize: '12px', fontWeight: '600', cursor: 'pointer', transition: 'all 0.15s' }}
                  >{tx.delistItem}</button>
                </div>
              )}
              {isOwner && isDelisted && (
                <div style={{ marginBottom: '8px', padding: '6px 0', textAlign: 'center', fontSize: '11px', color: 'var(--t3)', background: 'rgba(156,163,175,0.06)', borderRadius: '8px' }}>
                  {tx.statusDelisted} · {tx.delistedCannotRestore || '無法恢復'}
                </div>
              )}
              <PinkBtn onClick={() => { if (!user) { window.history.pushState({ page: 'auth' }, '', '#auth'); window.dispatchEvent(new PopStateEvent('popstate', { state: { page: 'auth' } })); return; } setModal(true); }} style={{ marginBottom: '8px' }}>{tx.contact}</PinkBtn>
              {!isOwner && (
                <button onClick={() => {
                  if (!user) { window.history.pushState({ page: 'auth' }, '', '#auth'); window.dispatchEvent(new PopStateEvent('popstate', { state: { page: 'auth' } })); return; }
                  window.dispatchEvent(new CustomEvent('funoshi-open-chat', { detail: { id: seller.id, name: seller.name, avatar: seller.avatar, color: seller.color || seller.c } }));
                }}
                  onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(59,130,246,0.2)'; e.currentTarget.style.borderColor = 'rgba(59,130,246,0.4)'; e.currentTarget.style.color = '#93c5fd'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(59,130,246,0.08)'; e.currentTarget.style.borderColor = 'rgba(59,130,246,0.22)'; e.currentTarget.style.color = '#60a5fa'; }}
                  onMouseDown={(e) => { e.currentTarget.style.transform = 'scale(0.97)'; e.currentTarget.style.background = 'rgba(59,130,246,0.12)'; }}
                  onMouseUp={(e) => { e.currentTarget.style.transform = 'scale(1)'; e.currentTarget.style.background = 'rgba(59,130,246,0.2)'; }}
                  style={{
                    width: '100%', padding: '12px 0', marginBottom: '8px',
                    background: 'rgba(59,130,246,0.08)', border: '1px solid rgba(59,130,246,0.22)',
                    borderRadius: '12px', fontSize: '14px', fontWeight: '700', color: '#60a5fa',
                    cursor: 'pointer', transition: 'all 0.15s', fontFamily: 'inherit',
                  }}
                >{tx.chatWithSeller || '💬 Chat with Seller'}</button>
              )}
              <GhostBtn onClick={() => onViewSeller(seller)}>{tx.viewSeller}</GhostBtn>
            </div>

            {/* Price History & Edit History */}
            {allHistory.length > 0 && (
              <div style={{ background: 'var(--s1)', border: '1px solid var(--bd)', borderRadius: '16px', padding: '16px 18px' }}>
                <div style={{ fontSize: '11px', fontWeight: '700', color: 'var(--t2)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '10px' }}>{tx.editHistory}</div>
                {allHistory.map((h, i) => (
                  <div key={i} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '6px 0', borderBottom: i < allHistory.length - 1 ? '1px solid var(--bd)' : 'none', fontSize: '12px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '9px', fontWeight: '700', color: h.type === 'price' ? 'var(--pink)' : '#60a5fa', background: h.type === 'price' ? 'rgba(255,0,144,0.1)' : 'rgba(59,130,246,0.1)', padding: '2px 6px', borderRadius: '4px', textTransform: 'uppercase' }}>{h.field}</span>
                      {h.field === 'price' ? (
                        <>
                          <span style={{ textDecoration: 'line-through', color: 'var(--t3)', fontSize: '11px' }}>{h.oldVal}</span>
                          <span style={{ color: 'var(--t3)', fontSize: '10px' }}>→</span>
                          <span style={{ color: 'var(--pink)', fontWeight: '700' }}>{h.newVal}</span>
                        </>
                      ) : (
                        <>
                          <span style={{ fontSize: '11px', color: 'var(--t3)', maxWidth: '200px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={h.oldVal}>
                            {h.field === 'description' ? (h.oldVal ? h.oldVal.slice(0, 30) + (h.oldVal.length > 30 ? '...' : '') : '(空)') : h.oldVal}
                          </span>
                          <span style={{ color: 'var(--t3)', fontSize: '10px' }}>→</span>
                          <span style={{ color: '#93c5fd', fontSize: '11px', maxWidth: '200px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={h.newVal}>
                            {h.field === 'description' ? (h.newVal ? h.newVal.slice(0, 30) + (h.newVal.length > 30 ? '...' : '') : '(空)') : h.newVal}
                          </span>
                        </>
                      )}
                    </div>
                    <span style={{ color: 'var(--t3)', fontSize: '10px', flexShrink: 0, marginLeft: '8px' }}>{new Date(h.time).toLocaleDateString()}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Similar items */}
        {similar.length > 0 && (
          <div style={{ marginTop: '32px' }}>
            <div style={{ fontSize: '13px', fontWeight: '800', color: 'var(--t2)', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: '16px' }}>{tx.similarItems}</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(180px,1fr))', gap: '14px' }}>
              {similar.map((m) => {
                const mg = m.g || m.gradient || ['#333', '#555'];
                return (
                  <div key={m.id} onClick={() => onView(m)} style={{ background: 'var(--s1)', border: '1px solid var(--bd)', borderRadius: '14px', overflow: 'hidden', cursor: 'pointer', transition: 'border-color 0.2s,transform 0.2s' }}
                    onMouseEnter={(e) => { e.currentTarget.style.borderColor = 'rgba(255,0,144,0.25)'; e.currentTarget.style.transform = 'translateY(-3px)'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'var(--bd)'; e.currentTarget.style.transform = 'translateY(0)'; }}>
                    <div style={{ height: '100px', background: `linear-gradient(135deg,${mg[0]},${mg[1]})`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '32px' }}>
                      {m.images && m.images.length > 0
                        ? <img src={m.images[0]} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        : <span style={{ opacity: 0.25 }}>📦</span>
                      }
                    </div>
                    <div style={{ padding: '10px 11px' }}>
                      <div style={{ fontSize: '11px', fontWeight: '700', color: 'var(--t1)', marginBottom: '3px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.title}</div>
                      <div style={{ fontSize: '13px', fontWeight: '800', color: 'var(--pink)' }}>{m.price}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {modal && <SafetyModal item={{ ...item, s: seller }} tx={tx} onClose={() => setModal(false)} />}
    </div>
  );
}
