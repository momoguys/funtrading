import React, { useState, useRef, useEffect } from 'react';
import { api } from '../utils/api';
import { resizeImage } from '../utils/resizeImage';
import { COND_CMAP } from '../i18n';
import ImageEditor from '../components/ImageEditor';

const COND_KEYS = ['sealed', 'new', 'like_new', 'good', 'used', 'other'];

function getCondLabel(key, lang, tx) {
  const labels = tx?.conds;
  const idx = COND_KEYS.indexOf(key);
  if (labels && labels[idx]) return labels[idx];
  const c = COND_CMAP[key];
  if (!c) return key;
  if (lang === 'zh') return c.label_zh;
  if (lang === 'vi') return c.label_vi;
  if (lang === 'th') return c.label_th || c.label_en;
  return c.label_en;
}

function getCatName(cat, lang) {
  if (!cat) return '';
  if (lang === 'vi') return cat.nameVi || cat.nameEn;
  if (lang === 'en') return cat.nameEn;
  return cat.nameZh || cat.nameEn;
}

export default function MobilePost({ lang, tx, categories, ips, tagDefs, onPosted, onBack }) {
  const [step, setStep] = useState(0);
  const [images, setImages] = useState([]);
  const [editingImgIndex, setEditingImgIndex] = useState(null);
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  const [price, setPrice] = useState('');
  const [currency, setCurrency] = useState(0);
  const [ipSlug, setIpSlug] = useState('');
  const [categorySlug, setCategorySlug] = useState('');
  const [condKey, setCondKey] = useState('sealed');
  const [qty, setQty] = useState(1);
  const [city, setCity] = useState('Other');
  const [tags, setTags] = useState([]);
  const [tagInput, setTagInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  // Fix #2: 移动端 combo 套餐发布支持
  const [postMode, setPostMode] = useState('single');
  const [variants, setVariants] = useState([
    { name: '', price: '', condKey: 'sealed', qty: 1 },
  ]);
  const fileRef = useRef(null);
  const previewUrls = useRef([]);
  // Fix Bug-P1-005: 同步ref锁防止移动端快速连点重复提交
  const submitLock = useRef(false);
  // Fix Bug-P1-006: 键盘高度，用于调整底部按钮位置
  const [keyboardOffset, setKeyboardOffset] = useState(0);

  useEffect(() => {
    return () => {
      previewUrls.current.forEach(url => URL.revokeObjectURL(url));
      previewUrls.current = [];
    };
  }, []);

  // Fix Bug-P1-006: 监听 visualViewport 变化，计算软键盘高度，让底部按钮自动上移
  useEffect(() => {
    if (!window.visualViewport) return;
    const onResize = () => {
      const vh = window.visualViewport.height;
      const wh = window.innerHeight;
      const offset = Math.max(0, wh - vh);
      setKeyboardOffset(offset);
    };
    window.visualViewport.addEventListener('resize', onResize);
    window.visualViewport.addEventListener('scroll', onResize);
    onResize();
    return () => {
      window.visualViewport.removeEventListener('resize', onResize);
      window.visualViewport.removeEventListener('scroll', onResize);
    };
  }, []);

  const currSymbol = (tx.curr && tx.curr[currency]) || '₫';

  const handleFiles = async (files) => {
    const fileArr = Array.from(files).filter(f => f.type.startsWith('image/')).slice(0, 6 - images.length);
    if (fileArr.length === 0) return;

    const startIdx = images.length;
    const placeholders = fileArr.map(() => ({ file: null, url: null, loading: true }));
    setImages(prev => [...prev, ...placeholders]);

    for (let i = 0; i < fileArr.length; i++) {
      const insertIdx = startIdx + i;
      try {
        const resized = await resizeImage(fileArr[i]);
        const url = URL.createObjectURL(resized);
        previewUrls.current.push(url);
        setImages(prev => prev.map((img, j) =>
          j === insertIdx ? { file: resized, url, loading: false } : img
        ));
      } catch (err) {
        console.error('Image processing error:', err);
        setImages(prev => prev.map((img, j) =>
          j === insertIdx ? { ...img, loading: false, error: true } : img
        ));
      }
    }
  };

  const removeImage = (idx) => {
    setImages(prev => {
      const next = [...prev];
      if (next[idx]?.url) URL.revokeObjectURL(next[idx].url);
      next.splice(idx, 1);
      return next;
    });
  };

  const handleSaveEdit = (editedFile) => {
    const idx = editingImgIndex;
    if (idx === null) return;
    setImages(prev => {
      const next = [...prev];
      if (next[idx]?.url) URL.revokeObjectURL(next[idx].url);
      const newUrl = URL.createObjectURL(editedFile);
      previewUrls.current.push(newUrl);
      next[idx] = { file: editedFile, url: newUrl, loading: false };
      return next;
    });
    setEditingImgIndex(null);
  };

  const addTag = () => {
    const t = tagInput.trim().toLowerCase();
    if (!t) return;
    if (tags.includes(t)) return;
    if (tags.length >= 5) {
      setTagInput('');
      alert(lang === 'zh' ? '标签已达上限（最多5个）' : lang === 'vi' ? 'Đã đạt giới hạn tag (tối đa 5)' : 'Tag limit reached (max 5)');
      return;
    }
    setTags(prev => [...prev, t]);
    setTagInput('');
  };

  // Fix #2: combo 模式辅助函数
  const updateVariant = (idx, patch) => {
    setVariants(prev => prev.map((v, i) => i === idx ? { ...v, ...patch } : v));
  };
  const addVariant = () => {
    if (variants.length >= 10) return;
    setVariants(prev => [...prev, { name: '', price: '', condKey: 'sealed', qty: 1 }]);
  };
  const removeVariant = (idx) => {
    if (variants.length <= 2) return;
    setVariants(prev => prev.filter((_, i) => i !== idx));
  };

  const validImages = images.filter(img => img.file && !img.loading);
  // Fix Bug-P1-002: 图片非必填，与Web端逻辑保持一致
  const canProceed = (() => {
    if (postMode === 'single') {
      return title.trim() && price;
    }
    // combo 模式：标题必填 + 至少2个有效 variant
    if (!title.trim()) return false;
    if (variants.length < 2) return false;
    return variants.every(v => v.name.trim() && v.price);
  })();

  const handleSubmit = async () => {
    // Fix Bug-P1-005: 同步锁，防止 setSubmitting 异步性造成的连点竞态
    if (submitLock.current) return;
    setError('');
    if (!canProceed) {
      setError(lang === 'zh' ? '请填写必填项' : lang === 'vi' ? 'Vui lòng điền đủ' : 'Please fill required fields');
      return;
    }

    const selectedCategory = (categories || []).find(c => c.slug === categorySlug);
    const typeName = categorySlug && selectedCategory ? getCatName(selectedCategory, lang) : (lang === 'zh' ? '其他' : lang === 'vi' ? 'Khác' : 'Other');

    setSubmitting(true);
    submitLock.current = true;
    try {
      let payload;

      if (postMode === 'single') {
        // Fix #2: single 模式 — 与原逻辑一致
        const priceStr = String(price).replace(/[^0-9.]/g, '');
        const priceValue = parseFloat(priceStr) || 0;
        const formattedPrice = currency === 0 ? `${priceStr} ${currSymbol}` : `${currSymbol}${priceStr}`;
        const condLabel = getCondLabel(condKey, lang, tx);
        payload = {
          type: typeName,
          title: title.trim(),
          desc: desc.trim(),
          price: formattedPrice,
          currency: currSymbol,
          priceValue,
          categorySlug: categorySlug || '',
          ipSlug: ipSlug || '',
          condition: condLabel,
          conditionKey: condKey,
          quantity: parseInt(qty, 10) || 1,
          city: city || 'Other',
          tags,
          officiality: 'official',
          mode: 'single',
        };
      } else {
        // Fix #2: combo/batch 模式 — 多商品组合发布
        const batch = variants.map((v) => {
          const vPriceStr = String(v.price).replace(/[^0-9.]/g, '');
          const vPriceValue = parseFloat(vPriceStr) || 0;
          const vFormattedPrice = currency === 0 ? `${vPriceStr} ${currSymbol}` : `${currSymbol}${vPriceStr}`;
          const vCondLabel = getCondLabel(v.condKey, lang, tx);
          return {
            name: v.name.trim(),
            price: vFormattedPrice,
            currency: currSymbol,
            priceValue: vPriceValue,
            condition: vCondLabel,
            conditionKey: v.condKey,
            quantity: parseInt(v.qty, 10) || 1,
            desc: '',
            tags: [],
            tagSlugs: [],
          };
        });
        const first = batch[0];
        payload = {
          type: typeName,
          title: title.trim(),
          desc: desc.trim(),
          price: first.price,
          currency: first.currency,
          priceValue: first.priceValue,
          categorySlug: categorySlug || '',
          ipSlug: ipSlug || '',
          condition: first.condition,
          conditionKey: first.conditionKey,
          quantity: first.quantity,
          city: city || 'Other',
          tags,
          officiality: 'official',
          mode: 'batch',
          batch,
        };
      }

      const data = await api.createItem(payload);
      const newItem = data.item;
      if (newItem && validImages.length > 0) {
        for (const img of validImages) {
          if (img.file) {
            try { await api.uploadItemImage(newItem.id, img.file); } catch (e) { console.error('Upload image failed:', e); }
          }
        }
      }
      onPosted(newItem);
    } catch (e) {
      setError(e.message || 'Failed to post');
    } finally {
      setSubmitting(false);
      submitLock.current = false;
    }
  };

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column', background: 'var(--bg)', position: 'relative' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 12px', flexShrink: 0, borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
        <button onClick={onBack} style={{ width: '36px', height: '36px', borderRadius: '50%', background: 'var(--s2)', border: 'none', color: 'var(--t1)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="15 18 9 12 15 6" /></svg>
        </button>
        <h2 style={{ flex: 1, fontSize: '16px', fontWeight: 700, color: 'var(--t1)', margin: 0 }}>{tx.postTitle || 'List Item'}</h2>
        {/* Step indicator */}
        <div style={{ display: 'flex', gap: '4px' }}>
          {[0, 1, 2].map(i => (
            <div key={i} style={{ width: i === step ? '20px' : '6px', height: '6px', borderRadius: '99px', background: i === step ? 'var(--pink)' : 'var(--s2)', transition: 'all 0.2s' }} />
          ))}
        </div>
      </div>

      {/* Content */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '16px 16px 88px', WebkitOverflowScrolling: 'touch' }}>
        {/* Step 0: Image upload */}
        {step === 0 && (
          <div>
            <h3 style={{ fontSize: '15px', fontWeight: 600, color: 'var(--t1)', marginBottom: '12px' }}>
              {lang === 'zh' ? '上传图片' : lang === 'vi' ? 'Tải ảnh lên' : 'Upload Images'}
            </h3>
            <input ref={fileRef} type="file" accept="image/*" multiple style={{ display: 'none' }} onChange={e => { handleFiles(e.target.files); e.target.value = ''; }} />
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px' }}>
              {images.map((img, i) => (
                <div key={i} style={{ position: 'relative', paddingTop: '100%', borderRadius: '10px', overflow: 'hidden', background: 'var(--s2)' }}>
                  {img.loading ? (
                    <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--t3)', fontSize: '11px' }}>
                      {lang === 'zh' ? '处理中...' : lang === 'vi' ? 'Đang xử lý...' : 'Processing...'}
                    </div>
                  ) : img.error ? (
                    <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#ff5050', fontSize: '10px', flexDirection: 'column', gap: '4px' }}>
                      <span>✕</span>
                      <span>{lang === 'zh' ? '失败' : lang === 'vi' ? 'Lỗi' : 'Failed'}</span>
                    </div>
                  ) : (
                    <img src={img.url} alt={`upload-${i}`} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
                  )}
                  {!img.loading && !img.error && (
                    <button onClick={(e) => { e.stopPropagation(); setEditingImgIndex(i); }} style={{ position: 'absolute', bottom: '4px', left: '4px', width: '22px', height: '22px', borderRadius: '50%', background: 'rgba(0,0,0,0.65)', border: 'none', color: '#fff', fontSize: '11px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>✎</button>
                  )}
                  <button onClick={(e) => { e.stopPropagation(); removeImage(i); }} style={{ position: 'absolute', top: '4px', right: '4px', width: '20px', height: '20px', borderRadius: '50%', background: 'rgba(0,0,0,0.6)', border: 'none', color: '#fff', fontSize: '12px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>×</button>
                  {i === 0 && !img.loading && !img.error && <div style={{ position: 'absolute', bottom: '4px', right: '4px', background: 'var(--pink)', color: '#fff', fontSize: '9px', padding: '1px 5px', borderRadius: '4px', fontWeight: 700 }}>COVER</div>}
                </div>
              ))}
              {images.length < 6 && (
                <button onClick={() => fileRef.current?.click()} style={{ paddingTop: '100%', position: 'relative', width: '100%', background: 'var(--s1)', border: '2px dashed rgba(255,255,255,0.1)', borderRadius: '10px', cursor: 'pointer' }}>
                  <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: 'var(--t3)', gap: '4px' }}>
                    <span style={{ fontSize: '24px' }}>+</span>
                    <span style={{ fontSize: '10px' }}>{images.length}/6</span>
                  </div>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Step 1: Details */}
        {step === 1 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {/* Fix #2: 发布模式切换 single/combo */}
            <div>
              <label style={{ fontSize: '13px', color: 'var(--t2)', marginBottom: '6px', display: 'block' }}>{lang === 'zh' ? '发布模式' : lang === 'vi' ? 'Chế độ đăng' : 'Post Mode'}</label>
              <div style={{ display: 'flex', gap: '6px', background: 'var(--s2)', borderRadius: '10px', padding: '3px' }}>
                <button onClick={() => setPostMode('single')} style={{ flex: 1, padding: '10px', borderRadius: '8px', background: postMode === 'single' ? 'var(--pink)' : 'transparent', color: postMode === 'single' ? '#fff' : 'var(--t2)', border: 'none', fontSize: '13px', fontWeight: 600, cursor: 'pointer' }}>
                  {lang === 'zh' ? '单商品' : lang === 'vi' ? 'Đơn' : 'Single'}
                </button>
                <button onClick={() => setPostMode('combo')} style={{ flex: 1, padding: '10px', borderRadius: '8px', background: postMode === 'combo' ? 'var(--pink)' : 'transparent', color: postMode === 'combo' ? '#fff' : 'var(--t2)', border: 'none', fontSize: '13px', fontWeight: 600, cursor: 'pointer' }}>
                  {lang === 'zh' ? '套餐/组合' : lang === 'vi' ? 'Combo' : 'Combo'}
                </button>
              </div>
            </div>

            {/* Title — 两种模式都需要 */}
            <div>
              <label style={{ fontSize: '13px', color: 'var(--t2)', marginBottom: '4px', display: 'block' }}>{tx.titleL || 'Title'} *</label>
              <input value={title} onChange={e => setTitle(e.target.value.slice(0, 80))} placeholder={tx.titlePh || 'Item title'} style={{ width: '100%', padding: '10px 12px', background: 'var(--s1)', border: '1px solid var(--bd)', borderRadius: '10px', color: 'var(--t1)', fontSize: '16px', outline: 'none', fontFamily: 'inherit', boxSizing: 'border-box' }} />
            </div>

            {/* Single 模式：价格 + 货币 */}
            {postMode === 'single' && (
              <div>
                <label style={{ fontSize: '13px', color: 'var(--t2)', marginBottom: '4px', display: 'block' }}>{tx.priceL || 'Price'} *</label>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <input value={price} onChange={e => setPrice(e.target.value.replace(/[^0-9.]/g, ''))} placeholder={tx.pricePh || 'Enter amount'} inputMode="numeric" style={{ flex: 1, padding: '10px 12px', background: 'var(--s1)', border: '1px solid var(--bd)', borderRadius: '10px', color: 'var(--t1)', fontSize: '16px', outline: 'none', fontFamily: 'inherit' }} />
                  <select value={currency} onChange={e => setCurrency(+e.target.value)} style={{ padding: '10px', background: 'var(--s1)', border: '1px solid var(--bd)', borderRadius: '10px', color: 'var(--t1)', fontSize: '16px', outline: 'none', fontFamily: 'inherit' }}>
                    {(tx.curr || ['₫', 'NT$', 'USD']).map((c, i) => <option key={i} value={i}>{c}</option>)}
                  </select>
                </div>
              </div>
            )}

            {/* Fix #2: Combo 模式 — 多商品列表 */}
            {postMode === 'combo' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <label style={{ fontSize: '13px', color: 'var(--t2)', fontWeight: 600 }}>
                    {lang === 'zh' ? '组合商品' : lang === 'vi' ? 'Sản phẩm combo' : 'Combo Items'} *
                  </label>
                  <span style={{ fontSize: '11px', color: 'var(--t3)' }}>{variants.length}/10</span>
                </div>
                {/* 货币选择（combo 共用同一货币） */}
                <div>
                  <label style={{ fontSize: '12px', color: 'var(--t3)', marginBottom: '4px', display: 'block' }}>{lang === 'zh' ? '货币' : lang === 'vi' ? 'Tiền tệ' : 'Currency'}</label>
                  <select value={currency} onChange={e => setCurrency(+e.target.value)} style={{ width: '100%', padding: '8px 10px', background: 'var(--s1)', border: '1px solid var(--bd)', borderRadius: '8px', color: 'var(--t1)', fontSize: '16px', outline: 'none', fontFamily: 'inherit' }}>
                    {(tx.curr || ['₫', 'NT$', 'USD']).map((c, i) => <option key={i} value={i}>{c}</option>)}
                  </select>
                </div>

                {variants.map((v, idx) => (
                  <div key={idx} style={{ background: 'var(--s2)', borderRadius: '10px', padding: '10px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--t1)' }}>
                        {lang === 'zh' ? `商品 ${idx + 1}` : lang === 'vi' ? `Mặt hàng ${idx + 1}` : `Item ${idx + 1}`}
                      </span>
                      {variants.length > 2 && (
                        <button onClick={() => removeVariant(idx)} style={{ width: '22px', height: '22px', borderRadius: '50%', background: 'rgba(255,80,80,0.15)', border: 'none', color: '#ff5050', fontSize: '14px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>×</button>
                      )}
                    </div>
                    {/* 名称 */}
                    <input value={v.name} onChange={e => updateVariant(idx, { name: e.target.value.slice(0, 60) })} placeholder={lang === 'zh' ? '商品名称' : lang === 'vi' ? 'Tên sản phẩm' : 'Item name'} style={{ width: '100%', padding: '8px 10px', background: 'var(--s1)', border: '1px solid var(--bd)', borderRadius: '8px', color: 'var(--t1)', fontSize: '16px', outline: 'none', fontFamily: 'inherit', boxSizing: 'border-box' }} />
                    {/* 价格 */}
                    <input value={v.price} onChange={e => updateVariant(idx, { price: e.target.value.replace(/[^0-9.]/g, '') })} placeholder={tx.pricePh || 'Price'} inputMode="numeric" style={{ width: '100%', padding: '8px 10px', background: 'var(--s1)', border: '1px solid var(--bd)', borderRadius: '8px', color: 'var(--t1)', fontSize: '16px', outline: 'none', fontFamily: 'inherit', boxSizing: 'border-box' }} />
                    {/* 成色 */}
                    <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                      {COND_KEYS.map((cKey) => {
                        const cLabel = getCondLabel(cKey, lang, tx);
                        return (
                          <button key={cKey} onClick={() => updateVariant(idx, { condKey: cKey })} style={{ padding: '4px 10px', borderRadius: '99px', background: v.condKey === cKey ? 'var(--pink)' : 'var(--s1)', color: v.condKey === cKey ? '#fff' : 'var(--t2)', border: '1px solid var(--bd)', fontSize: '11px', cursor: 'pointer' }}>
                            {cLabel}
                          </button>
                        );
                      })}
                    </div>
                    {/* 数量 */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ fontSize: '12px', color: 'var(--t3)' }}>{lang === 'zh' ? '数量' : lang === 'vi' ? 'SL' : 'Qty'}</span>
                      <button onClick={() => updateVariant(idx, { qty: Math.max(1, v.qty - 1) })} style={{ width: '28px', height: '28px', borderRadius: '6px', background: 'var(--s1)', border: '1px solid var(--bd)', color: 'var(--t1)', fontSize: '14px', cursor: 'pointer' }}>−</button>
                      <span style={{ fontSize: '14px', fontWeight: 700, color: 'var(--t1)', minWidth: '24px', textAlign: 'center' }}>{v.qty}</span>
                      <button onClick={() => updateVariant(idx, { qty: Math.min(99, v.qty + 1) })} style={{ width: '28px', height: '28px', borderRadius: '6px', background: 'var(--s1)', border: '1px solid var(--bd)', color: 'var(--t1)', fontSize: '14px', cursor: 'pointer' }}>+</button>
                    </div>
                  </div>
                ))}

                {variants.length < 10 && (
                  <button onClick={addVariant} style={{ width: '100%', padding: '10px', borderRadius: '10px', background: 'var(--s1)', border: '1px dashed var(--bd)', color: 'var(--t2)', fontSize: '13px', fontWeight: 600, cursor: 'pointer' }}>
                    + {lang === 'zh' ? '添加商品' : lang === 'vi' ? 'Thêm mặt hàng' : 'Add Item'}
                  </button>
                )}
              </div>
            )}
            {/* IP */}
            <div>
              <label style={{ fontSize: '13px', color: 'var(--t2)', marginBottom: '4px', display: 'block' }}>{tx.sectionIPs || 'IP'}</label>
              <select value={ipSlug} onChange={e => setIpSlug(e.target.value)} style={{ width: '100%', padding: '10px 12px', background: 'var(--s1)', border: '1px solid var(--bd)', borderRadius: '10px', color: 'var(--t1)', fontSize: '16px', outline: 'none', fontFamily: 'inherit', boxSizing: 'border-box' }}>
                <option value="">—</option>
                {(ips || []).map(ip => <option key={ip.slug} value={ip.slug}>{lang === 'zh' ? ip.nameZh || ip.nameEn : lang === 'vi' ? ip.nameVi || ip.nameEn : ip.nameEn}</option>)}
              </select>
            </div>
            {/* Category */}
            <div>
              <label style={{ fontSize: '13px', color: 'var(--t2)', marginBottom: '4px', display: 'block' }}>{tx.sectionCategories || 'Category'}</label>
              <select value={categorySlug} onChange={e => setCategorySlug(e.target.value)} style={{ width: '100%', padding: '10px 12px', background: 'var(--s1)', border: '1px solid var(--bd)', borderRadius: '10px', color: 'var(--t1)', fontSize: '16px', outline: 'none', fontFamily: 'inherit', boxSizing: 'border-box' }}>
                <option value="">—</option>
                {(categories || []).filter(c => !c.parent).map(c => <option key={c.slug} value={c.slug}>{getCatName(c, lang)}</option>)}
              </select>
            </div>
            {/* Fix #2: Condition & Quantity 仅 single 模式显示（combo 模式每个 variant 独立设置） */}
            {postMode === 'single' && (
              <>
                {/* Condition */}
                <div>
                  <label style={{ fontSize: '13px', color: 'var(--t2)', marginBottom: '4px', display: 'block' }}>{tx.condL || 'Condition'}</label>
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    {COND_KEYS.map((cKey) => {
                      const cLabel = getCondLabel(cKey, lang, tx);
                      return (
                        <button key={cKey} onClick={() => setCondKey(cKey)} style={{ padding: '6px 12px', borderRadius: '99px', background: condKey === cKey ? 'var(--pink)' : 'var(--s1)', color: condKey === cKey ? '#fff' : 'var(--t2)', border: '1px solid var(--bd)', fontSize: '12px', cursor: 'pointer' }}>
                          {cLabel}
                        </button>
                      );
                    })}
                  </div>
                </div>
                {/* Quantity */}
                <div>
                  <label style={{ fontSize: '13px', color: 'var(--t2)', marginBottom: '4px', display: 'block' }}>{lang === 'zh' ? '数量' : lang === 'vi' ? 'Số lượng' : 'Quantity'}</label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <button onClick={() => setQty(q => Math.max(1, q - 1))} style={{ width: '36px', height: '36px', borderRadius: '10px', background: 'var(--s1)', border: '1px solid var(--bd)', color: 'var(--t1)', fontSize: '18px', cursor: 'pointer' }}>−</button>
                    <span style={{ fontSize: '16px', fontWeight: 700, color: 'var(--t1)', minWidth: '30px', textAlign: 'center' }}>{qty}</span>
                    <button onClick={() => setQty(q => Math.min(99, q + 1))} style={{ width: '36px', height: '36px', borderRadius: '10px', background: 'var(--s1)', border: '1px solid var(--bd)', color: 'var(--t1)', fontSize: '18px', cursor: 'pointer' }}>+</button>
                  </div>
                </div>
              </>
            )}
            {/* City */}
            <div>
              <label style={{ fontSize: '13px', color: 'var(--t2)', marginBottom: '4px', display: 'block' }}>{tx.cityL || 'City'}</label>
              <select value={city} onChange={e => setCity(e.target.value)} style={{ width: '100%', padding: '10px 12px', background: 'var(--s1)', border: '1px solid var(--bd)', borderRadius: '10px', color: 'var(--t1)', fontSize: '16px', outline: 'none', fontFamily: 'inherit', boxSizing: 'border-box' }}>
                {Object.entries(tx.cities || { 'Other': 'Other' }).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
            {/* Description */}
            <div>
              <label style={{ fontSize: '13px', color: 'var(--t2)', marginBottom: '4px', display: 'block' }}>{tx.descL || 'Description'}</label>
              <textarea value={desc} onChange={e => setDesc(e.target.value.slice(0, 500))} placeholder={tx.descPh || 'Condition, accessories...'} rows={3} style={{ width: '100%', padding: '10px 12px', background: 'var(--s1)', border: '1px solid var(--bd)', borderRadius: '10px', color: 'var(--t1)', fontSize: '16px', outline: 'none', fontFamily: 'inherit', resize: 'none', boxSizing: 'border-box' }} />
            </div>
            {/* Tags */}
            <div>
              <label style={{ fontSize: '13px', color: 'var(--t2)', marginBottom: '4px', display: 'block' }}>{tx.tagL || 'Tags'}</label>
              <div style={{ display: 'flex', gap: '6px' }}>
                <input value={tagInput} onChange={e => setTagInput(e.target.value.slice(0, 20))} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addTag(); } }} placeholder={tx.tagPh || 'Type and press Enter'} style={{ flex: 1, padding: '8px 12px', background: 'var(--s1)', border: '1px solid var(--bd)', borderRadius: '10px', color: 'var(--t1)', fontSize: '16px', outline: 'none', fontFamily: 'inherit' }} />
                <button onClick={addTag} style={{ padding: '0 12px', borderRadius: '10px', background: 'var(--s2)', border: 'none', color: 'var(--t1)', fontSize: '14px', cursor: 'pointer' }}>+</button>
              </div>
              {tags.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '6px' }}>
                  {tags.map((t, i) => (
                    <span key={i} style={{ fontSize: '12px', padding: '3px 8px', borderRadius: '99px', background: 'var(--s2)', color: 'var(--t2)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                      {t}
                      <button onClick={() => setTags(prev => prev.filter((_, idx) => idx !== i))} style={{ background: 'none', border: 'none', color: 'var(--t3)', cursor: 'pointer', fontSize: '14px', lineHeight: 1 }}>×</button>
                    </span>
                  ))}
                </div>
              )}
            </div>
            {/* Error */}
            {error && <div style={{ padding: '8px 12px', background: 'rgba(255,80,80,0.1)', borderRadius: '8px', color: '#ff5050', fontSize: '13px' }}>{error}</div>}
          </div>
        )}

        {/* Step 2: Preview */}
        {step === 2 && (() => {
          // Fix #2: 支持两种模式预览
          let previewFormattedPrice, previewCond, previewQty;
          if (postMode === 'single') {
            const previewPriceStr = String(price).replace(/[^0-9.]/g, '');
            previewFormattedPrice = currency === 0 ? `${previewPriceStr} ${currSymbol}` : `${currSymbol}${previewPriceStr}`;
            previewCond = getCondLabel(condKey, lang, tx);
            previewQty = qty;
          } else {
            // combo 模式：取第一个商品的价格/成色/数量，同时显示商品总数
            const first = variants[0];
            const previewPriceStr = String(first.price).replace(/[^0-9.]/g, '');
            previewFormattedPrice = currency === 0 ? `${previewPriceStr} ${currSymbol}` : `${currSymbol}${previewPriceStr}`;
            previewCond = getCondLabel(first.condKey, lang, tx);
            previewQty = first.qty;
          }
          return (
          <div>
            {/* Preview card */}
            <div style={{ background: 'var(--s1)', borderRadius: '12px', overflow: 'hidden', marginBottom: '12px' }}>
              {validImages[0] ? (
                <img src={validImages[0].url} alt="cover" style={{ width: '100%', maxHeight: '300px', objectFit: 'cover' }} />
              ) : (
                <div style={{ width: '100%', height: '180px', background: 'linear-gradient(135deg, #3b3b4f, #2a2a3a)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--t3)', fontSize: '13px' }}>
                  {lang === 'zh' ? '未上传图片，将使用渐变背景' : lang === 'vi' ? 'Chưa tải ảnh lên, sẽ dùng nền gradient' : 'No image uploaded, gradient background will be used'}
                </div>
              )}
              <div style={{ padding: '14px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
                  <span style={{ fontSize: '10px', color: 'var(--pink)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>{previewCond}</span>
                  {postMode === 'combo' && (
                    <span style={{ fontSize: '10px', padding: '1px 6px', borderRadius: '4px', background: 'rgba(255,0,144,0.2)', color: 'var(--pink)', fontWeight: 700 }}>
                      {lang === 'zh' ? '套餐' : 'COMBO'}
                    </span>
                  )}
                </div>
                <h3 style={{ fontSize: '16px', fontWeight: 700, color: 'var(--t1)', margin: '0 0 6px', whiteSpace: 'pre-wrap' }}>{title.trim()}</h3>
                <div style={{ fontSize: '22px', fontWeight: 800, color: 'var(--pink)', marginBottom: '8px' }}>
                  {previewFormattedPrice}
                </div>
                {desc && <p style={{ fontSize: '14px', color: 'var(--t2)', lineHeight: 1.5, margin: '0 0 8px', whiteSpace: 'pre-wrap' }}>{desc}</p>}
                <div style={{ fontSize: '12px', color: 'var(--t3)', marginBottom: '8px' }}>
                  {postMode === 'single'
                    ? (lang === 'zh' ? `数量: ${previewQty}` : lang === 'vi' ? `Số lượng: ${previewQty}` : `Qty: ${previewQty}`)
                    : (lang === 'zh' ? `${variants.length} 件商品` : `${variants.length} items`)}
                  {city && city !== 'Other' && ` · ${city}`}
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                  {tags.map((t, i) => <span key={i} style={{ fontSize: '11px', padding: '2px 8px', borderRadius: '99px', background: 'var(--s2)', color: 'var(--t2)' }}>{t}</span>)}
                </div>
              </div>
            </div>

            {/* Fix #2: Combo 模式显示所有商品列表 */}
            {postMode === 'combo' && variants.length > 0 && (
              <div style={{ background: 'var(--s1)', borderRadius: '12px', padding: '12px', marginBottom: '12px' }}>
              <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--t1)', marginBottom: '10px' }}>
                {lang === 'zh' ? '包含商品' : lang === 'vi' ? 'Sản phẩm' : 'Items'}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {variants.map((v, i) => {
                  const vPriceStr = String(v.price).replace(/[^0-9.]/g, '');
                  const vFmt = currency === 0 ? `${vPriceStr}${currSymbol}` : `${currSymbol}${vPriceStr}`;
                  return (
                    <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 10px', background: 'var(--s2)', borderRadius: '8px' }}>
                      <div style={{ flex: 1, minWidth: 0, marginRight: '8px' }}>
                        <div style={{ fontSize: '13px', color: 'var(--t1)', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{v.name || '—'}</div>
                        <div style={{ fontSize: '11px', color: 'var(--t3)' }}>{getCondLabel(v.condKey, lang, tx)} · {lang === 'zh' ? `x${v.qty}` : `x${v.qty}`}</div>
                      </div>
                      <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--pink)' }}>{vFmt}</div>
                    </div>
                  );
                })}
              </div>
            </div>
            )}

            {error && <div style={{ padding: '8px 12px', background: 'rgba(255,80,80,0.1)', borderRadius: '8px', color: '#ff5050', fontSize: '13px', marginBottom: '12px' }}>{error}</div>}
          </div>
          );
        })()}
      </div>

      {/* Fix Bug-P1-006: 底部固定按钮栏，随软键盘自动上移 */}
      <div style={{
        position: 'fixed',
        left: 0,
        right: 0,
        bottom: keyboardOffset,
        padding: '12px 16px',
        paddingBottom: `calc(12px + ${keyboardOffset > 0 ? 0 : 'env(safe-area-inset-bottom, 0px)'} )`,
        background: 'var(--bg)',
        borderTop: '1px solid rgba(255,255,255,0.06)',
        display: 'flex',
        gap: '8px',
        zIndex: 100,
        transition: 'bottom 0.15s ease-out',
      }}>
        {step === 0 && (
          <button onClick={() => setStep(1)}
            style={{ flex: 1, padding: '14px', borderRadius: '12px', background: 'var(--pink)', border: 'none', color: '#fff', fontSize: '15px', fontWeight: 700, cursor: 'pointer' }}>
            {tx.next || 'Next'}
          </button>
        )}
        {step === 1 && (
          <>
            <button onClick={() => setStep(0)} style={{ flex: 1, padding: '14px', borderRadius: '12px', background: 'var(--s2)', border: 'none', color: 'var(--t1)', fontSize: '15px', fontWeight: 600, cursor: 'pointer' }}>{tx.back2 || 'Back'}</button>
            <button onClick={() => setStep(2)} disabled={!canProceed} style={{ flex: 2, padding: '14px', borderRadius: '12px', background: canProceed ? 'var(--pink)' : 'var(--s2)', border: 'none', color: canProceed ? '#fff' : 'var(--t3)', fontSize: '15px', fontWeight: 700, cursor: canProceed ? 'pointer' : 'default' }}>{tx.previewT || 'Preview'}</button>
          </>
        )}
        {step === 2 && (
          <>
            <button onClick={() => setStep(1)} style={{ flex: 1, padding: '14px', borderRadius: '12px', background: 'var(--s2)', border: 'none', color: 'var(--t1)', fontSize: '15px', fontWeight: 600, cursor: 'pointer' }}>{tx.back2 || 'Back'}</button>
            <button onClick={handleSubmit} disabled={submitting} style={{ flex: 2, padding: '14px', borderRadius: '12px', background: 'var(--pink)', border: 'none', color: '#fff', fontSize: '15px', fontWeight: 700, cursor: submitting ? 'default' : 'pointer', opacity: submitting ? 0.6 : 1 }}>
              {submitting ? '...' : (tx.submitBtn || 'Publish')}
            </button>
          </>
        )}
      </div>

      <ImageEditor
        open={editingImgIndex !== null}
        imageFile={images[editingImgIndex]?.file}
        onSave={handleSaveEdit}
        onClose={() => setEditingImgIndex(null)}
        tx={tx}
      />
    </div>
  );
}
