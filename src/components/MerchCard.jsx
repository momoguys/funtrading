import { useState, useMemo, memo } from 'react';
import { CondBadge, TrustBadge, SafetyModal, tactile } from './SharedUI';
import Icon from './Icon';
import { COND_CMAP, OFFICIALITY_STYLE, getDefaultAvatar } from '../i18n';
import { useAuth } from '../utils/AuthContext';
import { useMedia } from '../utils/useMedia';

/* ── IP lookup helper ── */
function findIp(ips, slug) {
  return (ips || []).find(ip => ip.slug === slug);
}
function findChar(ip, slug) {
  if (!ip || !slug) return null;
  return (ip.characters || []).find(c => c.slug === slug);
}
function ipDisplayName(ip, lang) {
  if (!ip) return '';
  if (lang === 'vi') return ip.nameVi || ip.nameEn;
  if (lang === 'en') return ip.nameEn;
  return ip.nameZh || ip.nameEn;
}
function charDisplayName(ch, lang) {
  if (!ch) return '';
  if (lang === 'vi') return ch.nameVi || ch.nameEn;
  if (lang === 'en') return ch.nameEn;
  return ch.nameZh || ch.nameEn;
}

/* ── Card badges: IP·Character + condition + officiality ── */
function CardBadges({ item, lang, isInactive, ips, onIpClick, onCategoryClick }) {
  const badges = [];

  // IP·Character chip
  const ip = item.ipSlug ? findIp(ips, item.ipSlug) : null;
  const character = ip && item.characterSlug ? findChar(ip, item.characterSlug) : null;

  if (ip) {
    const label = character
      ? `${ipDisplayName(ip, lang)} · ${charDisplayName(character, lang)}`
      : ipDisplayName(ip, lang);
    badges.push({
      key: 'ip',
      label,
      style: { bg: 'rgba(99,102,241,0.1)', color: '#a5b4fc', border: '1px solid rgba(129,140,248,0.18)' },
      clickable: !!onIpClick && !!item.ipSlug,
      onClick: () => onIpClick && onIpClick(item.ipSlug),
    });
  }

  // Condition badge
  if (item.conditionKey) {
    const st = COND_CMAP[item.conditionKey];
    if (st) {
      badges.push({
        key: 'cond',
        label: lang === 'zh' ? st.label_zh : lang === 'vi' ? st.label_vi : st.label_en,
        style: { bg: st.bg, color: st.c, border: `1px solid ${st.b}` },
        clickable: !!onCategoryClick,
        onClick: () => onCategoryClick && onCategoryClick(item.conditionKey, 'condition'),
      });
    }
  }

  // Officiality: only show if fanmade or handmade
  if (item.officiality && item.officiality !== 'official') {
    const ost = OFFICIALITY_STYLE[item.officiality];
    if (ost) {
      badges.push({
        key: 'off',
        label: lang === 'zh' ? ost.label_zh : lang === 'vi' ? ost.label_vi : ost.label_en,
        style: { bg: ost.bg, color: ost.c, border: `1px solid ${ost.b}` },
        clickable: false,
        onClick: null,
      });
    }
  }

  // Fallback: if no data-driven badges, show old cond/type for backward compat
  if (badges.length === 0) {
    if (item.cond) {
      badges.push({
        key: 'cond_old', label: item.cond,
        style: { bg: 'rgba(5,150,105,0.15)', color: '#34d399', border: '1px solid rgba(52,211,153,0.25)' },
        clickable: false, onClick: null,
      });
    }
    if (item.type) {
      badges.push({
        key: 'type_old', label: item.type,
        style: { bg: 'rgba(255,255,255,0.05)', color: 'rgba(255,255,255,0.55)', border: '1px solid rgba(255,255,255,0.08)' },
        clickable: false, onClick: null,
      });
    }
  }

  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', height: '42px', overflow: 'hidden' }}>
      {badges.map((b) => {
        const TagEl = b.clickable ? 'button' : 'span';
        return (
          <TagEl
            key={b.key}
            onClick={b.clickable ? (e) => { e.stopPropagation(); b.onClick && b.onClick(); } : undefined}
            style={{
              display: 'inline-flex', alignItems: 'center',
              fontSize: '9.5px', fontWeight: '700', letterSpacing: '0.04em',
              padding: '3px 8px', borderRadius: '99px',
              background: b.style.bg, color: b.style.color,
              border: b.style.border,
              transition: 'all 0.2s',
              filter: isInactive ? 'grayscale(0.6)' : 'none',
              opacity: isInactive ? 0.6 : 1,
              cursor: b.clickable ? 'pointer' : 'default',
              fontFamily: 'inherit',
            }}
            onMouseEnter={b.clickable ? (e) => {
              e.currentTarget.style.transform = 'scale(1.05)';
              e.currentTarget.style.filter = isInactive ? 'grayscale(0.6) brightness(1.2)' : 'brightness(1.2)';
            } : undefined}
            onMouseLeave={b.clickable ? (e) => {
              e.currentTarget.style.transform = 'scale(1)';
              e.currentTarget.style.filter = isInactive ? 'grayscale(0.6)' : 'none';
            } : undefined}
          >{b.label}</TagEl>
        );
      })}
    </div>
  );
}

function MerchCardImpl({ item, tx, lang, onContact, onView, onViewSeller, onEdit, onDelist, onDescEdit, favIds, onToggleFav, onRefresh, categories, ips, groupCount, groupImages, tagDefs, onTagClick, onPriceClick, onIpClick, onCategoryClick }) {
  const isMobile = useMedia('(max-width: 640px)');
  const { user } = useAuth();
  const [hov, setHov] = useState(false);
  const [modal, setModal] = useState(false);
  const seller = item.seller || item.s || {};
  const g = item.g || item.gradient || ['#1c1c1e', '#2a2a2e'];
  const isOwner = user && (String(item.sellerId) === String(user.id) || String(item.seller?.id) === String(user.id));
  const isSold = item.status === 'sold';
  const isDelisted = item.status === 'delisted';
  const isFav = favIds && favIds.includes(item.id);
  const isInactive = isSold || isDelisted;
  const [favPressed, setFavPressed] = useState(false);

  // Check if expired (past 7 days since creation/refresh)
  const isExpired = item.expiresAt && new Date(item.expiresAt) < new Date() && !isDelisted;
  const daysLeft = item.expiresAt
    ? Math.max(0, Math.ceil((new Date(item.expiresAt) - new Date()) / (24 * 60 * 60 * 1000)))
    : 0;



  // Format relative time (e.g., "5 min ago", "3 hr ago", "2d ago")
  const formatTimeAgo = (dateStr) => {
    if (!dateStr) return '';
    const now = new Date();
    const date = new Date(dateStr);
    const diffMs = now - date;
    const diffMin = Math.floor(diffMs / 60000);
    const diffHr = Math.floor(diffMs / 3600000);
    const diffDay = Math.floor(diffMs / 86400000);

    if (diffMin < 60) return `${diffMin} min ago`;
    if (diffHr < 24) return `${diffHr} hr ago`;
    return `${diffDay}d ago`;
  };

  const timeDisplay = formatTimeAgo(item.lastModifiedAt || item.createdAt);

  // Format price
  const fmtVND = (p) => {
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
  };

  const isInGroup = !!(item.groupId && groupCount && groupCount > 1);
  // Combo: show all uploaded images (up to 4), if more than 4 images then don't show any
  const displayImages = isInGroup && groupImages
    ? (groupImages.length <= 4 ? groupImages : [])
    : (item.images && item.images.length > 0 ? [item.images[0]] : []);

  const displayPrice = (() => {
    if (isInGroup) return tx.multiPrice || '多個價格';
    const raw = item.price;
    // If price is empty or not set, display "待定"
    if (!raw || raw.trim() === '') {
      return lang === 'zh' ? '待定' : lang === 'vi' ? 'Chưa xác định' : 'Pending';
    }
    const curr = item.curr;
    if (curr === 0) return fmtVND(raw);
    if (curr === 1) return 'NT$ ' + raw;
    if (curr === 2) return '$ ' + raw;
    return raw;
  })();

  // Resolve tags from tagSlugs + tagDefs
  const resolvedTags = useMemo(() => {
    const slugs = item.tagSlugs || [];
    const freeTags = item.tags || [];
    const tagMap = new Map((tagDefs || []).map(t => [t.slug, t]));
    const names = slugs.map(s => {
      const td = tagMap.get(s);
      if (td) {
        if (lang === 'zh') return td.nameZh || td.nameEn;
        if (lang === 'vi') return td.nameVi || td.nameEn;
        return td.nameEn;
      }
      return s;
    });
    if (names.length === 0) {
      return freeTags.map((t, i) => ({ name: t, slug: '', free: true }));
    }
    return names.map((n, i) => ({ name: n, slug: slugs[i] || '', free: false }));
  }, [item.tagSlugs, item.tags, tagDefs, lang]);

  return (
    <>
      <div className="mc" onMouseEnter={() => setHov(true)} onMouseLeave={() => setHov(false)} style={{
        background: 'var(--s1)',
        borderRadius: '14px',
        overflow: 'hidden',
        border: `1px solid ${hov ? 'rgba(255,0,144,0.2)' : 'rgba(255,255,255,0.06)'}`,
        boxShadow: hov
          ? '0 0 0 1px rgba(255,0,144,0.08), 0 16px 48px rgba(0,0,0,0.55), 0 0 30px rgba(255,0,144,0.04)'
          : '0 2px 8px rgba(0,0,0,0.25)',
        transform: hov && !isInactive ? 'translateY(-4px)' : 'translateY(0)',
        transition: 'all 0.25s cubic-bezier(0.33, 1, 0.68, 1)',
        opacity: isInactive ? 0.4 : 1,
        filter: isInactive ? 'grayscale(0.85)' : 'none',
        position: 'relative',
        zIndex: hov ? 10 : 1,
      }}>
        {/* IMAGE AREA */}
        <div onClick={() => onView(item)} onContextMenu={(e) => e.preventDefault()} style={{
          position: 'relative', width: '100%', paddingTop: '75%',
          cursor: 'pointer', overflow: 'hidden',
          userSelect: 'none', WebkitUserSelect: 'none',
        }}>
          <div style={{ position: 'absolute', inset: 0, background: `linear-gradient(145deg, ${g[0]}, ${g[1]})` }} />
          <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none',
            background: 'repeating-linear-gradient(45deg, rgba(255,255,255,0) 0, rgba(255,255,255,0) 8px, rgba(255,255,255,0.015) 8px, rgba(255,255,255,0.015) 10px)' }} />
          <div style={{ position: 'absolute', inset: 0, transform: hov && !isInactive ? 'scale(1.03)' : 'scale(1)', transition: 'transform 0.35s cubic-bezier(0.33, 1, 0.68, 1)' }}>
            {/* Multi-image grid for grouped items */}
            {isInGroup && displayImages.length > 1 ? (
              <div style={{ position: 'absolute', inset: 0, display: 'grid', gridTemplateColumns: '1fr 1fr', gridTemplateRows: '1fr 1fr', gap: '3px', padding: '3px', background: 'rgba(0,0,0,0.25)' }}>
                {displayImages.map((img, i) => (
                  <div key={i} style={{
                    overflow: 'hidden',
                    background: 'var(--s2)',
                    borderRadius: '8px',
                    border: '1.5px solid rgba(255,255,255,0.1)',
                    boxShadow: 'inset 0 0 24px rgba(0,0,0,0.18)',
                    position: 'relative'
                  }}>
                    {img ? (
                      <img 
                        src={img} 
                        alt="" 
                        loading="lazy" 
                        draggable="false"
                        style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', userSelect: 'none', WebkitUserSelect: 'none' }}
                        onError={(e) => { 
                          e.target.style.display = 'none'; 
                          e.target.parentElement.style.background = 'var(--s2)'; 
                        }}
                      />
                    ) : (
                      <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '24px', opacity: 0.15 }}>📦</div>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <>
                {item.images && item.images.length > 0 ? (
                  <img 
                    src={item.images[0]} 
                    alt="" 
                    loading="lazy" 
                    draggable="false"
                    style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', userSelect: 'none', WebkitUserSelect: 'none' }}
                    onError={(e) => { 
                      e.target.style.display = 'none'; 
                      e.target.parentElement.parentElement.style.background = `linear-gradient(145deg, ${g[0]}, ${g[1]})`; 
                    }}
                  />
                ) : (
                  <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '56px', opacity: 0.15, userSelect: 'none' }}>
                    📦
                  </div>
                )}
              </>
            )}
          </div>
          <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: '50%',
            background: 'linear-gradient(to top, rgba(0,0,0,0.55) 0%, rgba(0,0,0,0.15) 50%, transparent 100%)',
            pointerEvents: 'none', zIndex: 1 }} />
          
          {/* Price display on image - non-clickable badge */}
          <div
            style={{
              position: 'absolute', bottom: '10px', left: '10px', zIndex: 2,
              fontSize: '16px', fontWeight: '800', color: '#fff',
              background: 'rgba(0,0,0,0.55)',
              backdropFilter: 'blur(6px)',
              padding: '6px 14px', borderRadius: '12px',
              pointerEvents: 'none',
              border: '1px solid rgba(255,255,255,0.1)',
              textShadow: '0 1px 3px rgba(0,0,0,0.5)',
              cursor: 'default',
            }}
          >{displayPrice}</div>

          {/* Favorite button */}
          {user && !isOwner && !isDelisted && (
            <button
              onPointerDown={(e) => { e.stopPropagation(); setFavPressed(true); }}
              onPointerUp={() => setFavPressed(false)}
              onPointerLeave={() => { setFavPressed(false); setHov(false); }}
              onPointerOver={(e) => { e.stopPropagation(); setHov(true); }}
              onPointerOut={() => setHov(false)}
              onClick={(e) => { e.stopPropagation(); onToggleFav && onToggleFav(item.id); }}
              title={isFav ? tx.favRemove : tx.favAdd}
              style={{
                position: 'absolute', top: '10px', right: '10px', zIndex: 3,
                width: '30px', height: '30px', borderRadius: '50%',
                background: isFav ? 'rgba(255,0,144,0.22)' : 'rgba(0,0,0,0.45)',
                backdropFilter: 'blur(12px)',
                WebkitBackdropFilter: 'blur(12px)',
                border: `1.5px solid ${isFav ? 'rgba(255,0,144,0.45)' : 'rgba(255,255,255,0.12)'}`,
                color: isFav ? '#ff1493' : 'rgba(255,255,255,0.7)',
                fontSize: '14px', cursor: 'pointer',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                transition: 'transform 0.18s cubic-bezier(0.33, 1, 0.68, 1), box-shadow 0.18s ease, background 0.18s ease',
                transform: favPressed ? 'scale(0.92)' : (hov ? 'scale(1.12)' : 'scale(1)'),
                boxShadow: hov ? '0 0 16px rgba(255,0,144,0.5)' : '0 2px 8px rgba(0,0,0,0.3)',
                touchAction: 'manipulation',
                WebkitTapHighlightColor: 'transparent',
              }}>
              <span style={{ lineHeight: 1, display: 'inline-flex' }}>{isFav ? <Icon name="heart" size={14} color="#ff1493" /> : <Icon name="heartL" size={14} />}</span>
            </button>
          )}

          {/* Inactive overlay */}
          {isInactive && (
            <div style={{ position: 'absolute', inset: 0, zIndex: 2, background: 'rgba(0,0,0,0.35)', display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }}>
              <span style={{ fontSize: '12px', fontWeight: '800', color: '#fff', background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(8px)', padding: '6px 16px', borderRadius: '99px', letterSpacing: '0.05em' }}>
                {isDelisted ? (tx.statusDelisted || '已下架') : tx.statusSold}
              </span>
            </div>
          )}
        </div>

        {/* CONTENT AREA */}
        <div style={{ padding: '14px 15px 15px' }}>
          {/* Time display + group count - moved from image overlay */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
            {timeDisplay && (
              <span style={{ fontSize: '10.5px', fontWeight: '600', color: 'var(--t3)' }}>
                {timeDisplay}
              </span>
            )}
            {isInGroup && (
              <span style={{ fontSize: '9.5px', fontWeight: '700', color: 'var(--pink)', background: 'rgba(234,51,142,0.1)', padding: '1px 7px', borderRadius: '99px', border: '1px solid rgba(234,51,142,0.18)' }}>
                {groupCount} items
              </span>
            )}
          </div>
          {/* IP label - left-aligned with title, no extra padding */}
          <div style={{ marginBottom: '6px' }}>
            {(() => {
              const ipObj = item.ipSlug ? findIp(ips, item.ipSlug) : null;
              const ipName = ipObj ? ipDisplayName(ipObj, lang) : '';
              const series = item.series || '';
              const label = ipName && series ? `${ipName} - ${series}` : (ipName || series || '-');
              const clickable = !!onIpClick && !!item.ipSlug;
              const TagEl = clickable ? 'button' : 'div';
              return (
                <TagEl
                  title={clickable ? (tx?.filterByIp || '按 IP 篩選') : (ipName && series ? `${ipName} - ${series}` : (ipName || series || '-'))}
                  onClick={clickable ? (e) => { e.stopPropagation(); onIpClick(item.ipSlug); } : undefined}
                  style={{
                    fontSize: '10px', fontWeight: '800', letterSpacing: '0.07em',
                    color: isInactive ? 'var(--t3)' : 'var(--pink)',
                    whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                    background: 'transparent',
                    border: clickable ? '1px solid transparent' : 'none',
                    padding: '0',
                    margin: '0',
                    borderRadius: clickable ? '6px' : '0',
                    cursor: clickable ? 'pointer' : 'default',
                    transition: 'all 0.15s',
                    fontFamily: 'inherit',
                    display: 'inline-block',
                    lineHeight: 1.2,
                  }}
                  onMouseEnter={clickable ? (e) => {
                    e.currentTarget.style.background = 'rgba(234,51,142,0.12)';
                    e.currentTarget.style.borderColor = 'rgba(234,51,142,0.3)';
                    e.currentTarget.style.padding = '0 6px';
                  } : undefined}
                  onMouseLeave={clickable ? (e) => {
                    e.currentTarget.style.background = 'transparent';
                    e.currentTarget.style.borderColor = 'transparent';
                    e.currentTarget.style.padding = '0';
                  } : undefined}
                >{label}</TagEl>
              );
            })()}
          </div>

          {/* Title */}
          <div onClick={() => onView(item)} style={{ cursor: 'pointer', marginBottom: '8px' }}>
            <div title={item.title} style={{
              fontSize: '14px', fontWeight: '700', lineHeight: 1.35,
              color: isInactive ? 'var(--t3)' : 'var(--t1)',
              whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
            }}>{item.title}</div>
          </div>

          {/* Tags - single row with overflow handling (always reserve height for consistency) */}
          <div style={{ 
            height: '24px', // 固定高度占位
            marginBottom: '8px',
            display: 'flex', 
            flexWrap: 'nowrap', 
            alignItems: 'center',
            gap: '4px', 
            overflowX: 'auto',
            overflowY: 'hidden',
            paddingBottom: '2px',
            scrollbarWidth: 'none',
            msOverflowStyle: 'none',
          }}>
            {resolvedTags.length > 0 ? resolvedTags.slice(0, 6).map((t, i) => {
              const clickable = !!onTagClick && !!t.slug;
              const TagEl = clickable ? 'button' : 'span';
              return (
                <TagEl
                  key={i}
                  onClick={clickable ? (e) => { e.stopPropagation(); onTagClick(t.slug); } : undefined}
                  {...(clickable ? tactile : {})}
                  onMouseEnter={clickable ? (e) => {
                    e.currentTarget.style.background = 'rgba(255,0,144,0.22)';
                    e.currentTarget.style.borderColor = 'rgba(255,0,144,0.45)';
                    e.currentTarget.style.color = '#ff40b0';
                  } : undefined}
                  onMouseLeave={clickable ? (e) => {
                    e.currentTarget.style.background = 'rgba(255,0,144,0.1)';
                    e.currentTarget.style.borderColor = 'rgba(255,0,144,0.22)';
                    e.currentTarget.style.color = 'var(--pink)';
                  } : undefined}
                  onMouseDown={clickable ? (e) => { e.currentTarget.style.transform = 'scale(0.95)'; } : undefined}
                  onMouseUp={clickable ? (e) => { e.currentTarget.style.transform = 'scale(1)'; } : undefined}
                  style={{
                    fontSize: '10.5px', color: 'var(--pink)', background: 'rgba(255,0,144,0.1)',
                    padding: '2px 8px', borderRadius: '99px', border: '1px solid rgba(255,0,144,0.22)',
                    cursor: clickable ? 'pointer' : 'default',
                    transition: 'all 0.15s', fontFamily: 'inherit', lineHeight: '1.4',
                    flexShrink: 0,
                  }}
                >{t.name.startsWith('#') ? t.name : `#${t.name}`}</TagEl>
              );
            }) : (
              <span style={{ fontSize: '10px', color: 'transparent' }}>·</span>
            )}
          </div>

          {/* Location/City badge - clickable with interactive feedback */}
          <div className="hide-mobile" style={{ marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '4px' }}>
            <button
              onClick={(e) => { 
                e.stopPropagation();
                if (onLocationClick && item.city) {
                  onLocationClick(item.city);
                }
              }}
              {...tactile}
              onMouseEnter={(e) => {
                if (item.city) {
                  e.currentTarget.style.background = 'rgba(6,182,212,0.22)';
                  e.currentTarget.style.borderColor = 'rgba(6,182,212,0.45)';
                  e.currentTarget.style.color = '#22d3ee';
                }
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = 'rgba(6,182,212,0.1)';
                e.currentTarget.style.borderColor = 'rgba(6,182,212,0.18)';
                e.currentTarget.style.color = '#67e8f9';
                e.currentTarget.style.transform = '';
              }}
              onMouseDown={(e) => { if (item.city) e.currentTarget.style.transform = 'scale(0.95)'; }}
              onMouseUp={(e) => { e.currentTarget.style.transform = 'scale(1)'; }}
              style={{
                fontSize: '10px', fontWeight: '600', color: '#67e8f9',
                background: 'rgba(6,182,212,0.1)', border: '1px solid rgba(6,182,212,0.18)',
                padding: '2px 8px', borderRadius: '99px',
                display: 'inline-flex', alignItems: 'center', gap: '3px',
                filter: isInactive ? 'grayscale(0.6)' : 'none', 
                opacity: isInactive ? 0.6 : 1,
                cursor: item.city ? 'pointer' : 'default',
                transition: 'all 0.15s',
                fontFamily: 'inherit',
                borderStyle: 'solid',
              }}
            >
              <Icon name="pin" size={12} /> 
              {item.city ? (tx.cities?.[item.city] || item.city) : 'Earth'}
            </button>
          </div>

          {/* Badges: IP·Character + condition + officiality */}
          <div className="hide-mobile" style={{ marginBottom: '10px' }}>
            <CardBadges item={item} lang={lang} isInactive={isInactive} ips={ips} onIpClick={onIpClick} onCategoryClick={onCategoryClick} />
          </div>



          {/* Divider */}
          <div className="hide-mobile" style={{ height: '1px', background: 'rgba(255,255,255,0.04)', marginBottom: '10px' }} />

          {/* Seller row */}
          <div className="hide-mobile" style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
            <div onClick={() => onViewSeller(seller)} style={{
              width: '28px', height: '28px', borderRadius: '50%',
              background: seller.c || seller.color || '#333', flexShrink: 0, cursor: 'pointer',
              border: '2px solid rgba(255,255,255,0.06)', overflow: 'hidden',
            }}>
              {seller.avatar ? (
                <img 
                  src={seller.avatar} 
                  alt="" 
                  loading="lazy" 
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  onError={(e) => { 
                    e.target.src = getDefaultAvatar(seller.id); 
                    e.target.onerror = null; 
                  }}
                />
              ) : (
                <img src={getDefaultAvatar(seller.id)} alt="" loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              )}
            </div>
            <div style={{ flex: 1, minWidth: 0, cursor: 'pointer' }} onClick={() => onViewSeller(seller)}>
              <div style={{ fontSize: '11.5px', fontWeight: '600', color: 'var(--t2)', display: 'flex', alignItems: 'center', gap: '5px' }}>
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {seller.name || '-'}
                </span>
                {seller.verified && (
                  <span style={{ fontSize: '9px', fontWeight: '800', color: 'var(--pink)', background: 'rgba(255,0,144,0.1)', padding: '1px 5px', borderRadius: '99px', border: '1px solid rgba(255,0,144,0.2)', flexShrink: 0 }}>
                    {tx.verified}
                  </span>
                )}
              </div>
              <TrustBadge s={seller} vTx={tx.verified} compact />
            </div>
          </div>

          {/* Bottom action area - unified height for all cards */}
          <div className="hide-mobile" style={{ minHeight: '36px' }}>
            {/* Expired badge for active but expired items */}
            {isExpired && !isOwner && (
              <div style={{
                padding: '8px 0', textAlign: 'center',
                fontSize: '11px', fontWeight: '700', color: '#fb923c',
                background: 'rgba(251,146,60,0.08)', border: '1px solid rgba(251,146,60,0.2)',
                borderRadius: '10px',
              }}>{tx.expiredBadge || 'Expired'}</div>
            )}
            {/* Days remaining for owner */}
            {isOwner && !isInactive && daysLeft > 0 && daysLeft <= 3 && (
              <div style={{
                padding: '5px 0', marginBottom: '6px', textAlign: 'center',
                fontSize: '10px', fontWeight: '700', color: '#fdba74',
                background: 'rgba(251,146,60,0.08)', border: '1px solid rgba(251,146,60,0.15)',
                borderRadius: '6px',
              }}>{tx.expiresIn ? tx.expiresIn(daysLeft) : `${daysLeft}d left`}</div>
            )}
            {/* Owner: two action buttons (edit, delist) */}
            {!isDelisted && !isInactive && isOwner && (
              <div style={{ display: 'flex', gap: '4px' }}>
                <button onClick={(e) => { e.stopPropagation(); onEdit && onEdit(item); }}
                  {...tactile}
                  onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,0,144,0.18)'; e.currentTarget.style.borderColor = 'rgba(255,0,144,0.35)'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(255,0,144,0.06)'; e.currentTarget.style.borderColor = 'rgba(255,0,144,0.18)'; e.currentTarget.style.transform = ''; }}
                  style={{ flex: 1, padding: '8px 0', background: 'rgba(255,0,144,0.06)', border: '1px solid rgba(255,0,144,0.18)', borderRadius: '10px', color: 'var(--pink)', fontSize: '11px', fontWeight: '600', cursor: 'pointer', transition: 'all 0.2s cubic-bezier(0.33, 1, 0.68, 1)', letterSpacing: '0.03em' }}>
                  {tx.editPrice || '改價'}
                </button>
                <button onClick={(e) => { e.stopPropagation(); onDelist && onDelist(item); }}
                  {...tactile}
                  onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(156,163,175,0.15)'; e.currentTarget.style.borderColor = 'rgba(156,163,175,0.28)'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(156,163,175,0.05)'; e.currentTarget.style.borderColor = 'rgba(156,163,175,0.14)'; e.currentTarget.style.transform = ''; }}
                  style={{ flex: 1, padding: '8px 0', background: 'rgba(156,163,175,0.05)', border: '1px solid rgba(156,163,175,0.14)', borderRadius: '10px', color: 'var(--t2)', fontSize: '11px', fontWeight: '600', cursor: 'pointer', transition: 'all 0.2s cubic-bezier(0.33, 1, 0.68, 1)', letterSpacing: '0.03em' }}>
                  {tx.delistItem}
                </button>
              </div>
            )}
            {/* Contact Seller button for non-owners */}
            {!isDelisted && !isOwner && (
              <button
                onClick={() => { if (!user) { window.history.pushState({ page: 'auth' }, '', '#auth'); window.dispatchEvent(new PopStateEvent('popstate', { state: { page: 'auth' } })); return; } setModal(true); }}
                {...tactile}
                onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,0,144,0.08)'; e.currentTarget.style.borderColor = 'rgba(255,0,144,0.4)'; e.currentTarget.style.color = '#ff1493'; e.currentTarget.style.boxShadow = '0 0 14px rgba(255,0,144,0.12)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.borderColor = 'rgba(255,0,144,0.2)'; e.currentTarget.style.color = 'var(--pink)'; e.currentTarget.style.boxShadow = 'none'; }}
                style={{
                  width: '100%', padding: '8px 0', background: 'transparent',
                  border: '1px solid rgba(255,0,144,0.2)', borderRadius: '10px',
                  fontSize: '12px', fontWeight: '600', color: 'var(--pink)',
                  cursor: 'pointer', transition: 'all 0.2s cubic-bezier(0.33, 1, 0.68, 1)',
                  letterSpacing: '0.03em',
                }}>{tx.contact || 'Contact Seller'}</button>
            )}
          </div>
        </div>
      </div>
      {modal && <SafetyModal item={{ ...item, s: seller }} tx={tx} onClose={() => setModal(false)} />}
    </>
  );
}

// 用 memo 包裹：仅当 item/favIds/handler 变化时重渲染
// 自定义比较：避免回调函数引用变化导致全部重渲染
export const MerchCard = memo(MerchCardImpl, (prev, next) => {
  return prev.item === next.item
    && prev.favIds === next.favIds
    && prev.onToggleFav === next.onToggleFav
    && prev.onView === next.onView
    && prev.onViewSeller === next.onViewSeller
    && prev.onEdit === next.onEdit
    && prev.onDelist === next.onDelist
    && prev.onLocationClick === next.onLocationClick
    && prev.onTagClick === next.onTagClick
    && prev.onPriceClick === next.onPriceClick
    && prev.onIpClick === next.onIpClick
    && prev.onCategoryClick === next.onCategoryClick
    && prev.tx === next.tx
    && prev.lang === next.lang
    && prev.tagDefs === next.tagDefs
    && prev.groupCount === next.groupCount
    && JSON.stringify(prev.groupImages) === JSON.stringify(next.groupImages);
});
