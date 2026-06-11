import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { api } from '../utils/api';
import { MerchCard } from './MerchCard';
import { useAuth } from '../utils/AuthContext';

export default function HomePage({ lang, tx, onView, onViewSeller, onEditItem, onDelistItem, onDescEdit, search, onSearch, onPost, favIds, onToggleFav, categories, ips, tagDefs }) {
  const { user } = useAuth();
  const [allItems, setAllItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [daily, setDaily] = useState(null);
  const [delistedItems, setDelistedItems] = useState([]);
  const sentinelRef = useRef(null);

  // Filter state: null = all, string = category slug, 'favs' = favorites, 'delisted' = delisted
  const [selectedCat, setSelectedCat] = useState(null);
  // Sort: 0=newest, 1=price asc, 2=price desc, 3=rating
  const [sort, setSort] = useState(0);

  // ── Derive filter chips from categories ──
  const parentCats = useMemo(() => {
    return (categories || []).filter(c => !c.parent).sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
  }, [categories]);

  // Lookup category by slug
  const catBySlug = useMemo(() => {
    const map = {};
    (categories || []).forEach(c => { map[c.slug] = c; });
    return map;
  }, [categories]);

  // Determine which parent is active: if selectedCat is a child, return its parent
  const activeParent = useMemo(() => {
    if (!selectedCat || selectedCat === 'favs' || selectedCat === 'delisted') return null;
    const cat = catBySlug[selectedCat];
    if (!cat) return null;
    return cat.parent || selectedCat; // no parent → it IS the parent
  }, [selectedCat, catBySlug]);

  // Sub-categories: always show children of the active parent
  const subCats = useMemo(() => {
    if (!activeParent) return [];
    return (categories || []).filter(c => c.parent === activeParent).sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
  }, [categories, activeParent]);

  // Get display name for a category
  const getCatName = (cat) => {
    if (!cat) return '';
    if (lang === 'vi') return cat.nameVi || cat.nameEn;
    if (lang === 'en') return cat.nameEn;
    return cat.nameZh || cat.nameEn;
  };

  const loadDaily = useCallback(async () => {
    if (!user) return;
    try {
      const d = await api.getDailyUsage();
      setDaily(d);
    } catch { /* ignore */ }
  }, [user]);

  const trackView = useCallback(async () => {
    if (!user) return;
    try {
      await api.trackView();
      const d = await api.getDailyUsage();
      setDaily(d);
    } catch { /* ignore */ }
  }, [user]);

  const loadItems = useCallback(async () => {
    try {
      setLoading(true);
      const params = {};
      if (search && search.trim()) params.search = search.trim();
      const data = await api.getItems(params);
      const activeItems = (data.items || []).filter(m => m.status !== 'delisted');
      setAllItems(activeItems);
    } catch (e) {
      console.error('Failed to load items:', e);
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => { loadItems(); loadDaily(); trackView(); }, [loadItems, loadDaily, trackView]);

  // Load delisted items when user clicks "已下架"
  useEffect(() => {
    if (selectedCat === 'delisted') {
      api.getItems({ status: 'delisted' }).then(d => setDelistedItems(d.items || [])).catch(() => {});
    }
  }, [selectedCat]);

  // ── Filtering logic ──
  const filtered = useMemo(() => {
    if (selectedCat === 'favs') return allItems.filter(m => favIds.includes(m.id));
    if (selectedCat === 'delisted') return delistedItems;
    if (!selectedCat) return allItems; // "全部"

    const sel = catBySlug[selectedCat];
    if (!sel) return allItems.filter(m => m.categorySlug === selectedCat);

    if (!sel.parent) {
      // selectedCat IS a parent → include parent + all its children
      const childSlugs = subCats.map(c => c.slug);
      return allItems.filter(m => m.categorySlug === selectedCat || childSlugs.includes(m.categorySlug));
    }
    // selectedCat IS a child → exact match only (and its own children if any)
    const grandChildSlugs = (categories || []).filter(c => c.parent === selectedCat).map(c => c.slug);
    if (grandChildSlugs.length > 0) {
      return allItems.filter(m => m.categorySlug === selectedCat || grandChildSlugs.includes(m.categorySlug));
    }
    return allItems.filter(m => m.categorySlug === selectedCat);
  }, [allItems, delistedItems, selectedCat, favIds, subCats, catBySlug, categories]);

  // Sort
  const sorted = useMemo(() => {
    const base = [...filtered].sort((a, b) => {
      return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
    });
    if (sort === 0) return base;
    return [...filtered].sort((a, b) => {
      if (sort === 1) return (parseFloat(String(a.price || '').replace(/[^0-9.]/g, '') || 0) - parseFloat(String(b.price || '').replace(/[^0-9.]/g, '') || 0));
      if (sort === 2) return (parseFloat(String(b.price || '').replace(/[^0-9.]/g, '') || 0) - parseFloat(String(a.price || '').replace(/[^0-9.]/g, '') || 0));
      if (sort === 3) return ((b.seller?.rating || 0) - (a.seller?.rating || 0));
      return 0;
    });
  }, [filtered, sort]);

  const [pageNum, setPageNum] = useState(0);
  const PER_PAGE = 20;

  const displayItems = useMemo(() => {
    if (sorted.length === 0) return [];
    return sorted.slice(0, (pageNum + 1) * PER_PAGE);
  }, [sorted, pageNum]);

  useEffect(() => { setPageNum(0); }, [sorted]);

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || loading || displayItems.length === 0) return;
    const observer = new IntersectionObserver(
      (entries) => { if (entries[0].isIntersecting) setPageNum((p) => p + 1); },
      { rootMargin: '200px' }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [loading, displayItems.length]);

  // Reset selected category when search changes
  useEffect(() => {
    if (search) setSelectedCat(null);
  }, [search]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', overflow: 'hidden' }}>
      {/* Filter bar — sticky */}
      <div style={{ borderBottom: '1px solid rgba(255,255,255,0.04)', flexShrink: 0 }}>
        <div className="nobar" style={{ maxWidth: '1440px', margin: '0 auto', padding: '8px 24px', display: 'flex', gap: '6px', overflowX: 'auto', alignItems: 'center', flexWrap: 'wrap' }}>
          {/* Search bar + add button */}
          <div style={{ display: 'flex', alignItems: 'center', flexShrink: 0, background: 'var(--s2)', border: '1px solid var(--bd)', borderRadius: '99px', padding: '0 4px 0 12px', height: '32px', gap: '6px' }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.28)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
            <input
              placeholder={tx.search}
              value={search || ''}
              onChange={(e) => onSearch && onSearch(e.target.value.slice(0, 80))}
              onKeyDown={(e) => { if (e.key === 'Enter' && onSearch) onSearch(e.target.value); }}
              maxLength={80}
              style={{ width: '120px', border: 'none', background: 'transparent', fontSize: '12.5px', color: 'rgba(255,255,255,0.65)', outline: 'none', fontFamily: 'inherit' }}
            />
            {search && (
              <button onClick={() => onSearch && onSearch('')}
                style={{ background: 'none', border: 'none', color: 'var(--t3)', cursor: 'pointer', fontSize: '13px', padding: '2px', lineHeight: 1 }}
              >×</button>
            )}
            <div style={{ width: '1px', height: '18px', background: 'rgba(255,255,255,0.08)', margin: '0 1px' }} />
            <button onClick={() => onPost && onPost()}
              onMouseEnter={(e) => { e.currentTarget.style.background = '#e00080'; e.currentTarget.style.boxShadow = '0 0 16px rgba(255,0,144,0.45)'; e.currentTarget.style.transform = 'scale(1.08)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'var(--pink)'; e.currentTarget.style.boxShadow = 'none'; e.currentTarget.style.transform = 'scale(1)'; }}
              style={{
                width: '24px', height: '24px', borderRadius: '50%', background: 'var(--pink)',
                border: 'none', color: '#fff', fontSize: '15px', fontWeight: '700',
                cursor: 'pointer', transition: 'all 0.15s', flexShrink: 0,
                display: 'flex', alignItems: 'center', justifyContent: 'center', lineHeight: 1
              }}>+</button>
          </div>

          <div style={{ width: '1px', height: '20px', background: 'rgba(255,255,255,0.08)', margin: '0 2px', flexShrink: 0 }} />

          {/* ── "全部" chip ── */}
          <FilterChip
            active={selectedCat === null}
            onClick={() => setSelectedCat(null)}
            label={lang === 'vi' ? 'Tất cả' : lang === 'en' ? 'All' : '全部'}
            accent
          />

          {/* ── Parent category chips ── */}
          {parentCats.map((cat) => {
            const isActive = selectedCat === cat.slug || catBySlug[selectedCat]?.parent === cat.slug;
            return (
            <FilterChip
              key={cat.slug}
              active={isActive}
              onClick={() => setSelectedCat(isActive ? null : cat.slug)}
              label={getCatName(cat)}
            />
            );
          })}

          <div style={{ width: '1px', height: '20px', background: 'rgba(255,255,255,0.08)', margin: '0 2px', flexShrink: 0 }} />

          {/* ── My Favorites ── */}
          <FilterChip
            active={selectedCat === 'favs'}
            onClick={() => { if (!user) { onPost && onPost(); return; } setSelectedCat(selectedCat === 'favs' ? null : 'favs'); }}
            label={'♥ ' + tx.filtersMyFavs}
            special="favs"
          />

          {/* ── My Delisted ── */}
          <FilterChip
            active={selectedCat === 'delisted'}
            onClick={() => { if (!user) { onPost && onPost(); return; } setSelectedCat(selectedCat === 'delisted' ? null : 'delisted'); }}
            label={tx.filtersMyDelisted}
            special="delisted"
          />

          <div style={{ flex: 1 }} />
          <select value={sort} onChange={(e) => setSort(+e.target.value)} style={{ padding: '7px 11px', background: 'var(--s2)', border: '1px solid var(--bd)', borderRadius: '10px', fontSize: '13px', color: 'var(--t2)', outline: 'none', fontFamily: 'inherit' }}>
            {tx.sorts.map((s, i) => <option key={i} value={i}>{s}</option>)}
          </select>

          {/* ── Sub-category chips row (expanded below parent) ── */}
          {subCats.length > 0 && (
            <div style={{ width: '100%', display: 'flex', gap: '6px', paddingTop: '4px', flexWrap: 'wrap' }}>
              {subCats.map((sub) => (
                <FilterChip
                  key={sub.slug}
                  active={selectedCat === sub.slug}
                  onClick={() => setSelectedCat(selectedCat === sub.slug ? catBySlug[sub.parent]?.slug : sub.slug)}
                  label={getCatName(sub)}
                  small
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Main grid */}
      <main style={{ flex: 1, overflowY: 'auto', maxWidth: '1440px', margin: '0 auto', width: '100%', padding: '20px 24px 48px' }}>
        {loading ? (
          <div className="masonry">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="mc" style={{ background: 'var(--s1)', borderRadius: '14px', overflow: 'hidden', border: '1px solid rgba(255,255,255,0.06)' }}>
                <div className="skel-img" style={{ width: '100%', paddingTop: '75%', background: 'var(--s2)' }} />
                <div style={{ padding: '12px' }}>
                  <div className="skel-line" style={{ width: '45%', height: '10px', marginBottom: '8px' }} />
                  <div className="skel-line" style={{ width: '75%', height: '14px', marginBottom: '4px' }} />
                  <div className="skel-line" style={{ width: '40%', height: '10px', marginBottom: '10px' }} />
                  <div style={{ display: 'flex', gap: '6px', marginBottom: '10px' }}>
                    <div className="skel-line" style={{ width: '44px', height: '20px', borderRadius: '6px' }} />
                    <div className="skel-line" style={{ width: '36px', height: '20px', borderRadius: '6px' }} />
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
                    <div className="skel-line" style={{ width: '24px', height: '24px', borderRadius: '50%' }} />
                    <div className="skel-line" style={{ width: '50%', height: '10px' }} />
                  </div>
                  <div className="skel-line" style={{ width: '35%', height: '12px', marginBottom: '8px' }} />
                  <div className="skel-line" style={{ width: '100%', height: '32px', borderRadius: '10px' }} />
                </div>
              </div>
            ))}
          </div>
        ) : displayItems.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '80px 0', color: 'var(--t3)' }}>
            <div style={{ fontSize: '36px', marginBottom: '12px' }}>🔍</div>
            <div style={{ fontSize: '15px', fontWeight: '600' }}>{tx.empty}</div>
          </div>
        ) : (
          <>
            <div className="masonry">
              {displayItems.map((m) => (
                <MerchCard key={m.id} item={m} tx={tx} lang={lang} onView={onView} onViewSeller={onViewSeller} onEdit={onEditItem} onDelist={onDelistItem} onDescEdit={onDescEdit} favIds={favIds} onToggleFav={onToggleFav} categories={categories} ips={ips} />
              ))}
            </div>
            <div ref={sentinelRef} style={{ height: '1px', marginTop: '-1px' }} />
          </>
        )}
      </main>
    </div>
  );
}

/* ── FilterChip ── */
function FilterChip({ active, onClick, label, accent, special, small }) {
  const isAll = accent && !special;
  const isFavs = special === 'favs';
  const isDelisted = special === 'delisted';

  let defBg = 'rgba(255,255,255,0.05)';
  let defColor = 'rgba(255,255,255,0.45)';
  let defBorder = 'rgba(255,255,255,0.07)';
  let actBg = 'var(--pink)';
  let actColor = '#fff';
  let actBorder = 'var(--pink)';
  let actShadow = '0 0 12px rgba(255,0,144,0.3)';

  if (isFavs) {
    defBg = 'rgba(255,0,144,0.05)';
    defColor = 'rgba(255,0,144,0.55)';
    defBorder = 'rgba(255,0,144,0.15)';
    actBg = 'var(--pink)';
    actColor = '#fff';
    actBorder = 'var(--pink)';
  } else if (isDelisted) {
    defBg = 'rgba(156,163,175,0.05)';
    defColor = 'rgba(156,163,175,0.55)';
    defBorder = 'rgba(156,163,175,0.15)';
    actBg = 'rgba(156,163,175,0.3)';
    actColor = '#fff';
    actBorder = 'rgba(156,163,175,0.5)';
    actShadow = '0 0 12px rgba(156,163,175,0.3)';
  }

  return (
    <button onClick={onClick}
      onMouseEnter={(e) => { if (!active) { e.currentTarget.style.background = 'rgba(255,255,255,0.1)'; e.currentTarget.style.color = 'rgba(255,255,255,0.7)'; } }}
      onMouseLeave={(e) => { if (!active) { e.currentTarget.style.background = defBg; e.currentTarget.style.color = defColor; } }}
      style={{
        padding: small ? '4px 12px' : '6px 15px',
        background: active ? actBg : defBg,
        color: active ? actColor : defColor,
        border: `1px solid ${active ? actBorder : defBorder}`,
        borderRadius: '99px',
        fontSize: small ? '11px' : '12.5px',
        fontWeight: active ? '700' : '500',
        cursor: 'pointer',
        whiteSpace: 'nowrap',
        flexShrink: 0,
        transition: 'all 0.15s',
        boxShadow: active ? actShadow : 'none',
        marginBottom: small ? '2px' : '0',
      }}>
      {label}
    </button>
  );
}
