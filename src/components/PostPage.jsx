import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { api } from '../utils/api';
import { useAuth } from '../utils/AuthContext';
import { PinkBtn, GhostBtn, StepBar, FInput, CondBadge, tactile } from './SharedUI';
import ImageEditor from './ImageEditor';
import Icon from './Icon';
import { required, isTitle, isPrice, isQty, maxLen, validate } from '../utils/validate';
import { resizeImage } from '../utils/resizeImage';
import { COND_CMAP, OFFICIALITY_STYLE, ICON_EMOJI } from '../i18n';

/* ── Searchable IP Select ── */
function IpSelect({ ips, value, onChange, getIpName, lang, onSelectOther }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [anim, setAnim] = useState(''); // 'enter' | 'exit' | ''
  const containerRef = useRef();
  const inputRef = useRef();
  const mounted = useRef(false);

  const selectedIp = (ips || []).find(ip => ip.slug === value);
  const isOther = value === '__other__';

  const filtered = (ips || []).filter(ip => {
    if (!q.trim()) return true;
    const low = q.toLowerCase();
    return (
      (ip.nameEn || '').toLowerCase().includes(low) ||
      (ip.nameZh || '').includes(q) ||
      (ip.nameVi || '').toLowerCase().includes(low) ||
      (ip.aliases || []).some(a => a.toLowerCase().includes(low))
    );
  });

  const close = () => {
    setAnim('exit');
    setTimeout(() => {
      setOpen(false);
      setQ('');
      setAnim('');
    }, 180);
  };

  useEffect(() => {
    const handler = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        close();
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  useEffect(() => {
    if (open) {
      requestAnimationFrame(() => setAnim('enter'));
      setTimeout(() => inputRef.current?.focus(), 80);
    }
  }, [open]);

  const handleSelect = (slug) => {
    onChange(value === slug ? null : slug);
    close();
  };

  const handleOther = () => {
    if (isOther) { onChange(null); }
    else { onChange('__other__'); if (onSelectOther) onSelectOther(); }
    close();
  };

  const handleToggle = () => {
    if (open) { close(); }
    else { setOpen(true); }
  };

  const otherLabel = lang === 'zh' ? '其他 / 自定義' : lang === 'vi' ? 'Khác / Tự nhập' : 'Other / Custom';

  const displayLabel = isOther
    ? otherLabel
    : (selectedIp ? getIpName(selectedIp) : (lang === 'zh' ? '搜尋或選擇 IP...' : lang === 'vi' ? 'Tìm hoặc chọn IP...' : 'Search or select IP...'));

  return (
    <div ref={containerRef} style={{ position: 'relative', marginBottom: '16px' }}>
      <div
        onClick={handleToggle}
        style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '10px 14px', background: 'var(--s2)',
          border: `1.5px solid ${open ? 'var(--pink)' : 'var(--bd)'}`,
          borderRadius: '10px', cursor: 'pointer',
          transition: 'border-color 0.2s ease, box-shadow 0.2s ease',
          boxShadow: open ? '0 0 0 2px rgba(255,0,144,0.12)' : 'none',
          userSelect: 'none',
        }}>
        <span style={{
          fontSize: '13px', fontWeight: (selectedIp || isOther) ? '600' : '400',
          color: (selectedIp || isOther) ? 'rgba(255,0,144,0.9)' : 'var(--t3)',
          transition: 'color 0.18s ease',
        }}>
          {displayLabel}
        </span>
        <span style={{
          fontSize: '10px', color: 'var(--t3)',
          transform: open ? 'rotate(180deg)' : 'rotate(0deg)',
          transition: 'transform 0.25s cubic-bezier(0.33, 1, 0.68, 1)',
        }}>▼</span>
      </div>

      {/* Dropdown - always mounted, animated in/out */}
      <div style={{
        position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 100,
        marginTop: '4px', background: 'var(--s1)', border: '1px solid var(--bd)',
        borderRadius: '12px', overflow: 'hidden',
        boxShadow: '0 16px 48px rgba(0,0,0,0.5)',
        maxHeight: '320px', display: 'flex', flexDirection: 'column',
        opacity: anim === 'enter' ? 1 : 0,
        transform: anim === 'enter' ? 'translateY(0) scale(1)' : 'translateY(-8px) scale(0.97)',
        transition: 'opacity 0.18s ease, transform 0.22s cubic-bezier(0.33, 1, 0.68, 1)',
        pointerEvents: anim === 'enter' ? 'auto' : 'none',
        transformOrigin: 'top center',
      }}>
        <div style={{ padding: '8px 10px', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={lang === 'zh' ? '輸入關鍵字篩選...' : lang === 'vi' ? 'Nhập để lọc...' : 'Type to filter...'}
            style={{
              width: '100%', padding: '8px 12px', background: 'var(--s2)',
              border: '1px solid var(--bd)', borderRadius: '8px',
              color: 'var(--t1)', fontSize: '12px', outline: 'none',
              boxSizing: 'border-box',
              transition: 'border-color 0.2s ease, box-shadow 0.2s ease',
            }}
            onFocus={(e) => {
              e.currentTarget.style.borderColor = 'var(--pink)';
              e.currentTarget.style.boxShadow = '0 0 0 2px rgba(255,0,144,0.1)';
            }}
            onBlur={(e) => {
              e.currentTarget.style.borderColor = 'var(--bd)';
              e.currentTarget.style.boxShadow = 'none';
            }}
            onKeyDown={(e) => { e.stopPropagation(); }}
          />
        </div>
        <div style={{ overflowY: 'auto', flex: 1, padding: '4px' }}>
          {filtered.length === 0 ? (
            <div style={{ padding: '16px', textAlign: 'center', fontSize: '12px', color: 'var(--t3)' }}>
              {lang === 'zh' ? '無匹配結果' : lang === 'vi' ? 'Không có kết quả' : 'No results'}
            </div>
          ) : (
            filtered.map((ip) => {
              const isSel = ip.slug === value;
              return (
                <div
                  key={ip.slug}
                  onClick={() => handleSelect(ip.slug)}
                  style={{
                    padding: '9px 14px', cursor: 'pointer', borderRadius: '8px',
                    background: isSel ? 'rgba(255,0,144,0.12)' : 'transparent',
                    fontSize: '13px', fontWeight: isSel ? '700' : '500',
                    color: isSel ? 'rgba(255,0,144,0.9)' : 'var(--t2)',
                    transition: 'all 0.15s cubic-bezier(0.33, 1, 0.68, 1)',
                    display: 'flex', alignItems: 'center', gap: '8px',
                  }}
                  onMouseEnter={(e) => { if (!isSel) { e.currentTarget.style.background = 'rgba(255,255,255,0.05)'; e.currentTarget.style.transform = 'translateX(3px)'; } }}
                  onMouseLeave={(e) => { if (!isSel) { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.transform = 'translateX(0)'; } }}
                >
                  {isSel && <span style={{ fontSize: '10px' }}>✓</span>}
                  <span>{getIpName(ip)}</span>
                </div>
              );
            })
          )}
          {/* Other / Custom IP option - always at bottom */}
          <div style={{ borderTop: '1px solid rgba(255,255,255,0.06)', marginTop: '4px', paddingTop: '4px' }}>
            <div
              onClick={handleOther}
              style={{
                padding: '9px 14px', cursor: 'pointer', borderRadius: '8px',
                background: isOther ? 'rgba(255,0,144,0.12)' : 'transparent',
                fontSize: '13px', fontWeight: isOther ? '700' : '500',
                color: isOther ? 'rgba(255,0,144,0.9)' : 'var(--t2)',
                transition: 'all 0.15s cubic-bezier(0.33, 1, 0.68, 1)',
                display: 'flex', alignItems: 'center', gap: '8px',
                fontStyle: 'italic',
              }}
              onMouseEnter={(e) => { if (!isOther) { e.currentTarget.style.background = 'rgba(255,255,255,0.05)'; e.currentTarget.style.transform = 'translateX(3px)'; } }}
              onMouseLeave={(e) => { if (!isOther) { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.transform = 'translateX(0)'; } }}
            >
              {isOther && <span style={{ fontSize: '10px' }}>✓</span>}
              <span>📝 {otherLabel}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function PostPage({ lang, tx, onViewBrowse, categories, ips, tagDefs }) {
  const { user } = useAuth();
  const [step, setStep] = useState(0);
  const [ok, setOk] = useState(false);
  const [imgs, setImgs] = useState([]);
  const [cover, setCover] = useState(0);
  const [drag, setDrag] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [editingImgIndex, setEditingImgIndex] = useState(null);
  const [f, setF] = useState({
    cat: null,       // category slug (required, to leaf/二级)
    ip: null,        // IP slug (required)
    ipCustom: '',    // custom IP name when ip === '__other__'
    character: null, // character slug (optional)
    officiality: 'official',
    series: '',
    title: '',
    desc: '',
    tags: [],
    tagIn: '',
    condKey: 'sealed',
    price: '',
    curr: 0,
    ship: 0,
    qty: 1,
    city: '',
    cityCustom: '',  // custom city name when city === '__other__'
    address: '',
    payMethod: null,       // payment method index (0-4), null = not selected
    payMethodCustom: '',   // custom payment method text when payMethod === 4
  });
  // Products – flat array, every card is equal (#1 is just products[0])
  const [products, setProducts] = useState([{ name: '', condKey: 'sealed', price: '', curr: 0, qty: 1, desc: '' }]);
  const [daily, setDaily] = useState(null);
  const uploadRef = useRef();

  // ── Derived data (INLINE, no useMemo to avoid stale closures) ──
  const allCats = categories || [];
  const parentCategories = [...allCats.filter(c => !c.parent)]
    .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));

  const catMap = {};
  allCats.forEach(c => { catMap[c.slug] = c; });

  const childrenByParent = {};
  allCats.forEach(c => {
    if (c.parent) {
      if (!childrenByParent[c.parent]) childrenByParent[c.parent] = [];
      childrenByParent[c.parent].push(c);
    }
  });
  Object.keys(childrenByParent).forEach(k => {
    childrenByParent[k].sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
  });

  const activeParent = (() => {
    if (!f.cat) return null;
    const cat = catMap[f.cat];
    if (!cat) return null;
    if (!cat.parent) return cat;
    return catMap[cat.parent] || null;
  })();

  const activeChildren = activeParent ? (childrenByParent[activeParent.slug] || []) : [];
  const isParentActive = (slug) => activeParent?.slug === slug;

  const catGradient = (() => {
    const colors = [
      ['#7f1d1d','#ef4444'],['#4c1d95','#7c3aed'],['#1e3a5f','#1e40af'],
      ['#701a75','#a21caf'],['#164e63','#0284c7'],['#1e1b4b','#4338ca'],
      ['#312e81','#6d28d9'],['#1e1a4e','#3730a3'],['#7f1d1d','#dc2626'],
      ['#1c1c1e','#3a3a3c'],
    ];
    const m = {};
    allCats.forEach((c, i) => { m[c.slug] = colors[i % colors.length]; });
    return m;
  })();

  const G = f.cat ? (catGradient[f.cat] || ['#222', '#333']) : ['#222', '#333'];
  const catIcon = f.cat ? (ICON_EMOJI[(catMap[f.cat] || {}).icon] || '📦') : '📦';

  const loadDaily = useCallback(async () => {
    try { const d = await api.getDailyUsage(); setDaily(d); } catch {}
  }, []);

  useEffect(() => { loadDaily(); }, [loadDaily]);

  const sv = (k, v) => {
    setF((p) => {
      if (p[k] === v) return p;
      return { ...p, [k]: v };
    });
    if (fieldErrors[k]) setFieldErrors((p) => { const n = { ...p }; delete n[k]; return n; });
  };

  const addTag = () => {
    const t = f.tagIn.trim();
    if (!t) return;
    if (t.length > 20) { setFieldErrors((p) => ({ ...p, tagIn: tx.valTag })); return; }
    if (f.tags.length >= 10) { setFieldErrors((p) => ({ ...p, tagIn: tx.valTag })); return; }
    if (f.tags.includes(t)) { sv('tagIn', ''); return; }
    sv('tags', [...f.tags, t]);
    sv('tagIn', '');
    setFieldErrors((p) => { const n = { ...p }; delete n.tagIn; return n; });
  };

  const addImgs = async (files) => {
    const all = Array.from(files);
    const img = all.filter((f) => f.type.startsWith('image/'));
    const nonImg = all.filter((f) => !f.type.startsWith('image/'));
    if (nonImg.length > 0) setSubmitError(tx.fileOnlyImg || 'Only image files are accepted');
    else setSubmitError('');
    const toAdd = img.slice(0, 6 - imgs.length);
    const resized = await Promise.all(toAdd.map((f) => resizeImage(f)));
    setImgs((p) => [...p, ...resized]);
  };
  const rmImg = (i) => { setImgs((p) => p.filter((_, j) => j !== i)); setCover((c) => (c >= i && c > 0 ? c - 1 : c === i ? 0 : c)); };
  const handleSaveEdit = (editedFile) => {
    if (editingImgIndex === null) return;
    setImgs((prev) => prev.map((img, i) => i === editingImgIndex ? editedFile : img));
    setEditingImgIndex(null);
  };

  const ipValid = f.ip === '__other__' ? (f.ipCustom.trim() !== '') : (f.ip !== null);
  const canNext = [f.cat !== null && ipValid, imgs.length > 0, f.title.trim() !== '' && products.length > 0 && products[0].price.trim() !== '', f.city.trim() !== '', true];

  const fmtPrice = (priceVal) => {
    if (!priceVal && priceVal !== '0') return '-';
    const cur = tx.curr[f.curr] || '';
    return f.curr === 0 ? `${priceVal} ${cur}` : `${cur}${priceVal}`;
  };

  // Get display name for a category
  const getCatName = (cat) => {
    if (!cat) return '';
    if (lang === 'vi') return cat.nameVi || cat.nameEn;
    if (lang === 'en') return cat.nameEn;
    return cat.nameZh || cat.nameEn;
  };

  const getIpName = (ip) => {
    if (!ip) return '';
    if (lang === 'vi') return ip.nameVi || ip.nameEn;
    if (lang === 'en') return ip.nameEn;
    return ip.nameZh || ip.nameEn;
  };

  const getCharName = (ch) => {
    if (!ch) return '';
    if (lang === 'vi') return ch.nameVi || ch.nameEn;
    if (lang === 'en') return ch.nameEn;
    return ch.nameZh || ch.nameEn;
  };

  const catDisplayName = f.cat ? getCatName(catMap[f.cat]) : '-';

  // IP data for currently selected IP (must be defined before handleSubmit)
  const ipData = useMemo(() => f.ip ? (ips || []).find(ip => ip.slug === f.ip) : null, [ips, f.ip]);

  const goNext = () => {
    setSubmitError('');
    setFieldErrors({});
    if (step === 2) {
      const fe = {};
      const tr = validate(f.title, [required, isTitle], tx);
      if (!tr.valid) fe.title = tr.error;
      if (f.series && f.series.length > 50) fe.series = tx.valSeries;
      if (f.desc && f.desc.length > 1000) fe.desc = tx.valDesc;
      // validate all products prices
      for (let i = 0; i < products.length; i++) {
        const vp = validate(products[i].price, [required, isPrice], tx);
        if (!vp.valid) { fe[`var${i}`] = vp.error; }
      }
      if (Object.keys(fe).length > 0) { setFieldErrors(fe); return; }
    }
    if (step === 3) {
      const fe = {};
      if (!f.city.trim()) fe.city = lang === 'zh' ? '請選擇城市' : lang === 'vi' ? 'Vui lòng chọn thành phố' : 'Please select a city';
      if (Object.keys(fe).length > 0) { setFieldErrors(fe); return; }
    }
    setStep((s) => s + 1);
  };

  const handleSubmit = async () => {
    if (!user) { setSubmitError(tx.loginNav); return; }
    if (daily && daily.postsUsed >= daily.postsMax) { setSubmitError(tx.dailyPostFull); return; }
    
    // Validate
    const fe = {};
    const tr = validate(f.title, [required, isTitle], tx);
    if (!tr.valid) fe.title = tr.error;
    for (let i = 0; i < products.length; i++) {
      const vp = validate(products[i].price, [required, isPrice], tx);
      if (!vp.valid) { fe[`var${i}`] = vp.error; }
    }
    if (!f.city.trim()) fe.city = lang === 'zh' ? '請選擇城市' : lang === 'vi' ? 'Vui lòng chọn thành phố' : 'Please select a city';
    if (Object.keys(fe).length > 0) { setFieldErrors(fe); return; }

    try {
      setUploading(true);
      setSubmitError('');

      // Build selected tag slugs from tagDefs
      const selectedTagSlugs = (tagDefs || [])
        .filter(td => f.tags.includes(td.nameEn) || td.synonyms.some(s => f.tags.includes(s)))
        .map(td => td.slug);

      // First product becomes the main item; all products go into batch
      const p0 = products[0];
      const p0Labels = COND_CMAP[p0.condKey] || {};
      const p0Label = lang === 'zh' ? p0Labels.label_zh : lang === 'vi' ? p0Labels.label_vi : p0Labels.label_en || p0.condKey;

      const allVariants = products.map((v) => {
        const vcLabels = COND_CMAP[v.condKey] || {};
        const vcLabel = lang === 'zh' ? vcLabels.label_zh : lang === 'vi' ? vcLabels.label_vi : vcLabels.label_en || v.condKey;
        return {
          name: (v.name || '').trim(),
          price: v.curr === 0 ? `${v.price} ${tx.curr[v.curr]}` : `${tx.curr[v.curr]}${v.price}`,
          currency: tx.curr[v.curr],
          priceValue: parseFloat(v.price) || 0,
          desc: v.desc || '',
          tags: [],
          condition: vcLabel,
          conditionKey: v.condKey,
          tagSlugs: [],
        };
      });

      const data = await api.createItem({
        type: catDisplayName,
        categorySlug: f.cat,
        ipSlug: f.ip === '__other__' ? f.ipCustom.trim() : f.ip,
        characterSlug: f.character || '',
        officiality: f.officiality,
        series: f.series,
        character: f.character ? (ipData?.characters?.find(c => c.slug === f.character)?.nameEn || f.character) : '',
        title: (p0.name || f.title).trim(),
        desc: p0.desc || f.desc,
        tags: f.tags,
        condition: p0Label,
        conditionKey: p0.condKey,
        price: p0.curr === 0 ? `${p0.price} ${tx.curr[p0.curr]}` : `${tx.curr[p0.curr]}${p0.price}`,
        currency: tx.curr[p0.curr],
        priceValue: parseFloat(p0.price) || 0,
        delivery: tx.ship[f.ship],
        quantity: p0.qty || 1,
        gradient: G,
        tagSlugs: selectedTagSlugs,
        city: f.city === 'Other' ? f.cityCustom.trim() : f.city,
        address: f.address,
        payMethod: f.payMethod !== null ? (f.payMethod === 4 ? f.payMethodCustom.trim() : tx.payMethods[f.payMethod]) : null,
        batch: allVariants.length > 1 ? allVariants : undefined,
      });

      // Upload images to all created items
      const createdItems = data.batch ? data.items : [data.item];
      for (const item of createdItems) {
        for (let i = 0; i < imgs.length; i++) {
          try { await api.uploadItemImage(item.id, imgs[i]); } catch (e) { console.error('Image upload failed:', e); }
        }
      }
      setOk(true);
      loadDaily();
    } catch (e) {
      console.error('Submit failed:', e);
      setSubmitError(e.message || 'Submit failed, please try again');
    } finally {
      setUploading(false);
    }
  };

  const showFE = (k) => fieldErrors[k] ? (
    <div style={{ fontSize: '12px', color: '#ff4d6d', marginTop: '6px', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '4px' }}>
      <span style={{ fontSize: '13px' }}>•</span>{fieldErrors[k]}
    </div>
  ) : null;

  if (!user) {
    return (
      <div style={{ minHeight: 'calc(100vh - 58px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '40px 24px', color: 'var(--t3)', fontSize: '16px' }}>
        {tx.loginNav}
      </div>
    );
  }

  if (ok) return (
    <div style={{ minHeight: 'calc(100vh - 58px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '40px 24px', position: 'relative', overflow: 'hidden' }}>
      <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
        {Array.from({ length: 40 }).map((_, i) => {
          const colors = ['#ff0', '#f0f', '#0ff', '#f00', '#0f0', '#ff6600', '#ff0066', '#66ff00', '#00ffff', '#ffcc00'];
          const c = colors[i % colors.length];
          return (
            <div key={i} style={{
              position: 'absolute', left: `${Math.random() * 100}%`, top: '-20px',
              width: `${6 + Math.random() * 8}px`, height: `${6 + Math.random() * 8}px`,
              background: c, borderRadius: Math.random() > 0.5 ? '50%' : '6px',
              animation: `confettiFall ${2 + Math.random() * 3}s ease-in ${Math.random() * 2}s 1`,
              opacity: 0,
            }} />
          );
        })}
      </div>
      <div style={{
        textAlign: 'center', maxWidth: '420px', animation: 'scaleIn 0.5s cubic-bezier(0.175, 0.885, 0.32, 1.275)',
        background: 'linear-gradient(145deg, rgba(255,0,144,0.08), rgba(168,85,247,0.08))',
        border: '1px solid rgba(255,0,144,0.2)', borderRadius: '20px',
        padding: '44px 32px 32px',
        boxShadow: '0 0 60px rgba(255,0,144,0.15), 0 20px 40px rgba(0,0,0,0.3)',
        position: 'relative', zIndex: 1,
      }}>
        <div style={{ width: '80px', height: '80px', borderRadius: '50%', background: 'linear-gradient(135deg, rgba(255,0,144,0.2), rgba(168,85,247,0.2))', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 20px', boxShadow: '0 0 40px rgba(255,0,144,0.3)' }}><Icon name="check" size={40} color="var(--pink)" /></div>
        <div style={{ fontSize: '24px', fontWeight: '800', marginBottom: '8px', background: 'linear-gradient(135deg, #ff0066, #a855f7)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>{tx.submitOk}</div>
        <div style={{ fontSize: '14px', color: 'var(--t3)', lineHeight: 1.7, marginBottom: '28px' }}>{tx.submitSub}</div>
        <div style={{ display: 'flex', gap: '10px' }}>
          <GhostBtn onClick={() => { setOk(false); setStep(0); setImgs([]); setProducts([{ name: '', condKey: 'sealed', price: '', curr: 0, qty: 1, desc: '' }]); setF({ cat: null, ip: null, ipCustom: '', character: null, officiality: 'official', series: '', title: '', desc: '', tags: [], tagIn: '', condKey: 'sealed', price: '', curr: 0, ship: 0, qty: 1, city: '', cityCustom: '', address: '', payMethod: null, payMethodCustom: '' }); }} style={{ flex: 1 }}>{tx.postAgain}</GhostBtn>
          <PinkBtn onClick={() => { if (onViewBrowse) onViewBrowse(); }} style={{ flex: 1 }}>{tx.viewPost}</PinkBtn>
        </div>
      </div>
    </div>
  );

  return (
    <div style={{ minHeight: 'calc(100vh - 58px)', padding: '36px 24px' }}>
      <div style={{ maxWidth: '660px', margin: '0 auto' }}>
        <div style={{ marginBottom: '20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
          <div style={{ fontSize: '20px', fontWeight: '800' }}>{tx.postTitle}</div>
          {daily && (
            <span style={{
              fontSize: '12px', fontWeight: '700',
              color: daily.postsUsed >= daily.postsMax ? '#fca5a5' : 'var(--pink)',
              background: daily.postsUsed >= daily.postsMax ? 'rgba(220,38,38,0.12)' : 'rgba(255,0,144,0.08)',
              border: `1px solid ${daily.postsUsed >= daily.postsMax ? 'rgba(220,38,38,0.3)' : 'rgba(255,0,144,0.2)'}`,
              padding: '5px 13px', borderRadius: '99px',
            }}><Icon name="text" size={14} style={{ verticalAlign: 'middle' }} /> {tx.dailyPost(daily.postsUsed, daily.postsMax)}</span>
          )}
        </div>
        <StepBar steps={tx.steps} current={step} />

        <div style={{ background: 'var(--s1)', border: '1px solid var(--bd)', borderRadius: '20px', padding: '24px' }}>
          {/* ── Step 0: Category + IP ── */}
          {step === 0 && (
            <div style={{ animation: 'fadeIn 0.3s ease' }}>
              {/* Category selection - 一级 (required) */}
              <label style={{ display: 'block', fontSize: '11px', fontWeight: '700', color: 'var(--t2)', marginBottom: '9px', letterSpacing: '0.06em', textTransform: 'uppercase' }}>
                {tx.steps[0]} *
              </label>
              {/* Parent (一级) category grid */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(90px,1fr))', gap: '8px', marginBottom: '14px' }}>
                {parentCategories.map((parent) => {
                  const sel = isParentActive(parent.slug);
                  const hasKids = !!childrenByParent[parent.slug];
                  const grad = catGradient[parent.slug] || ['#333','#555'];
                  return (
                    <button
                      key={parent.slug}
                      type="button"
                      onMouseDown={(e) => { e.preventDefault(); sv('cat', sel ? null : parent.slug); }}
                      onMouseEnter={(e) => { if (!sel) { e.currentTarget.style.borderColor = 'rgba(255,0,144,0.35)'; e.currentTarget.style.transform = 'translateY(-2px)'; } }}
                      onMouseLeave={(e) => { if (!sel) { e.currentTarget.style.borderColor = 'var(--bd)'; e.currentTarget.style.transform = 'translateY(0)'; } }}
                      style={{
                        padding: '13px 5px',
                        background: sel ? `linear-gradient(135deg,${grad[0]},${grad[1]})` : 'var(--s2)',
                        border: `2px solid ${sel ? 'var(--pink)' : 'var(--bd)'}`,
                        borderRadius: '12px', cursor: 'pointer',
                        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '7px',
                        transition: 'all 0.18s',
                        boxShadow: sel ? '0 0 14px rgba(255,0,144,0.25)' : 'none',
                        position: 'relative',
                      }}>
                      <span style={{ fontSize: '20px' }}>{ICON_EMOJI[parent.icon] || <Icon name="box" size={20} />}</span>
                      <span style={{ fontSize: '10.5px', fontWeight: '700', color: sel ? '#fff' : 'var(--t2)', textAlign: 'center', lineHeight: 1.3 }}>{getCatName(parent)}</span>
                      {hasKids && (
                        <span style={{ position: 'absolute', top: '4px', right: '4px', fontSize: '7px', fontWeight: '700', color: sel ? 'rgba(255,255,255,0.6)' : 'var(--t3)', opacity: 0.7 }}>▸</span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Secondary (二级) refinement - shown when a parent has children */}
              {activeParent && activeChildren.length > 0 && (
                <div style={{ marginBottom: '20px', padding: '12px 14px', background: 'var(--s2)', borderRadius: '12px', border: '1px solid var(--bd)' }}>
                  <div style={{ fontSize: '10px', fontWeight: '700', color: 'var(--t3)', marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    {lang === 'zh' ? '精確分類（選填）' : lang === 'vi' ? 'Phân loại chi tiết (tùy chọn)' : 'Refine (optional)'}
                  </div>
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    {/* "All" button - select the parent directly */}
                    <button
                      type="button"
                      onMouseDown={(e) => { e.preventDefault(); sv('cat', activeParent.slug); }}
                      style={{
                        padding: '5px 11px', background: f.cat === activeParent.slug ? 'rgba(255,0,144,0.12)' : 'var(--s1)',
                        border: `1px solid ${f.cat === activeParent.slug ? 'var(--pink)' : 'var(--bd)'}`, borderRadius: '99px',
                        cursor: 'pointer', fontSize: '11px', fontWeight: f.cat === activeParent.slug ? '700' : '400',
                        color: f.cat === activeParent.slug ? 'rgba(255,0,144,0.9)' : 'var(--t2)', transition: 'all 0.15s',
                      }}>
                      {lang === 'zh' ? '全部' : lang === 'vi' ? 'Tất cả' : 'All'}
                    </button>
                    {/* Child buttons */}
                    {activeChildren.map(child => {
                      const isSel = f.cat === child.slug;
                      return (
                        <button
                          key={child.slug}
                          type="button"
                          onMouseDown={(e) => { e.preventDefault(); sv('cat', isSel ? activeParent.slug : child.slug); }}
                          onMouseEnter={(e) => { if (!isSel) e.currentTarget.style.borderColor = 'rgba(255,0,144,0.35)'; }}
                          onMouseLeave={(e) => { if (!isSel) e.currentTarget.style.borderColor = 'var(--bd)'; }}
                          style={{
                            padding: '5px 11px', background: isSel ? 'rgba(255,0,144,0.12)' : 'var(--s1)',
                            border: `1px solid ${isSel ? 'var(--pink)' : 'var(--bd)'}`, borderRadius: '99px',
                            cursor: 'pointer', fontSize: '11px', fontWeight: isSel ? '700' : '400',
                            color: isSel ? 'rgba(255,0,144,0.9)' : 'var(--t2)', transition: 'all 0.15s',
                          }}>
                          {getCatName(child)}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* IP selection */}
              <label style={{ display: 'block', fontSize: '11px', fontWeight: '700', color: 'var(--t2)', marginBottom: '9px', letterSpacing: '0.06em', textTransform: 'uppercase' }}>
                IP *
              </label>
              <IpSelect
                ips={ips}
                value={f.ip}
                onChange={(slug) => { sv('ip', slug); sv('character', null); }}
                onSelectOther={() => {}} /* ensure dropdown renders */
                getIpName={getIpName}
                lang={lang}
              />
              {/* Custom IP name input when Other selected */}
              {f.ip === '__other__' && (
                <div style={{ marginBottom: '14px' }}>
                  <input
                    value={f.ipCustom}
                    onChange={(e) => sv('ipCustom', e.target.value)}
                    placeholder={lang === 'zh' ? '輸入自定義 IP 名稱...' : lang === 'vi' ? 'Nhập tên IP...' : 'Enter custom IP name...'}
                    maxLength={40}
                    style={{
                      width: '100%', padding: '10px 13px', background: 'var(--s2)',
                      border: '1px solid var(--bd)', borderRadius: '10px',
                      fontSize: '13px', color: 'var(--t1)', outline: 'none', fontFamily: 'inherit',
                      boxSizing: 'border-box',
                    }}
                  />
                </div>
              )}

              {/* Character selection (if IP has characters) */}
              {ipData && ipData.characters && ipData.characters.length > 0 && (
                <>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: '700', color: 'var(--t2)', marginBottom: '9px', letterSpacing: '0.06em', textTransform: 'uppercase' }}>
                    {tx.charL || 'Character'} ({tx.charPh || 'optional'})
                  </label>
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    <button key="none" onClick={() => sv('character', null)}
                      style={{
                        padding: '6px 12px', background: f.character === null ? 'rgba(255,0,144,0.08)' : 'var(--s2)',
                        border: `1px solid ${f.character === null ? 'var(--pink)' : 'var(--bd)'}`,
                        borderRadius: '99px', cursor: 'pointer', fontSize: '11.5px', fontWeight: f.character === null ? '700' : '500',
                        color: f.character === null ? 'rgba(255,0,144,0.9)' : 'var(--t2)', transition: 'all 0.15s',
                      }}>
                      {lang === 'zh' ? '不限' : lang === 'vi' ? 'Tất cả' : 'Any'}
                    </button>
                    {ipData.characters.map((ch) => (
                      <button key={ch.slug} onClick={() => sv('character', f.character === ch.slug ? null : ch.slug)}
                        onMouseEnter={(e) => { if (f.character !== ch.slug) e.currentTarget.style.borderColor = 'rgba(255,0,144,0.35)'; }}
                        onMouseLeave={(e) => { if (f.character !== ch.slug) e.currentTarget.style.borderColor = 'var(--bd)'; }}
                        style={{
                          padding: '6px 12px', background: f.character === ch.slug ? 'rgba(255,0,144,0.12)' : 'var(--s2)',
                          border: `1px solid ${f.character === ch.slug ? 'var(--pink)' : 'var(--bd)'}`,
                          borderRadius: '99px', cursor: 'pointer', fontSize: '11.5px', fontWeight: f.character === ch.slug ? '700' : '500',
                          color: f.character === ch.slug ? 'rgba(255,0,144,0.9)' : 'var(--t2)', transition: 'all 0.15s',
                        }}>
                        {getCharName(ch)}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}

          {/* ── Step 1: Upload ── */}
          {step === 1 && (
            <div style={{ animation: 'fadeIn 0.3s ease' }}>
              {imgs.length < 6 && (
                <div onClick={() => uploadRef.current?.click()}
                  onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
                  onDragLeave={() => setDrag(false)}
                  onDrop={(e) => { e.preventDefault(); setDrag(false); addImgs(e.dataTransfer.files); }}
                  style={{
                    border: `2px dashed ${drag ? 'var(--pink)' : 'var(--bd2)'}`, borderRadius: '16px',
                    padding: '40px 20px', textAlign: 'center', cursor: 'pointer',
                    background: drag ? 'rgba(255,0,144,0.05)' : 'var(--s2)',
                    marginBottom: '16px', transition: 'all 0.2s',
                    boxShadow: drag ? '0 0 20px rgba(255,0,144,0.15)' : 'none'
                  }}>
                  <input type="file" accept="image/*" multiple ref={uploadRef} style={{ display: 'none' }} onChange={(e) => addImgs(e.target.files)} />
                  <div style={{ marginBottom: '10px', opacity: 0.4 }}><Icon name="camera" size={32} /></div>
                  <div style={{ fontSize: '14px', fontWeight: '700', marginBottom: '5px' }}>{tx.uploadEmpty}</div>
                  <div style={{ fontSize: '12px', color: 'var(--t3)' }}>{tx.uploadHint}</div>
                </div>
              )}
              {imgs.length > 0 && (
                <div style={{ marginBottom: '16px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px' }}>
                    <span style={{ fontSize: '11px', fontWeight: '700', color: 'var(--t2)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>{tx.imgCount(imgs.length)}</span>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(70px,1fr))', gap: '8px' }}>
                    {imgs.map((img, i) => (
                      <div key={i} style={{ position: 'relative', aspectRatio: '1', borderRadius: '10px', overflow: 'hidden', border: `2px solid ${i === cover ? 'var(--pink)' : 'var(--bd)'}` }}>
                        <div onClick={() => setCover(i)} style={{ width: '100%', height: '100%', cursor: 'pointer' }}>
                          <img src={URL.createObjectURL(img)} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                          {i === cover && <div style={{ position: 'absolute', top: '5px', left: '5px', background: 'var(--pink)', color: '#fff', fontSize: '8px', fontWeight: '800', padding: '2px 6px', borderRadius: '99px' }}>{tx.coverL}</div>}
                        </div>
                        <button onClick={(e) => { e.stopPropagation(); rmImg(i); }} style={{ position: 'absolute', top: '5px', right: '5px', width: '18px', height: '18px', background: 'rgba(0,0,0,0.65)', border: 'none', borderRadius: '50%', color: '#fff', fontSize: '11px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>×</button>
                        <button onClick={(e) => { e.stopPropagation(); setEditingImgIndex(i); }} title={tx.editImage} style={{ position: 'absolute', bottom: '5px', left: '5px', width: '22px', height: '22px', background: 'rgba(0,0,0,0.65)', border: 'none', borderRadius: '50%', color: '#fff', fontSize: '11px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>✎</button>
                      </div>
                    ))}
                    {imgs.length < 6 && (
                      <div onClick={() => uploadRef.current?.click()} style={{ aspectRatio: '1', borderRadius: '10px', border: '2px dashed var(--bd2)', background: 'var(--s2)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
                        <span style={{ fontSize: '20px', opacity: 0.3, color: 'var(--pink)' }}>+</span>
                      </div>
                    )}
                  </div>
                </div>
              )}
              <div style={{ background: 'var(--s2)', border: '1px solid var(--bd)', borderRadius: '12px', padding: '13px 16px', display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                {tx.tips.map((tip, i) => (
                  <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: '7px', flex: '1 1 150px' }}>
                    <span style={{ color: 'var(--pink)', fontSize: '11px', flexShrink: 0, marginTop: '3px' }}>✦</span>
                    <span style={{ fontSize: '12px', color: 'var(--t3)', lineHeight: 1.55 }}>{tip}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ── Step 2: Details + Pricing + Multi-Product ── */}
          {step === 2 && (
            <div style={{ animation: 'fadeIn 0.3s ease' }}>
              <FInput label={tx.seriesL} placeholder={tx.seriesPh} value={f.series} onChange={(e) => sv('series', e.target.value)} maxLength={50} />
              {showFE('series')}
              <FInput label={`${tx.titleL} *`} placeholder={tx.titlePh} value={f.title} onChange={(e) => sv('title', e.target.value)} maxLength={80} />
              {showFE('title')}
              <FInput label={tx.descL} textarea rows={3} placeholder={tx.descPh} value={f.desc} onChange={(e) => sv('desc', e.target.value)} maxLength={120} />
              {showFE('desc')}
              {/* Tags */}
              <div style={{ marginTop: '12px' }}>
                <label style={{ display: 'block', fontSize: '11px', fontWeight: '700', color: 'var(--t2)', marginBottom: '7px', letterSpacing: '0.06em', textTransform: 'uppercase' }}>{tx.tagL} ({f.tags.length}/10)</label>
                {f.tags.length > 0 && (
                  <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap', marginBottom: '7px' }}>
                    {f.tags.map((t, i) => (
                      <span key={i} onClick={() => sv('tags', f.tags.filter((_, j) => j !== i))} style={{ fontSize: '12px', color: 'var(--pink)', background: 'rgba(255,0,144,0.1)', border: '1px solid rgba(255,0,144,0.22)', padding: '3px 9px', borderRadius: '99px', cursor: 'pointer' }}>{t} ×</span>
                    ))}
                  </div>
                )}
                <div style={{ display: 'flex', gap: '7px' }}>
                  <input value={f.tagIn} onChange={(e) => sv('tagIn', e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addTag(); } }}
                    placeholder={tx.tagPh} maxLength={20}
                    style={{ flex: 1, padding: '10px 11px', background: 'var(--s2)', border: `1px solid ${fieldErrors.tagIn ? 'rgba(220,38,38,0.5)' : 'var(--bd)'}`, borderRadius: '9px', fontSize: '13px', color: 'var(--t1)', outline: 'none', fontFamily: 'inherit' }} />
                  <button onClick={addTag}
                    {...tactile}
                    onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,0,144,0.2)'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(255,0,144,0.1)'; e.currentTarget.style.transform = ''; }}
                    style={{ padding: '10px 14px', background: 'rgba(255,0,144,0.1)', border: '1px solid rgba(255,0,144,0.22)', borderRadius: '9px', color: 'var(--pink)', fontSize: '14px', fontWeight: '700', cursor: 'pointer', transition: 'all 0.15s' }}>+</button>
                </div>
                {showFE('tagIn')}
              </div>

              {/* Officiality */}
              <div style={{ marginBottom: '14px' }}>
                <label style={{ display: 'block', fontSize: '11px', fontWeight: '700', color: 'var(--t2)', marginBottom: '9px', letterSpacing: '0.06em', textTransform: 'uppercase' }}>Officiality</label>
                <div style={{ display: 'flex', gap: '7px' }}>
                  {[
                    { key: 'official', label: lang === 'zh' ? '官方' : lang === 'vi' ? 'Official' : 'Official' },
                    { key: 'fanmade', label: lang === 'zh' ? '同人' : lang === 'vi' ? 'Fanmade' : 'Fanmade' },
                    { key: 'handmade', label: lang === 'zh' ? '手作' : lang === 'vi' ? 'Handmade' : 'Handmade' },
                  ].map((o) => (
                    <button key={o.key} onClick={() => sv('officiality', o.key)}
                      onMouseEnter={(e) => { if (f.officiality !== o.key) { e.currentTarget.style.borderColor = 'rgba(255,0,144,0.35)'; e.currentTarget.style.color = 'var(--t1)'; } }}
                      onMouseLeave={(e) => { if (f.officiality !== o.key) { e.currentTarget.style.borderColor = 'var(--bd)'; e.currentTarget.style.color = 'var(--t2)'; } }}
                      style={{
                        flex: 1, padding: '9px 0', background: f.officiality === o.key ? 'rgba(255,0,144,0.12)' : 'var(--s2)',
                        border: `1.5px solid ${f.officiality === o.key ? 'var(--pink)' : 'var(--bd)'}`, borderRadius: '10px',
                        fontSize: '12.5px', fontWeight: f.officiality === o.key ? '700' : '500',
                        color: f.officiality === o.key ? 'var(--pink)' : 'var(--t2)', cursor: 'pointer', transition: 'all 0.15s', textAlign: 'center'
                      }}>{o.label}</button>
                  ))}
                </div>
              </div>

              {/* ── Divider ── */}
              <div style={{ height: '1px', background: 'var(--bd)', margin: '18px 0' }} />

              {/* ─── 商品列表（扁平布局，无外框）─── */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
                <span style={{ fontSize: '12px', fontWeight: '700', color: 'var(--t1)' }}>
                  {lang === 'zh' ? '📦 商品列表' : lang === 'vi' ? '📦 Danh sách sản phẩm' : '📦 Products'}
                  <span style={{ color: 'var(--pink)', marginLeft: '4px' }}>({products.length}/10)</span>
                </span>
                {products.length < 10 && (
                  <button onClick={() => { setProducts(p => [...p, { name: '', condKey: f.condKey, price: '', curr: f.curr, qty: 1, desc: '' }]); }}
                    {...tactile}
                    onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,0,144,0.18)'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(255,0,144,0.08)'; e.currentTarget.style.transform = ''; }}
                    style={{ padding: '6px 14px', background: 'rgba(255,0,144,0.08)', border: '1px solid rgba(255,0,144,0.3)', borderRadius: '10px', color: 'var(--pink)', fontSize: '12px', fontWeight: '700', cursor: 'pointer', transition: 'all 0.15s' }}>
                    ＋ {tx.addVariant}
                  </button>
                )}
              </div>

              {/* ── All products rendered identically ── */}
              {products.map((card, i) => (
                <div key={i} style={{
                  background: 'var(--s2)',
                  border: `1px solid ${fieldErrors[`var${i}`] ? 'rgba(220,38,38,0.35)' : 'var(--bd)'}`,
                  borderRadius: '12px',
                  padding: '16px 18px',
                  marginBottom: i < products.length - 1 ? '14px' : '0',
                }}>
                  {/* Product name */}
                  <div style={{ marginBottom: '16px' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '13px', fontWeight: '700', color: 'var(--t1)', marginBottom: '8px' }}>
                      {lang === 'zh' ? '商品名称' : lang === 'vi' ? 'Tên sản phẩm' : 'Product name'}
                      <span style={{ color: 'var(--pink)' }}>*</span>
                    </label>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <input
                        value={card.name || ''}
                        onChange={(e) => setProducts(p => p.map((vv, j) => j === i ? { ...vv, name: e.target.value } : vv))}
                        placeholder={lang === 'zh' ? '输入商品名称' : lang === 'vi' ? 'Nhập tên sản phẩm' : 'Enter product name'}
                        maxLength={80}
                        style={{
                          flex: 1, padding: '10px 14px', background: 'var(--s1)', border: '1px solid var(--bd)',
                          borderRadius: '9px', fontSize: '14px', color: 'var(--t1)', outline: 'none', fontFamily: 'inherit',
                          minWidth: 0,
                        }}
                      />
                      {i > 0 && (
                        <button onClick={() => setProducts(p => { const n = p.filter((_, j) => j !== i); const fe = { ...fieldErrors }; delete fe[`var${i}`]; setFieldErrors(fe); return n; })}
                          onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(220,38,38,0.08)'; }}
                          onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
                          style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '8px 14px', background: 'transparent', border: '1px solid rgba(220,38,38,0.3)', borderRadius: '9px', color: '#ff4d6d', fontSize: '13px', fontWeight: '600', cursor: 'pointer', transition: 'all 0.15s', whiteSpace: 'nowrap' }}>
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/></svg>
                          {lang === 'zh' ? '删除' : lang === 'vi' ? 'Xóa' : 'Remove'}
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Row: Condition | Price | Quantity */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1.2fr 0.8fr', gap: '18px', marginBottom: '16px' }}>
                    {/* Condition */}
                    <div>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '13px', fontWeight: '700', color: 'var(--t1)', marginBottom: '8px' }}>
                        {tx.condL}
                        <span style={{ cursor: 'help', opacity: 0.45, fontSize: '14px' }}>ⓘ</span>
                      </label>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                        {Object.entries(COND_CMAP).map(([key, st]) => {
                          const clabel = lang === 'zh' ? st.label_zh : lang === 'vi' ? st.label_vi : st.label_en;
                          const sel = card.condKey === key;
                          return (
                            <button key={key} onClick={() => setProducts(p => p.map((vv, j) => j === i ? { ...vv, condKey: key } : vv))}
                              style={{
                                padding: '7px 14px', background: sel ? 'rgba(255,0,144,0.10)' : 'var(--s1)',
                                border: `1.5px solid ${sel ? 'var(--pink)' : 'var(--bd)'}`,
                                borderRadius: '8px', fontSize: '13px', fontWeight: sel ? '700' : '500',
                                color: sel ? 'var(--pink)' : 'var(--t2)', cursor: 'pointer', transition: 'all 0.15s', whiteSpace: 'nowrap',
                              }}>{clabel}</button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Price */}
                    <div>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '13px', fontWeight: '700', color: 'var(--t1)', marginBottom: '8px' }}>
                        {tx.priceL}
                        <span style={{ color: 'var(--pink)' }}>*</span>
                        <span style={{ cursor: 'help', opacity: 0.45, fontSize: '14px' }}>ⓘ</span>
                      </label>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <select
                          value={card.curr} onChange={(e) => setProducts(p => p.map((vv, j) => j === i ? { ...vv, curr: +e.target.value } : vv))}
                          style={{ padding: '9px 10px', background: 'var(--s1)', border: '1px solid var(--bd)', borderRadius: '9px', fontSize: '13.5px', color: 'var(--t1)', outline: 'none', fontFamily: 'inherit', cursor: 'pointer' }}>
                          {tx.curr.map((c, ci) => <option key={ci} value={ci}>{c}</option>)}
                        </select>
                        <input
                          value={card.price || ''}
                          onChange={(e) => setProducts(p => p.map((vv, j) => j === i ? { ...vv, price: e.target.value } : vv))}
                          type="text" inputMode="decimal"
                          placeholder="0.00"
                          style={{ flex: 1, minWidth: '70px', padding: '9px 12px', background: 'var(--s1)', border: `1px solid ${fieldErrors[`var${i}`] ? 'rgba(220,38,38,0.5)' : 'var(--bd)'}`, borderRadius: '9px', fontSize: '14px', color: 'var(--t1)', outline: 'none', fontFamily: 'inherit' }} />
                      </div>
                      {fieldErrors[`var${i}`] && (
                        <div style={{ fontSize: '11.5px', color: '#ff4d6d', marginTop: '5px', display: 'flex', alignItems: 'center', gap: '3px' }}>
                          <span>{fieldErrors[`var${i}`]}</span>
                        </div>
                      )}
                    </div>

                    {/* Quantity */}
                    <div>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '13px', fontWeight: '700', color: 'var(--t1)', marginBottom: '8px' }}>
                        {lang === 'zh' ? '数量' : lang === 'vi' ? 'Số lượng' : 'Quantity'}
                        <span style={{ color: 'var(--pink)' }}>*</span>
                      </label>
                      <div style={{ display: 'inline-flex', alignItems: 'center', background: 'var(--s1)', border: '1px solid var(--bd)', borderRadius: '9px', overflow: 'hidden' }}>
                        <button onClick={() => setProducts(p => p.map((vv, j) => j === i ? { ...vv, qty: Math.max(1, (vv.qty || 1) - 1) } : vv))}
                          {...tactile}
                          onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.06)'; }}
                          onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.transform = ''; }}
                          style={{ width: '40px', height: '40px', background: 'transparent', border: 'none', color: 'var(--t1)', fontSize: '18px', cursor: 'pointer', transition: 'background 0.15s' }}>−</button>
                        <span style={{ width: '44px', textAlign: 'center', fontSize: '14px', fontWeight: '700' }}>{card.qty || 1}</span>
                        <button onClick={() => setProducts(p => p.map((vv, j) => j === i ? { ...vv, qty: Math.min(999, (vv.qty || 1) + 1) } : vv))}
                          {...tactile}
                          onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.06)'; }}
                          onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.transform = ''; }}
                          style={{ width: '40px', height: '40px', background: 'transparent', border: 'none', color: 'var(--t1)', fontSize: '18px', cursor: 'pointer', transition: 'background 0.15s' }}>+</button>
                      </div>
                    </div>
                  </div>

                  {/* Description */}
                  <div>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '13px', fontWeight: '700', color: 'var(--t1)', marginBottom: '8px' }}>
                      {lang === 'zh' ? '描述（选填）' : lang === 'vi' ? 'Mô tả (tùy chọn)' : 'Description (optional)'}
                      <span style={{ cursor: 'help', opacity: 0.45, fontSize: '14px' }}>ⓘ</span>
                    </label>
                    <div style={{ position: 'relative' }}>
                      <textarea
                        value={card.desc || ''}
                        onChange={(e) => setProducts(p => p.map((vv, j) => j === i ? { ...vv, desc: e.target.value.slice(0, 500) } : vv))}
                        placeholder={lang === 'zh' ? '请简要描述该商品...' : lang === 'vi' ? 'Mô tả ngắn gọn về sản phẩm này...' : 'Enter a brief description of the product...'}
                        maxLength={500}
                        rows={3}
                        style={{
                          width: '100%', padding: '10px 14px', background: 'var(--s1)', border: '1px solid var(--bd)',
                          borderRadius: '9px', fontSize: '13.5px', color: 'var(--t1)', outline: 'none', fontFamily: 'inherit',
                          resize: 'vertical', minHeight: '72px', boxSizing: 'border-box', lineHeight: 1.55,
                        }}
                      />
                      <span style={{ position: 'absolute', bottom: '8px', right: '12px', fontSize: '11px', color: 'var(--t3)', pointerEvents: 'none' }}>
                        {(card.desc || '').length}/500
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* ── Step 3: Checkout（城市、交貨、付款）─── */}
          {step === 3 && (
            <div style={{ animation: 'fadeIn 0.3s ease' }}>
              {/* City & Address */}
              <div style={{ marginBottom: '18px', padding: '16px', background: 'var(--s2)', border: '1px solid var(--bd)', borderRadius: '12px' }}>
                <div style={{ fontSize: '11px', fontWeight: '700', color: 'var(--pink)', marginBottom: '12px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  {lang === 'zh' ? '📍 交易位置' : lang === 'vi' ? '📍 Địa điểm giao dịch' : '📍 Trading Location'}
                </div>
                <label style={{ display: 'block', fontSize: '10.5px', fontWeight: '700', color: 'var(--t2)', marginBottom: '6px' }}>{tx.cityL} *</label>
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '10px' }}>
                  {['HCM City','Hanoi','Da Nang','Hue','Nha Trang','Da Lat','Can Tho','Hai Phong','Vung Tau','Other'].map((ck) => (
                    <button key={ck} onClick={() => sv('city', f.city === ck ? '' : ck)}
                      onMouseEnter={(e) => { if (f.city !== ck) { e.currentTarget.style.borderColor = 'rgba(255,0,144,0.35)'; e.currentTarget.style.color = 'var(--t1)'; } }}
                      onMouseLeave={(e) => { if (f.city !== ck) { e.currentTarget.style.borderColor = 'var(--bd)'; e.currentTarget.style.color = 'var(--t2)'; } }}
                      style={{
                        padding: '7px 10px', background: f.city === ck ? 'rgba(255,0,144,0.08)' : 'var(--s1)',
                        border: `1.5px solid ${f.city === ck ? 'var(--pink)' : 'var(--bd)'}`, borderRadius: '8px',
                        fontSize: '11.5px', fontWeight: f.city === ck ? '700' : '500',
                        color: f.city === ck ? 'rgba(255,0,144,0.9)' : 'var(--t2)', cursor: 'pointer', transition: 'all 0.15s', textAlign: 'center',
                        fontStyle: ck === 'Other' ? 'italic' : 'normal',
                      }}>{tx.cities[ck]}</button>
                  ))}
                </div>
                {f.city === 'Other' && (
                  <div style={{ marginBottom: '10px' }}>
                    <input
                      value={f.cityCustom}
                      onChange={(e) => sv('cityCustom', e.target.value)}
                      placeholder={lang === 'zh' ? '輸入城市名稱...' : lang === 'vi' ? 'Nhập tên thành phố...' : 'Enter city name...'}
                      maxLength={50}
                      style={{
                        width: '100%', padding: '9px 12px', background: 'var(--s1)',
                        border: '1px solid var(--bd)', borderRadius: '8px',
                        fontSize: '12px', color: 'var(--t1)', outline: 'none', fontFamily: 'inherit',
                        boxSizing: 'border-box',
                      }}
                    />
                  </div>
                )}
                <FInput label={tx.addressL} placeholder={tx.addressPh} value={f.address} onChange={(e) => sv('address', e.target.value)} maxLength={200} />
              </div>

              {/* Delivery Method */}
              <div style={{ marginBottom: '16px', padding: '16px', background: 'var(--s2)', border: '1px solid var(--bd)', borderRadius: '12px' }}>
                <label style={{ display: 'block', fontSize: '11px', fontWeight: '700', color: 'var(--t2)', marginBottom: '8px', letterSpacing: '0.04em', textTransform: 'uppercase' }}>{tx.shipL}</label>
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  {tx.ship.map((v, i) => (
                    <button key={i} onClick={() => sv('ship', i)} style={{
                      padding: '8px 14px', background: f.ship === i ? 'rgba(255,0,144,0.12)' : 'var(--s1)',
                      border: `1.5px solid ${f.ship === i ? 'var(--pink)' : 'var(--bd)'}`, borderRadius: '10px',
                      fontSize: '12px', fontWeight: f.ship === i ? '700' : '500',
                      color: f.ship === i ? 'var(--pink)' : 'var(--t2)', cursor: 'pointer', transition: 'all 0.15s', textAlign: 'center'
                    }}>{v}</button>
                  ))}
                </div>
              </div>

              {/* Payment Method */}
              <div style={{ marginBottom: '16px', padding: '16px', background: 'var(--s2)', border: '1px solid var(--bd)', borderRadius: '12px' }}>
                <label style={{ display: 'block', fontSize: '11px', fontWeight: '700', color: 'var(--t2)', marginBottom: '8px', letterSpacing: '0.04em', textTransform: 'uppercase' }}>{tx.payMethodL} <span style={{ fontWeight: '400', opacity: 0.5 }}>({lang === 'zh' ? '選填' : lang === 'vi' ? 'tùy chọn' : 'optional'})</span></label>
                <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap', marginBottom: '8px' }}>
                  {tx.payMethods.map((pm, i) => (
                    <button key={i} onClick={() => sv('payMethod', f.payMethod === i ? null : i)}
                      onMouseEnter={(e) => { if (f.payMethod !== i) { e.currentTarget.style.borderColor = 'rgba(255,0,144,0.35)'; e.currentTarget.style.color = 'var(--t1)'; } }}
                      onMouseLeave={(e) => { if (f.payMethod !== i) { e.currentTarget.style.borderColor = 'var(--bd)'; e.currentTarget.style.color = 'var(--t2)'; } }}
                      style={{
                        padding: '6px 10px', background: f.payMethod === i ? 'rgba(255,0,144,0.12)' : 'var(--s1)',
                        border: `1.5px solid ${f.payMethod === i ? 'var(--pink)' : 'var(--bd)'}`, borderRadius: '8px',
                        fontSize: '11px', fontWeight: f.payMethod === i ? '700' : '500',
                        color: f.payMethod === i ? 'var(--pink)' : 'var(--t2)', cursor: 'pointer', transition: 'all 0.15s',
                        fontStyle: i === 4 ? 'italic' : 'normal',
                      }}>{pm}</button>
                  ))}
                  <button disabled style={{
                    padding: '6px 10px', background: 'var(--s1)', border: '1.5px solid rgba(255,255,255,0.04)', borderRadius: '8px',
                    fontSize: '11px', fontWeight: '400', color: 'var(--t3)', opacity: 0.4, cursor: 'not-allowed',
                  }}>{tx.payMethod6}</button>
                </div>
                {f.payMethod === 4 && (
                  <input value={f.payMethodCustom} onChange={(e) => sv('payMethodCustom', e.target.value)}
                    placeholder={tx.payMethodCustomPh} maxLength={60}
                    style={{ width: '100%', padding: '9px 12px', background: 'var(--s1)', border: '1px solid var(--bd)', borderRadius: '9px', fontSize: '12px', color: 'var(--t1)', outline: 'none', fontFamily: 'inherit', boxSizing: 'border-box' }} />
                )}
              </div>

              {/* Expiry & payment notice */}
              {tx.postExpiryNote && (
                <div style={{ padding: '12px 14px', background: 'rgba(251,146,60,0.08)', border: '1px solid rgba(251,146,60,0.22)', borderRadius: '10px', fontSize: '12px', color: '#fdba74', lineHeight: 1.6, display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
                  <span style={{ fontSize: '16px', flexShrink: 0 }}>⏳</span>
                  <span>{tx.postExpiryNote}</span>
                </div>
              )}
            </div>
          )}

          {/* ── Step 4: Preview & Publish ── */}
          {step === 4 && (
            <div style={{ animation: 'fadeIn 0.3s ease' }}>
              {(() => {
                const p0 = products[0] || {};
                const p0Label = COND_CMAP[p0.condKey] ? (lang === 'zh' ? COND_CMAP[p0.condKey].label_zh : lang === 'vi' ? COND_CMAP[p0.condKey].label_vi : COND_CMAP[p0.condKey].label_en) : (p0.condKey || '');
                const fmt = (pv, ci) => { if (!pv && pv !== '0') return '-'; const c = tx.curr[ci] || ''; return ci === 0 ? `${pv} ${c}` : `${c}${pv}`; };
                return (
                  <>
                    <label style={{ display: 'block', fontSize: '11px', fontWeight: '700', color: 'var(--t2)', marginBottom: '13px', letterSpacing: '0.06em', textTransform: 'uppercase' }}>{tx.previewT}</label>
                    <div style={{ display: 'flex', gap: '20px', alignItems: 'flex-start', flexWrap: 'wrap' }}>
                      <div style={{ background: '#111', border: '1px solid rgba(255,0,144,0.2)', borderRadius: '14px', overflow: 'hidden', width: '190px', flexShrink: 0 }}>
                        <div style={{ height: '130px', background: `linear-gradient(135deg,${G[0]},${G[1]})`, display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative', overflow: 'hidden' }}>
                          {imgs.length > 0 ? (
                            <img src={URL.createObjectURL(imgs[cover])} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                          ) : (
                            <span style={{ fontSize: '40px', opacity: 0.2 }}>{catIcon}</span>
                          )}
                          <div style={{ position: 'absolute', top: '8px', left: '8px', background: 'rgba(0,0,0,0.45)', backdropFilter: 'blur(8px)', color: '#fff', fontSize: '9px', fontWeight: '700', padding: '3px 8px', borderRadius: '99px', zIndex: 2 }}>{catDisplayName}</div>
                        </div>
                        <div style={{ padding: '11px' }}>
                          {f.series && <div style={{ fontSize: '9px', fontWeight: '800', color: 'var(--pink)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '3px' }}>{f.series}</div>}
                          <div style={{ fontSize: '12.5px', fontWeight: '700', lineHeight: 1.4, marginBottom: '7px' }}>{p0.name || f.title || '-'}</div>
                          <div style={{ fontSize: '15px', fontWeight: '800' }}>{fmt(p0.price, p0.curr)}</div>
                          {products.length > 1 && (
                            <div style={{ fontSize: '11px', fontWeight: '600', color: 'var(--pink)', marginTop: '4px' }}>{lang === `共 ${products.length} 件`}</div>
                          )}
                        </div>
                      </div>
                      <div style={{ flex: 1, minWidth: '150px' }}>
                        {[
                          [tx.steps[0], catDisplayName],
                          ['IP', f.ip === '__other__' ? f.ipCustom : (f.ip ? getIpName(ipData) : '-')],
                          [tx.condL, p0Label],
                          [tx.priceL, fmt(p0.price, p0.curr)],
                          [tx.shipL, tx.ship[f.ship]],
                          [tx.payMethodL, f.payMethod !== null ? (f.payMethod === 4 ? f.payMethodCustom || '-' : tx.payMethods[f.payMethod]) : '-'],
                        ].map(([k, v]) => (
                          <div key={k} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--bd)', fontSize: '13px' }}>
                            <span style={{ color: 'var(--t3)' }}>{k}</span>
                            <span style={{ fontWeight: '600' }}>{v}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Products summary */}
                    {products.length > 1 && (
                      <div style={{ marginTop: '16px', padding: '14px', background: 'rgba(255,0,144,0.04)', border: '1px solid rgba(255,0,144,0.15)', borderRadius: '12px' }}>
                        <div style={{ fontSize: '11px', fontWeight: '700', color: 'var(--pink)', marginBottom: '10px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                          {lang === `共 ${products.length} 個商品` || `${products.length} Products Total`}
                        </div>
                        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                          {products.slice(1).map((v, i) => {
                            const vcLabel = (() => {
                              const st = COND_CMAP[v.condKey];
                              return st ? (lang === 'zh' ? st.label_zh : lang === 'vi' ? st.label_vi : st.label_en) : v.condKey;
                            })();
                            return (
                              <div key={i} style={{
                                background: 'var(--s2)', border: '1px solid var(--bd)', borderRadius: '10px',
                                padding: '8px 12px', minWidth: '150px',
                              }}>
                                <div style={{ fontSize: '10px', fontWeight: '700', color: 'var(--pink)', marginBottom: '3px' }}>#{i + 2}{v.name ? ` · ${v.name}` : ''}</div>
                                <div style={{ fontSize: '13px', fontWeight: '700' }}>
                                  {fmt(v.price, v.curr)}
                                </div>
                                {v.desc && <div style={{ fontSize: '11px', color: 'var(--t3)', marginTop: '2px', lineHeight: 1.35 }}>{v.desc}</div>}
                                <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap', marginTop: '4px' }}>
                                  <span style={{ fontSize: '9px', padding: '1px 5px', borderRadius: '3px', background: 'rgba(255,255,255,0.04)', color: 'var(--t3)' }}>{vcLabel}</span>
                                  <span style={{ fontSize: '9px', padding: '2px 5px', borderRadius: '3px', background: 'rgba(168,85,247,0.1)', color: '#c084fc' }}>x{v.qty || 1}</span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </>
                );
              })()}
            </div>
          )}

          {/* Error */}
          {submitError && (
            <div style={{ marginTop: '14px', padding: '11px 14px', background: 'rgba(220,38,38,0.1)', border: '1px solid rgba(220,38,38,0.28)', borderRadius: '10px', fontSize: '13px', color: '#fca5a5', lineHeight: 1.5 }}>{submitError}</div>
          )}

          {/* Navigation */}
          <div style={{ display: 'flex', gap: '9px', marginTop: '20px' }}>
            {step > 0 && <GhostBtn onClick={() => setStep((s) => s - 1)} style={{ flex: '0 0 74px' }}>{tx.back2}</GhostBtn>}
            <PinkBtn disabled={!canNext[step] || uploading || (step === 4 && daily && daily.postsUsed >= daily.postsMax)} onClick={() => { if (!canNext[step]) return; if (step === 4) handleSubmit(); else goNext(); }} style={{ flex: 1 }}>
              {uploading ? <span className="spinner-sm" /> : (step === 4 && daily && daily.postsUsed >= daily.postsMax) ? tx.dailyPostFull : step === 4 ? tx.submitBtn : tx.next}
            </PinkBtn>
          </div>
        </div>
      </div>
      {editingImgIndex !== null && (
        <ImageEditor open={editingImgIndex !== null} imageFile={imgs[editingImgIndex]} onSave={handleSaveEdit} onClose={() => setEditingImgIndex(null)} tx={tx} />
      )}
    </div>
  );
}

