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

export default function ItemPage({ item, tx, onBack, onViewSeller, onView, onEditItem, onDelistItem, onDescEdit, favIds, onToggleFav, categories, ips, tagDefs, lang }) {
  const { user } = useAuth();
  const [modal, setModal] = useState(false);
  const [seller, setSeller] = useState(null);
  const [similar, setSimilar] = useState([]);
  const [activeImg, setActiveImg] = useState(0);
  const [priceHistory, setPriceHistory] = useState([]);
  const [editHistory, setEditHistory] = useState([]);
  const autoTimer = useRef(null);

  const g = item.g || item.gradient || ['#333', '#555'];
  const galleryImages = buildGalleryImages(item, g);
  const imgCount = galleryImages.length;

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

  useEffect(() => {
    if (item.sellerId) {
      Promise.all([
        api.getSellerItems(item.sellerId).then((d) => setSimilar((d.items || []).filter((m) => m.id !== item.id).slice(0, 4))),
        api.getSeller(item.sellerId).then((d) => setSeller(d.user)),
      ]).catch(() => {});
    }
    // Load price history and edit history
    api.getPriceHistory(item.id).then((d) => setPriceHistory(d.history || [])).catch(() => {});
    api.getEditHistory(item.id).then((d) => setEditHistory(d.history || [])).catch(() => {});
  }, [item]);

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
                {resolvedTags.map((t, i) => (
                  <span key={i} style={{ fontSize: '12px', color: 'var(--pink)', background: 'rgba(255,0,144,0.1)', padding: '4px 11px', borderRadius: '99px', border: '1px solid rgba(255,0,144,0.22)' }}>
                    {t.startsWith('#') ? t : `#${t}`}
                  </span>
                ))}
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
                  >{tx.editDesc || '编辑'}</button>
                )}
              </div>
              <div style={{ fontSize: '14px', color: 'rgba(255,255,255,0.75)', lineHeight: 1.8 }}>{item.desc || '—'}</div>
            </div>
          </div>

          {/* Right column: price, seller, contact */}
          <div style={{ flex: '0 0 280px', minWidth: '240px' }}>
            <div style={{ background: 'var(--s1)', border: '1px solid var(--bd)', borderRadius: '16px', padding: '20px', marginBottom: '14px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                <div style={{ fontSize: '28px', fontWeight: '800', letterSpacing: '-0.02em' }}>{item.price}</div>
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
              <CondBadge cond={item.cond || item.condition} />
              {isFav && (
                <span style={{ display: 'inline-block', marginTop: '6px', fontSize: '10px', fontWeight: '700', color: '#ff0080', background: 'rgba(255,0,144,0.1)', padding: '3px 8px', borderRadius: '99px', border: '1px solid rgba(255,0,144,0.22)' }}>{tx.favTag}</span>
              )}
              {isInactive && (
                <div style={{ marginTop: '8px', padding: '5px 10px', background: 'rgba(156,163,175,0.12)', border: '1px solid rgba(156,163,175,0.25)', borderRadius: '8px', fontSize: '11px', fontWeight: '700', color: 'var(--t2)', display: 'inline-block' }}>
                  {isDelisted ? tx.statusDelisted : tx.statusSold}
                </div>
              )}
              {isDelisted && item.delistReason && (
                <div style={{ marginTop: '6px', fontSize: '11px', color: 'var(--t3)' }}>{tx.delistReasonLabel}: {item.delistReason}</div>
              )}
              {isDelisted && (
                <div style={{ marginTop: '4px', fontSize: '10px', color: 'var(--t3)', opacity: 0.7 }}>{tx.delistedCannotRestore || '已下架商品无法恢复'}</div>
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
                  >{tx.editPrice || '改价'}</button>
                  <button onClick={() => onDescEdit && onDescEdit(item)}
                    onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(59,130,246,0.2)'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(59,130,246,0.08)'; }}
                    style={{ flex: 1, padding: '8px 0', background: 'rgba(59,130,246,0.08)', border: '1px solid rgba(59,130,246,0.22)', borderRadius: '8px', color: '#60a5fa', fontSize: '12px', fontWeight: '600', cursor: 'pointer', transition: 'all 0.15s' }}
                  >{tx.editDesc || '描述'}</button>
                  <button onClick={() => onDelistItem && onDelistItem(item)}
                    onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(156,163,175,0.15)'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(156,163,175,0.06)'; }}
                    style={{ flex: 1, padding: '8px 0', background: 'rgba(156,163,175,0.06)', border: '1px solid rgba(156,163,175,0.18)', borderRadius: '8px', color: 'var(--t2)', fontSize: '12px', fontWeight: '600', cursor: 'pointer', transition: 'all 0.15s' }}
                  >{tx.delistItem}</button>
                </div>
              )}
              {isOwner && isDelisted && (
                <div style={{ marginBottom: '8px', padding: '6px 0', textAlign: 'center', fontSize: '11px', color: 'var(--t3)', background: 'rgba(156,163,175,0.06)', borderRadius: '8px' }}>
                  {tx.statusDelisted} · {tx.delistedCannotRestore || '无法恢复'}
                </div>
              )}
              <PinkBtn onClick={() => { if (!user) { window.history.pushState({ page: 'auth' }, '', '#auth'); window.dispatchEvent(new PopStateEvent('popstate', { state: { page: 'auth' } })); return; } setModal(true); }} style={{ marginBottom: '8px' }}>{tx.contact}</PinkBtn>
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
