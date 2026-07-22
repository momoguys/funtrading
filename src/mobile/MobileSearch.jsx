import React, { useState, useCallback, useEffect, useRef } from 'react';
import { api } from '../utils/api';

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

function SearchCard({ item, lang, onView, favIds, onToggleFav }) {
  const g = item.g || item.gradient || ['#1c1c1e', '#2a2a2e'];
  const img = item.images && item.images[0];
  return (
    <div onClick={() => onView(item)}
      style={{
        display: 'flex', gap: '10px', padding: '10px',
        background: 'var(--s1)', borderRadius: '10px', marginBottom: '8px',
        border: '1px solid rgba(255,255,255,0.04)', cursor: 'pointer',
      }}>
      <div style={{
        width: '72px', height: '72px', borderRadius: '8px', overflow: 'hidden',
        flexShrink: 0, background: `linear-gradient(145deg, ${g[0]}, ${g[1]})`,
      }}>
        {img && <img src={img} alt={item.title} loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />}
      </div>
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
        <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--t1)', lineHeight: 1.3, overflow: 'hidden', textOverflow: 'ellipsis', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', marginBottom: '4px' }}>
          {item.title}
        </div>
        <div style={{ fontSize: '15px', fontWeight: 700, color: 'var(--pink)' }}>
          {formatPrice(item, lang)}
        </div>
      </div>
    </div>
  );
}

export default function MobileSearch({ lang, tx, onView, favIds, onToggleFav, categories, ips, tagDefs }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [sort, setSort] = useState(0);
  const [showFilter, setShowFilter] = useState(false);
  const [selIp, setSelIp] = useState('');
  const [selCat, setSelCat] = useState('');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const timerRef = useRef(null);

  const doSearch = useCallback(async () => {
    setLoading(true);
    try {
      const params = { sort, limit: 50 };
      if (query.trim()) params.q = query.trim();
      if (selIp) params.ip = selIp;
      if (selCat) params.cat = selCat;
      if (minPrice) params.minPrice = minPrice;
      if (maxPrice) params.maxPrice = maxPrice;
      const data = await api.getItems(params);
      setResults(data.items || []);
    } catch (e) {
      console.error('Search failed:', e);
    } finally {
      setLoading(false);
    }
  }, [query, sort, selIp, selCat, minPrice, maxPrice]);

  // Debounced search
  useEffect(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => doSearch(), 300);
    return () => { if (timerRef.current) clearTimeout(timerRef.current); };
  }, [query, sort, selIp, selCat, minPrice, maxPrice]);

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column', background: 'var(--bg)' }}>
      {/* Search header */}
      <div style={{ padding: '12px 16px 8px', flexShrink: 0, position: 'sticky', top: 0, zIndex: 10, background: 'var(--bg)' }}>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <div style={{
            flex: 1, display: 'flex', alignItems: 'center', gap: '8px',
            background: 'var(--s2)', borderRadius: '12px', padding: '0 12px', height: '40px',
          }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.3)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value.slice(0, 80))}
              placeholder={tx.search || 'Search...'}
              style={{ flex: 1, border: 'none', background: 'transparent', color: 'var(--t1)', fontSize: '14px', outline: 'none', fontFamily: 'inherit' }}
            />
            {query && (
              <button onClick={() => setQuery('')} style={{ background: 'none', border: 'none', color: 'var(--t3)', fontSize: '18px', cursor: 'pointer', lineHeight: 1 }}>×</button>
            )}
          </div>
          <button onClick={() => setShowFilter(!showFilter)}
            style={{
              width: '40px', height: '40px', borderRadius: '12px',
              background: showFilter ? 'var(--pink)' : 'var(--s2)',
              border: 'none', color: showFilter ? '#fff' : 'var(--t2)',
              display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0,
            }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="4" y1="6" x2="20" y2="6" /><line x1="7" y1="12" x2="17" y2="12" /><line x1="10" y1="18" x2="14" y2="18" />
            </svg>
          </button>
        </div>

        {/* Sort chips */}
        <div style={{ display: 'flex', gap: '6px', overflowX: 'auto', marginTop: '8px', scrollbarWidth: 'none' }}>
          {(tx.sorts || ['Newest', 'Price↑', 'Price↓', 'Top', 'Random']).map((s, i) => (
            <button key={i} onClick={() => setSort(i)}
              style={{
                flexShrink: 0, padding: '4px 10px', borderRadius: '99px',
                background: sort === i ? 'var(--pink)' : 'var(--s2)',
                color: sort === i ? '#fff' : 'var(--t2)',
                border: 'none', fontSize: '12px', fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap',
              }}>{s}</button>
          ))}
        </div>

        {/* Filter panel */}
        {showFilter && (
          <div style={{ marginTop: '10px', padding: '12px', background: 'var(--s1)', borderRadius: '10px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {/* IP filter */}
            <select value={selIp} onChange={e => setSelIp(e.target.value)}
              style={{ padding: '8px 10px', background: 'var(--s2)', border: '1px solid var(--bd)', borderRadius: '8px', color: 'var(--t1)', fontSize: '13px', outline: 'none', fontFamily: 'inherit' }}>
              <option value="">{tx.sectionIPs || 'All IPs'}</option>
              {(ips || []).map(ip => <option key={ip.slug} value={ip.slug}>{lang === 'zh' ? ip.nameZh || ip.nameEn : lang === 'vi' ? ip.nameVi || ip.nameEn : ip.nameEn}</option>)}
            </select>
            {/* Category filter */}
            <select value={selCat} onChange={e => setSelCat(e.target.value)}
              style={{ padding: '8px 10px', background: 'var(--s2)', border: '1px solid var(--bd)', borderRadius: '8px', color: 'var(--t1)', fontSize: '13px', outline: 'none', fontFamily: 'inherit' }}>
              <option value="">{tx.sectionCategories || 'All Categories'}</option>
              {(categories || []).map(c => <option key={c.slug} value={c.slug}>{lang === 'zh' ? c.nameZh || c.nameEn : lang === 'vi' ? c.nameVi || c.nameEn : c.nameEn}</option>)}
            </select>
            {/* Price range */}
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <input value={minPrice} onChange={e => setMinPrice(e.target.value.replace(/[^0-9]/g, ''))} placeholder={tx.priceMinPh || 'Min'} style={{ flex: 1, padding: '8px 10px', background: 'var(--s2)', border: '1px solid var(--bd)', borderRadius: '8px', color: 'var(--t1)', fontSize: '13px', outline: 'none', fontFamily: 'inherit' }} />
              <span style={{ color: 'var(--t3)' }}>~</span>
              <input value={maxPrice} onChange={e => setMaxPrice(e.target.value.replace(/[^0-9]/g, ''))} placeholder={tx.priceMaxPh || 'Max'} style={{ flex: 1, padding: '8px 10px', background: 'var(--s2)', border: '1px solid var(--bd)', borderRadius: '8px', color: 'var(--t1)', fontSize: '13px', outline: 'none', fontFamily: 'inherit' }} />
            </div>
            <button onClick={() => { setSelIp(''); setSelCat(''); setMinPrice(''); setMaxPrice(''); }}
              style={{ padding: '6px', background: 'var(--s2)', border: 'none', borderRadius: '8px', color: 'var(--t3)', fontSize: '12px', cursor: 'pointer' }}>
              {lang === 'zh' ? '清除筛选' : lang === 'vi' ? 'Xóa lọc' : 'Clear filters'}
            </button>
          </div>
        )}
      </div>

      {/* Results */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '0 12px 80px', WebkitOverflowScrolling: 'touch' }}>
        {loading && (
          <div style={{ padding: '20px', textAlign: 'center' }}>
            <div style={{ width: '28px', height: '28px', margin: '0 auto', border: '3px solid rgba(255,255,255,0.06)', borderTopColor: 'var(--pink)', borderRadius: '50%', animation: 'spin 0.7s linear infinite' }} />
          </div>
        )}
        {!loading && results.length > 0 && (
          <>
            <div style={{ fontSize: '12px', color: 'var(--t3)', padding: '8px 0' }}>
              {results.length} {lang === 'zh' ? '个结果' : lang === 'vi' ? 'kết quả' : 'results'}
            </div>
            {results.map(item => (
              <SearchCard key={item.id} item={item} lang={lang} onView={onView} favIds={favIds} onToggleFav={onToggleFav} />
            ))}
          </>
        )}
        {!loading && results.length === 0 && (
          <div style={{ padding: '60px 20px', textAlign: 'center', color: 'var(--t3)' }}>
            <div style={{ fontSize: '40px', marginBottom: '8px' }}>🔍</div>
            <div style={{ fontSize: '14px' }}>{lang === 'zh' ? '没有找到相关商品' : lang === 'vi' ? 'Không tìm thấy' : 'No results found'}</div>
          </div>
        )}
      </div>
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
