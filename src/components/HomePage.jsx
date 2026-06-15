import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { api } from '../utils/api';
import { MerchCard } from './MerchCard';
import { useAuth } from '../utils/AuthContext';
import { tactile } from './SharedUI';
import Icon from './Icon';
import { useMedia } from '../utils/useMedia';

export default function HomePage({ lang, tx, onView, onViewSeller, onEditItem, onDelistItem, onDescEdit, search, onSearch, onPost, favIds, onToggleFav, categories, ips, tagDefs, initialTag, onTagApplied }) {
  const { user } = useAuth();
  const [allItems, setAllItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const [daily, setDaily] = useState(null);
  const [delistedItems, setDelistedItems] = useState([]);
  const [myItems, setMyItems] = useState([]);
  const sentinelRef = useRef(null);

  // Filter state: null = all, string = category slug, 'favs' = favorites, 'delisted' = delisted, 'myposts' = my posts
  const [selectedCat, setSelectedCat] = useState(null);
  // Tag filter state: array of tag slugs
  const [selectedTags, setSelectedTags] = useState([]);
  // City filter state: null = all, string = city name
  const [selectedCity, setSelectedCity] = useState(null);
  // IP filter state: array of IP slugs (multi-select, persisted in localStorage)
  const [selectedIps, setSelectedIps] = useState(() => {
    try {
      const saved = localStorage.getItem('scdarymkt_selectedIps');
      return saved ? JSON.parse(saved) : [];
    } catch { return []; }
  });
  // Sort: 0=newest, 1=price asc, 2=price desc, 3=rating, 4=random
  const [sort, setSort] = useState(0);
  // Price range filter
  const [priceMin, setPriceMin] = useState('');
  const [priceMax, setPriceMax] = useState('');
  // Time filter
  const [since, setSince] = useState('');

  // Debounced search — local state updates instantly, upstream API call debounced 300ms
  const [localSearch, setLocalSearch] = useState(search || '');
  const searchTimerRef = useRef(null);
  useEffect(() => { setLocalSearch(search || ''); }, [search]);
  useEffect(() => () => { if (searchTimerRef.current) clearTimeout(searchTimerRef.current); }, []);

  // Expand/collapse sections (show 8 by default)
  const [expandedSections, setExpandedSections] = useState({ cats: false, subCats: false, tags: false, ips: false });
  const SIDEBAR_DEFAULT = 8;
  const IPS_PER_GROUP = 5;
  const CATS_DEFAULT = 5;

  // Sidebar collapse state - auto-close on mobile
  const isMobile = useMedia('(max-width: 768px)');
  const [sidebarOpen, setSidebarOpen] = useState(!isMobile);

  // Auto-close sidebar on mobile, auto-open on desktop
  useEffect(() => {
    setSidebarOpen(!isMobile);
  }, [isMobile]);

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

  // Persist selectedIps to localStorage
  useEffect(() => {
    localStorage.setItem('scdarymkt_selectedIps', JSON.stringify(selectedIps));
  }, [selectedIps]);

  // City list from server (complete list, not limited to current page)
  const [cityList, setCityList] = useState([]);
  useEffect(() => {
    api.getCities().then(d => setCityList(d.cities || [])).catch(() => {});
  }, []);

  // Determine which parent is active: if selectedCat is a child, return its parent
  const activeParent = useMemo(() => {
    if (!selectedCat || selectedCat === 'favs' || selectedCat === 'delisted' || selectedCat === 'myposts') return null;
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

  const loadItems = useCallback(async (page = 1, append = false) => {
    // Skip server fetch for special local-only categories
    if (selectedCat === 'favs' || selectedCat === 'delisted' || selectedCat === 'myposts') {
      setLoading(false);
      setLoadingMore(false);
      setHasMore(false);
      return;
    }
    try {
      if (page === 1) {
        setLoading(true);
      } else {
        setLoadingMore(true);
      }
      const params = { page, limit: 20 };
      if (search && search.trim()) params.search = search.trim();
      if (priceMin) params.priceMin = priceMin;
      if (priceMax) params.priceMax = priceMax;
      if (since) params.since = since;
      // Send category filter to server (only for real categories, not special modes)
      if (selectedCat && selectedCat !== 'delisted' && selectedCat !== 'favs' && selectedCat !== 'myposts') {
        params.category = selectedCat;
      }
      if (selectedIps.length > 0) params.ip = selectedIps.join(',');
      // Send tag filter to server (comma-separated)
      if (selectedTags.length > 0) params.tag = selectedTags.join(',');
      // Send city filter to server
      if (selectedCity) params.city = selectedCity;
      // Send sort to server (0=newest, 1=price↑, 2=price↓, 3=rating, 4=random)
      if (sort !== 0) params.sort = sort;
      
      const data = await api.getItemsPaginated(params);
      const newItems = (data.items || []).filter(m => m.status !== 'delisted');
      
      if (append) {
        setAllItems(prev => [...prev, ...newItems]);
      } else {
        setAllItems(newItems);
      }
      
      setHasMore(data.pagination && data.pagination.page < data.pagination.totalPages);
      setCurrentPage(page);
    } catch (e) {
      console.error('Failed to load items:', e);
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, [search, priceMin, priceMax, since, selectedCat, selectedIps, selectedTags, selectedCity, sort]);

  // Reset and reload when filters change
  useEffect(() => {
    setCurrentPage(1);
    setHasMore(true);
    loadItems(1, false);
    loadDaily();
    trackView();
  }, [search, priceMin, priceMax, since, selectedCat, selectedIps, selectedTags, selectedCity, sort]);

  // Tag click from MerchCard → filter by that tag
  const handleTagClick = useCallback((tagSlug) => {
    setSelectedTags([tagSlug]);
  }, []);

  // Refresh handler
  const handleRefresh = async (itemId) => {
    try {
      await api.refreshItem(itemId);
      loadItems();
    } catch (e) {
      console.error('Refresh failed:', e);
    }
  };

  // Refresh feed handler - triggers recommendation sort (random shuffle)
  const [refreshing, setRefreshing] = useState(false);
  const handleRefreshFeed = useCallback(() => {
    if (refreshing) return;
    setRefreshing(true);
    setSort(4);
    // setting sort=4 will trigger useEffect → loadItems(1, false) with sort=4 (RANDOM)
    setTimeout(() => setRefreshing(false), 400);
  }, [refreshing]);

  // Load delisted items when user clicks "已下架"
  useEffect(() => {
    if (selectedCat === 'delisted') {
      api.getItemsPaginated({ status: 'delisted', limit: 100 }).then(d => setDelistedItems(d.items || [])).catch(() => {});
    }
  }, [selectedCat]);

  // Load user's own items when clicking "我发布的"
  useEffect(() => {
    if (selectedCat === 'myposts' && user) {
      api.getSellerItems(user.id).then(d => setMyItems(d.items || [])).catch(() => {});
    }
  }, [selectedCat, user]);

  // ── Group map: deduplicate items that share a group_id ──
  const groupMap = useMemo(() => {
    const map = {};
    allItems.forEach(m => {
      if (m.groupId) {
        if (!map[m.groupId]) map[m.groupId] = [];
        map[m.groupId].push(m);
      }
    });
    return map;
  }, [allItems]);

  // ── Filtering logic ──
  const filtered = useMemo(() => {
    let items = allItems;
    
    // Category filter
    if (selectedCat === 'favs') items = items.filter(m => favIds.includes(m.id));
    else if (selectedCat === 'delisted') items = delistedItems;
    else if (selectedCat === 'myposts') items = myItems;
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

    // IP filter (multi-select)
    if (selectedIps.length > 0) {
      items = items.filter(m => selectedIps.includes(m.ipSlug));
    }

    // City filter (single select)
    if (selectedCity) {
      items = items.filter(m => m.city === selectedCity);
    }

    // Deduplicate groups: only show first item of each group
    const seenGroups = new Set();
    items = items.filter(m => {
      if (m.groupId) {
        if (seenGroups.has(m.groupId)) return false;
        seenGroups.add(m.groupId);
      }
      return true;
    });
    
    return items;
  }, [allItems, delistedItems, myItems, selectedCat, favIds, selectedTags, selectedIps, selectedCity, subCats, catBySlug, categories]);

  // Sort
  const sorted = useMemo(() => {
    const base = [...filtered].sort((a, b) => {
      // Use refreshed_at or created_at for newest sort
      const aTime = a.refreshedAt || a.createdAt || 0;
      const bTime = b.refreshedAt || b.createdAt || 0;
      return new Date(bTime) - new Date(aTime);
    });
    if (sort === 0) return base;
    if (sort === 4) {
      // Random shuffle (Fisher-Yates) - reserved for future recommendation module
      const arr = [...filtered];
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
      }
      return arr;
    }
    return [...filtered].sort((a, b) => {
      if (sort === 1) return (parseFloat(String(a.price || '').replace(/[^0-9.]/g, '') || 0) - parseFloat(String(b.price || '').replace(/[^0-9.]/g, '') || 0));
      if (sort === 2) return (parseFloat(String(b.price || '').replace(/[^0-9.]/g, '') || 0) - parseFloat(String(a.price || '').replace(/[^0-9.]/g, '') || 0));
      if (sort === 3) return ((b.seller?.rating || 0) - (a.seller?.rating || 0));
      return 0;
    });
  }, [filtered, sort]);

  // Server-side pagination - load more when reaching bottom
  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || loading || loadingMore || !hasMore) return;
    const observer = new IntersectionObserver(
      (entries) => { 
        if (entries[0].isIntersecting && hasMore && !loadingMore) {
          loadItems(currentPage + 1, true);
        }
      },
      { rootMargin: '400px' }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [loading, loadingMore, hasMore, currentPage]);

  // Reset selected category, IP, city and tags when search changes
  useEffect(() => {
    if (search) { setSelectedCat(null); setSelectedIps([]); setSelectedTags([]); setSelectedCity(null); }
  }, [search]);

  // Apply initial tag filter when navigated from item detail
  useEffect(() => {
    if (initialTag) {
      setSelectedTags([initialTag]);
      onTagApplied && onTagApplied();
    }
  }, [initialTag]);

  return (
    <div style={{ display: 'flex', height: '100%', overflow: 'hidden', position: 'relative' }}>
      {/* Sidebar - refined dark theme */}
      <aside ref={sidebarRef} style={{
        width: sidebarOpen ? '220px' : '0px', overflowX: 'hidden', overflowY: sidebarOpen ? 'auto' : 'hidden',
        flexShrink: 0, background: '#0a0a0a', borderRight: sidebarOpen ? '1px solid #1a1a1a' : '1px solid transparent',
        scrollBehavior: 'smooth', overscrollBehavior: 'contain',
        transition: 'width 0.3s cubic-bezier(0.33, 1, 0.68, 1)',
        opacity: sidebarOpen ? 1 : 0,
      }}>
        <div style={{ minWidth: '220px', paddingBottom: '20px' }}>
        
        {/* Section 0: IPs - compact tags at the top (multi-select) */}
        <div style={{ padding: '16px 0 12px' }}>
          <div style={{ padding: '0 16px', fontSize: '11px', fontWeight: '600', color: '#666', marginBottom: '10px', textTransform: 'uppercase', letterSpacing: '1px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span>{lang === 'vi' ? 'IP' : lang === 'en' ? 'IPs' : 'IP 作品'}</span>
            {selectedIps.length > 0 && (
              <button
                onClick={() => setSelectedIps([])}
                {...tactile}
                style={{ fontSize: '9px', color: 'var(--pink)', background: 'rgba(255,0,144,0.1)', border: '1px solid rgba(255,0,144,0.2)', borderRadius: '4px', padding: '2px 6px', cursor: 'pointer', fontFamily: 'inherit', letterSpacing: '0.03em' }}
              >✕ {lang === 'vi' ? 'Tất cả' : lang === 'en' ? 'All' : '全部'}</button>
            )}
          </div>
          <div style={{ padding: '0 12px' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
              {(ips || []).slice(0, expandedSections.ips ? ips.length : IPS_PER_GROUP).map((ip) => {
                const isActive = selectedIps.includes(ip.slug);
                const ipName = lang === 'vi' ? (ip.nameVi || ip.nameEn) : lang === 'en' ? ip.nameEn : (ip.nameZh || ip.nameEn);
                return (
                  <IpBubble
                    key={ip.slug}
                    label={ipName}
                    active={isActive}
                    onClick={() => {
                      setSelectedIps(prev => isActive ? prev.filter(s => s !== ip.slug) : [...prev, ip.slug]);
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
            {lang === 'vi' ? 'Danh mục' : lang === 'en' ? 'Categories' : '分類'}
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
              {lang === 'vi' ? 'Danh mục con' : lang === 'en' ? 'Sub-categories' : '二級分類'}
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
            {lang === 'vi' ? 'Trạng thái' : lang === 'en' ? 'Status' : '狀態'}
          </div>
          
          <SidebarNavItem
            label={tx.filtersMyFavs}
            active={selectedCat === 'favs'}
            onClick={() => { if (!user) { onPost && onPost(); return; } setSelectedCat(selectedCat === 'favs' ? null : 'favs'); }}
          />

          <SidebarNavItem
            label={tx.filtersMyPosts}
            active={selectedCat === 'myposts'}
            onClick={() => { if (!user) { onPost && onPost(); return; } setSelectedCat(selectedCat === 'myposts' ? null : 'myposts'); }}
          />
          
          <SidebarNavItem
            label={tx.filtersMyDelisted}
            active={selectedCat === 'delisted'}
            onClick={() => { if (!user) { onPost && onPost(); return; } setSelectedCat(selectedCat === 'delisted' ? null : 'delisted'); }}
          />
        </div>
        
        {/* Section 4: Location (City filter) */}
        {cityList.length > 0 && (
          <div style={{ padding: '12px 0 60px', borderTop: '1px solid #1a1a1a' }}>
            <div style={{ padding: '0 16px', fontSize: '11px', fontWeight: '600', color: '#666', marginBottom: '12px', textTransform: 'uppercase', letterSpacing: '1px' }}>
              {tx.locationFilter}
            </div>
            <div style={{ padding: '0 12px' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                {/* "All" option */}
                <CityBubble
                  label={lang === 'vi' ? 'Tất cả' : lang === 'en' ? 'All' : '全部'}
                  active={selectedCity === null}
                  onClick={() => setSelectedCity(null)}
                />
                {cityList.map((city) => {
                  const isActive = selectedCity === city;
                  // Try to get localized city name from i18n
                  const displayLabel = tx.cities?.[city] || city;
                  return (
                    <CityBubble
                      key={city}
                      label={displayLabel}
                      active={isActive}
                      onClick={() => setSelectedCity(isActive ? null : city)}
                    />
                  );
                })}
              </div>
            </div>
          </div>
        )}
        
        {/* Section 5: Price Range */}
        <div style={{ padding: '12px 0', borderTop: '1px solid #1a1a1a' }}>
          <div style={{ padding: '0 16px', fontSize: '11px', fontWeight: '600', color: '#666', marginBottom: '12px', textTransform: 'uppercase', letterSpacing: '1px' }}>
            {tx.priceFilter || 'Price Range'}
          </div>
          <div style={{ padding: '0 12px', display: 'flex', alignItems: 'center', gap: '4px' }}>
            <input
              type="number"
              placeholder={tx.priceMinPh || 'Min'}
              value={priceMin}
              onChange={(e) => setPriceMin(e.target.value)}
              onBlur={() => loadItems()}
              onKeyDown={(e) => { if (e.key === 'Enter') loadItems(); }}
              min="0"
              style={{ width: '68px', padding: '7px 8px', background: 'var(--s2)', border: '1px solid var(--bd)', borderRadius: '8px', fontSize: '11px', color: 'var(--t1)', outline: 'none', fontFamily: 'inherit' }}
            />
            <span style={{ fontSize: '11px', color: 'var(--t3)', flexShrink: 0 }}>-</span>
            <input
              type="number"
              placeholder={tx.priceMaxPh || 'Max'}
              value={priceMax}
              onChange={(e) => setPriceMax(e.target.value)}
              onBlur={() => loadItems()}
              onKeyDown={(e) => { if (e.key === 'Enter') loadItems(); }}
              min="0"
              style={{ width: '68px', padding: '7px 8px', background: 'var(--s2)', border: '1px solid var(--bd)', borderRadius: '8px', fontSize: '11px', color: 'var(--t1)', outline: 'none', fontFamily: 'inherit' }}
            />
            {(priceMin || priceMax) && (
              <button onClick={() => { setPriceMin(''); setPriceMax(''); }}
                {...tactile}
                style={{ background: 'none', border: 'none', color: 'var(--t3)', cursor: 'pointer', fontSize: '12px', padding: '2px 4px' }}
              >×</button>
            )}
          </div>
        </div>

        {/* Section 6: Time Filter - tag bubbles */}
        <div style={{ padding: '12px 0 60px', borderTop: '1px solid #1a1a1a' }}>
          <div style={{ padding: '0 16px', fontSize: '11px', fontWeight: '600', color: '#666', marginBottom: '12px', textTransform: 'uppercase', letterSpacing: '1px' }}>
            {tx.timeFilter || 'Posted'}
          </div>
          <div style={{ padding: '0 12px' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
              {[
                { k: 'today',    v: tx.timeToday || 'Today' },
                { k: '3days',    v: tx.time3Days || '3 Days' },
                { k: '7days',    v: tx.timeWeek || '7 Days' },
              ].map(({ k, v }) => {
                const isActive = since === k;
                return (
                  <button key={k} onClick={() => setSince(isActive ? '' : k)}
                    {...tactile}
                    style={{
                      padding: '5px 12px', borderRadius: '99px', border: '1px solid',
                      borderColor: isActive ? 'var(--pink)' : 'rgba(255,255,255,0.08)',
                      background: isActive ? 'rgba(255,0,144,0.12)' : 'transparent',
                      color: isActive ? 'var(--pink)' : 'var(--t3)',
                      fontSize: '11px', fontWeight: isActive ? '700' : '500',
                      cursor: 'pointer', transition: 'all 0.15s', fontFamily: 'inherit',
                      whiteSpace: 'nowrap',
                    }}
                    onMouseEnter={(e) => { if (!isActive) { e.currentTarget.style.borderColor = 'rgba(255,255,255,0.18)'; e.currentTarget.style.color = 'var(--t2)'; } }}
                    onMouseLeave={(e) => { if (!isActive) { e.currentTarget.style.borderColor = 'rgba(255,255,255,0.08)'; e.currentTarget.style.color = 'var(--t3)'; e.currentTarget.style.transform = ''; } }}
                  >{v}</button>
                );
              })}
            </div>
          </div>
        </div>

        </div>{/* close minWidth wrapper */}
      </aside>

      {/* Sidebar toggle arrow */}
      <button
        className="sidebar-toggle-arrow"
        onClick={() => setSidebarOpen(v => !v)}
        {...tactile}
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
        {/* Search bar + sort - sticky on top */}
        <div style={{ padding: '12px 24px', borderBottom: '1px solid rgba(255,255,255,0.04)', flexShrink: 0, position: 'sticky', top: 0, zIndex: 10, background: 'var(--bg)', backdropFilter: 'blur(12px)' }}>
          <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
            {/* Search bar + add button */}
            <div style={{ display: 'flex', alignItems: 'center', flexShrink: 0, background: 'var(--s2)', border: '1px solid var(--bd)', borderRadius: '99px', padding: '0 4px 0 12px', height: '36px', gap: '8px' }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.28)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
              <input
                placeholder={tx.search}
                value={localSearch}
                onChange={(e) => {
                  const v = e.target.value.slice(0, 80);
                  setLocalSearch(v);
                  if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
                  searchTimerRef.current = setTimeout(() => { onSearch && onSearch(v); }, 300);
                }}
                onKeyDown={(e) => { if (e.key === 'Enter') { if (searchTimerRef.current) clearTimeout(searchTimerRef.current); onSearch && onSearch(e.target.value.slice(0, 80)); } }}
                maxLength={80}
                style={{ width: '220px', border: 'none', background: 'transparent', fontSize: '13px', color: 'rgba(255,255,255,0.65)', outline: 'none', fontFamily: 'inherit' }}
              />
              {localSearch && (
                <button onClick={() => { setLocalSearch(''); if (searchTimerRef.current) clearTimeout(searchTimerRef.current); onSearch && onSearch(''); }}
                  {...tactile}
                  style={{ background: 'none', border: 'none', color: 'var(--t3)', cursor: 'pointer', fontSize: '13px', padding: '2px', lineHeight: 1 }}
                >×</button>
              )}
              <div style={{ width: '1px', height: '20px', background: 'rgba(255,255,255,0.08)', margin: '0 1px' }} />
                <button onClick={() => onPost && onPost()}
                {...tactile}
                onMouseEnter={(e) => { e.currentTarget.style.background = '#e00080'; e.currentTarget.style.boxShadow = '0 0 16px rgba(255,0,144,0.45)'; e.currentTarget.style.transform = 'scale(1.08)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = 'var(--pink)'; e.currentTarget.style.boxShadow = 'none'; e.currentTarget.style.transform = ''; }}
                style={{
                  width: '28px', height: '28px', borderRadius: '50%', background: 'var(--pink)',
                  border: 'none', color: '#fff', fontSize: '17px', fontWeight: '700',
                  cursor: 'pointer', transition: 'all 0.15s', flexShrink: 0,
                  display: 'flex', alignItems: 'center', justifyContent: 'center', lineHeight: 1
                }}>+</button>
            </div>

            {/* Refresh button for recommendation sort */}
            <button onClick={handleRefreshFeed}
              {...tactile}
              onMouseEnter={(e) => { if (!refreshing) { e.currentTarget.style.background = 'rgba(255,0,144,0.12)'; e.currentTarget.style.borderColor = 'rgba(255,0,144,0.3)'; } }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.borderColor = 'rgba(255,255,255,0.08)' }}
              style={{
                width: '36px', height: '36px', borderRadius: '10px', border: '1px solid rgba(255,255,255,0.08)',
                background: 'transparent', cursor: refreshing ? 'default' : 'pointer', color: refreshing ? 'var(--t3)' : 'var(--pink)',
                display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'all 0.15s', flexShrink: 0,
              }}
              title={tx.refreshFeed || 'Refresh recommendations'}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
                style={{ transform: refreshing ? 'rotate(90deg)' : 'rotate(0deg)', transformOrigin: 'center center', transition: refreshing ? 'transform 0.25s cubic-bezier(0.34, 1.56, 0.64, 1), opacity 0.25s' : 'transform 0.35s cubic-bezier(0.34, 1.3, 0.64, 1)', opacity: refreshing ? 0.4 : 1 }}>
                <polyline points="23 4 23 10 17 10" />
                <polyline points="1 20 1 14 7 14" />
                <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
              </svg>
            </button>

            <div style={{ flex: 1 }} />
            <select value={sort} onChange={(e) => setSort(+e.target.value)} style={{ padding: '8px 12px', background: 'var(--s2)', border: '1px solid var(--bd)', borderRadius: '10px', fontSize: '13px', color: 'var(--t2)', outline: 'none', fontFamily: 'inherit' }}>
              {tx.sorts.map((s, i) => <option key={i} value={i}>{s}</option>)}
            </select>
          </div>
        </div>

        {/* Main grid - scrollable */}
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
          ) : sorted.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '80px 0', color: 'var(--t3)' }}>
              <div style={{ marginBottom: '12px', opacity: 0.35 }}><Icon name="search" size={36} /></div>
              <div style={{ fontSize: '15px', fontWeight: '600' }}>{tx.empty}</div>
            </div>
          ) : (
            <>
              <div className="masonry">
                {sorted.map((m) => {
                  const gItems = m.groupId ? (groupMap[m.groupId] || [m]) : [m];
                  const gCount = gItems.length;
                  // Collect all images from group items (up to 4)
                  const gImages = [];
                  if (gCount > 1) {
                    for (const gi of gItems) {
                      if (gi.images && gi.images.length > 0) {
                        for (const img of gi.images) {
                          if (gImages.length < 4) gImages.push(img);
                        }
                      }
                      if (gImages.length >= 4) break;
                    }
                  }
                  return (
                    <MerchCard key={m.id} item={m} tx={tx} lang={lang} onView={onView} onViewSeller={onViewSeller} onEdit={onEditItem} onDelist={onDelistItem} onDescEdit={onDescEdit} favIds={favIds} onToggleFav={onToggleFav} onRefresh={handleRefresh} categories={categories} ips={ips} groupCount={gCount} groupImages={gImages.length > 0 ? gImages : null} tagDefs={tagDefs} onTagClick={handleTagClick} />
                  );
                })}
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
      {...tactile}
      onMouseEnter={(e) => {
        if (!active) {
          e.currentTarget.style.background = '#161616';
        }
      }}
      onMouseLeave={(e) => {
        if (!active) {
          e.currentTarget.style.background = 'transparent';
        }
        e.currentTarget.style.transform = '';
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
      {...tactile}
      onMouseEnter={(e) => {
        e.currentTarget.style.background = '#1a1a1a';
        e.currentTarget.style.borderColor = '#333';
        e.currentTarget.style.boxShadow = '0 0 8px rgba(255,255,255,0.05)';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.background = active ? '#151515' : '#151515';
        e.currentTarget.style.borderColor = active ? '#444' : '#262626';
        e.currentTarget.style.boxShadow = 'none';
        e.currentTarget.style.transform = '';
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
      {...tactile}
      onMouseEnter={(e) => {
        e.currentTarget.style.background = active ? '#1a0a1f' : '#1a1a1a';
        e.currentTarget.style.borderColor = active ? '#ff0090' : '#333';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.background = active ? '#1a0a1f' : '#111';
        e.currentTarget.style.borderColor = active ? '#ff0090' : '#262626';
        e.currentTarget.style.transform = '';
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

/* ── CityBubble ── */
function CityBubble({ label, active, onClick }) {
  return (
    <button
      onClick={onClick}
      {...tactile}
      onMouseEnter={(e) => {
        e.currentTarget.style.background = active ? '#0a1a2a' : '#1a1a1a';
        e.currentTarget.style.borderColor = active ? '#06b6d4' : '#333';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.background = active ? '#0a1a2a' : '#111';
        e.currentTarget.style.borderColor = active ? '#06b6d4' : '#262626';
        e.currentTarget.style.transform = '';
      }}
      style={{
        padding: '4px 8px',
        background: active ? '#0a1a2a' : '#111',
        border: `1px solid ${active ? '#06b6d4' : '#262626'}`,
        borderRadius: '5px',
        fontSize: '10.5px',
        fontWeight: active ? '700' : '500',
        color: active ? '#06b6d4' : '#999',
        cursor: 'pointer',
        transition: 'all 0.15s',
        whiteSpace: 'nowrap',
        fontFamily: 'inherit',
        lineHeight: '1.3',
        display: 'inline-flex', alignItems: 'center', gap: '3px',
        outline: 'none',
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
      {...tactile}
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
      onMouseLeave={(e) => { e.currentTarget.style.color = '#888'; e.currentTarget.style.transform = ''; }}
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
