import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { api } from '../utils/api';
import { MerchCard } from './MerchCard';
import { useAuth } from '../utils/AuthContext';
import { tactile } from './SharedUI';
import Icon from './Icon';
import { useMedia } from '../utils/useMedia';
import { COND_CMAP } from '../i18n';
import Footer from './Footer';

export default function HomePage({ lang, setLang, tx, onView, onViewSeller, onEditItem, onDelistItem, onDescEdit, search, onSearch, onPost, favIds, onToggleFav, categories, ips, tagDefs, initialTag, onTagApplied, onNav, refreshSignal }) {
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
  // Price range state - initialized with default values
  const [priceRange, setPriceRange] = useState({ min: 0, max: 5000 });

  // Filter state: null = all, string = category slug, 'favs' = favorites, 'delisted' = delisted, 'myposts' = my posts
  const [selectedCat, setSelectedCat] = useState(null);
  // Condition filter state: null = all, string = condition key
  const [selectedCond, setSelectedCond] = useState(null);
  // City filter state: null = all, string = city name
  const [selectedCity, setSelectedCity] = useState(null);
  // IP filter state: array of IP slugs (multi-select, persisted in localStorage)
  const [selectedIps, setSelectedIps] = useState(() => {
    try {
      const saved = localStorage.getItem('scdarymkt_selectedIps');
      return saved ? JSON.parse(saved) : [];
    } catch { return []; }
  });
  // Tag filter state: array of tag slugs (multi-select, persisted in localStorage)
  const [selectedTags, setSelectedTags] = useState(() => {
    try {
      const saved = localStorage.getItem('scdarymkt_selectedTags');
      return saved ? JSON.parse(saved) : [];
    } catch { return []; }
  });
  // Sort: 0=newest, 1=price asc, 2=price desc, 3=rating, 4=random
  const [sort, setSort] = useState(0);
  // Price range filter
  const [priceMin, setPriceMin] = useState(priceRange.min);
  const [priceMax, setPriceMax] = useState(priceRange.max);
  // Refs to avoid triggering loadItems on price filter changes from auto-adjust
  const priceMinRef = useRef(priceMin);
  const priceMaxRef = useRef(priceMax);
  const priceRangeRef = useRef(priceRange);
  useEffect(() => {
    priceMinRef.current = priceMin;
    priceMaxRef.current = priceMax;
    priceRangeRef.current = priceRange;
  }, [priceMin, priceMax, priceRange]);
  // Time filter
  const [since, setSince] = useState('');

  // Refresh key for force-refreshing the feed
  const [refreshKey, setRefreshKey] = useState(0);

  // Debounced search — local state updates instantly, upstream API call debounced 300ms
  const [localSearch, setLocalSearch] = useState(search || '');
  const searchTimerRef = useRef(null);
  useEffect(() => { setLocalSearch(search || ''); }, [search]);
  useEffect(() => () => { if (searchTimerRef.current) clearTimeout(searchTimerRef.current); }, []);

  // Expand/collapse sections (show 8 by default)
  // All filter sections collapsed by default (click to expand)
  const [expandedSections, setExpandedSections] = useState({ cats: false, subCats: false, tags: false, ips: true, cond: false, city: false, status: false, statusDelisted: false, price: false, posted: false, sort: false, lang: false });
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

  // 监听来自 Header 的切换事件
  useEffect(() => {
    const onToggle = () => setSidebarOpen(v => !v);
    window.addEventListener('toggle-sidebar', onToggle);
    return () => window.removeEventListener('toggle-sidebar', onToggle);
  }, []);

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

  // Persist selectedTags to localStorage
  useEffect(() => {
    localStorage.setItem('scdarymkt_selectedTags', JSON.stringify(selectedTags));
  }, [selectedTags]);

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
      // Use refs to avoid triggering loadItems on price auto-adjust
      if (priceMinRef.current > priceRangeRef.current.min) params.priceMin = priceMinRef.current;
      if (priceMaxRef.current < priceRangeRef.current.max) params.priceMax = priceMaxRef.current;
      if (since) params.since = since;
      // Send category filter to server (only for real categories, not special modes)
      if (selectedCat && selectedCat !== 'delisted' && selectedCat !== 'favs' && selectedCat !== 'myposts') {
        params.category = selectedCat;
      }
      if (selectedIps.length > 0) params.ip = selectedIps.join(',');
      // Send condition filter to server
      if (selectedCond) params.condition = selectedCond;
      // Send city filter to server
      if (selectedCity) params.city = selectedCity;
      // Send tag filter to server
      if (selectedTags.length > 0) params.tag = selectedTags.join(',');
      // Send sort to server (0=newest, 1=price↑, 2=price↓, 3=rating, 4=random)
      if (sort !== 0) params.sort = sort;
      
      const data = await api.getItemsPaginated(params);
      const newItems = (data.items || []).filter(m => m.status !== 'delisted');
      
      if (append) {
        setAllItems(prev => [...prev, ...newItems]);
      } else {
        setAllItems(newItems);
      }
      
      // Update price range from server response
      if (data.priceRange && !priceFilterTouched.current) {
        const min = Math.floor(data.priceRange.min || 0);
        const max = Math.ceil(data.priceRange.max || 5000);
        if (min > 0 || max > 0) {
          setPriceRange({ min, max });
        }
      }
      
      setHasMore(data.pagination && data.pagination.page < data.pagination.totalPages);
      setCurrentPage(page);
    } catch (e) {
      console.error('Failed to load items:', e);
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, [search, since, selectedCat, selectedIps, selectedCond, selectedCity, selectedTags, sort]);

  // Track if user has manually adjusted price filters
  const priceFilterTouched = useRef(false);

  // Reset and reload when filters change
  // When non-price filters change, reset priceFilterTouched so price range auto-updates
  useEffect(() => {
    priceFilterTouched.current = false;
    setCurrentPage(1);
    setHasMore(true);
    loadItems(1, false);
    loadDaily();
    trackView();
  }, [search, since, selectedCat, selectedIps, selectedCond, selectedCity, sort]);

  // Reload items when refreshSignal changes (e.g., after publishing a new item)
  useEffect(() => {
    if (refreshSignal === undefined || refreshSignal === 0) return;
    setCurrentPage(1);
    setHasMore(true);
    // Reset sort to newest to ensure new items appear first
    setSort(0);
    loadItems(1, false);
    // Scroll to top to show the newest item first
    try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch {}
  }, [refreshSignal, loadItems]);

  // Auto-adjust priceMin/priceMax when the range changes (only if user hasn't modified them)
  useEffect(() => {
    if (!priceFilterTouched.current) {
      setPriceMin(priceRange.min);
      setPriceMax(priceRange.max);
    }
  }, [priceRange.min, priceRange.max]);

  // Debounced reload when price filter changes (user dragged the slider)
  const priceDebounceRef = useRef(null);
  useEffect(() => {
    if (!priceFilterTouched.current) return; // skip auto-adjust changes
    if (priceDebounceRef.current) clearTimeout(priceDebounceRef.current);
    priceDebounceRef.current = setTimeout(() => {
      setCurrentPage(1);
      setHasMore(true);
      loadItems(1, false);
    }, 400);
    return () => { if (priceDebounceRef.current) clearTimeout(priceDebounceRef.current); };
  }, [priceMin, priceMax]);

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
    setRefreshKey(prev => prev + 1); // Force refresh even if sort is already 4
    setTimeout(() => setRefreshing(false), 400);
  }, [refreshing]);

  // Tag click handler - wrapped in useCallback to prevent unnecessary re-renders
  const handleTagClick = useCallback((slug) => {
    setSelectedTags([slug]);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // Listen for refreshFeed event from ChatFAB
  useEffect(() => {
    const onRefresh = () => handleRefreshFeed();
    window.addEventListener('refreshFeed', onRefresh);
    return () => window.removeEventListener('refreshFeed', onRefresh);
  }, [handleRefreshFeed]);

  // Load delisted items when user clicks "已下架"
  useEffect(() => {
    if (selectedCat === 'delisted') {
      const params = { status: 'delisted', limit: 100 };
      if (selectedIps.length > 0) params.ip = selectedIps.join(',');
      if (selectedCond) params.condition = selectedCond;
      if (selectedCity) params.city = selectedCity;
      if (selectedTags.length > 0) params.tag = selectedTags.join(',');
      api.getItemsPaginated(params).then(d => setDelistedItems(d.items || [])).catch(() => {});
    }
  }, [selectedCat, selectedIps, selectedCond, selectedCity, selectedTags]);

  // Load user's own items when clicking "我发布的"
  useEffect(() => {
    if (selectedCat === 'myposts' && user) {
      // getSellerItems doesn't support filter params, so we fetch all and filter client-side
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
    
    // Condition filter
    if (selectedCond) {
      items = items.filter(m => m.conditionKey === selectedCond);
    }

    // IP filter (multi-select)
    if (selectedIps.length > 0) {
      items = items.filter(m => selectedIps.includes(m.ipSlug));
    }

    // City filter (single select)
    if (selectedCity) {
      items = items.filter(m => m.city === selectedCity);
    }

    // Tag filter (multi-select, client-side)
    if (selectedTags.length > 0) {
      items = items.filter(m => {
        const slugs = m.tagSlugs || [];
        return selectedTags.some(tag => slugs.includes(tag));
      });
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
  }, [allItems, delistedItems, myItems, selectedCat, favIds, selectedCond, selectedIps, selectedCity, selectedTags, subCats, catBySlug, categories]);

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
  }, [filtered, sort, refreshKey]);

  // Price range is now calculated by the server based on all filtered items

  // Pre-compute group images to avoid recalculating during render
  const groupImagesMap = useMemo(() => {
    const map = {};
    Object.keys(groupMap).forEach(groupId => {
      const gItems = groupMap[groupId];
      const images = [];
      for (const gi of gItems) {
        if (gi.images && gi.images.length > 0) {
          for (const img of gi.images) {
            if (images.length < 4) images.push(img);
          }
        }
        if (images.length >= 4) break;
      }
      map[groupId] = images;
    });
    return map;
  }, [groupMap]);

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

  // Reset selected category, IP, condition and city when search changes
  useEffect(() => {
    if (search) { setSelectedCat(null); setSelectedIps([]); setSelectedCond(null); setSelectedCity(null); setSelectedTags([]); }
  }, [search]);

  // Apply initial tag filter when navigated from item detail
  useEffect(() => {
    if (initialTag) {
      setSelectedTags([initialTag]);
      onTagApplied && onTagApplied();
    }
  }, [initialTag]);

  return (
    <div className="home-page-root" style={{ display: 'flex', height: '100%', overflow: 'hidden', position: 'relative' }}>
      {/* 移动端侧边栏背景遮罩 - 仅在移动端显示 */}
      {isMobile && sidebarOpen && (
        <div className="sidebar-backdrop" onClick={() => setSidebarOpen(false)} />
      )}

      {/* Sidebar - refined dark theme */}
      <aside ref={sidebarRef} className={`home-sidebar ${sidebarOpen ? '' : 'home-sidebar-closed'}`} style={{
        width: sidebarOpen ? '220px' : '0px', overflowX: 'hidden', overflowY: sidebarOpen ? 'auto' : 'hidden',
        flexShrink: 0, background: '#0a0a0a', borderRight: sidebarOpen ? '1px solid #1a1a1a' : '1px solid transparent',
        scrollBehavior: 'smooth', overscrollBehavior: 'contain',
        transition: 'width 0.3s cubic-bezier(0.33, 1, 0.68, 1)',
        opacity: sidebarOpen ? 1 : 0,
        display: 'flex',
        flexDirection: 'column',
        maxHeight: '100vh',
      }}>
        <div style={{ minWidth: '220px', paddingBottom: '20px', flex: 1, display: 'flex', flexDirection: 'column' }}>
        
        {/* Section 0: IPs - compact tags at the top (multi-select) */}
        {/* Section 1: IPS */}
        <div style={{ padding: '16px 0 12px', borderBottom: '1px solid #1a1a1a' }}>
          <div
            onClick={() => setExpandedSections(prev => ({ ...prev, ips: !prev.ips }))}
            style={{ padding: '0 16px', fontSize: '13px', fontWeight: '700', color: '#aaa', marginBottom: expandedSections.ips ? '10px' : '0px', textTransform: 'uppercase', letterSpacing: '1px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', userSelect: 'none' }}
          >
            <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ display: 'inline-block', width: '0', height: '0', borderLeft: '4px solid #888', borderTop: '4px solid transparent', borderBottom: '4px solid transparent', transition: 'transform 0.2s', transform: expandedSections.ips ? 'rotate(90deg)' : 'rotate(0deg)' }}></span>
              {lang === 'vi' ? 'IP' : lang === 'en' ? 'IPs' : 'IP 作品'}
              {selectedIps.length > 0 && (
                <span style={{ display: 'inline-block', width: '6px', height: '6px', borderRadius: '50%', background: 'var(--pink)' }}></span>
              )}
            </span>
            {selectedIps.length > 0 && (
              <button
                onClick={(e) => { e.stopPropagation(); setSelectedIps([]); }}
                {...tactile}
                style={{ fontSize: '9px', color: 'var(--pink)', background: 'rgba(255,0,144,0.1)', border: '1px solid rgba(255,0,144,0.2)', borderRadius: '4px', padding: '2px 6px', cursor: 'pointer', fontFamily: 'inherit', letterSpacing: '0.03em' }}
              >{lang === 'vi' ? 'Tất cả' : lang === 'en' ? 'All' : '全部'}</button>
            )}
          </div>
          {expandedSections.ips && (
            <div style={{ padding: '0 12px' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                {(ips || []).map((ip) => {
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
            </div>
          )}
        </div>
        
        {/* Section 1: Primary Categories */}
        <div style={{ padding: '20px 0 12px', borderBottom: '1px solid #1a1a1a' }}>
          <div
            onClick={() => setExpandedSections(prev => ({ ...prev, cats: !prev.cats }))}
            style={{ padding: '0 16px', fontSize: '13px', fontWeight: '700', color: '#aaa', marginBottom: expandedSections.cats ? '8px' : '0px', textTransform: 'uppercase', letterSpacing: '1px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', userSelect: 'none' }}
          >
            <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ display: 'inline-block', width: '0', height: '0', borderLeft: '4px solid #888', borderTop: '4px solid transparent', borderBottom: '4px solid transparent', transition: 'transform 0.2s', transform: expandedSections.cats ? 'rotate(90deg)' : 'rotate(0deg)' }}></span>
              {lang === 'vi' ? 'Danh mục' : lang === 'en' ? 'Categories' : '分類'}
              {selectedCat && selectedCat !== 'favs' && selectedCat !== 'myposts' && selectedCat !== 'delisted' && (
                <span style={{ display: 'inline-block', width: '6px', height: '6px', borderRadius: '50%', background: 'var(--pink)' }}></span>
              )}
            </span>
            {selectedCat && selectedCat !== 'favs' && selectedCat !== 'myposts' && selectedCat !== 'delisted' && (
              <button
                onClick={(e) => { e.stopPropagation(); setSelectedCat(null); }}
                {...tactile}
                style={{ fontSize: '9px', color: 'var(--pink)', background: 'rgba(255,0,144,0.1)', border: '1px solid rgba(255,0,144,0.2)', borderRadius: '4px', padding: '2px 6px', cursor: 'pointer', fontFamily: 'inherit', letterSpacing: '0.03em' }}
              >{lang === 'vi' ? 'Tất cả' : lang === 'en' ? 'All' : '全部'}</button>
            )}
          </div>
          {expandedSections.cats && (
            <>
              {/* Parent categories */}
              {parentCats.map((cat) => {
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
            </>
          )}
        </div>
        
        {/* Section 2: Sub Categories */}
        {subCats.length > 0 && (
          <div style={{ padding: '8px 0 12px', borderTop: '1px solid #1a1a1a', borderBottom: '1px solid #1a1a1a' }}>
            <div
              onClick={() => setExpandedSections(prev => ({ ...prev, subCats: !prev.subCats }))}
              style={{ padding: '0 16px', fontSize: '13px', fontWeight: '700', color: '#aaa', marginBottom: expandedSections.subCats ? '8px' : '0px', textTransform: 'uppercase', letterSpacing: '1px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', userSelect: 'none' }}
            >
              <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ display: 'inline-block', width: '0', height: '0', borderLeft: '4px solid #888', borderTop: '4px solid transparent', borderBottom: '4px solid transparent', transition: 'transform 0.2s', transform: expandedSections.subCats ? 'rotate(90deg)' : 'rotate(0deg)' }}></span>
                {lang === 'vi' ? 'Danh mục con' : lang === 'en' ? 'Sub-categories' : '二級分類'}
              </span>
            </div>
            {expandedSections.subCats && subCats.map((sub) => (
              <SidebarNavItem
                key={sub.slug}
                label={getCatName(sub)}
                active={selectedCat === sub.slug}
                onClick={() => setSelectedCat(selectedCat === sub.slug ? catBySlug[sub.parent]?.slug : sub.slug)}
                indent
              />
            ))}
          </div>
        )}
        
        {/* Section 3: Mine (我的收藏 + 我发布的) */}
        <div style={{ padding: '12px 0', borderTop: '1px solid #1a1a1a', borderBottom: '1px solid #1a1a1a' }}>
          <div
            onClick={() => setExpandedSections(prev => ({ ...prev, status: !prev.status }))}
            style={{ padding: '0 16px', fontSize: '13px', fontWeight: '700', color: '#aaa', marginBottom: (expandedSections.status !== false) ? '8px' : '0px', textTransform: 'uppercase', letterSpacing: '1px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', userSelect: 'none' }}
          >
            <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ display: 'inline-block', width: '0', height: '0', borderLeft: '4px solid #888', borderTop: '4px solid transparent', borderBottom: '4px solid transparent', transition: 'transform 0.2s', transform: (expandedSections.status !== false) ? 'rotate(90deg)' : 'rotate(0deg)' }}></span>
              {lang === 'vi' ? 'Của tôi' : lang === 'en' ? 'Mine' : '我相關的'}
              {(selectedCat === 'favs' || selectedCat === 'myposts') && (
                <span style={{ display: 'inline-block', width: '6px', height: '6px', borderRadius: '50%', background: 'var(--pink)' }}></span>
              )}
            </span>
            {(selectedCat === 'favs' || selectedCat === 'myposts') && (
              <button
                onClick={(e) => { e.stopPropagation(); setSelectedCat(null); }}
                {...tactile}
                style={{ fontSize: '9px', color: 'var(--pink)', background: 'rgba(255,0,144,0.1)', border: '1px solid rgba(255,0,144,0.2)', borderRadius: '4px', padding: '2px 6px', cursor: 'pointer', fontFamily: 'inherit', letterSpacing: '0.03em' }}
              >{lang === 'vi' ? 'Tất cả' : lang === 'en' ? 'All' : '全部'}</button>
            )}
          </div>
          {(expandedSections.status !== false) && (
            <>
              <SidebarNavItem
                label={tx.filtersMyFavs}
                active={selectedCat === 'favs'}
                onClick={() => { if (!user) { onPost && onPost(); return; } setSelectedCat(selectedCat === 'favs' ? null : 'favs'); }}
              />

              <SidebarNavItem
                label={tx.filtersMyPosts}
                active={selectedCat === 'myposts'}
                onClick={() => { if (!user) { onPost && onPost(); return; } setSelectedCat(selectedCat === 'myposts' ? null : 'myposts'); setSort(0); }}
              />
            </>
          )}
        </div>

        {/* Section 3b: Status (已下架) */}
        <div style={{ padding: '12px 0', borderTop: '1px solid #1a1a1a', borderBottom: '1px solid #1a1a1a' }}>
          <div
            onClick={() => setExpandedSections(prev => ({ ...prev, statusDelisted: !prev.statusDelisted }))}
            style={{ padding: '0 16px', fontSize: '13px', fontWeight: '700', color: '#aaa', marginBottom: (expandedSections.statusDelisted !== false) ? '8px' : '0px', textTransform: 'uppercase', letterSpacing: '1px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', userSelect: 'none' }}
          >
            <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ display: 'inline-block', width: '0', height: '0', borderLeft: '4px solid #888', borderTop: '4px solid transparent', borderBottom: '4px solid transparent', transition: 'transform 0.2s', transform: (expandedSections.statusDelisted !== false) ? 'rotate(90deg)' : 'rotate(0deg)' }}></span>
              {lang === 'vi' ? 'Trạng thái' : lang === 'en' ? 'Status' : '狀態'}
              {(selectedCat === 'delisted') && (
                <span style={{ display: 'inline-block', width: '6px', height: '6px', borderRadius: '50%', background: 'var(--pink)' }}></span>
              )}
            </span>
            {(selectedCat === 'delisted') && (
              <button
                onClick={(e) => { e.stopPropagation(); setSelectedCat(null); }}
                {...tactile}
                style={{ fontSize: '9px', color: 'var(--pink)', background: 'rgba(255,0,144,0.1)', border: '1px solid rgba(255,0,144,0.2)', borderRadius: '4px', padding: '2px 6px', cursor: 'pointer', fontFamily: 'inherit', letterSpacing: '0.03em' }}
              >{lang === 'vi' ? 'Tất cả' : lang === 'en' ? 'All' : '全部'}</button>
            )}
          </div>
          {(expandedSections.statusDelisted !== false) && (
            <SidebarNavItem
              label={tx.filtersMyDelisted}
              active={selectedCat === 'delisted'}
              onClick={() => { if (!user) { onPost && onPost(); return; } setSelectedCat(selectedCat === 'delisted' ? null : 'delisted'); }}
            />
          )}
        </div>
        
        {/* Section 4: Location (City filter) */}
        {cityList.length > 0 && (
          <div style={{ padding: '12px 0', borderTop: '1px solid #1a1a1a', borderBottom: '1px solid #1a1a1a' }}>
            <div
              onClick={() => setExpandedSections(prev => ({ ...prev, city: !prev.city }))}
              style={{ padding: '0 16px', fontSize: '13px', fontWeight: '700', color: '#aaa', marginBottom: expandedSections.city ? '12px' : '0px', textTransform: 'uppercase', letterSpacing: '1px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', userSelect: 'none' }}
            >
              <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ display: 'inline-block', width: '0', height: '0', borderLeft: '4px solid #888', borderTop: '4px solid transparent', borderBottom: '4px solid transparent', transition: 'transform 0.2s', transform: expandedSections.city ? 'rotate(90deg)' : 'rotate(0deg)' }}></span>
                {tx.locationFilter}
                {selectedCity && <span style={{ display: 'inline-block', width: '6px', height: '6px', borderRadius: '50%', background: 'var(--pink)' }}></span>}
              </span>
              {selectedCity && (
                <button
                  onClick={(e) => { e.stopPropagation(); setSelectedCity(null); }}
                  {...tactile}
                  style={{ fontSize: '9px', color: 'var(--pink)', background: 'rgba(255,0,144,0.1)', border: '1px solid rgba(255,0,144,0.2)', borderRadius: '4px', padding: '2px 6px', cursor: 'pointer', fontFamily: 'inherit', letterSpacing: '0.03em' }}
                >{lang === 'vi' ? 'Tất cả' : lang === 'en' ? 'All' : '全部'}</button>
              )}
            </div>
            {expandedSections.city && (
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
            )}
          </div>
        )}
        
        {/* Section 4b: Tags */}
        {tagDefs && tagDefs.length > 0 && (
          <div style={{ padding: '12px 0', borderTop: '1px solid #1a1a1a', borderBottom: '1px solid #1a1a1a' }}>
            <div
              onClick={() => setExpandedSections(prev => ({ ...prev, tags: !prev.tags }))}
              style={{ padding: '0 16px', fontSize: '13px', fontWeight: '700', color: '#aaa', marginBottom: expandedSections.tags ? '10px' : '0px', textTransform: 'uppercase', letterSpacing: '1px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', userSelect: 'none' }}
            >
              <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ display: 'inline-block', width: '0', height: '0', borderLeft: '4px solid #888', borderTop: '4px solid transparent', borderBottom: '4px solid transparent', transition: 'transform 0.2s', transform: expandedSections.tags ? 'rotate(90deg)' : 'rotate(0deg)' }}></span>
                {lang === 'vi' ? 'Thẻ' : lang === 'en' ? 'Tags' : '標籤'}
                {selectedTags.length > 0 && <span style={{ display: 'inline-block', width: '6px', height: '6px', borderRadius: '50%', background: 'var(--pink)' }}></span>}
              </span>
              {selectedTags.length > 0 && (
                <button
                  onClick={(e) => { e.stopPropagation(); setSelectedTags([]); }}
                  {...tactile}
                  style={{ fontSize: '9px', color: 'var(--pink)', background: 'rgba(255,0,144,0.1)', border: '1px solid rgba(255,0,144,0.2)', borderRadius: '4px', padding: '2px 6px', cursor: 'pointer', fontFamily: 'inherit', letterSpacing: '0.03em' }}
                >{lang === 'vi' ? 'Tất cả' : lang === 'en' ? 'All' : '全部'}</button>
              )}
            </div>
            {expandedSections.tags && (
              <div style={{ padding: '0 12px' }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                  {tagDefs.map((tag) => {
                    const isActive = selectedTags.includes(tag.slug);
                    return (
                      <TagCloudBubble
                        key={tag.slug}
                        tag={tag}
                        active={isActive}
                        lang={lang}
                        onClick={() => {
                          setSelectedTags(prev => isActive ? prev.filter(s => s !== tag.slug) : [...prev, tag.slug]);
                        }}
                      />
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Section 5: Condition (New/Used) */}
        <div style={{ padding: '12px 0', borderTop: '1px solid #1a1a1a', borderBottom: '1px solid #1a1a1a' }}>
          <div
            onClick={() => setExpandedSections(prev => ({ ...prev, cond: !prev.cond }))}
            style={{ padding: '0 16px', fontSize: '13px', fontWeight: '700', color: '#aaa', marginBottom: expandedSections.cond ? '10px' : '0px', textTransform: 'uppercase', letterSpacing: '1px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', userSelect: 'none' }}
          >
            <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ display: 'inline-block', width: '0', height: '0', borderLeft: '4px solid #888', borderTop: '4px solid transparent', borderBottom: '4px solid transparent', transition: 'transform 0.2s', transform: expandedSections.cond ? 'rotate(90deg)' : 'rotate(0deg)' }}></span>
              {lang === 'vi' ? 'Tình trạng' : lang === 'en' ? 'Condition' : '狀態'}
              {selectedCond && <span style={{ display: 'inline-block', width: '6px', height: '6px', borderRadius: '50%', background: 'var(--pink)' }}></span>}
            </span>
            {selectedCond && (
              <button
                onClick={(e) => { e.stopPropagation(); setSelectedCond(null); }}
                {...tactile}
                style={{ fontSize: '9px', color: 'var(--pink)', background: 'rgba(255,0,144,0.1)', border: '1px solid rgba(255,0,144,0.2)', borderRadius: '4px', padding: '2px 6px', cursor: 'pointer', fontFamily: 'inherit', letterSpacing: '0.03em' }}
              >{lang === 'vi' ? 'Tất cả' : lang === 'en' ? 'All' : '全部'}</button>
            )}
          </div>
          {expandedSections.cond && (
            <div style={{ padding: '0 12px' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                {Object.entries(COND_CMAP).map(([key, st]) => {
                  const label = lang === 'zh' ? st.label_zh : lang === 'vi' ? st.label_vi : st.label_en;
                  const isActive = selectedCond === key;
                  return (
                    <button
                      key={key}
                      onClick={() => setSelectedCond(isActive ? null : key)}
                      {...tactile}
                      style={{
                        padding: '5px 10px',
                        background: isActive ? st.bg : 'var(--s2)',
                        border: `1px solid ${isActive ? st.b : 'var(--bd)'}`,
                        borderRadius: '8px',
                        fontSize: '12px',
                        fontWeight: isActive ? '700' : '500',
                        color: isActive ? st.c : 'var(--t2)',
                        cursor: 'pointer',
                        transition: 'all 0.15s',
                        fontFamily: 'inherit',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
        
        {/* Section 6: Price Range */}
        <div style={{ padding: '12px 0', borderTop: '1px solid #1a1a1a', borderBottom: '1px solid #1a1a1a' }}>
          <div
            onClick={() => setExpandedSections(prev => ({ ...prev, price: !prev.price }))}
            style={{ padding: '0 16px', fontSize: '13px', fontWeight: '700', color: '#aaa', marginBottom: expandedSections.price ? '14px' : '0px', textTransform: 'uppercase', letterSpacing: '1px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', userSelect: 'none' }}
          >
            <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ display: 'inline-block', width: '0', height: '0', borderLeft: '4px solid #888', borderTop: '4px solid transparent', borderBottom: '4px solid transparent', transition: 'transform 0.2s', transform: expandedSections.price ? 'rotate(90deg)' : 'rotate(0deg)' }}></span>
              {tx.priceFilter || 'Price Range'}
              {(priceMin > priceRange.min || priceMax < priceRange.max) && <span style={{ display: 'inline-block', width: '6px', height: '6px', borderRadius: '50%', background: 'var(--pink)' }}></span>}
            </span>
            {(priceMin > priceRange.min || priceMax < priceRange.max) && (
              <button
                onClick={(e) => { e.stopPropagation(); priceFilterTouched.current = false; setPriceMin(priceRange.min); setPriceMax(priceRange.max); }}
                {...tactile}
                style={{ fontSize: '9px', color: 'var(--pink)', background: 'rgba(255,0,144,0.1)', border: '1px solid rgba(255,0,144,0.2)', borderRadius: '4px', padding: '2px 6px', cursor: 'pointer', fontFamily: 'inherit', letterSpacing: '0.03em' }}
              >{lang === 'vi' ? 'Tất cả' : lang === 'en' ? 'All' : '全部'}</button>
            )}
          </div>
          {expandedSections.price && (
            <div style={{ padding: '0 16px' }}>
              {/* Slider container */}
              <div style={{ position: 'relative', height: '32px', marginBottom: '8px' }}>
                {/* Background track */}
                <div style={{
                  position: 'absolute', top: '14px', left: '0', right: '0',
                  height: '4px', background: '#1a1a1a', borderRadius: '2px',
                }}></div>
                {/* Active range highlight */}
                <div style={{
                  position: 'absolute', top: '14px',
                  left: `${((priceMin - priceRange.min) / Math.max(priceRange.max - priceRange.min, 1)) * 100}%`,
                  right: `${100 - ((priceMax - priceRange.min) / Math.max(priceRange.max - priceRange.min, 1)) * 100}%`,
                  height: '4px', background: 'var(--pink)', borderRadius: '2px',
                }}></div>
                {/* Min slider */}
                <input
                  type="range"
                  min={priceRange.min}
                  max={priceRange.max}
                  step={Math.max(1, Math.floor((priceRange.max - priceRange.min) / 100))}
                  value={priceMin}
                  onChange={(e) => {
                    priceFilterTouched.current = true;
                    const v = parseInt(e.target.value);
                    setPriceMin(Math.min(v, priceMax));
                  }}
                  className="price-range-thumb"
                  style={{
                    position: 'absolute', top: '6px', left: '0', width: '100%',
                    WebkitAppearance: 'none', appearance: 'none',
                    background: 'transparent', pointerEvents: 'none', zIndex: 3,
                  }}
                />
                {/* Max slider */}
                <input
                  type="range"
                  min={priceRange.min}
                  max={priceRange.max}
                  step={Math.max(1, Math.floor((priceRange.max - priceRange.min) / 100))}
                  value={priceMax}
                  onChange={(e) => {
                    priceFilterTouched.current = true;
                    const v = parseInt(e.target.value);
                    setPriceMax(Math.max(v, priceMin));
                  }}
                  className="price-range-thumb"
                  style={{
                    position: 'absolute', top: '6px', left: '0', width: '100%',
                    WebkitAppearance: 'none', appearance: 'none',
                    background: 'transparent', pointerEvents: 'none', zIndex: 4,
                  }}
                />
              </div>
              {/* Price values display */}
              <div style={{
                display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                padding: '4px 0', fontSize: '12px', fontWeight: '600',
              }}>
                <span style={{ color: 'var(--t2)' }}>₫{priceMin.toLocaleString()}</span>
                <span style={{ color: 'var(--t3)', fontSize: '10px' }}>—</span>
                <span style={{ color: 'var(--pink)' }}>₫{priceMax.toLocaleString()}</span>
              </div>
              {/* Range info */}
              <div style={{
                fontSize: '10px', color: 'var(--t3)', textAlign: 'center',
                marginTop: '4px', opacity: 0.7,
              }}>
                {lang === 'vi' ? 'Khoảng giá:' : lang === 'en' ? 'Price range:' : '价格区间:'} ₫{priceRange.min.toLocaleString()} — ₫{priceRange.max.toLocaleString()}
              </div>
            </div>
          )}
        </div>

        <style>{`
          .price-range-thumb::-webkit-slider-thumb {
            -webkit-appearance: none;
            width: 16px;
            height: 16px;
            background: #fff;
            border: 2px solid var(--pink);
            border-radius: 50%;
            cursor: pointer;
            pointer-events: auto;
            margin-top: -2px;
            box-shadow: 0 2px 6px rgba(0,0,0,0.4);
            transition: transform 0.1s;
          }
          .price-range-thumb::-webkit-slider-thumb:hover {
            transform: scale(1.15);
          }
          .price-range-thumb::-moz-range-thumb {
            width: 16px;
            height: 16px;
            background: #fff;
            border: 2px solid var(--pink);
            border-radius: 50%;
            cursor: pointer;
            pointer-events: auto;
            box-shadow: 0 2px 6px rgba(0,0,0,0.4);
          }
          .price-range-thumb::-webkit-slider-runnable-track {
            height: 0;
            background: transparent;
          }
          .price-range-thumb::-moz-range-track {
            height: 0;
            background: transparent;
          }
        `}</style>

        {/* Section 6: Time Filter - tag bubbles */}
        <div style={{ padding: '12px 0 60px', borderTop: '1px solid #1a1a1a' }}>
          <div
            onClick={() => setExpandedSections(prev => ({ ...prev, posted: !prev.posted }))}
            style={{ padding: '0 16px', fontSize: '13px', fontWeight: '700', color: '#aaa', marginBottom: expandedSections.posted ? '12px' : '0px', textTransform: 'uppercase', letterSpacing: '1px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', userSelect: 'none' }}
          >
            <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ display: 'inline-block', width: '0', height: '0', borderLeft: '4px solid #888', borderTop: '4px solid transparent', borderBottom: '4px solid transparent', transition: 'transform 0.2s', transform: expandedSections.posted ? 'rotate(90deg)' : 'rotate(0deg)' }}></span>
              {tx.timeFilter || 'Posted'}
              {since && <span style={{ display: 'inline-block', width: '6px', height: '6px', borderRadius: '50%', background: 'var(--pink)' }}></span>}
            </span>
            {since && (
              <button
                onClick={(e) => { e.stopPropagation(); setSince(''); }}
                {...tactile}
                style={{ fontSize: '9px', color: 'var(--pink)', background: 'rgba(255,0,144,0.1)', border: '1px solid rgba(255,0,144,0.2)', borderRadius: '4px', padding: '2px 6px', cursor: 'pointer', fontFamily: 'inherit', letterSpacing: '0.03em' }}
              >{lang === 'vi' ? 'Tất cả' : lang === 'en' ? 'All' : '全部'}</button>
            )}
          </div>
          {expandedSections.posted && (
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
          )}
        </div>

        {/* Mobile-only: Sorting, Language, and User Actions */}
        {isMobile && (
          <>
            {/* Sorting Section - collapsible like IPS */}
            <div style={{ padding: '12px 0', borderTop: '1px solid #1a1a1a', borderBottom: '1px solid #1a1a1a' }}>
              <div
                onClick={() => setExpandedSections(prev => ({ ...prev, sort: !prev.sort }))}
                style={{ padding: '0 16px', fontSize: '13px', fontWeight: '700', color: '#aaa', marginBottom: expandedSections.sort ? '10px' : '0px', textTransform: 'uppercase', letterSpacing: '1px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', userSelect: 'none' }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ display: 'inline-block', width: '0', height: '0', borderLeft: '4px solid #888', borderTop: '4px solid transparent', borderBottom: '4px solid transparent', transition: 'transform 0.2s', transform: expandedSections.sort ? 'rotate(90deg)' : 'rotate(0deg)' }}></span>
                  {tx.sortBy || 'Sort By'}
                  {sort !== 0 && <span style={{ display: 'inline-block', width: '6px', height: '6px', borderRadius: '50%', background: 'var(--pink)' }}></span>}
                </span>
                {sort !== 0 && (
                  <button
                    onClick={(e) => { e.stopPropagation(); setSort(0); }}
                    {...tactile}
                    style={{ fontSize: '9px', color: 'var(--pink)', background: 'rgba(255,0,144,0.1)', border: '1px solid rgba(255,0,144,0.2)', borderRadius: '4px', padding: '2px 6px', cursor: 'pointer', fontFamily: 'inherit', letterSpacing: '0.03em' }}
                  >{lang === 'vi' ? 'Tất cả' : lang === 'en' ? 'All' : '全部'}</button>
                )}
              </div>
              {expandedSections.sort && (
                <div style={{ padding: '0 12px', display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                  {tx.sorts.map((s, i) => (
                    <button
                      key={i}
                      onClick={() => setSort(i)}
                      {...tactile}
                      style={{
                        padding: '5px 10px',
                        borderRadius: '8px',
                        border: `1px solid ${sort === i ? 'var(--pink)' : 'var(--bd)'}`,
                        background: sort === i ? 'rgba(255,0,144,0.12)' : 'var(--s2)',
                        color: sort === i ? 'var(--pink)' : 'var(--t2)',
                        fontSize: '12px',
                        fontWeight: sort === i ? '700' : '500',
                        cursor: 'pointer',
                        transition: 'all 0.15s',
                        fontFamily: 'inherit',
                        whiteSpace: 'nowrap',
                      }}
                    >{s}</button>
                  ))}
                </div>
              )}
            </div>

            {/* Language Section - collapsible like IPS */}
            <div style={{ padding: '12px 0', borderBottom: '1px solid #1a1a1a' }}>
              <div
                onClick={() => setExpandedSections(prev => ({ ...prev, lang: !prev.lang }))}
                style={{ padding: '0 16px', fontSize: '13px', fontWeight: '700', color: '#aaa', marginBottom: expandedSections.lang ? '10px' : '0px', textTransform: 'uppercase', letterSpacing: '1px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', userSelect: 'none' }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ display: 'inline-block', width: '0', height: '0', borderLeft: '4px solid #888', borderTop: '4px solid transparent', borderBottom: '4px solid transparent', transition: 'transform 0.2s', transform: expandedSections.lang ? 'rotate(90deg)' : 'rotate(0deg)' }}></span>
                  {tx.language || 'Language'}
                </span>
              </div>
              {expandedSections.lang && (
                <div style={{ padding: '0 12px', display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                  {Object.entries({ 'zh': '中文', 'en': 'English', 'vi': 'Tiếng Việt' }).map(([k, v]) => (
                    <button
                      key={k}
                      onClick={() => setLang && setLang(k)}
                      {...tactile}
                      style={{
                        padding: '5px 10px',
                        borderRadius: '8px',
                        border: `1px solid ${lang === k ? 'var(--pink)' : 'var(--bd)'}`,
                        background: lang === k ? 'rgba(255,0,144,0.12)' : 'var(--s2)',
                        color: lang === k ? 'var(--pink)' : 'var(--t2)',
                        fontSize: '12px',
                        fontWeight: lang === k ? '700' : '500',
                        cursor: 'pointer',
                        transition: 'all 0.15s',
                        fontFamily: 'inherit',
                        whiteSpace: 'nowrap',
                      }}
                    >{v}</button>
                  ))}
                </div>
              )}
            </div>

            {/* User Actions */}
            {user && (
              <div style={{ padding: '16px' }}>
                <button
                  onClick={() => logout()}
                  {...tactile}
                  onMouseEnter={(e) => { e.currentTarget.style.color = '#fca5a5'; e.currentTarget.style.borderColor = '#fca5a5'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--t3)'; e.currentTarget.style.borderColor = 'var(--bd)'; }}
                  style={{
                    width: '100%',
                    padding: '10px',
                    border: '1px solid var(--bd)',
                    borderRadius: '10px',
                    background: 'transparent',
                    color: 'var(--t3)',
                    fontSize: '13px',
                    fontWeight: '600',
                    cursor: 'pointer',
                    transition: 'all 0.15s',
                    fontFamily: 'inherit',
                  }}
                >{tx.logout || 'Logout'}</button>
              </div>
            )}
          </>
        )}

        {/* Footer at the bottom of sidebar */}
        <div style={{ 
          borderTop: '1px solid rgba(255,255,255,0.06)',
          padding: '12px 16px',
          marginTop: 'auto',
          fontSize: '11px',
          color: 'var(--t3)',
        }}>
          <Footer tx={tx} onNav={onNav} />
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
      <main className="home-main" style={{ flex: 1, overflow: 'hidden', maxWidth: '1440px', margin: '0 auto', width: '100%', display: 'flex', flexDirection: 'column' }}>
        {/* Search bar + sort - sticky on top */}
        <div className="home-search-bar" style={{ padding: isMobile ? '16px 16px' : '12px 12px', borderBottom: '1px solid rgba(255,255,255,0.04)', flexShrink: 0, position: 'sticky', top: 0, zIndex: 10, background: 'var(--bg)', backdropFilter: 'blur(12px)' }}>
          <div style={{ display: 'flex', gap: isMobile ? '10px' : '6px', alignItems: 'center', flex: 1, minWidth: 0 }}>
            {/* Search bar + add button */}
            <div style={{ display: 'flex', alignItems: 'center', flex: 1, minWidth: 0, background: 'var(--s2)', border: '1px solid var(--bd)', borderRadius: '99px', padding: isMobile ? '0 6px 0 16px' : '0 4px 0 12px', height: isMobile ? '44px' : '36px', gap: '8px' }}>
              <svg width={isMobile ? '20' : '16'} height={isMobile ? '20' : '16'} viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.28)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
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
                style={{ flex: 1, minWidth: 0, border: 'none', background: 'transparent', fontSize: isMobile ? '15px' : '13px', color: 'rgba(255,255,255,0.65)', outline: 'none', fontFamily: 'inherit' }}
              />
              {localSearch && (
                <button onClick={() => { setLocalSearch(''); if (searchTimerRef.current) clearTimeout(searchTimerRef.current); onSearch && onSearch(''); }}
                  {...tactile}
                  style={{ background: 'none', border: 'none', color: 'var(--t3)', cursor: 'pointer', fontSize: isMobile ? '18px' : '13px', padding: '2px', lineHeight: 1 }}
                >×</button>
              )}
              {!isMobile && <div style={{ width: '1px', height: '20px', background: 'rgba(255,255,255,0.08)', margin: '0 1px' }} />}
              {!isMobile && (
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
              )}
            </div>

            {/* Refresh button for recommendation sort - hidden on mobile */}
            {!isMobile && (
            <button onClick={handleRefreshFeed}
              {...tactile}
              onMouseEnter={(e) => { if (!refreshing) { e.currentTarget.style.background = 'rgba(255,0,144,0.12)'; e.currentTarget.style.borderColor = 'rgba(255,0,144,0.3)'; } }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.borderColor = 'rgba(255,255,255,0.08)' }}
              style={{
                width: isMobile ? '44px' : '36px', height: isMobile ? '44px' : '36px', borderRadius: isMobile ? '12px' : '10px', border: '1px solid rgba(255,255,255,0.08)',
                background: 'transparent', cursor: refreshing ? 'default' : 'pointer', color: refreshing ? 'var(--t3)' : 'var(--pink)',
                display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'all 0.15s', flexShrink: 0,
              }}
              title={tx.refreshFeed || 'Refresh recommendations'}
            >
              <svg width={isMobile ? '20' : '16'} height={isMobile ? '20' : '16'} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
                style={{ transform: refreshing ? 'rotate(90deg)' : 'rotate(0deg)', transformOrigin: 'center center', transition: refreshing ? 'transform 0.25s cubic-bezier(0.34, 1.56, 0.64, 1), opacity 0.25s' : 'transform 0.35s cubic-bezier(0.34, 1.3, 0.64, 1)', opacity: refreshing ? 0.4 : 1 }}>
                <polyline points="23 4 23 10 17 10" />
                <polyline points="1 20 1 14 7 14" />
                <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
              </svg>
            </button>
            )}

            {!isMobile && (
              <>
                <div style={{ flex: 1 }} />
                <select value={sort} onChange={(e) => setSort(+e.target.value)} style={{ padding: '8px 12px', background: 'var(--s2)', border: '1px solid var(--bd)', borderRadius: '10px', fontSize: '13px', color: 'var(--t2)', outline: 'none', fontFamily: 'inherit' }}>
                  {tx.sorts.map((s, i) => <option key={i} value={i}>{s}</option>)}
                </select>
              </>
            )}
          </div>
        </div>

        {/* Main grid - scrollable */}
        <div className="home-masonry-container" style={{ flex: 1, overflowY: 'auto', padding: '20px 24px 48px', overscrollBehavior: 'contain' }}>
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
                  const gImages = m.groupId ? (groupImagesMap[m.groupId] || []) : [];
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
      {hasChildren && <span style={{ display: 'inline-block', width: '0', height: '0', borderLeft: '3px solid transparent', borderRight: '3px solid transparent', borderTop: '4px solid #666' }}></span>}
    </button>
  );
}

/* ── TagCloudBubble ── */
function TagCloudBubble({ tag, active, onClick, lang }) {
  const label = lang === 'zh' ? (tag.nameZh || tag.nameEn) : lang === 'vi' ? (tag.nameVi || tag.nameEn) : tag.nameEn;
  return (
    <button
      onClick={onClick}
      {...tactile}
      onMouseEnter={(e) => {
        e.currentTarget.style.background = active ? 'rgba(255,0,144,0.15)' : '#1a1a1a';
        e.currentTarget.style.borderColor = active ? 'var(--pink)' : '#333';
        e.currentTarget.style.color = active ? 'var(--pink)' : '#bbb';
        e.currentTarget.style.boxShadow = active ? '0 0 8px rgba(255,0,144,0.1)' : '0 0 8px rgba(255,255,255,0.05)';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.background = active ? 'rgba(255,0,144,0.12)' : '#151515';
        e.currentTarget.style.borderColor = active ? 'var(--pink)' : '#262626';
        e.currentTarget.style.color = active ? 'var(--pink)' : '#888';
        e.currentTarget.style.boxShadow = 'none';
        e.currentTarget.style.transform = '';
      }}
      onMouseDown={(e) => { e.currentTarget.style.transform = 'scale(0.95)'; }}
      onMouseUp={(e) => { e.currentTarget.style.transform = 'scale(1)'; }}
      style={{
        padding: '5px 10px',
        background: active ? 'rgba(255,0,144,0.12)' : '#151515',
        border: `1px solid ${active ? 'var(--pink)' : '#262626'}`,
        borderRadius: '6px',
        fontSize: '11px',
        fontWeight: active ? '700' : '400',
        color: active ? 'var(--pink)' : '#888',
        cursor: 'pointer',
        transition: 'all 0.15s',
        whiteSpace: 'nowrap',
        fontFamily: 'inherit',
      }}
    >
      {label}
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
        e.currentTarget.style.background = active ? 'rgba(255,0,144,0.12)' : 'var(--s2)';
        e.currentTarget.style.borderColor = active ? 'var(--pink)' : 'var(--bd)';
        e.currentTarget.style.color = active ? 'var(--pink)' : 'var(--t1)';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.background = active ? 'rgba(255,0,144,0.12)' : 'var(--s2)';
        e.currentTarget.style.borderColor = active ? 'var(--pink)' : 'var(--bd)';
        e.currentTarget.style.color = active ? 'var(--pink)' : 'var(--t2)';
        e.currentTarget.style.transform = '';
      }}
      style={{
        padding: '5px 10px',
        background: active ? 'rgba(255,0,144,0.12)' : 'var(--s2)',
        border: `1px solid ${active ? 'var(--pink)' : 'var(--bd)'}`,
        borderRadius: '8px',
        fontSize: '12px',
        fontWeight: active ? '700' : '500',
        color: active ? 'var(--pink)' : 'var(--t2)',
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
