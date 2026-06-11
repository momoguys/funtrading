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
  // Tag filter state: array of tag slugs
  const [selectedTags, setSelectedTags] = useState([]);
  // IP filter state: single IP slug or null
  const [selectedIp, setSelectedIp] = useState(null);
  // Sort: 0=newest, 1=price asc, 2=price desc, 3=rating
  const [sort, setSort] = useState(0);

  // Expand/collapse sections (show 8 by default)
  const [expandedSections, setExpandedSections] = useState({ cats: false, subCats: false, tags: false, ips: false });
  const SIDEBAR_DEFAULT = 8;
  const IPS_PER_GROUP = 5;
  const CATS_DEFAULT = 5;

  // Sidebar collapse state — always open by default
  const [sidebarOpen, setSidebarOpen] = useState(true);

  // Sidebar bounce ref
  const sidebarRef = useRef(null);
  const bounceRef = useRef(null);

  useEffect(() => {
    const el = sidebarRef.current;
    if (!el) return;
    const handleScroll = () => {
      const { scrollTop, scrollHeight, clientHeight } = el;
      const atBottom = scrollTop + clientHeight >= scrollHeight - 3;
      if (atBottom) {
        clearTimeout(bounceRef.current);
        el.style.transform = 'translateY(-6px)';
        el.style.transition = 'transform 0.12s ease-out';
        bounceRef.current = setTimeout(() => {
          el.style.transform = 'translateY(0)';
          el.style.transition = 'transform 0.4s cubic-bezier(0.34, 1.56, 0.64, 1)';
        }, 80);
      }
    };
    el.addEventListener('scroll', handleScroll, { passive: true });
    return () => el.removeEventListener('scroll', handleScroll);
  }, []);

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
    let items = allItems;
    
    // Category filter
    if (selectedCat === 'favs') items = items.filter(m => favIds.includes(m.id));
    else if (selectedCat === 'delisted') items = delistedItems;
    else if (selectedCat) {
      const sel = catBySlug[selectedCat];
      if (!sel) items = items.filter(m => m.categorySlug === selectedCat);
      else if (!sel.parent) {
        // selectedCat IS a parent → include parent + all its children
        const childSlugs = subCats.map(c => c.slug);
        items = items.filter(m => m.categorySlug === selectedCat || childSlugs.includes(m.categorySlug));
      } else {
        // selectedCat IS a child → exact match only (and its own children if any)
        const grandChildSlugs = (categories || []).filter(c => c.parent === selectedCat).map(c => c.slug);
        if (grandChildSlugs.length > 0) {
          items = items.filter(m => m.categorySlug === selectedCat || grandChildSlugs.includes(m.categorySlug));
        } else {
          items = items.filter(m => m.categorySlug === selectedCat);
        }
      }
    }
    // If no category selected (selectedCat === null), show all items
    
    // Tag filter
    if (selectedTags.length > 0) {
      items = items.filter(m => 
        selectedTags.some(tagSlug => 
          (m.tagSlugs || []).includes(tagSlug)
        )
      );
    }

    // IP filter (single select)
    if (selectedIp) {
      items = items.filter(m => m.ipSlug === selectedIp);
    }
    
    return items;
  }, [allItems, delistedItems, selectedCat, favIds, selectedTags, selectedIp, subCats, catBySlug, categories]);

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

  // Reset selected category, IP and tags when search changes
  useEffect(() => {
    if (search) { setSelectedCat(null); setSelectedIp(null); setSelectedTags([]); }
  }, [search]);

  return (
    <div style={{ display: 'flex', height: '100%', overflow: 'hidden', position: 'relative' }}>
      {/* Sidebar — refined dark theme */}
      <aside ref={sidebarRef} style={{
        width: sidebarOpen ? '220px' : '0px', overflow: sidebarOpen ? 'auto' : 'hidden',
        flexShrink: 0, background: '#0a0a0a', borderRight: sidebarOpen ? '1px solid #1a1a1a' : '1px solid transparent',
        scrollBehavior: 'smooth', overscrollBehavior: 'contain',
        transition: 'width 0.3s cubic-bezier(0.33, 1, 0.68, 1)',
        opacity: sidebarOpen ? 1 : 0,
      }}>
        <div style={{ minWidth: '220px', paddingBottom: '20px' }}>
        
        {/* Section 0: IPs — compact tags at the top */}
        <div style={{ padding: '16px 0 12px' }}>
          <div style={{ padding: '0 16px', fontSize: '11px', fontWeight: '600', color: '#666', marginBottom: '10px', textTransform: 'uppercase', letterSpacing: '1px' }}>
            {lang === 'vi' ? 'IP' : lang === 'en' ? 'IPs' : 'IP 作品'}
          </div>
          <div style={{ padding: '0 12px' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
              {(ips || []).slice(0, expandedSections.ips ? ips.length : IPS_PER_GROUP).map((ip) => {
                const isActive = selectedIp === ip.slug;
                const ipName = lang === 'vi' ? (ip.nameVi || ip.nameEn) : lang === 'en' ? ip.nameEn : (ip.nameZh || ip.nameEn);
                return (
                  <IpBubble
                    key={ip.slug}
                    label={ipName}
                    active={isActive}
                    onClick={() => {
                      setSelectedIp(isActive ? null : ip.slug);
                    }}
                  />
                );
              })}
            </div>
            {(ips || []).length > IPS_PER_GROUP && (
              <ExpandToggle
                expanded={expandedSections.ips}
                onClick={() => setExpandedSections(prev => ({ ...prev, ips: !prev.ips }))}
                label={expandedSections.ips
                  ? (lang === 'vi' ? 'Thu gọn' : lang === 'en' ? 'See less' : '收起')
                  : (lang === 'vi' ? 'Xem thêm' : lang === 'en' ? 'See more' : '查看更多')}
              />
            )}
          </div>
        </div>
        
        {/* Section 1: Primary Categories */}
        <div style={{ padding: '20px 0 12px' }}>
          <div style={{ padding: '0 16px', fontSize: '11px', fontWeight: '600', color: '#666', marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '1px' }}>
            {lang === 'vi' ? 'Danh mục' : lang === 'en' ? 'Categories' : '分类'}
          </div>
          
          {/* "All" option */}
          <SidebarNavItem
            label={lang === 'vi' ? 'Tất cả' : lang === 'en' ? 'ALL' : '全部'}
            active={selectedCat === null}
            onClick={() => setSelectedCat(null)}
          />
          
          {/* Parent categories */}
          {parentCats.slice(0, expandedSections.cats ? parentCats.length : CATS_DEFAULT).map((cat) => {
            const isActive = selectedCat === cat.slug || catBySlug[selectedCat]?.parent === cat.slug;
            return (
              <SidebarNavItem
                key={cat.slug}
                label={getCatName(cat)}
                active={isActive}
                onClick={() => setSelectedCat(isActive ? null : cat.slug)}
                hasChildren={subCats.length > 0 && isActive}
              />
            );
          })}
          {parentCats.length > CATS_DEFAULT && (
            <ExpandToggle
              expanded={expandedSections.cats}
              onClick={() => setExpandedSections(prev => ({ ...prev, cats: !prev.cats }))}
              label={expandedSections.cats
                ? (lang === 'vi' ? 'Thu gọn' : lang === 'en' ? 'See less' : '收起')
                : (lang === 'vi' ? 'Xem thêm' : lang === 'en' ? 'See more' : '查看更多')}
            />
          )}
        </div>
        
        {/* Section 2: Sub Categories */}
        {subCats.length > 0 && (
          <div style={{ padding: '8px 0 12px', borderTop: '1px solid #1a1a1a' }}>
            <div style={{ padding: '0 16px', fontSize: '11px', fontWeight: '600', color: '#666', marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '1px' }}>
              {lang === 'vi' ? 'Danh mục con' : lang === 'en' ? 'Sub-categories' : '二级分类'}
            </div>
            {subCats.slice(0, expandedSections.subCats ? subCats.length : SIDEBAR_DEFAULT).map((sub) => (
              <SidebarNavItem
                key={sub.slug}
                label={getCatName(sub)}
                active={selectedCat === sub.slug}
                onClick={() => setSelectedCat(selectedCat === sub.slug ? catBySlug[sub.parent]?.slug : sub.slug)}
                indent
              />
            ))}
            {subCats.length > SIDEBAR_DEFAULT && (
              <ExpandToggle
                expanded={expandedSections.subCats}
                onClick={() => setExpandedSections(prev => ({ ...prev, subCats: !prev.subCats }))}
                label={expandedSections.subCats
                  ? (lang === 'vi' ? 'Thu gọn' : lang === 'en' ? 'See less' : '收起')
                  : (lang === 'vi' ? 'Xem thêm' : lang === 'en' ? 'See more' : '查看更多')}
              />
            )}
          </div>
        )}
        
        {/* Section 3: Status Filters */}
        <div style={{ padding: '12px 0', borderTop: '1px solid #1a1a1a' }}>
          <div style={{ padding: '0 16px', fontSize: '11px', fontWeight: '600', color: '#666', marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '1px' }}>
            {lang === 'vi' ? 'Trạng thái' : lang === 'en' ? 'Status' : '状态'}
          </div>
          
          <SidebarNavItem
            label={'♥ ' + tx.filtersMyFavs}
            active={selectedCat === 'favs'}
            onClick={() => { if (!user) { onPost && onPost(); return; } setSelectedCat(selectedCat === 'favs' ? null : 'favs'); }}
            icon="♥"
          />
          
          <SidebarNavItem
            label={tx.filtersMyDelisted}
            active={selectedCat === 'delisted'}
            onClick={() => { if (!user) { onPost && onPost(); return; } setSelectedCat(selectedCat === 'delisted' ? null : 'delisted'); }}
            icon="○"
          />
        </div>
        
        {/* Section 4: Hot Tags */}
        <div style={{ padding: '12px 0 60px', borderTop: '1px solid #1a1a1a' }}>
          <div style={{ padding: '0 16px', fontSize: '11px', fontWeight: '600', color: '#666', marginBottom: '12px', textTransform: 'uppercase', letterSpacing: '1px' }}>
            {lang === 'vi' ? 'Thẻ phổ biến' : lang === 'en' ? 'Hot Tags' : '热门标签'}
          </div>

          <div style={{ padding: '0 12px' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
              {(tagDefs || []).slice(0, expandedSections.tags ? tagDefs.length : SIDEBAR_DEFAULT).map((tag) => {
                const isActive = selectedTags.includes(tag.slug);
                return (
                  <TagCloudBubble
                    key={tag.slug}
                    tag={tag}
                    active={isActive}
                    onClick={() => {
                      setSelectedTags(prev =>
                        isActive
                          ? prev.filter(t => t !== tag.slug)
                          : [...prev, tag.slug]
                      );
                    }}
                  />
                );
              })}
            </div>
            {(tagDefs || []).length > SIDEBAR_DEFAULT && (
              <ExpandToggle
                expanded={expandedSections.tags}
                onClick={() => setExpandedSections(prev => ({ ...prev, tags: !prev.tags }))}
                label={expandedSections.tags
                  ? (lang === 'vi' ? 'Thu gọn' : lang === 'en' ? 'See less' : '收起')
                  : (lang === 'vi' ? 'Xem thêm' : lang === 'en' ? 'See more' : '查看更多')}
              />
            )}
          </div>
        </div>
        </div>{/* close minWidth wrapper */}
      </aside>

      {/* Sidebar toggle arrow */}
      <button
        className="sidebar-toggle-arrow"
        onClick={() => setSidebarOpen(v => !v)}
        aria-label={sidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'}
        onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.06)'; e.currentTarget.style.color = '#bbb'; }}
        onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = '#777'; }}
        style={{
          position: 'absolute',
          left: sidebarOpen ? '220px' : '0px',
          top: '50%',
          transform: 'translateY(-50%)',
          zIndex: 200,
          width: '16px', height: '36px',
          background: 'transparent',
          border: 'none',
          borderLeft: 'none',
          borderRadius: '0 6px 6px 0',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          cursor: 'pointer', color: '#777', fontSize: '11px',
          transition: 'left 0.3s cubic-bezier(0.33, 1, 0.68, 1), background 0.15s, color 0.15s',
          lineHeight: 1, padding: 0,
        }}
      >
        <svg width="8" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          {sidebarOpen
            ? <><polyline points="15 18 9 12 15 6" /></>
            : <><polyline points="9 18 15 12 9 6" /></>
          }
        </svg>
      </button>

      {/* Main content */}
      <main style={{ flex: 1, overflow: 'hidden', maxWidth: '1440px', margin: '0 auto', width: '100%', display: 'flex', flexDirection: 'column' }}>
        {/* Search bar + sort — sticky on top */}
        <div style={{ padding: '12px 24px', borderBottom: '1px solid rgba(255,255,255,0.04)', flexShrink: 0, position: 'sticky', top: 0, zIndex: 10, background: 'var(--bg)', backdropFilter: 'blur(12px)' }}>
          <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
            {/* Search bar + add button */}
            <div style={{ display: 'flex', alignItems: 'center', flexShrink: 0, background: 'var(--s2)', border: '1px solid var(--bd)', borderRadius: '99px', padding: '0 4px 0 12px', height: '36px', gap: '8px' }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.28)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
              <input
                placeholder={tx.search}
                value={search || ''}
                onChange={(e) => onSearch && onSearch(e.target.value.slice(0, 80))}
                onKeyDown={(e) => { if (e.key === 'Enter' && onSearch) onSearch(e.target.value); }}
                maxLength={80}
                style={{ width: '220px', border: 'none', background: 'transparent', fontSize: '13px', color: 'rgba(255,255,255,0.65)', outline: 'none', fontFamily: 'inherit' }}
              />
              {search && (
                <button onClick={() => onSearch && onSearch('')}
                  style={{ background: 'none', border: 'none', color: 'var(--t3)', cursor: 'pointer', fontSize: '13px', padding: '2px', lineHeight: 1 }}
                >×</button>
              )}
              <div style={{ width: '1px', height: '20px', background: 'rgba(255,255,255,0.08)', margin: '0 1px' }} />
              <button onClick={() => onPost && onPost()}
                onMouseEnter={(e) => { e.currentTarget.style.background = '#e00080'; e.currentTarget.style.boxShadow = '0 0 16px rgba(255,0,144,0.45)'; e.currentTarget.style.transform = 'scale(1.08)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = 'var(--pink)'; e.currentTarget.style.boxShadow = 'none'; e.currentTarget.style.transform = 'scale(1)'; }}
                style={{
                  width: '28px', height: '28px', borderRadius: '50%', background: 'var(--pink)',
                  border: 'none', color: '#fff', fontSize: '17px', fontWeight: '700',
                  cursor: 'pointer', transition: 'all 0.15s', flexShrink: 0,
                  display: 'flex', alignItems: 'center', justifyContent: 'center', lineHeight: 1
                }}>+</button>
            </div>

            <div style={{ flex: 1 }} />
            <select value={sort} onChange={(e) => setSort(+e.target.value)} style={{ padding: '8px 12px', background: 'var(--s2)', border: '1px solid var(--bd)', borderRadius: '10px', fontSize: '13px', color: 'var(--t2)', outline: 'none', fontFamily: 'inherit' }}>
              {tx.sorts.map((s, i) => <option key={i} value={i}>{s}</option>)}
            </select>
          </div>
        </div>

        {/* Main grid — scrollable */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '20px 24px 48px', overscrollBehavior: 'contain' }}>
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
        </div>
      </main>
    </div>
  );
}

/* ── SidebarNavItem ── */
function SidebarNavItem({ label, active, onClick, icon, indent, hasChildren }) {
  return (
    <button
      onClick={onClick}
      onMouseEnter={(e) => {
        if (!active) {
          e.currentTarget.style.background = '#161616';
        }
      }}
      onMouseLeave={(e) => {
        if (!active) {
          e.currentTarget.style.background = 'transparent';
        }
      }}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '10px',
        width: '100%',
        padding: indent ? '8px 16px 8px 32px' : '8px 16px',
        background: active ? '#161616' : 'transparent',
        border: 'none',
        borderLeft: active ? '3px solid #ff0090' : '3px solid transparent',
        color: active ? '#fff' : '#999',
        fontSize: '13px',
        fontWeight: active ? '600' : '400',
        cursor: 'pointer',
        transition: 'all 0.15s',
        textAlign: 'left',
        fontFamily: 'inherit',
      }}
    >
      {icon && <span style={{ fontSize: '14px', width: '16px', textAlign: 'center' }}>{icon}</span>}
      <span style={{ flex: 1 }}>{label}</span>
      {hasChildren && <span style={{ fontSize: '10px', color: '#666' }}>▾</span>}
    </button>
  );
}

/* ── TagCloudBubble ── */
function TagCloudBubble({ tag, active, onClick }) {
  return (
    <button
      onClick={onClick}
      onMouseEnter={(e) => {
        e.currentTarget.style.background = '#1a1a1a';
        e.currentTarget.style.borderColor = '#333';
        e.currentTarget.style.boxShadow = '0 0 8px rgba(255,255,255,0.05)';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.background = active ? '#151515' : '#151515';
        e.currentTarget.style.borderColor = active ? '#444' : '#262626';
        e.currentTarget.style.boxShadow = 'none';
      }}
      style={{
        padding: '5px 10px',
        background: '#151515',
        border: `1px solid ${active ? '#444' : '#262626'}`,
        borderRadius: '6px',
        fontSize: '11px',
        fontWeight: active ? '600' : '400',
        color: active ? '#fff' : '#888',
        cursor: 'pointer',
        transition: 'all 0.15s',
        whiteSpace: 'nowrap',
        fontFamily: 'inherit',
      }}
    >
      {tag.name_en}
    </button>
  );
}

/* ── IpBubble ── */
function IpBubble({ label, active, onClick }) {
  return (
    <button
      onClick={onClick}
      onMouseEnter={(e) => {
        e.currentTarget.style.background = active ? '#1a0a1f' : '#1a1a1a';
        e.currentTarget.style.borderColor = active ? '#ff0090' : '#333';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.background = active ? '#1a0a1f' : '#111';
        e.currentTarget.style.borderColor = active ? '#ff0090' : '#262626';
      }}
      style={{
        padding: '4px 8px',
        background: active ? '#1a0a1f' : '#111',
        border: `1px solid ${active ? '#ff0090' : '#262626'}`,
        borderRadius: '5px',
        fontSize: '10.5px',
        fontWeight: active ? '700' : '500',
        color: active ? '#ff0090' : '#999',
        cursor: 'pointer',
        transition: 'all 0.15s',
        whiteSpace: 'nowrap',
        fontFamily: 'inherit',
        lineHeight: '1.3',
      }}
    >
      {label}
    </button>
  );
}

/* ── ExpandToggle ── */
function ExpandToggle({ expanded, onClick, label }) {
  return (
    <button
      onClick={onClick}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '6px',
        marginTop: '8px',
        padding: '4px 0',
        background: 'transparent',
        border: 'none',
        color: '#888',
        fontSize: '12px',
        fontWeight: '500',
        cursor: 'pointer',
        transition: 'color 0.15s',
        fontFamily: 'inherit',
      }}
      onMouseEnter={(e) => { e.currentTarget.style.color = '#fff'; }}
      onMouseLeave={(e) => { e.currentTarget.style.color = '#888'; }}
    >
      <svg
        width="12"
        height="12"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{ transform: expanded ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.2s' }}
      >
        <polyline points="6 9 12 15 18 9" />
      </svg>
      <span>{label}</span>
    </button>
  );
}
