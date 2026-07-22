import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { api } from '../utils/api';
// (EMAP removed - using fallback emoji)
import { CondBadge, TrustBadge, PinkBtn, GhostBtn, SafetyModal } from './SharedUI';
import { useAuth } from '../utils/AuthContext';
import { OFFICIALITY_STYLE, getDefaultAvatar } from '../i18n';
import { useMedia } from '../utils/useMedia';

// Generate up to 6 images for display
function buildGalleryImages(item, g) {
  if (!item) return [{ type: 'gradient', colors: ['#333', '#555'], index: 0 }];
  const images = [];
  const realImages = item.images || [];
  const count = Math.min(realImages.length || 1, 6);
  for (let i = 0; i < count; i++) {
    if (realImages[i]) {
      images.push({ type: 'image', src: realImages[i], index: i });
    }
  }
  if (images.length === 0) {
    images.push({ type: 'gradient', colors: [g?.[0] || '#333', g?.[1] || '#555'], index: 0 });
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
  // If price already contains currency symbol, return as-is
  if (typeof raw === 'string' && (/[₫NT$]/.test(raw) || raw.startsWith('$'))) {
    return raw;
  }
  if (curr === 0) return fmtVND(raw) + '₫';
  if (curr === 1) return 'NT$' + raw;
  if (curr === 2) return '$' + raw;
  return raw;
}

export default function ItemPage({ item, tx, onBack, onViewSeller, onView, onEditItem, onDelistItem, onDescEdit, favIds, onToggleFav, categories, ips, tagDefs, lang, onTagClick }) {
  const { user } = useAuth();
  const isMobile = useMedia('(max-width: 768px)');
  const [modal, setModal] = useState(false);
  const [seller, setSeller] = useState(null);
  const [similar, setSimilar] = useState([]);
  const [activeImg, setActiveImg] = useState(0);
  const [comments, setComments] = useState([]);
  const [newComment, setNewComment] = useState('');
  const [replyTo, setReplyTo] = useState(null); // { id, username }
  const [replyContent, setReplyContent] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);
  const [commentRefreshKey, setCommentRefreshKey] = useState(0);
  const [priceHistory, setPriceHistory] = useState([]);
  const [editHistory, setEditHistory] = useState([]);
  const [historyExpanded, setHistoryExpanded] = useState(false);
  const [selectedHistory, setSelectedHistory] = useState(null); // 选中的历史记录用于显示详情弹窗
  const [groupItems, setGroupItems] = useState([]);
  // Local override for the main item when edited inline (item is a prop, can't mutate directly)
  const [mainItemLocal, setMainItemLocal] = useState(null);
  // Inline edit state for group items: { itemId: { price: '', desc: '', saving: false } }
  const [groupEditState, setGroupEditState] = useState({});
  const [editingGroupId, setEditingGroupId] = useState(null); // which group item's field is being edited: 'price' | 'desc' | null
  const autoTimer = useRef(null);
  // Touch gesture handling for mobile
  const touchStartX = useRef(0);
  const touchEndX = useRef(0);

  // Reset activeImg when item changes to prevent out-of-bounds access
  useEffect(() => {
    setActiveImg(0);
  }, [item?.id]);

  // All combo items are equal — display the main item (images are shared across the group)
  // Use local override if the main item was edited inline
  const displayItem = mainItemLocal || item;
  const actualG = displayItem.g || displayItem.gradient || item.g || item.gradient || ['#333', '#555'];
  const galleryImages = buildGalleryImages(displayItem, actualG);
  const imgCount = galleryImages.length;
  // Clamp activeImg to valid range
  const safeActiveImg = Math.min(activeImg, Math.max(0, imgCount - 1));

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

  // Touch gesture handlers for mobile
  const handleTouchStart = useCallback((e) => {
    touchStartX.current = e.touches[0].clientX;
  }, []);

  const handleTouchEnd = useCallback((e) => {
    touchEndX.current = e.changedTouches[0].clientX;
    const diff = touchStartX.current - touchEndX.current;
    const minSwipe = 50; // minimum swipe distance to trigger navigation
    if (Math.abs(diff) > minSwipe) {
      if (diff > 0) {
        handleManualNav(goNext);
      } else {
        handleManualNav(goPrev);
      }
    }
  }, [goNext, goPrev]);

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
  const isOwner = user && (String(item.sellerId) === String(user.id) || String(item.seller?.id) === String(user.id));
  const isDelisted = item.status === 'delisted';
  const isSold = item.status === 'sold';
  const isInactive = isDelisted || isSold;
  const isFav = favIds && favIds.includes(item.id);

  // Build shareable direct link (uses encrypted shareCode — unguessable)
  const shareUrl = item.shareCode
    ? `${window.location.origin}${window.location.pathname}#item/s/${item.shareCode}`
    : `${window.location.origin}${window.location.pathname}`;
  const [copied, setCopied] = useState(false);

  // Track pending item ID for similar-item navigation to prevent race conditions
  // when user rapidly clicks multiple items before navigation completes.
  const pendingSimilarId = useRef(null);

  // Click on a similar item: fetch full item details then navigate, ensuring the
  // ItemPage reloads all data (similar list, comments, history) for the new item.
  const handleSimilarClick = useCallback(async (m) => {
    // If already navigating to a similar item, skip
    if (pendingSimilarId.current !== null) return;
    pendingSimilarId.current = m.id;
    // Scroll to top immediately for better UX — find the actual scroll container
    // (the app uses a custom scroll container, not window)
    const scrollContainer = document.querySelector('[style*="overflowY: auto"]') || document.querySelector('[style*="overflow-y: auto"]');
    if (scrollContainer) {
      scrollContainer.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    try {
      // Always fetch the full item to ensure complete data (seller info, tags, etc.)
      const d = await api.getItem(m.id);
      // Verify this is still the item we requested (handles out-of-order responses)
      if (pendingSimilarId.current !== m.id) return;
      const full = d.item || d;
      if (!full || !full.id) {
        // Fallback: navigate with partial data if fetch returned nothing useful
        if (onView) onView(m);
      } else {
        if (onView) onView(full);
      }
    } catch {
      // Fallback: navigate with the partial data we already have
      if (pendingSimilarId.current === m.id && onView) onView(m);
    } finally {
      if (pendingSimilarId.current === m.id) pendingSimilarId.current = null;
    }
  }, [onView]);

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
    // Reset local override when navigating to a different item
    setMainItemLocal(null);
    if (item.sellerId) {
      api.getSeller(item.sellerId).then((d) => setSeller(d.user)).catch(() => {});
    }
    // Load group items
    if (item.groupId) {
      api.getItemGroup(item.id).then((d) => setGroupItems(d.items || [])).catch(() => {});
    }
    // Load price history and edit history for main item
    api.getPriceHistory(item.id).then((d) => setPriceHistory(d.history || [])).catch(() => {});
    api.getEditHistory(item.id).then((d) => setEditHistory(d.history || [])).catch(() => {});

    // Load edit history for all combo items (group items) and merge
    if (item.groupId) {
      api.getItemGroup(item.id).then(async (d) => {
        const groupItemsData = d.items || [];
        setGroupItems(groupItemsData);
        // Fetch edit history and price history for each group item
        const allEditHistories = [];
        const allPriceHistories = [];
        for (const gi of groupItemsData) {
          try {
            const [eh, ph] = await Promise.all([
              api.getEditHistory(gi.id).catch(() => ({ history: [] })),
              api.getPriceHistory(gi.id).catch(() => ({ history: [] })),
            ]);
            (eh.history || []).forEach(h => allEditHistories.push({ ...h, itemTitle: gi.title, itemId: gi.id }));
            (ph.history || []).forEach(h => allPriceHistories.push({ ...h, itemTitle: gi.title, itemId: gi.id }));
          } catch {}
        }
        if (allEditHistories.length > 0) {
          setEditHistory(prev => [...prev, ...allEditHistories]);
        }
        if (allPriceHistories.length > 0) {
          setPriceHistory(prev => [...prev, ...allPriceHistories]);
        }
      }).catch(() => {});
    }

    // Load similar items: prioritize same IP, then same category, random sort
    // Exclude current item and items from the same seller to show real recommendations
    let cancelled = false;
    const loadSimilar = async () => {
      try {
        const candidates = [];
        // 1) Same IP + same category (best match)
        if (item.ipSlug && item.categorySlug) {
          try {
            const r = await api.getItemsPaginated({ ip: item.ipSlug, category: item.categorySlug, sort: 4, limit: 12 });
            if (!cancelled) candidates.push(...(r.items || []));
          } catch {}
        }
        // 2) Same IP only
        if (item.ipSlug && candidates.length < 8) {
          try {
            const r = await api.getItemsPaginated({ ip: item.ipSlug, sort: 4, limit: 12 });
            if (!cancelled) {
              const existing = new Set(candidates.map(c => c.id));
              (r.items || []).forEach(m => { if (!existing.has(m.id)) { candidates.push(m); existing.add(m.id); } });
            }
          } catch {}
        }
        // 3) Same category only
        if (item.categorySlug && candidates.length < 8) {
          try {
            const r = await api.getItemsPaginated({ category: item.categorySlug, sort: 4, limit: 12 });
            if (!cancelled) {
              const existing = new Set(candidates.map(c => c.id));
              (r.items || []).forEach(m => { if (!existing.has(m.id)) { candidates.push(m); existing.add(m.id); } });
            }
          } catch {}
        }
        // 4) Same tags
        if ((item.tagSlugs || []).length > 0 && candidates.length < 8) {
          try {
            const tagStr = (item.tagSlugs || []).slice(0, 3).join(',');
            const r = await api.getItemsPaginated({ tag: tagStr, sort: 4, limit: 12 });
            if (!cancelled) {
              const existing = new Set(candidates.map(c => c.id));
              (r.items || []).forEach(m => { if (!existing.has(m.id)) { candidates.push(m); existing.add(m.id); } });
            }
          } catch {}
        }
        if (cancelled) return;
        // Filter out current item, same seller, and same group; dedupe; limit to 8
        const seen = new Set();
        const filtered = candidates.filter(m => {
          if (m.id === item.id) return false;
          if (item.sellerId && m.sellerId === item.sellerId) return false;
          if (item.groupId && m.groupId === item.groupId) return false;
          if (seen.has(m.id)) return false;
          seen.add(m.id);
          return true;
        }).slice(0, 8);
        if (!cancelled) setSimilar(filtered);
      } catch {
        if (!cancelled) setSimilar([]);
      }
    };
    loadSimilar();
    return () => { cancelled = true; };
  }, [item]);

  // Load comments
  useEffect(() => {
    let cancel = false;
    api.getComments(item.id).then((d) => {
      if (cancel) return;
      // Backend returns flat list; build a parent_id -> children map for nested replies
      const flat = (d.comments || []).map(c => ({
        id: c.id,
        user_id: c.user_id,
        parent_id: c.parent_id,
        content: c.content,
        created_at: c.created_at,
        username: c.user_name,
        color: c.user_color,
      }));
      const byParent = {};
      flat.forEach(c => {
        const key = c.parent_id || 0;
        (byParent[key] = byParent[key] || []).push(c);
      });
      const nested = (byParent[0] || []).map(top => ({ ...top, replies: byParent[top.id] || [] }));
      setComments(nested);
    }).catch(() => { if (!cancel) setComments([]); });
    return () => { cancel = true; };
  }, [item.id, commentRefreshKey]);

  // Submit comment (top-level or reply)
  const submitComment = useCallback(async (parentId) => {
    const content = (parentId ? replyContent : newComment).trim();
    if (!content) return;
    if (submittingComment) return;
    setSubmittingComment(true);
    try {
      await api.addComment(item.id, content, parentId || null);
      if (parentId) {
        setReplyContent('');
        setReplyTo(null);
      } else {
        setNewComment('');
      }
      setCommentRefreshKey(k => k + 1);
    } catch (e) {
      console.error('Add comment failed:', e);
      alert('Comment failed: ' + (e.message || 'unknown'));
    } finally {
      setSubmittingComment(false);
    }
  }, [item.id, newComment, replyContent, submittingComment]);

  const deleteCommentById = useCallback(async (cid) => {
    if (!confirm('Delete this comment?')) return;
    try {
      await api.deleteComment(cid);
      setCommentRefreshKey(k => k + 1);
    } catch (e) {
      alert('Delete failed: ' + e.message);
    }
  }, [item.id]);

  // Render a comment + its replies
  const renderComment = (c, isReply = false) => {
    const canDelete = user && (user.uid === c.user_id || user.id === c.user_id);
    return (
      <div key={c.id} style={{ display: 'flex', gap: '10px', marginTop: isReply ? '8px' : '12px', marginLeft: isReply ? '20px' : '0' }}>
        <div onClick={() => c.username && onViewSeller && onViewSeller({ uid: c.user_id, id: c.user_id, username: c.username })}
          style={{ width: '28px', height: '28px', borderRadius: '50%', background: c.color || '#666', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: '11px', fontWeight: '800', cursor: c.username ? 'pointer' : 'default' }}>
          {(c.initials || c.username?.charAt(0) || '?').toUpperCase()}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '2px' }}>
            <span style={{ fontSize: '12px', fontWeight: '700', color: 'var(--t1)' }}>{c.username || 'User'}</span>
            <span style={{ fontSize: '10px', color: 'var(--t3)' }}>{new Date(c.created_at).toLocaleString()}</span>
          </div>
          <div style={{ fontSize: '12.5px', color: 'var(--t1)', lineHeight: 1.5, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{c.content}</div>
          <div style={{ display: 'flex', gap: '10px', marginTop: '4px' }}>
            {!isReply && user && (
              <button onClick={() => { setReplyTo({ id: c.id, username: c.username }); setReplyContent(''); }}
                style={{ background: 'none', border: 'none', color: 'var(--t3)', fontSize: '11px', cursor: 'pointer', padding: 0, fontFamily: 'inherit' }}
                onMouseEnter={(e) => e.currentTarget.style.color = 'var(--pink)'}
                onMouseLeave={(e) => e.currentTarget.style.color = 'var(--t3)'}
              >↩ Reply</button>
            )}
            {canDelete && (
              <button onClick={() => deleteCommentById(c.id)}
                style={{ background: 'none', border: 'none', color: 'var(--t3)', fontSize: '11px', cursor: 'pointer', padding: 0, fontFamily: 'inherit' }}
                onMouseEnter={(e) => e.currentTarget.style.color = '#ef4444'}
                onMouseLeave={(e) => e.currentTarget.style.color = 'var(--t3)'}
              >🗑 Delete</button>
            )}
          </div>
          {!isReply && replyTo && replyTo.id === c.id && user && (
            <div style={{ marginTop: '6px' }}>
              <textarea value={replyContent} onChange={(e) => setReplyContent(e.target.value)}
                placeholder={`Reply to @${replyTo.username}...`}
                maxLength={500}
                style={{ width: '100%', minHeight: '60px', padding: '8px 10px', background: 'var(--s2)', border: '1px solid var(--bd)', borderRadius: '8px', color: 'var(--t1)', fontSize: '12px', resize: 'vertical', fontFamily: 'inherit', boxSizing: 'border-box' }}
              />
              <div style={{ display: 'flex', gap: '6px', marginTop: '4px', justifyContent: 'flex-end' }}>
                <button onClick={() => { setReplyTo(null); setReplyContent(''); }}
                  style={{ padding: '4px 10px', background: 'transparent', border: '1px solid var(--bd)', borderRadius: '6px', color: 'var(--t2)', fontSize: '11px', cursor: 'pointer', fontFamily: 'inherit' }}
                >Cancel</button>
                <button onClick={() => submitComment(c.id)} disabled={!replyContent.trim() || submittingComment}
                  style={{ padding: '4px 12px', background: 'var(--pink)', border: 'none', borderRadius: '6px', color: '#fff', fontSize: '11px', fontWeight: '700', cursor: 'pointer', opacity: !replyContent.trim() || submittingComment ? 0.4 : 1, fontFamily: 'inherit' }}
                >{submittingComment ? '...' : 'Send'}</button>
              </div>
            </div>
          )}
          {/* nested replies */}
          {!isReply && c.replies && c.replies.map(r => renderComment(r, true))}
        </div>
      </div>
    );
  };

  const topComments = comments.filter(c => !c.parent_id);

  // All combo items as a flat, equal list (main item + group items)
  const allComboItems = groupItems.length > 0 ? [displayItem, ...groupItems] : [];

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
      // If the edited item is the main item, fetch updated data and update local override
      if (gi.id === item.id) {
        try {
          const refreshed = await api.getItem(item.id);
          setMainItemLocal(refreshed.item || refreshed);
        } catch {}
      }
      // Refresh group items from server to ensure consistency
      const refreshData = await api.getItemGroup(item.id);
      setGroupItems(refreshData.items || []);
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
    ...priceHistory.map((ph) => ({ type: 'price', field: 'price', oldVal: ph.old_price, newVal: ph.new_price, time: ph.changed_at, itemTitle: ph.itemTitle || null })),
    ...editHistory.map((eh) => ({ type: 'edit', field: eh.field_name, oldVal: eh.old_value, newVal: eh.new_value, time: eh.changed_at, itemTitle: eh.itemTitle || null })),
  ].sort((a, b) => new Date(b.time) - new Date(a.time));

  // Show only first 5 by default, expandable
  const visibleHistory = historyExpanded ? allHistory : allHistory.slice(0, 5);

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
    <div style={{ animation: 'fadeIn 0.25s ease', width: '100%', maxWidth: isMobile ? '100%' : '1100px', margin: '0 auto' }}>
      <div className="item-page-content" style={{ padding: isMobile ? '0' : '28px 24px' }}>
        {/* Mobile: Back button at top */}
        {isMobile && (
          <div style={{ position: 'fixed', top: '12px', left: '12px', zIndex: 100 }}>
            <button onClick={onBack}
              onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.12)'; e.currentTarget.style.color = 'var(--t1)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.06)'; e.currentTarget.style.color = 'var(--t2)'; }}
              style={{ padding: '8px 14px', background: 'rgba(255,255,255,0.06)', border: '1px solid var(--bd)', borderRadius: '99px', color: 'var(--t2)', fontSize: '13px', fontWeight: '600', cursor: 'pointer', transition: 'all 0.15s', backdropFilter: 'blur(10px)' }}>{tx.back}</button>
          </div>
        )}

        {/* Desktop: Back button */}
        {!isMobile && (
          <div style={{ marginBottom: '20px' }}>
            <button onClick={onBack}
              onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.12)'; e.currentTarget.style.color = 'var(--t1)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.06)'; e.currentTarget.style.color = 'var(--t2)'; }}
              style={{ padding: '7px 14px', background: 'rgba(255,255,255,0.06)', border: '1px solid var(--bd)', borderRadius: '99px', color: 'var(--t2)', fontSize: '13px', fontWeight: '600', cursor: 'pointer', transition: 'all 0.15s' }}>{tx.back}</button>
          </div>
        )}

        {/* ── Gallery ── */}
        {isMobile ? (
          /* Mobile: Full-width gallery with touch support */
          <div 
            className="item-page-gallery-mobile" 
            style={{ width: '100%', aspectRatio: '1 / 1', position: 'relative' }}
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
          >
            {galleryImages[safeActiveImg].type === 'image' ? (
              <img 
                src={galleryImages[safeActiveImg].src} 
                alt="" 
                loading="lazy"
                style={{ width: '100%', height: '100%', objectFit: 'cover' }} 
                onClick={() => imgCount > 1 && handleManualNav(goNext)}
                onError={(e) => {
                  e.target.style.display = 'none';
                  e.target.parentElement.style.background = `linear-gradient(135deg, ${g[0]}, ${g[1]})`;
                }}
              />
            ) : (
              <div style={{ width: '100%', height: '100%', background: `linear-gradient(135deg,${galleryImages[safeActiveImg].colors?.[0] || g[0]},${galleryImages[safeActiveImg].colors?.[1] || g[1]}`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <span style={{ fontSize: '72px', opacity: 0.08 }}>📦</span>
              </div>
            )}
            {/* Counter badge */}
            {imgCount > 1 && (
              <div style={{
                position: 'absolute', bottom: '12px', right: '12px',
                padding: '4px 10px', background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(10px)',
                borderRadius: '99px', fontSize: '11px', fontWeight: '600',
                color: 'rgba(255,255,255,0.9)', border: '1px solid rgba(255,255,255,0.12)',
              }}>
                {safeActiveImg + 1}/{imgCount}
              </div>
            )}
            {/* Mobile thumbnail dots */}
            {imgCount > 1 && (
              <div style={{
                position: 'absolute', bottom: '12px', left: '50%', transform: 'translateX(-50%)',
                display: 'flex', gap: '6px',
              }}>
                {galleryImages.map((_, i) => (
                  <button
                    key={i}
                    onClick={() => handleManualNav(() => setActiveImg(i))}
                    style={{
                      width: '6px', height: '6px', borderRadius: '50%',
                      background: i === safeActiveImg ? '#fff' : 'rgba(255,255,255,0.3)',
                      border: 'none', cursor: 'pointer',
                      transition: 'all 0.2s',
                    }}
                  />
                ))}
              </div>
            )}
            {/* Prev/Next arrows - mobile touch-friendly */}
            {imgCount > 1 && (<>
              <button onClick={() => handleManualNav(goPrev)}
                style={{
                  position: 'absolute', left: '8px', top: '50%', transform: 'translateY(-50%)',
                  width: '40px', height: '40px', borderRadius: '50%',
                  background: 'rgba(0,0,0,0.4)', backdropFilter: 'blur(8px)',
                  border: '1px solid rgba(255,255,255,0.12)', color: '#fff',
                  fontSize: '18px', cursor: 'pointer', display: 'flex',
                  alignItems: 'center', justifyContent: 'center', transition: 'background 0.2s',
                }}>‹</button>
              <button onClick={() => handleManualNav(goNext)}
                style={{
                  position: 'absolute', right: '8px', top: '50%', transform: 'translateY(-50%)',
                  width: '40px', height: '40px', borderRadius: '50%',
                  background: 'rgba(0,0,0,0.4)', backdropFilter: 'blur(8px)',
                  border: '1px solid rgba(255,255,255,0.12)', color: '#fff',
                  fontSize: '18px', cursor: 'pointer', display: 'flex',
                  alignItems: 'center', justifyContent: 'center', transition: 'background 0.2s',
                }}>›</button>
            </>)}
          </div>
        ) : (
          /* Desktop: Taobao-style Gallery: thumbnails left + large image right */
          <div className="item-page-gallery" style={{ marginBottom: '32px', display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
            {/* Left: vertical thumbnail strip */}
            <div className="item-page-thumbnails" style={{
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
              aspectRatio: '1 / 1', maxHeight: '520px',
              background: `linear-gradient(135deg,${galleryImages[safeActiveImg].colors?.[0] || g[0]},${galleryImages[safeActiveImg].colors?.[1] || g[1]})`,
              borderRadius: '14px', overflow: 'hidden', position: 'relative',
            }}>
              {galleryImages[safeActiveImg].type === 'image' ? (
                <img src={galleryImages[safeActiveImg].src} alt="" loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover' }} onError={(e) => { e.target.style.display = 'none'; }} />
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
        )}

        {/* Content area - responsive layout */}
        <div className="item-page-content-row" style={{ 
          display: 'flex', 
          gap: isMobile ? '0' : '28px', 
          flexWrap: 'wrap', 
          alignItems: 'flex-start',
          padding: isMobile ? '0 12px' : '0',
          boxSizing: 'border-box',
          width: '100%',
          maxWidth: isMobile ? '660px' : '100%',
          margin: '0 auto'
        }}>
          {/* Mobile: Combined content as vertical flow */}
          {isMobile && (
            <div style={{ width: '100%' }}>
              {/* Title Section */}
              <div style={{ padding: '16px 0', borderBottom: '1px solid var(--bd)' }}>
                <div style={{ fontSize: '11px', fontWeight: '800', color: 'var(--pink)', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: '6px' }}>{item.series}</div>
                <h1 className="item-page-title" style={{ fontSize: '22px', fontWeight: '800', lineHeight: 1.35, letterSpacing: '-0.01em', marginBottom: '12px' }}>{item.title}</h1>
                {item.pid && <div style={{ fontSize: '11px', color: 'var(--t3)', fontFamily: 'monospace', opacity: 0.6, marginBottom: '12px' }}>{item.pid}</div>}
                
                {/* Metadata Tags Bar - moved under title */}
                <div className="item-page-meta-bar" style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center', marginBottom: '12px' }}>
                  {/* Category */}
                  <span style={{
                    fontSize: '11px', fontWeight: '600', color: '#e2e8f0',
                    background: 'rgba(99,102,241,0.12)', border: '1px solid rgba(99,102,241,0.2)',
                    padding: '4px 12px', borderRadius: '99px', whiteSpace: 'nowrap',
                  }}>{catDisplay}</span>
                  {/* IP */}
                  {ipDisplay && (
                    <span style={{
                      fontSize: '11px', fontWeight: '600', color: '#93c5fd',
                      background: 'rgba(59,130,246,0.1)', border: '1px solid rgba(59,130,246,0.18)',
                      padding: '4px 12px', borderRadius: '99px', whiteSpace: 'nowrap',
                    }}>{ipDisplay}</span>
                  )}
                  {/* Character */}
                  {characterDisplay && (
                    <span style={{
                      fontSize: '11px', fontWeight: '600', color: '#c4b5fd',
                      background: 'rgba(139,92,246,0.1)', border: '1px solid rgba(139,92,246,0.18)',
                      padding: '4px 12px', borderRadius: '99px', whiteSpace: 'nowrap',
                    }}>{characterDisplay}</span>
                  )}
                  {/* Officiality */}
                  {officialityStyle && (
                    <span style={{
                      fontSize: '11px', fontWeight: '600', color: officialityStyle.c,
                      background: officialityStyle.bg, border: `1px solid ${officialityStyle.b}`,
                      padding: '4px 12px', borderRadius: '99px', whiteSpace: 'nowrap',
                    }}>{officialityLabel}</span>
                  )}
                  {/* Condition */}
                  {(displayItem.cond || displayItem.condition) && (
                    <span style={{ flexShrink: 0 }}><CondBadge cond={displayItem.cond || displayItem.condition} /></span>
                  )}
                </div>

                {/* Free-text Tags - moved under title */}
                {resolvedTags.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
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
                            fontSize: '13px', color: 'var(--pink)', background: 'rgba(255,0,144,0.1)',
                            padding: '5px 12px', borderRadius: '99px', border: '1px solid rgba(255,0,144,0.22)',
                            cursor: 'pointer', transition: 'all 0.15s', fontFamily: 'inherit',
                          }}
                        >{t.startsWith('#') ? t : `#${t}`}</button>
                      ) : (
                        <span key={i} style={{ fontSize: '13px', color: 'var(--pink)', background: 'rgba(255,0,144,0.1)', padding: '5px 12px', borderRadius: '99px', border: '1px solid rgba(255,0,144,0.22)' }}>
                          {t.startsWith('#') ? t : `#${t}`}
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Price Section */}
              <div style={{ padding: '16px 0', borderBottom: '1px solid var(--bd)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div>
                  <div style={{ fontSize: '26px', fontWeight: '800', letterSpacing: '-0.02em' }}>{displayItem.price}</div>
                  {isFav && (
                    <span style={{ display: 'inline-block', marginTop: '6px', fontSize: '10px', fontWeight: '700', color: '#ff0080', background: 'rgba(255,0,144,0.1)', padding: '3px 8px', borderRadius: '99px', border: '1px solid rgba(255,0,144,0.22)' }}>{tx.favTag}</span>
                  )}
                </div>
                {user && !isOwner && (
                  <button onClick={() => onToggleFav && onToggleFav(item.id)}
                    style={{
                      width: '40px', height: '40px', borderRadius: '50%',
                      background: isFav ? 'rgba(255,0,144,0.18)' : 'rgba(255,255,255,0.06)',
                      border: `1.5px solid ${isFav ? 'rgba(255,0,144,0.35)' : 'var(--bd)'}`,
                      color: isFav ? '#ff0080' : 'var(--t3)',
                      fontSize: '18px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
                      transition: 'all 0.15s', flexShrink: 0
                    }}>
                    {isFav ? '♥' : '♡'}
                  </button>
                )}
              </div>

              {/* Status Badges */}
              {(isInactive || item.delistReason) && (
                <div style={{ padding: '12px 0', borderBottom: '1px solid var(--bd)' }}>
                  {isInactive && (
                    <div style={{ padding: '8px 12px', background: 'rgba(156,163,175,0.12)', border: '1px solid rgba(156,163,175,0.25)', borderRadius: '10px', fontSize: '12px', fontWeight: '700', color: 'var(--t2)', display: 'inline-block' }}>
                      {isDelisted ? tx.statusDelisted : tx.statusSold}
                    </div>
                  )}
                  {isDelisted && item.delistReason && (
                    <div style={{ marginTop: '8px', fontSize: '12px', color: 'var(--t3)' }}>{tx.delistReasonLabel}: {item.delistReason}</div>
                  )}
                </div>
              )}

              {/* Combo items — flat, equal display, no per-item images, editable price */}
              {allComboItems.length > 0 && (
                <div style={{ padding: '16px 0', borderBottom: '1px solid var(--bd)' }}>
                  <div style={{ fontSize: '11px', fontWeight: '700', color: 'var(--pink)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '14px' }}>
                    {allComboItems.length} items
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    {allComboItems.map((gi, index) => {
                      const isEditing = editingGroupId === gi.id;
                      const edit = groupEditState[gi.id] || {};
                      return (
                        <div key={gi.id}
                          style={{
                            background: isEditing
                              ? 'repeating-linear-gradient(45deg, rgba(234,51,142,0.10) 0px, rgba(234,51,142,0.10) 10px, rgba(234,51,142,0.06) 10px, rgba(234,51,142,0.06) 20px)'
                              : 'repeating-linear-gradient(45deg, rgba(234,51,142,0.08) 0px, rgba(234,51,142,0.08) 10px, rgba(234,51,142,0.03) 10px, rgba(234,51,142,0.03) 20px)',
                            border: `1px solid ${isEditing ? 'rgba(234,51,142,0.35)' : 'rgba(234,51,142,0.25)'}`,
                            borderRadius: '12px',
                            padding: isEditing ? '16px' : '14px 16px',
                            transition: 'all 0.2s ease',
                          }}
                        >
                          <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
                            {/* Item number badge */}
                            <div style={{
                              width: '28px', height: '28px', borderRadius: '50%',
                              background: 'var(--pink)', color: '#fff',
                              display: 'flex', alignItems: 'center', justifyContent: 'center',
                              fontSize: '12px', fontWeight: '800', flexShrink: 0, marginTop: '1px',
                            }}>#{index + 1}</div>
                            {/* Info area — no thumbnail, all items are equal */}
                            <div style={{ flex: 1, minWidth: 0 }}>
                              {/* Title + Price row */}
                              <div style={{ display: 'flex', alignItems: 'baseline', gap: '10px', flexWrap: 'wrap', marginBottom: '4px' }}>
                                <span style={{ fontSize: '15px', fontWeight: '700', color: 'var(--t1)' }}>{gi.title || `#${gi.id}`}</span>
                                {/* Price: editable or display */}
                                {isOwner && !isDelisted && isEditing ? (
                                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                                    <input
                                      value={edit.price ?? ''}
                                      onChange={(e) => updateGroupEditField(gi.id, 'price', e.target.value)}
                                      type="text"
                                      inputMode="decimal"
                                      placeholder="Price"
                                      onKeyDown={(e) => e.key === 'Enter' && saveGroupEdit(gi)}
                                      autoFocus
                                      style={{
                                        width: '100px', padding: '4px 8px', fontSize: '14px', fontWeight: '700',
                                        color: 'var(--pink)', background: 'var(--s2)', border: '1px solid rgba(255,0,144,0.4)',
                                        borderRadius: '6px', outline: 'none', fontFamily: 'inherit',
                                      }}
                                    />
                                    <button onClick={() => saveGroupEdit(gi)} disabled={edit.saving}
                                      style={{ padding: '4px 10px', fontSize: '11px', fontWeight: '700', color: '#fff', background: 'var(--pink)', border: 'none', borderRadius: '6px', cursor: edit.saving ? 'not-allowed' : 'pointer', opacity: edit.saving ? 0.6 : 1 }}
                                    >{edit.saving ? '...' : (lang === 'vi' ? 'Lưu' : 'Save')}</button>
                                  </span>
                                ) : (
                                  <span style={{ fontSize: '15px', fontWeight: '800', color: 'var(--pink)', cursor: isOwner && !isDelisted ? 'pointer' : 'default' }}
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
                                      width: '100%', padding: '6px 8px', fontSize: '12px',
                                      color: 'var(--t1)', background: 'var(--s2)',
                                      border: '1px solid rgba(59,130,246,0.4)', borderRadius: '6px',
                                      outline: 'none', fontFamily: 'inherit', resize: 'vertical', lineHeight: 1.5,
                                      boxSizing: 'border-box',
                                    }}
                                  />
                                  <div style={{ display: 'flex', gap: '4px', justifyContent: 'flex-end' }}>
                                    <button onClick={cancelGroupEdit}
                                      style={{ padding: '4px 10px', fontSize: '11px', color: 'var(--t3)', background: 'transparent', border: '1px solid var(--bd)', borderRadius: '5px', cursor: 'pointer' }}>
                                      {tx.cancel || 'Cancel'}</button>
                                    <button onClick={() => saveGroupEdit(gi)} disabled={edit.saving}
                                      style={{ padding: '4px 12px', fontSize: '11px', fontWeight: '600', color: '#fff', background: '#3b82f6', border: 'none', borderRadius: '5px', cursor: edit.saving ? 'not-allowed' : 'pointer', opacity: edit.saving ? 0.6 : 1 }}>
                                      {edit.saving ? '...' : (lang === 'vi' ? 'Lưu' : tx.save || 'Save')}</button>
                                  </div>
                                </div>
                              ) : (
                                (gi.desc || gi.description) && (
                                  <div style={{ fontSize: '12px', color: 'var(--t3)', marginTop: '4px', lineHeight: 1.5 }}>
                                    {gi.desc || gi.description}
                                  </div>
                                )
                              )}
                            </div>
                            {/* Edit button for non-editing state */}
                            {isOwner && !isDelisted && !isEditing && (
                              <button onClick={() => startGroupEdit(gi, 'price')}
                                style={{
                                  padding: '4px 8px', background: 'rgba(255,0,144,0.06)', border: '1px solid rgba(255,0,144,0.22)',
                                  borderRadius: '6px', color: 'var(--pink)', fontSize: '10px', fontWeight: '700',
                                  cursor: 'pointer', whiteSpace: 'nowrap', flexShrink: 0, marginTop: '2px',
                                }}
                              >✎ {lang === 'vi' ? 'Sửa' : lang === 'zh' ? '編輯' : 'Edit'}</button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Description */}
              {(item.desc || groupItems.length > 0) && (
                <div style={{ padding: '16px 0', borderBottom: '1px solid var(--bd)' }}>
                  <div style={{ fontSize: '11px', fontWeight: '700', color: 'var(--t2)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '10px' }}>{tx.descL || (lang === 'zh' ? '描述' : lang === 'vi' ? 'Mô tả' : 'Description')}</div>
                  {item.desc && (
                    <div style={{ fontSize: '14px', color: 'var(--t1)', lineHeight: 1.8, marginBottom: groupItems.length > 0 ? '16px' : '0', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{item.desc}</div>
                  )}
                </div>
              )}

              {/* Trading Info */}
              {(item.city || item.delivery || item.payMethod) && (
                <div style={{ padding: '16px 0', borderBottom: '1px solid var(--bd)' }}>
                  <div style={{ fontSize: '11px', fontWeight: '700', color: 'var(--t2)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '10px' }}>
                    {lang === 'zh' ? '交易資訊' : lang === 'vi' ? 'Thông tin giao dịch' : 'Trading Info'}
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {item.city && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px' }}>
                        <span style={{ fontSize: '14px' }}>📍</span>
                        <span style={{ color: 'var(--t1)' }}>{item.city}</span>
                        {item.address && <span style={{ color: 'var(--t3)' }}>· {item.address}</span>}
                      </div>
                    )}
                    {item.delivery && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px' }}>
                        <span style={{ fontSize: '14px' }}>🚚</span>
                        <span style={{ color: 'var(--t1)' }}>{item.delivery}</span>
                      </div>
                    )}
                    {item.payMethod && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px' }}>
                        <span style={{ fontSize: '14px' }}>💳</span>
                        <span style={{ color: 'var(--t1)' }}>{item.payMethod}</span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Seller Info */}
              <div style={{ padding: '16px 0', borderBottom: '1px solid var(--bd)' }}>
                <div style={{ fontSize: '11px', fontWeight: '700', color: 'var(--t2)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '10px' }}>{tx.sellerInfo || (lang === 'zh' ? '賣家資訊' : lang === 'vi' ? 'Người bán' : 'Seller Info')}</div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer' }} onClick={() => onViewSeller && onViewSeller(seller)}>
                  <div style={{ width: '40px', height: '40px', borderRadius: '50%', background: seller.c || seller.color || '#333', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: '13px', fontWeight: '800', position: 'relative', overflow: 'hidden' }}>
                    {seller.avatar ? (
                      <img 
                        src={seller.avatar} 
                        alt="" 
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }} 
                        loading="lazy"
                        onError={(e) => { 
                          e.target.src = getDefaultAvatar(seller.id); 
                          e.target.onerror = null; 
                        }}
                      />
                    ) : (
                      seller.i || seller.initials || seller.name?.charAt(0) || '?'
                    )}
                    {seller.isOnline && (
                      <div style={{ position: 'absolute', bottom: '0', right: '0', width: '12px', height: '12px', borderRadius: '50%', background: '#22c55e', border: '2px solid var(--bg)', boxShadow: '0 0 6px rgba(34,197,94,0.5)' }} />
                    )}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: '14px', fontWeight: '700', marginBottom: '3px', display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                      <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{seller.name}</span>
                      {seller.verified && (
                        <span style={{ fontSize: '10px', fontWeight: '700', color: 'var(--pink)', background: 'rgba(255,0,144,0.1)', padding: '2px 7px', borderRadius: '99px', border: '1px solid rgba(255,0,144,0.25)', flexShrink: 0 }}>{tx.verified}</span>
                      )}
                      {seller.isOnline && (
                        <span style={{ fontSize: '9px', fontWeight: '700', color: '#22c55e', background: 'rgba(34,197,94,0.1)', padding: '2px 6px', borderRadius: '99px', border: '1px solid rgba(34,197,94,0.25)', flexShrink: 0 }}>
                          {lang === 'zh' ? '在线' : lang === 'vi' ? 'Online' : 'Online'}
                        </span>
                      )}
                    </div>
                    <TrustBadge s={seller} vTx={tx.verified} />
                  </div>
                </div>
              </div>

              {/* Price History & Edit History */}
              {allHistory.length > 0 && (
                <div style={{ padding: '16px 0', borderBottom: '1px solid var(--bd)' }}>
                  <div style={{ fontSize: '11px', fontWeight: '700', color: 'var(--t2)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '10px' }}>{tx.editHistory || (lang === 'zh' ? '歷史記錄' : 'History')}</div>
                  {visibleHistory.map((h, i) => (
                    <div 
                      key={i} 
                      onClick={() => setSelectedHistory(h)}
                      style={{ 
                        display: 'flex', 
                        alignItems: 'center', 
                        justifyContent: 'space-between', 
                        padding: '6px 8px', 
                        borderBottom: i < visibleHistory.length - 1 ? '1px solid var(--bd)' : 'none', 
                        fontSize: '12px', 
                        flexWrap: 'wrap', 
                        gap: '4px',
                        borderRadius: '6px',
                        cursor: 'pointer',
                        transition: 'background 0.15s',
                      }}
                      onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.04)'; }}
                      onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
                    >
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
                            <span style={{ color: 'var(--t3)', fontSize: '11px', maxWidth: '100px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={h.oldVal}>{h.oldVal || '—'}</span>
                            <span style={{ color: 'var(--t3)', fontSize: '10px' }}>→</span>
                            <span style={{ color: 'var(--t1)', fontWeight: '600', maxWidth: '100px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={h.newVal}>{h.newVal || '—'}</span>
                          </>
                        )}
                        {h.itemTitle && (
                          <span style={{ fontSize: '10px', color: 'var(--t3)', fontStyle: 'italic', maxWidth: '120px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={h.itemTitle}>· {h.itemTitle}</span>
                        )}
                      </div>
                      <span style={{ color: 'var(--t3)', fontSize: '10px', flexShrink: 0, marginLeft: '8px' }}>{new Date(h.time).toLocaleDateString()}</span>
                    </div>
                  ))}
                  {allHistory.length > 5 && (
                    <button onClick={() => setHistoryExpanded(!historyExpanded)}
                      style={{ marginTop: '8px', padding: '4px 10px', background: 'transparent', border: '1px solid var(--bd)', borderRadius: '6px', color: 'var(--t2)', fontSize: '11px', fontWeight: '600', cursor: 'pointer', fontFamily: 'inherit' }}>
                      {historyExpanded
                        ? (lang === 'zh' ? '收起' : lang === 'vi' ? 'Thu gọn' : 'Collapse')
                        : (lang === 'zh' ? `展开 (${allHistory.length - 5})` : lang === 'vi' ? `Mở rộng (${allHistory.length - 5})` : `Expand (${allHistory.length - 5})`)}
                    </button>
                  )}
                </div>
              )}

              {/* Ask the Seller (Comments) */}
              <div style={{ padding: '16px 0', borderBottom: '1px solid var(--bd)' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
                  <div style={{ fontSize: '11px', fontWeight: '700', color: 'var(--t2)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                    💬 {lang === 'zh' ? '向賣家提問' : lang === 'vi' ? 'Hỏi người bán' : 'Ask the Seller'} ({topComments.length})
                  </div>
                </div>

                {/* New comment form */}
                {user ? (
                  <div style={{ marginBottom: '8px' }}>
                    <textarea
                      value={newComment}
                      onChange={(e) => setNewComment(e.target.value)}
                      placeholder={tx.commentPlaceholder || (lang === 'zh' ? '分享你對這件商品的看法...' : lang === 'vi' ? 'Chia sẻ suy nghĩ của bạn...' : 'Share your thoughts on this item...')}
                      maxLength={500}
                      style={{
                        width: '100%', minHeight: '60px', padding: '8px 10px',
                        background: 'var(--s2)', border: '1px solid var(--bd)',
                        borderRadius: '8px', color: 'var(--t1)', fontSize: '12.5px',
                        resize: 'vertical', fontFamily: 'inherit', boxSizing: 'border-box',
                      }}
                    />
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '4px' }}>
                      <span style={{ fontSize: '10px', color: 'var(--t3)' }}>{newComment.length}/500</span>
                      <button onClick={() => submitComment(null)} disabled={!newComment.trim() || submittingComment}
                        style={{
                          padding: '5px 14px', background: 'var(--pink)', border: 'none',
                          borderRadius: '6px', color: '#fff', fontSize: '12px', fontWeight: '700',
                          cursor: 'pointer', opacity: !newComment.trim() || submittingComment ? 0.4 : 1,
                          fontFamily: 'inherit', transition: 'opacity 0.15s',
                        }}
                      >{submittingComment ? '...' : (tx.postComment || '發送')}</button>
                    </div>
                  </div>
                ) : (
                  <div style={{ padding: '10px', background: 'var(--s2)', border: '1px dashed var(--bd)', borderRadius: '8px', fontSize: '12px', color: 'var(--t3)', textAlign: 'center', marginBottom: '8px' }}>
                    {tx.loginToComment || (lang === 'zh' ? '請登入後留言' : lang === 'vi' ? 'Vui lòng đăng nhập để bình luận' : 'Please login to leave a message')}
                  </div>
                )}

                {/* Comment list */}
                {topComments.length === 0 ? (
                  <div style={{ padding: '14px 0', textAlign: 'center', color: 'var(--t3)', fontSize: '12px' }}>
                    {tx.noComments || (lang === 'zh' ? '還沒有留言，來搶沙發吧！' : lang === 'vi' ? 'Chưa có bình luận' : 'No messages yet — be the first!')}
                  </div>
                ) : (
                  <div>
                    {topComments.map(c => renderComment(c, false))}
                  </div>
                )}
              </div>

              {/* Contact Button Only */}
              <div style={{ padding: '16px 0', paddingBottom: '120px' }}>
                <div style={{ display: 'flex', gap: '10px' }}>
                  {!isOwner && (
                    <button onClick={() => {
                        if (!user) { window.history.pushState({ page: 'auth' }, '', '#auth'); window.dispatchEvent(new PopStateEvent('popstate', { state: { page: 'auth' } })); return; }
                        window.dispatchEvent(new CustomEvent('funoshi-open-chat', { detail: { id: seller.id, name: seller.name, avatar: seller.avatar, color: seller.color || seller.c } }));
                      }}
                      style={{
                        flex: 1,
                        padding: '14px',
                        background: 'rgba(59,130,246,0.08)',
                        border: '1px solid rgba(59,130,246,0.22)',
                        borderRadius: '12px',
                        color: '#60a5fa',
                        fontSize: '14px',
                        fontWeight: '700',
                        cursor: 'pointer',
                        transition: 'all 0.15s',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '8px',
                      }}>
                      💬 {lang === 'zh' ? '聊天' : lang === 'vi' ? 'Nhắn tin' : 'Chat'}
                    </button>
                  )}
                  {isOwner && (
                    <button onClick={() => onEdit && onEdit(item)}
                      style={{
                        flex: 1,
                        padding: '14px',
                        background: 'rgba(59,130,246,0.08)',
                        border: '1px solid rgba(59,130,246,0.22)',
                        borderRadius: '12px',
                        color: '#60a5fa',
                        fontSize: '14px',
                        fontWeight: '700',
                        cursor: 'pointer',
                        transition: 'all 0.15s',
                      }}>
                      {lang === 'zh' ? '編輯' : lang === 'vi' ? 'Chỉnh sửa' : 'Edit'}
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Desktop: Left column - title, tags, description */}
          {!isMobile && (
            <div style={{ flex: '1 1 340px', minWidth: 0 }}>
              <div style={{ fontSize: '11px', fontWeight: '800', color: 'var(--pink)', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: '6px' }}>{item.series}</div>
              <div className="item-page-title-row" style={{ display: 'flex', alignItems: 'flex-start', gap: '12px', marginBottom: '8px' }}>
                <h1 className="item-page-title" style={{ fontSize: '24px', fontWeight: '800', lineHeight: 1.3, letterSpacing: '-0.01em', flex: 1 }}>{item.title}</h1>
                <button onClick={handleCopyLink}
                  className="item-page-share-btn"
                  onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(59,130,246,0.15)'; e.currentTarget.style.borderColor = 'rgba(59,130,246,0.35)'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(59,130,246,0.06)'; e.currentTarget.style.borderColor = 'rgba(59,130,246,0.18)'; }}
                  style={{
                    padding: '6px 10px', background: copied ? 'rgba(34,197,94,0.15)' : 'rgba(59,130,246,0.06)',
                    border: `1px solid ${copied ? 'rgba(34,197,94,0.3)' : 'rgba(59,130,246,0.18)'}`,
                    borderRadius: '7px', color: copied ? '#4ade80' : '#60a5fa',
                    fontSize: '11px', fontWeight: '600', cursor: 'pointer',
                    transition: 'all 0.2s', display: 'flex', alignItems: 'center', gap: '4px',
                    flexShrink: 0, marginTop: '2px'
                  }}
                >
                  {copied ? '✓ Copied' : '🔗 Share'}
                </button>
              </div>
              {item.pid && <div style={{ fontSize: '11px', color: 'var(--t3)', marginBottom: '12px', fontFamily: 'monospace', opacity: 0.6 }}>{item.pid}</div>}

            {/* ── Data-driven metadata bar ── */}
            <div className="item-page-meta-bar" style={{ display: 'flex', flexWrap: 'nowrap', gap: '6px', marginBottom: '16px', alignItems: 'center', overflowX: 'auto', overflowY: 'hidden', scrollbarWidth: 'thin', paddingBottom: '2px' }}>
              {/* Category */}
              <span style={{
                fontSize: '11px', fontWeight: '600', color: '#e2e8f0',
                background: 'rgba(99,102,241,0.12)', border: '1px solid rgba(99,102,241,0.2)',
                padding: '3px 10px', borderRadius: '99px', whiteSpace: 'nowrap', flexShrink: 0,
              }}>{catDisplay}</span>
              {/* IP */}
              {ipDisplay && (
                <span style={{
                  fontSize: '11px', fontWeight: '600', color: '#93c5fd',
                  background: 'rgba(59,130,246,0.1)', border: '1px solid rgba(59,130,246,0.18)',
                  padding: '3px 10px', borderRadius: '99px', whiteSpace: 'nowrap', flexShrink: 0,
                }}>{ipDisplay}</span>
              )}
              {/* Character */}
              {characterDisplay && (
                <span style={{
                  fontSize: '11px', fontWeight: '600', color: '#c4b5fd',
                  background: 'rgba(139,92,246,0.1)', border: '1px solid rgba(139,92,246,0.18)',
                  padding: '3px 10px', borderRadius: '99px', whiteSpace: 'nowrap', flexShrink: 0,
                }}>{characterDisplay}</span>
              )}
              {/* Officiality */}
              {officialityStyle && (
                <span style={{
                  fontSize: '11px', fontWeight: '600', color: officialityStyle.c,
                  background: officialityStyle.bg, border: `1px solid ${officialityStyle.b}`,
                  padding: '3px 10px', borderRadius: '99px', whiteSpace: 'nowrap', flexShrink: 0,
                }}>{officialityLabel}</span>
              )}
              {/* Condition */}
              {(displayItem.cond || displayItem.condition) && (
                <span style={{ flexShrink: 0 }}><CondBadge cond={displayItem.cond || displayItem.condition} /></span>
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
              {item.desc ? (
                <div style={{ fontSize: '14px', color: 'var(--t1)', lineHeight: 1.8, marginBottom: groupItems.length > 0 ? '16px' : '0' }}>{item.desc}</div>
              ) : (
                groupItems.length === 0 && <div style={{ fontSize: '14px', color: 'var(--t2)', lineHeight: 1.8 }}>—</div>
              )}
              {/* Combo items — flat, equal display, no per-item images, editable price */}
              {allComboItems.length > 0 && (
                <>
                  {(item.desc || allComboItems.length > 0) && (
                    <div style={{ height: '1px', background: 'var(--bd)', margin: '16px 0 18px' }} />
                  )}
                  <div style={{ fontSize: '11px', fontWeight: '700', color: 'var(--pink)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '14px' }}>
                    {allComboItems.length} items
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                    {allComboItems.map((gi, index) => {
                      const isEditing = editingGroupId === gi.id;
                      const edit = groupEditState[gi.id] || {};
                      return (
                        <div key={gi.id}
                          style={{
                            background: isEditing
                              ? 'repeating-linear-gradient(45deg, rgba(234,51,142,0.10) 0px, rgba(234,51,142,0.10) 10px, rgba(234,51,142,0.06) 10px, rgba(234,51,142,0.06) 20px)'
                              : 'repeating-linear-gradient(45deg, rgba(234,51,142,0.08) 0px, rgba(234,51,142,0.08) 10px, rgba(234,51,142,0.03) 10px, rgba(234,51,142,0.03) 20px)',
                            border: `1px solid ${isEditing ? 'rgba(234,51,142,0.35)' : 'rgba(234,51,142,0.25)'}`,
                            borderRadius: '12px',
                            padding: isEditing ? '16px 18px' : '14px 16px',
                            transition: 'all 0.2s ease',
                          }}
                        >
                          {/* Row layout: number + info + actions — no thumbnail, all items equal */}
                          <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
                            {/* Item number badge */}
                            <div style={{
                              width: '28px', height: '28px', borderRadius: '50%',
                              background: 'var(--pink)', color: '#fff',
                              display: 'flex', alignItems: 'center', justifyContent: 'center',
                              fontSize: '12px', fontWeight: '800', flexShrink: 0,
                              marginTop: '1px'
                            }}>#{index + 1}</div>
                            {/* Info area — no thumbnail */}
                            <div style={{ flex: 1, minWidth: 0 }}>
                              {/* Title row */}
                              <div style={{ display: 'flex', alignItems: 'baseline', gap: '10px', flexWrap: 'wrap', marginBottom: '4px' }}>
                                <span style={{ fontSize: '14px', fontWeight: '700', color: 'var(--t1)' }}>{gi.title || `#${gi.id}`}</span>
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
                                        width: '100px', padding: '4px 8px', fontSize: '14px', fontWeight: '700',
                                        color: 'var(--pink)', background: 'var(--s3)', border: '1px solid rgba(255,0,144,0.4)',
                                        borderRadius: '6px', outline: 'none', fontFamily: 'inherit',
                                      }}
                                    />
                                    <button onClick={() => saveGroupEdit(gi)} disabled={edit.saving}
                                      style={{ padding: '4px 10px', fontSize: '11px', fontWeight: '700', color: '#fff', background: 'var(--pink)', border: 'none', borderRadius: '6px', cursor: edit.saving ? 'not-allowed' : 'pointer', opacity: edit.saving ? 0.6 : 1 }}
                                    >{edit.saving ? '...' : (lang === 'vi' ? 'Lưu' : 'Save')}</button>
                                  </span>
                                ) : (
                                  <span style={{ fontSize: '14px', fontWeight: '800', color: 'var(--pink)', cursor: isOwner && !isDelisted ? 'pointer' : 'default' }}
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
                                      boxSizing: 'border-box',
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
                                  <div style={{ fontSize: '11.5px', color: 'var(--t3)', marginTop: '4px', lineHeight: 1.5 }}>
                                    {gi.desc || gi.description}
                                  </div>
                                )
                              )}
                            </div>
                            {/* Edit button for non-editing state */}
                            {isOwner && !isDelisted && !isEditing && (
                              <button onClick={() => startGroupEdit(gi, 'price')}
                                onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,0,144,0.12)'; e.currentTarget.style.borderColor = 'rgba(255,0,144,0.35)'; }}
                                onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(255,0,144,0.06)'; e.currentTarget.style.borderColor = 'rgba(255,0,144,0.22)'; }}
                                style={{
                                  padding: '3px 8px', background: 'rgba(255,0,144,0.06)', border: '1px solid rgba(255,0,144,0.22)',
                                  borderRadius: '5px', color: 'var(--pink)', fontSize: '9.5px', fontWeight: '700',
                                  cursor: 'pointer', transition: 'all 0.15s', whiteSpace: 'nowrap', flexShrink: 0, marginTop: '2px',
                                }}
                              >✎ {lang === 'vi' ? 'Sửa' : 'Edit'}</button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}

              {/* ── Ask the Seller (Comments) ── */}
              <div style={{ marginTop: '18px', background: 'var(--s1)', border: '1px solid var(--bd)', borderRadius: '16px', padding: '16px 18px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
                  <div style={{ fontSize: '11px', fontWeight: '700', color: 'var(--t2)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                    💬 {lang === 'zh' ? '向賣家提問' : lang === 'vi' ? 'Hỏi người bán' : 'Ask the Seller'} ({topComments.length})
                  </div>
                </div>

                {/* New comment form */}
                {user ? (
                  <div style={{ marginBottom: '8px' }}>
                    <textarea
                      value={newComment}
                      onChange={(e) => setNewComment(e.target.value)}
                      placeholder={tx.commentPlaceholder || (lang === 'zh' ? '分享你對這件商品的看法...' : lang === 'vi' ? 'Chia sẻ suy nghĩ của bạn...' : 'Share your thoughts on this item...')}
                      maxLength={500}
                      style={{
                        width: '100%', minHeight: '60px', padding: '8px 10px',
                        background: 'var(--s2)', border: '1px solid var(--bd)',
                        borderRadius: '8px', color: 'var(--t1)', fontSize: '12.5px',
                        resize: 'vertical', fontFamily: 'inherit', boxSizing: 'border-box',
                      }}
                    />
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '4px' }}>
                      <span style={{ fontSize: '10px', color: 'var(--t3)' }}>{newComment.length}/500</span>
                      <button onClick={() => submitComment(null)} disabled={!newComment.trim() || submittingComment}
                        style={{
                          padding: '5px 14px', background: 'var(--pink)', border: 'none',
                          borderRadius: '6px', color: '#fff', fontSize: '12px', fontWeight: '700',
                          cursor: 'pointer', opacity: !newComment.trim() || submittingComment ? 0.4 : 1,
                          fontFamily: 'inherit', transition: 'opacity 0.15s',
                        }}
                      >{submittingComment ? '...' : (tx.postComment || 'Send')}</button>
                    </div>
                  </div>
                ) : (
                  <div style={{ padding: '10px', background: 'var(--s2)', border: '1px dashed var(--bd)', borderRadius: '8px', fontSize: '12px', color: 'var(--t3)', textAlign: 'center', marginBottom: '8px' }}>
                    {tx.loginToComment || (lang === 'zh' ? '請登入後留言' : lang === 'vi' ? 'Vui lòng đăng nhập để bình luận' : 'Please login to leave a message')}
                  </div>
                )}

                {/* Comment list */}
                {topComments.length === 0 ? (
                  <div style={{ padding: '14px 0', textAlign: 'center', color: 'var(--t3)', fontSize: '12px' }}>
                    {tx.noComments || (lang === 'zh' ? '還沒有留言，來搶沙發吧！' : lang === 'vi' ? 'Chưa có bình luận' : 'No messages yet — be the first!')}
                  </div>
                ) : (
                  <div>
                    {topComments.map(c => renderComment(c, false))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

          {/* Right column: price, seller, contact - desktop only */}
          {!isMobile && (
            <div style={{ flex: '0 0 280px', minWidth: '240px' }}>
              <div style={{ background: 'var(--s1)', border: '1px solid var(--bd)', borderRadius: '16px', padding: '20px', marginBottom: '14px' }}>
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
                <div style={{ marginTop: '4px', fontSize: '10px', color: 'var(--t3)', opacity: 0.7 }}>{tx.delistedCannotRestore || '已下架商品無法恢復'}</div>
              )}
              {/* Trading Info */}
              {(item.city || item.delivery || item.payMethod) && (
                <>
                  <div style={{ height: '1px', background: 'var(--bd)', margin: '14px 0' }} />
                  <div style={{ fontSize: '11px', fontWeight: '700', color: 'var(--t2)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '10px' }}>
                    {lang === 'zh' ? '交易資訊' : lang === 'vi' ? 'Thông tin giao dịch' : 'Trading Info'}
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {item.city && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px' }}>
                        <span style={{ fontSize: '14px' }}>📍</span>
                        <span style={{ color: 'var(--t1)' }}>{item.city}</span>
                        {item.address && <span style={{ color: 'var(--t3)' }}>· {item.address}</span>}
                      </div>
                    )}
                    {item.delivery && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px' }}>
                        <span style={{ fontSize: '14px' }}>🚚</span>
                        <span style={{ color: 'var(--t1)' }}>{item.delivery}</span>
                      </div>
                    )}
                    {item.payMethod && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px' }}>
                        <span style={{ fontSize: '14px' }}>💳</span>
                        <span style={{ color: 'var(--t1)' }}>{item.payMethod}</span>
                      </div>
                    )}
                  </div>
                </>
              )}
              <div style={{ height: '1px', background: 'var(--bd)', margin: '14px 0' }} />
              <div style={{ fontSize: '11px', fontWeight: '700', color: 'var(--t2)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '10px' }}>{tx.sellerInfo || '賣家資訊'}</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '12px', cursor: 'pointer' }} onClick={() => onViewSeller(seller)}>
                <div style={{ width: '40px', height: '40px', borderRadius: '50%', background: seller.c || seller.color || '#333', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: '13px', fontWeight: '800', position: 'relative', overflow: 'hidden' }}>
                  {seller.avatar ? (
                    <img 
                      src={seller.avatar} 
                      alt="" 
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }} 
                      loading="lazy"
                      onError={(e) => { 
                        e.target.src = getDefaultAvatar(seller.id); 
                        e.target.onerror = null; 
                      }}
                    />
                  ) : (
                    seller.i || seller.initials || seller.name?.charAt(0) || '?'
                  )}
                  {/* Online status indicator */}
                  {seller.isOnline && (
                    <div style={{
                      position: 'absolute', bottom: '0', right: '0',
                      width: '12px', height: '12px', borderRadius: '50%',
                      background: '#22c55e', border: '2px solid var(--s1)',
                      boxShadow: '0 0 6px rgba(34,197,94,0.5)'
                    }} />
                  )}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: '14px', fontWeight: '700', marginBottom: '3px', display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                    <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{seller.name}</span>
                    {seller.uid && <span style={{ fontSize: '10px', color: 'var(--t3)', fontFamily: 'monospace', opacity: 0.5, fontWeight: '500', flexShrink: 0 }}>{seller.uid}</span>}
                    {seller.verified && (
                      <span style={{ fontSize: '10px', fontWeight: '700', color: 'var(--pink)', background: 'rgba(255,0,144,0.1)', padding: '2px 7px', borderRadius: '99px', border: '1px solid rgba(255,0,144,0.25)', flexShrink: 0 }}>{tx.verified}</span>
                    )}
                    {seller.isOnline && (
                      <span style={{ fontSize: '9px', fontWeight: '700', color: '#22c55e', background: 'rgba(34,197,94,0.1)', padding: '2px 6px', borderRadius: '99px', border: '1px solid rgba(34,197,94,0.25)', flexShrink: 0 }}>
                        {lang === 'zh' ? '在线' : lang === 'vi' ? 'Online' : 'Online'}
                      </span>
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
                  style={{
                    width: '100%', padding: '10px 0',
                    background: 'var(--pink)', border: 'none',
                    borderRadius: '10px', fontSize: '13px', fontWeight: '700', color: '#fff',
                    cursor: 'pointer', transition: 'all 0.15s', fontFamily: 'inherit',
                    boxShadow: '0 4px 14px rgba(255,0,144,0.25)',
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.background = '#e00080'; e.currentTarget.style.boxShadow = '0 6px 18px rgba(255,0,144,0.35)'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = 'var(--pink)'; e.currentTarget.style.boxShadow = '0 4px 14px rgba(255,0,144,0.25)'; }}
                >{tx.chatWithSeller || '💬 Chat with Seller'}</button>
              )}
            </div>

            {/* Price History & Edit History */}
            {allHistory.length > 0 && (
              <div style={{ background: 'var(--s1)', border: '1px solid var(--bd)', borderRadius: '16px', padding: '16px 18px' }}>
                <div style={{ fontSize: '11px', fontWeight: '700', color: 'var(--t2)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '10px' }}>{tx.editHistory}</div>
                {visibleHistory.map((h, i) => (
                  <div key={i} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '6px 0', borderBottom: i < visibleHistory.length - 1 ? '1px solid var(--bd)' : 'none', fontSize: '12px', flexWrap: 'wrap', gap: '4px' }}>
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
                      {h.itemTitle && (
                        <span style={{ fontSize: '10px', color: 'var(--t3)', fontStyle: 'italic', maxWidth: '140px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={h.itemTitle}>· {h.itemTitle}</span>
                      )}
                    </div>
                    <span style={{ color: 'var(--t3)', fontSize: '10px', flexShrink: 0, marginLeft: '8px' }}>{new Date(h.time).toLocaleDateString()}</span>
                  </div>
                ))}
                {allHistory.length > 5 && (
                  <button onClick={() => setHistoryExpanded(!historyExpanded)}
                    style={{ marginTop: '10px', padding: '4px 12px', background: 'transparent', border: '1px solid var(--bd)', borderRadius: '6px', color: 'var(--t2)', fontSize: '11px', fontWeight: '600', cursor: 'pointer', fontFamily: 'inherit' }}>
                    {historyExpanded
                      ? (lang === 'zh' ? '收起' : lang === 'vi' ? 'Thu gọn' : 'Collapse')
                      : (lang === 'zh' ? `展开 (${allHistory.length - 5})` : lang === 'vi' ? `Mở rộng (${allHistory.length - 5})` : `Expand (${allHistory.length - 5})`)}
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>

        {/* Similar items */}
        {similar.length > 0 && (
          <div style={{ marginTop: '32px' }}>
            <div style={{ fontSize: '13px', fontWeight: '800', color: 'var(--t2)', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: '16px' }}>{tx.similarItems}</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(180px,1fr))', gap: '14px' }}>
              {similar.map((m) => {
                const mg = m.g || m.gradient || ['#333', '#555'];
                return (
                  <div key={m.id} onClick={() => handleSimilarClick(m)} style={{ background: 'var(--s1)', border: '1px solid var(--bd)', borderRadius: '14px', overflow: 'hidden', cursor: 'pointer', transition: 'border-color 0.2s,transform 0.2s' }}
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
                      {m.seller && m.seller.name && (
                        <div style={{ fontSize: '10px', color: 'var(--t3)', marginTop: '3px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>@{m.seller.name}</div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

      {/* History Detail Modal */}
      {selectedHistory && (
        <div 
          style={{ 
            position: 'fixed', 
            top: 0, 
            left: 0, 
            right: 0, 
            bottom: 0, 
            background: 'rgba(0,0,0,0.6)', 
            display: 'flex', 
            alignItems: 'center', 
            justifyContent: 'center', 
            zIndex: 1000,
            padding: '20px',
          }}
          onClick={() => setSelectedHistory(null)}
        >
          <div 
            style={{ 
              background: 'var(--s1)', 
              border: '1px solid var(--bd)', 
              borderRadius: '16px', 
              width: '100%', 
              maxWidth: '420px',
              maxHeight: '80vh',
              overflow: 'auto',
              animation: 'fadeIn 0.2s ease',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div style={{ padding: '16px 18px', borderBottom: '1px solid var(--bd)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ fontSize: '12px', fontWeight: '700', color: 'var(--t2)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                {tx.editHistory || '修改记录详情'}
              </div>
              <button 
                onClick={() => setSelectedHistory(null)}
                style={{ 
                  width: '28px', 
                  height: '28px', 
                  borderRadius: '50%', 
                  background: 'var(--s2)', 
                  border: 'none', 
                  color: 'var(--t2)', 
                  fontSize: '14px', 
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  transition: 'all 0.15s',
                }}
                onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.12)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = 'var(--s2)'; }}
              >
                ×
              </button>
            </div>

            {/* Content */}
            <div style={{ padding: '18px' }}>
              {/* Type Badge */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '16px' }}>
                <span 
                  style={{ 
                    fontSize: '10px', 
                    fontWeight: '700', 
                    color: selectedHistory.type === 'price' ? 'var(--pink)' : '#60a5fa', 
                    background: selectedHistory.type === 'price' ? 'rgba(255,0,144,0.1)' : 'rgba(59,130,246,0.1)', 
                    padding: '3px 10px', 
                    borderRadius: '99px', 
                    textTransform: 'uppercase' 
                  }}
                >
                  {selectedHistory.field}
                </span>
                {selectedHistory.itemTitle && (
                  <span style={{ fontSize: '11px', color: 'var(--t3)', fontStyle: 'italic' }}>
                    {selectedHistory.itemTitle}
                  </span>
                )}
              </div>

              {/* Change Details */}
              <div style={{ background: 'var(--s2)', borderRadius: '12px', padding: '16px', marginBottom: '16px' }}>
                <div style={{ fontSize: '10px', fontWeight: '700', color: 'var(--t3)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '12px' }}>
                  {lang === 'zh' ? '修改內容' : lang === 'vi' ? 'Nội dung thay đổi' : 'Change Details'}
                </div>
                
                {/* Old Value */}
                <div style={{ marginBottom: '12px' }}>
                  <div style={{ fontSize: '10px', color: 'var(--t3)', marginBottom: '4px' }}>
                    {lang === 'zh' ? '修改前' : lang === 'vi' ? 'Trước khi sửa' : 'Before'}
                  </div>
                  <div 
                    style={{ 
                      fontSize: '14px', 
                      color: 'var(--t3)', 
                      textDecoration: 'line-through',
                      wordBreak: 'break-word',
                      minHeight: '24px',
                      padding: '8px 12px',
                      background: 'rgba(0,0,0,0.2)',
                      borderRadius: '8px',
                    }}
                  >
                    {selectedHistory.oldVal || (lang === 'zh' ? '(空)' : lang === 'vi' ? '(trống)' : '(empty)')}
                  </div>
                </div>

                {/* Arrow */}
                <div style={{ textAlign: 'center', marginBottom: '12px' }}>
                  <span style={{ fontSize: '16px', color: 'var(--t3)' }}>↓</span>
                </div>

                {/* New Value */}
                <div>
                  <div style={{ fontSize: '10px', color: 'var(--t3)', marginBottom: '4px' }}>
                    {lang === 'zh' ? '修改後' : lang === 'vi' ? 'Sau khi sửa' : 'After'}
                  </div>
                  <div 
                    style={{ 
                      fontSize: '14px', 
                      color: selectedHistory.type === 'price' ? 'var(--pink)' : 'var(--t1)', 
                      fontWeight: selectedHistory.type === 'price' ? '700' : '600',
                      wordBreak: 'break-word',
                      minHeight: '24px',
                      padding: '8px 12px',
                      background: selectedHistory.type === 'price' ? 'rgba(255,0,144,0.08)' : 'rgba(59,130,246,0.08)',
                      borderRadius: '8px',
                    }}
                  >
                    {selectedHistory.newVal || (lang === 'zh' ? '(空)' : lang === 'vi' ? '(trống)' : '(empty)')}
                  </div>
                </div>
              </div>

              {/* Timestamp */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--t3)', fontSize: '11px' }}>
                <span>📅</span>
                <span>{new Date(selectedHistory.time).toLocaleDateString()}</span>
                <span>·</span>
                <span>{new Date(selectedHistory.time).toLocaleTimeString()}</span>
              </div>
            </div>

            {/* Footer */}
            <div style={{ padding: '12px 18px', borderTop: '1px solid var(--bd)' }}>
              <button 
                onClick={() => setSelectedHistory(null)}
                style={{ 
                  width: '100%', 
                  padding: '10px 0', 
                  background: 'var(--pink)', 
                  border: 'none', 
                  borderRadius: '10px', 
                  color: '#fff', 
                  fontSize: '12px', 
                  fontWeight: '700', 
                  cursor: 'pointer',
                  fontFamily: 'inherit',
                  transition: 'all 0.15s',
                }}
                onMouseEnter={(e) => { e.currentTarget.style.background = '#e00080'; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = 'var(--pink)'; }}
              >
                {lang === 'zh' ? '關閉' : lang === 'vi' ? 'Đóng' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}

      {modal && <SafetyModal item={{ ...item, s: seller }} tx={tx} onClose={() => setModal(false)} />}
      </div>
    </div>
  );
}
