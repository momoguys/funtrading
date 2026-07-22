import React, { useState, useCallback, useRef, useEffect } from 'react';
import { api } from '../utils/api';
import { useAuth } from '../utils/AuthContext';

// Format VND price compactly
function fmtVND(p) {
  const n = Number(p);
  if (isNaN(n)) return p;
  if (n >= 1000000) {
    const v = n / 1000000;
    return v % 1 === 0 ? v + 'tr' : v.toFixed(1).replace(/\.0$/, '') + 'tr';
  }
  if (n >= 1000) {
    const v = n / 1000;
    return v % 1 === 0 ? v + 'K' : v.toFixed(1).replace(/\.0$/, '') + 'K';
  }
  return p;
}

function formatPrice(item, lang) {
  if (item.groupId) return lang === 'zh' ? '多价格' : lang === 'vi' ? 'Nhiều giá' : 'Multi';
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

// Single mobile card
function MobileCard({ item, tx, lang, onView, favIds, onToggleFav }) {
  const { user } = useAuth();
  const isFav = favIds && favIds.includes(item.id);
  const isSold = item.status === 'sold';
  const isDelisted = item.status === 'delisted';
  const isInactive = isSold || isDelisted;
  const g = item.g || item.gradient || ['#1c1c1e', '#2a2a2e'];
  const img = item.images && item.images[0];
  const [imgLoaded, setImgLoaded] = useState(false);
  const [imgError, setImgError] = useState(false);

  const handleFav = (e) => {
    e.stopPropagation();
    if (!user) return;
    onToggleFav(item.id);
  };

  return (
    <div onClick={() => onView(item)}
      style={{
        background: 'var(--s1)', borderRadius: '12px', overflow: 'hidden',
        border: '1px solid rgba(255,255,255,0.05)',
        opacity: isInactive ? 0.45 : 1,
        position: 'relative', breakInsideAvoid: 'avoid',
        marginBottom: '10px',
      }}>
      {/* Image */}
      <div style={{ position: 'relative', width: '100%', paddingTop: '100%', overflow: 'hidden', background: `linear-gradient(145deg, ${g[0]}, ${g[1]})` }}>
        {img && !imgError ? (
          <img src={img} alt={item.title} loading="lazy"
            onLoad={() => setImgLoaded(true)}
            onError={() => setImgError(true)}
            style={{
              position: 'absolute', inset: 0, width: '100%', height: '100%',
              objectFit: 'cover', opacity: imgLoaded ? 1 : 0,
              transition: 'opacity 0.2s',
            }} />
        ) : (
          <div style={{
            position: 'absolute', inset: 0,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: '32px', opacity: 0.3,
          }}>📦</div>
        )}
        {/* Status badge */}
        {isSold && (
          <div style={{ position: 'absolute', top: '6px', left: '6px', background: 'rgba(0,0,0,0.7)', color: '#fff', fontSize: '10px', padding: '2px 6px', borderRadius: '4px', fontWeight: 600 }}>
            {lang === 'zh' ? '已售' : lang === 'vi' ? 'Đã bán' : 'SOLD'}
          </div>
        )}
        {/* Favorite button */}
        {user && (
          <button onClick={handleFav}
            style={{
              position: 'absolute', top: '6px', right: '6px',
              width: '28px', height: '28px', borderRadius: '50%',
              background: 'rgba(0,0,0,0.5)', border: 'none',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              cursor: 'pointer', backdropFilter: 'blur(4px)',
              WebkitTapHighlightColor: 'transparent',
            }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill={isFav ? '#ff0090' : 'none'} stroke={isFav ? '#ff0090' : '#fff'} strokeWidth="2">
              <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
            </svg>
          </button>
        )}
        {/* Combo badge */}
        {item.groupId && (
          <div style={{ position: 'absolute', bottom: '6px', left: '6px', background: 'rgba(234,51,142,0.85)', color: '#fff', fontSize: '9px', padding: '2px 6px', borderRadius: '4px', fontWeight: 700 }}>
            COMBO
          </div>
        )}
      </div>
      {/* Info */}
      <div style={{ padding: '8px 10px' }}>
        <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--t1)', lineHeight: 1.3, overflow: 'hidden', textOverflow: 'ellipsis', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', marginBottom: '4px' }}>
          {item.title}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span style={{ fontSize: '15px', fontWeight: 700, color: 'var(--pink)' }}>
            {formatPrice(item, lang)}
          </span>
          <span style={{ fontSize: '10px', color: 'var(--t3)' }}>
            {timeAgo(item.lastModifiedAt || item.createdAt)}
          </span>
        </div>
      </div>
    </div>
  );
}

export default function MobileHome({ lang, tx, onView, favIds, onToggleFav, categories, ips, tagDefs, refreshSignal, onSearch, onPost, favOnly }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [sort, setSort] = useState(4); // Random by default
  const [ipFilter, setIpFilter] = useState(null);
  const scrollRef = useRef(null);
  const touchStartY = useRef(0);
  const pullDistance = useRef(0);
  const [pullProgress, setPullProgress] = useState(0);

  const loadItems = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const params = { sort, limit: 50 };
      if (favOnly) params.fav = 1;
      if (ipFilter) params.ip = ipFilter;
      const data = await api.getItems(params);
      setItems(data.items || []);
    } catch (e) {
      console.error('Load items failed:', e);
    } finally {
      setLoading(false);
      setRefreshing(false);
      setPullProgress(0);
    }
  }, [sort, ipFilter, favOnly]);

  useEffect(() => {
    loadItems();
  }, [loadItems, refreshSignal]);

  // Pull to refresh
  const onTouchStart = (e) => {
    if (scrollRef.current && scrollRef.current.scrollTop === 0) {
      touchStartY.current = e.touches[0].clientY;
    } else {
      touchStartY.current = 0;
    }
  };

  const onTouchMove = (e) => {
    if (touchStartY.current === 0) return;
    const diff = e.touches[0].clientY - touchStartY.current;
    if (diff > 0 && scrollRef.current.scrollTop === 0) {
      pullDistance.current = Math.min(diff * 0.5, 80);
      setPullProgress(pullDistance.current / 80);
    }
  };

  const onTouchEnd = () => {
    if (pullDistance.current > 60) {
      loadItems(true);
    } else {
      setPullProgress(0);
    }
    pullDistance.current = 0;
    touchStartY.current = 0;
  };

  // Top IPs for quick filter
  const topIPs = (ips || []).slice(0, 10);

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column', background: 'var(--bg)' }}>
      {/* Header */}
      <div style={{
        padding: '12px 16px 8px', flexShrink: 0,
        background: 'var(--bg)', position: 'sticky', top: 0, zIndex: 10,
      }}>
        {/* Title + search icon */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
          <h1 style={{ fontSize: '22px', fontWeight: 800, color: 'var(--pink)', margin: 0 }}>
            {favOnly ? (lang === 'zh' ? '我的收藏' : lang === 'vi' ? 'Yêu thích' : 'Favorites') : 'FunOshi'}
          </h1>
          <button onClick={onSearch}
            style={{
              width: '36px', height: '36px', borderRadius: '50%',
              background: 'var(--s2)', border: 'none', color: 'var(--t2)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              cursor: 'pointer',
            }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
          </button>
        </div>
        {/* IP filter chips */}
        {!favOnly && topIPs.length > 0 && (
          <div onTouchStart={(e) => e.stopPropagation()} onTouchMove={(e) => e.stopPropagation()} style={{ display: 'flex', gap: '6px', overflowX: 'auto', paddingBottom: '2px', WebkitOverflowScrolling: 'touch', scrollbarWidth: 'none' }}>
            <button onClick={() => setIpFilter(null)}
              style={{
                flexShrink: 0, padding: '5px 12px', borderRadius: '99px',
                background: ipFilter === null ? 'var(--pink)' : 'var(--s2)',
                color: ipFilter === null ? '#fff' : 'var(--t2)',
                border: 'none', fontSize: '12px', fontWeight: 600, cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}>
              {tx.btnAll || 'All'}
            </button>
            {topIPs.map(ip => (
              <button key={ip.slug} onClick={() => setIpFilter(ip.slug)}
                style={{
                  flexShrink: 0, padding: '5px 12px', borderRadius: '99px',
                  background: ipFilter === ip.slug ? 'var(--pink)' : 'var(--s2)',
                  color: ipFilter === ip.slug ? '#fff' : 'var(--t2)',
                  border: 'none', fontSize: '12px', fontWeight: 600, cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}>
                {lang === 'zh' ? (ip.nameZh || ip.nameEn) : lang === 'vi' ? (ip.nameVi || ip.nameEn) : ip.nameEn}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Scrollable content */}
      <div ref={scrollRef}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        style={{
          flex: 1, overflowY: 'auto', padding: '0 12px 80px',
          WebkitOverflowScrolling: 'touch',
        }}>
        {/* Pull to refresh indicator */}
        {pullProgress > 0 && (
          <div style={{
            height: pullDistance.current + 'px', display: 'flex',
            alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
          }}>
            <div style={{
              width: '24px', height: '24px', borderRadius: '50%',
              border: '2px solid rgba(255,255,255,0.1)',
              borderTopColor: 'var(--pink)',
              transform: `rotate(${pullProgress * 360}deg)`,
              transition: 'transform 0.1s',
            }} />
          </div>
        )}

        {/* Refreshing spinner */}
        {refreshing && (
          <div style={{ padding: '16px', textAlign: 'center' }}>
            <div style={{
              width: '28px', height: '28px', margin: '0 auto',
              border: '3px solid rgba(255,255,255,0.06)',
              borderTopColor: 'var(--pink)', borderRadius: '50%',
              animation: 'spin 0.7s linear infinite',
            }} />
          </div>
        )}

        {/* Loading state */}
        {loading && !refreshing && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', paddingTop: '12px' }}>
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} style={{
                background: 'var(--s1)', borderRadius: '12px', overflow: 'hidden',
                border: '1px solid rgba(255,255,255,0.03)',
              }}>
                <div style={{ paddingTop: '100%', background: 'var(--s2)', animation: 'shimmer 1.5s infinite' }} />
                <div style={{ padding: '8px 10px' }}>
                  <div style={{ height: '12px', background: 'var(--s2)', borderRadius: '4px', marginBottom: '6px', animation: 'shimmer 1.5s infinite' }} />
                  <div style={{ height: '14px', width: '60%', background: 'var(--s2)', borderRadius: '4px', animation: 'shimmer 1.5s infinite' }} />
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Items grid - 2 column masonry */}
        {!loading && !refreshing && items.length > 0 && (
          <div style={{ columnCount: 2, columnGap: '10px', paddingTop: '4px' }}>
            {items.map(item => (
              <MobileCard key={item.id} item={item} tx={tx} lang={lang}
                onView={onView} favIds={favIds} onToggleFav={onToggleFav} />
            ))}
          </div>
        )}

        {/* Empty state */}
        {!loading && !refreshing && items.length === 0 && (
          <div style={{
            padding: '60px 20px', textAlign: 'center', color: 'var(--t3)',
          }}>
            <div style={{ fontSize: '48px', marginBottom: '12px' }}>📭</div>
            <div style={{ fontSize: '15px' }}>
              {favOnly
                ? (lang === 'zh' ? '还没有收藏' : lang === 'vi' ? 'Chưa có yêu thích' : 'No favorites yet')
                : (lang === 'zh' ? '暂无商品' : lang === 'vi' ? 'Chưa có sản phẩm' : 'No items yet')}
            </div>
          </div>
        )}
      </div>

      <style>{`
        @keyframes spin { to { transform: rotate(360deg); } }
        @keyframes shimmer { 0% { opacity: 0.4; } 50% { opacity: 0.8; } 100% { opacity: 0.4; } }
      `}</style>
    </div>
  );
}
