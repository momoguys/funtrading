import { useState, useRef, useCallback, useEffect } from 'react';
import { api } from '../utils/api';
import { useAuth } from '../utils/AuthContext';
import { resizeImage } from '../utils/resizeImage';
import { COND_CMAP } from '../i18n';

const GLM_API_URL = 'https://open.bigmodel.cn/api/paas/v4/chat/completions';
const GLM_API_KEY = 'f6f7e592d1ba4b82ba1b9e5629e9f87b.34sLji0wQWG0rf1N';
const GLM_MODEL = 'glm-4-flash-250414';

// 通用的 GLM 调用工具
async function callGLMRaw(systemPrompt, userPrompt, temperature = 0.3, maxTokens = 1500) {
  const body = {
    model: GLM_MODEL,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
    temperature,
    max_tokens: maxTokens,
  };
  const res = await fetch(GLM_API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${GLM_API_KEY}`,
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`GLM API error ${res.status}: ${errText.slice(0, 200)}`);
  }
  const data = await res.json();
  const content = data?.choices?.[0]?.message?.content || '';
  if (!content) throw new Error('GLM 返回内容为空');
  return content;
}

function parseJSONResponse(content) {
  let cleaned = content.trim();
  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/, '').replace(/\s*```$/, '');
  }
  try {
    return JSON.parse(cleaned);
  } catch (e) {
    const match = cleaned.match(/\{[\s\S]*\}/);
    if (match) {
      try { return JSON.parse(match[0]); } catch {}
    }
    throw new Error('GLM 返回的内容无法解析为 JSON');
  }
}

// 阶段1: 识别并提取商品字段（支持单商品/多商品 combo）
async function callGLMExtract(userText, imageCount, { categories, ips, tagDefs, lang }) {
  const ipList = (ips || []).slice(0, 60).map(ip =>
    `${ip.slug} (${[ip.nameZh, ip.nameEn, ip.nameVi].filter(Boolean).join('/')})`
  ).join(', ');
  const catList = (categories || []).slice(0, 60).map(c =>
    `${c.slug} (${c.nameZh || c.nameEn || c.slug})`
  ).join(', ');
  const tagList = (tagDefs || []).slice(0, 30).map(t =>
    `${t.nameEn} (${t.nameZh || t.slug})`
  ).join(', ');
  const condList = Object.keys(COND_CMAP).join(', ');

  const cityOptions = 'Taipei, Ho Chi Minh City, Hanoi, Bangkok, Tokyo, Seoul, Manila, Jakarta, Singapore, Kuala Lumpur, Other';

  const systemPrompt = `你是一个商品发布助手。根据用户描述${imageCount > 0 ? '和图片' : ''}，智能识别商品数量并提取字段。

如果描述中提到多个独立商品（如"3件"、"包含A和B"、"和"、"另外"等），mode设为"batch"并在products中列出每个商品；否则mode设为"single"。

严格返回 JSON（不要包含 markdown 代码块标记）：
{
  "mode": "single" 或 "batch",
  "ipSlug": "从以下列表选择最匹配的IP slug，若无则留空：${ipList}",
  "categorySlug": "从以下列表选择最匹配的分类 slug，若无则留空：${catList}",
  "city": "从以下城市选项中选择一个英文城市名：${cityOptions}。如果不确定或未提及城市，必须使用 'Other'。绝对不能返回中文字符。",
  "tags": ["标签1", "标签2"],
  "products": [
    {
      "index": 0,
      "title": "商品标题（简洁有力，不超过50字）",
      "desc": "商品描述（原始描述，保持真实）",
      "price": "价格数字字符串（如 '150000'），不要货币符号",
      "condKey": "必须是以下之一：${condList}",
      "qty": 1
    }
  ]
}

规则：
1. price 必须是纯数字字符串
2. condKey 必须从给定列表中选择
3. tags 最多5个，从以下列表选择最相关的英文名称：${tagList}
4. 多商品时，products数组必须有2个或更多商品
5. 只返回 JSON，不要其他文字`;

  const userPrompt = `用户输入：${userText}

请识别商品数量并提取字段，返回 JSON。`;

  const content = await callGLMRaw(systemPrompt, userPrompt, 0.3, 1500);
  return parseJSONResponse(content);
}

// 阶段2: 对每个商品的 description 进行润色
async function callGLMPolish(products, { lang }) {
  if (!products || products.length === 0) return products;

  const langHint = lang === 'zh'
    ? '用中文写作，语气亲切专业，适合二手交易平台'
    : lang === 'vi'
    ? 'Viết bằng tiếng Việt, giọng điệu thân thiện và chuyên nghiệp, phù hợp với sàn thương mại'
    : 'Write in English, tone friendly and professional, suitable for second-hand marketplace';

  // 构建输入：每个商品的 title 和原始 desc
  const itemsInput = products.map((p, i) => `商品${i + 1}:
标题: ${p.title || ''}
原始描述: ${p.desc || '(无)'}
状态: ${p.condKey || 'other'}
价格: ${p.price || ''}`).join('\n\n');

  const systemPrompt = `你是一个专业的商品文案编辑。对每个商品的描述进行润色优化：

1. 使其更吸引人、更专业
2. 补充合理的细节但不虚构事实
3. ${langHint}
4. 每条描述控制在 30-150 字
5. 对商品状态、新旧程度进行合适的措辞

返回 JSON 格式：
[
  { "index": 0, "polishedDesc": "润色后的描述" },
  ...
]

只返回 JSON，不要其他文字。`;

  const userPrompt = `以下是需要润色的商品列表：

${itemsInput}

请为每个商品返回润色后的描述。`;

  const content = await callGLMRaw(systemPrompt, userPrompt, 0.6, 2000);
  const polished = parseJSONResponse(content);

  // 将润色结果合并回 products
  if (Array.isArray(polished)) {
    return products.map((p, i) => {
      const item = polished.find(x => x.index === i) || polished[i];
      return {
        ...p,
        desc: item?.polishedDesc || p.desc,
      };
    });
  }
  return products;
}

export default function AIInputModal({ open, onClose, lang, tx, categories, ips, tagDefs, onPosted }) {
  const { user } = useAuth();
  const [step, setStep] = useState('input'); // 'input' | 'extracting' | 'polishing' | 'review' | 'posting' | 'done' | 'error'
  const [userText, setUserText] = useState('');
  const [imgs, setImgs] = useState([]);
  const [result, setResult] = useState(null); // { mode, ipSlug, categorySlug, city, tags, products }
  const [errorMsg, setErrorMsg] = useState('');
  const [createdItem, setCreatedItem] = useState(null);
  const [createdItems, setCreatedItems] = useState([]);
  const [processMsg, setProcessMsg] = useState('');
  const fileInputRef = useRef();
  const previewUrlsRef = useRef([]);

  useEffect(() => {
    return () => {
      previewUrlsRef.current.forEach(url => URL.revokeObjectURL(url));
      previewUrlsRef.current = [];
    };
  }, []);

  useEffect(() => {
    if (open) {
      setStep('input');
      setUserText('');
      setImgs([]);
      setResult(null);
      setErrorMsg('');
      setCreatedItem(null);
      setCreatedItems([]);
      setProcessMsg('');
    }
  }, [open]);

  const handleAddImages = useCallback(async (files) => {
    const imgFiles = Array.from(files).filter(f => f.type.startsWith('image/'));
    const remaining = 12 - imgs.length;
    const toAdd = imgFiles.slice(0, remaining);
    if (toAdd.length === 0) return;
    const newImgs = [];
    for (const file of toAdd) {
      try {
        const resized = await resizeImage(file);
        const preview = URL.createObjectURL(resized);
        previewUrlsRef.current.push(preview);
        newImgs.push({ file: resized, preview });
      } catch (e) {
        const preview = URL.createObjectURL(file);
        previewUrlsRef.current.push(preview);
        newImgs.push({ file, preview });
      }
    }
    setImgs(prev => [...prev, ...newImgs]);
  }, [imgs.length]);

  const handleRemoveImage = useCallback((idx) => {
    setImgs(prev => {
      const removed = prev[idx];
      if (removed?.preview) {
        const urlIdx = previewUrlsRef.current.indexOf(removed.preview);
        if (urlIdx >= 0) {
          URL.revokeObjectURL(removed.preview);
          previewUrlsRef.current.splice(urlIdx, 1);
        }
      }
      return prev.filter((_, i) => i !== idx);
    });
  }, []);

  const handleAnalyze = useCallback(async () => {
    if (!userText.trim() && imgs.length === 0) {
      setErrorMsg(lang === 'zh' ? '请输入文字或上传图片' : lang === 'vi' ? 'Vui lòng nhập văn bản hoặc tải ảnh' : 'Please enter text or upload images');
      return;
    }
    if (!user) {
      setErrorMsg(tx?.loginNav || 'Please login first');
      return;
    }

    setStep('extracting');
    setErrorMsg('');
    setProcessMsg(lang === 'zh' ? 'AI 正在识别商品信息...' : lang === 'vi' ? 'AI đang nhận diện thông tin...' : 'AI is extracting item info...');

    try {
      // 阶段1: 字段提取
      let extracted = await callGLMExtract(userText, imgs.length, { categories, ips, tagDefs, lang });

      // 数据校验与修复
      if (!extracted.products || !Array.isArray(extracted.products) || extracted.products.length === 0) {
        extracted.products = [{
          index: 0,
          title: extracted.title || 'Untitled',
          desc: extracted.desc || '',
          price: extracted.price || '',
          condKey: extracted.condKey || 'other',
          qty: extracted.qty || 1,
        }];
        extracted.mode = 'single';
      }
      if (extracted.products.length > 1 && extracted.mode !== 'batch') {
        extracted.mode = 'batch';
      }
      if (extracted.products.length === 1 && extracted.mode !== 'single') {
        extracted.mode = 'single';
      }

      // Ensure city is English-only; fallback to 'Other' if it contains non-ASCII characters
      const rawCity = extracted.city || '';
      const hasNonAscii = /[^\x00-\x7F]/.test(rawCity);
      extracted.city = (!hasNonAscii && rawCity) ? rawCity : 'Other';

      // 阶段2: 描述润色
      setStep('polishing');
      setProcessMsg(lang === 'zh' ? 'AI 正在润色商品描述...' : lang === 'vi' ? 'AI đang chỉnh sửa mô tả...' : 'AI is polishing descriptions...');

      const polishedProducts = await callGLMPolish(extracted.products, { lang });

      setResult({
        ...extracted,
        products: polishedProducts,
      });
      setStep('review');
    } catch (e) {
      console.error('AI analysis failed:', e);
      setErrorMsg(e.message || 'AI 分析失败');
      setStep('error');
    }
  }, [userText, imgs.length, user, categories, ips, tagDefs, lang, tx]);

  // 共享字段更新
  const updateShared = useCallback((key, value) => {
    setResult(prev => prev ? { ...prev, [key]: value } : prev);
  }, []);

  // 商品字段更新
  const updateProduct = useCallback((idx, key, value) => {
    setResult(prev => {
      if (!prev) return prev;
      const newProducts = [...prev.products];
      newProducts[idx] = { ...newProducts[idx], [key]: value };
      return { ...prev, products: newProducts };
    });
  }, []);

  const addProduct = useCallback(() => {
    setResult(prev => {
      if (!prev) return prev;
      const newProducts = [
        ...prev.products,
        { index: prev.products.length, title: '', desc: '', price: '', condKey: 'other', qty: 1 },
      ];
      return {
        ...prev,
        products: newProducts,
        mode: newProducts.length > 1 ? 'batch' : 'single',
      };
    });
  }, []);

  const removeProduct = useCallback((idx) => {
    setResult(prev => {
      if (!prev || prev.products.length <= 1) return prev;
      const newProducts = prev.products.filter((_, i) => i !== idx).map((p, i) => ({ ...p, index: i }));
      return {
        ...prev,
        products: newProducts,
        mode: newProducts.length > 1 ? 'batch' : 'single',
      };
    });
  }, []);

  const handlePost = useCallback(async () => {
    if (!user) {
      setErrorMsg(tx?.loginNav || 'Please login first');
      return;
    }
    if (!result || !result.products || result.products.length === 0) {
      setErrorMsg(lang === 'zh' ? '没有商品数据' : lang === 'vi' ? 'Không có dữ liệu sản phẩm' : 'No product data');
      return;
    }
    // 校验
    for (let i = 0; i < result.products.length; i++) {
      const p = result.products[i];
      if (!p.title || !p.title.trim()) {
        setErrorMsg((lang === 'zh' ? `商品${i + 1}标题不能为空` : lang === 'vi' ? `Tiêu đề sản phẩm ${i + 1} không được trống` : `Product ${i + 1} title required`));
        return;
      }
      if (i === 0 && (!p.price || !p.price.trim())) {
        setErrorMsg(lang === 'zh' ? '第一个商品价格不能为空' : lang === 'vi' ? 'Giá sản phẩm đầu tiên không được trống' : 'First product price required');
        return;
      }
    }

    setStep('posting');
    setErrorMsg('');

    try {
      const isBatch = result.mode === 'batch' && result.products.length > 1;
      const G = ['#1c1c1e', '#2a2a2e'];

      const p0 = result.products[0];
      const p0Labels = COND_CMAP[p0.condKey] || COND_CMAP.other || {};
      const p0Label = lang === 'zh' ? p0Labels.label_zh : lang === 'vi' ? p0Labels.label_vi : p0Labels.label_en || p0.condKey;

      const p0Price = String(p0.price || '').replace(/[^\d.]/g, '');
      const p0Curr = 0;
      const p0CurrSymbol = (tx?.curr?.[p0Curr]) || '₫';

      const tagNames = Array.isArray(result.tags) ? result.tags : [];
      const selectedTagSlugs = (tagDefs || [])
        .filter(td => tagNames.includes(td.nameEn) || tagNames.includes(td.nameZh) || (td.synonyms || []).some(s => tagNames.includes(s)))
        .map(td => td.slug);

      const allVariants = result.products.map((v) => {
        const vcLabels = COND_CMAP[v.condKey] || COND_CMAP.other || {};
        const vcLabel = lang === 'zh' ? vcLabels.label_zh : lang === 'vi' ? vcLabels.label_vi : vcLabels.label_en || v.condKey;
        const vPrice = String(v.price || '').replace(/[^\d.]/g, '');
        return {
          name: (v.title || '').trim(),
          price: `${vPrice} ${(tx?.curr?.[0]) || '₫'}`,
          currency: (tx?.curr?.[0]) || '₫',
          priceValue: parseFloat(vPrice) || 0,
          desc: v.desc || '',
          tags: [],
          condition: vcLabel,
          conditionKey: v.condKey || 'other',
          tagSlugs: [],
        };
      });

      const payload = {
        type: result.categorySlug || 'other',
        categorySlug: result.categorySlug || 'other',
        ipSlug: result.ipSlug || '__other__',
        characterSlug: '',
        officiality: 'official',
        series: '',
        character: '',
        title: (p0.title || '').trim(),
        desc: p0.desc || '',
        tags: tagNames,
        condition: p0Label,
        conditionKey: p0.condKey || 'other',
        price: `${p0Price} ${p0CurrSymbol}`,
        currency: p0CurrSymbol,
        priceValue: parseFloat(p0Price) || 0,
        delivery: tx?.ship?.[0] || '',
        quantity: parseInt(p0.qty, 10) || 1,
        gradient: G,
        tagSlugs: selectedTagSlugs,
        city: result.city || 'Other',
        address: '',
        payMethod: null,
        mode: isBatch ? 'batch' : 'single',
        batch: isBatch ? allVariants : undefined,
      };

      const data = await api.createItem(payload);
      const newItems = isBatch ? (data.items || []) : [data.item];
      setCreatedItems(newItems);
      if (newItems[0]) setCreatedItem(newItems[0]);

      // 上传图片到所有创建的商品
      if (imgs.length > 0) {
        for (const item of newItems) {
          if (!item || !item.id) continue;
          for (let i = 0; i < imgs.length; i++) {
            try { await api.uploadItemImage(item.id, imgs[i].file || imgs[i]); } catch (e) { console.error('Image upload failed:', e); }
          }
        }
      }

      setStep('done');
      if (onPosted && newItems[0]) onPosted(newItems[0]);
    } catch (e) {
      console.error('Post failed:', e);
      setErrorMsg(e.message || '发布失败');
      setStep('error');
    }
  }, [user, result, imgs, tagDefs, tx, lang, onPosted]);

  const handleClose = useCallback(() => {
    previewUrlsRef.current.forEach(url => URL.revokeObjectURL(url));
    previewUrlsRef.current = [];
    setImgs([]);
    onClose();
  }, [onClose]);

  if (!open) return null;

  const t = {
    title: lang === 'zh' ? 'AI 智能发布' : lang === 'vi' ? 'Đăng tin AI' : 'AI Smart Post',
    subtitle: lang === 'zh' ? '上传图片和描述，AI 自动整理字段' : lang === 'vi' ? 'Tải ảnh và mô tả, AI tự động điền' : 'Upload images & description, AI fills fields',
    textLabel: lang === 'zh' ? '商品描述' : lang === 'vi' ? 'Mô tả sản phẩm' : 'Item Description',
    textPh: lang === 'zh' ? '例如：初音未来公仔，全新未拆，售价150000越南盾，台北面交。另外还有一张海报90000和一组徽章50000' : lang === 'vi' ? 'VD: Móc khóa Hatsune Miku, mới, 150000đ, gặp tại Hà Nội. Cũng có poster 90000đ và bộ huy hiệu 50000đ' : 'e.g. Hatsune Miku figure brand new 150000 VND meetup Taipei. Also a poster 90000 and badge set 50000',
    uploadBtn: lang === 'zh' ? '上传图片' : lang === 'vi' ? 'Tải ảnh' : 'Upload Images',
    analyzeBtn: lang === 'zh' ? 'AI 分析并润色' : lang === 'vi' ? 'Phân tích & chỉnh sửa AI' : 'Analyze & Polish with AI',
    reviewTitle: lang === 'zh' ? '确认信息' : lang === 'vi' ? 'Xác nhận thông tin' : 'Review Information',
    postBtn: lang === 'zh' ? '确认发布' : lang === 'vi' ? 'Xác nhận đăng' : 'Confirm & Post',
    posting: lang === 'zh' ? '发布中...' : lang === 'vi' ? 'Đang đăng...' : 'Posting...',
    done: lang === 'zh' ? '发布成功！' : lang === 'vi' ? 'Đăng thành công!' : 'Posted Successfully!',
    retry: lang === 'zh' ? '重试' : lang === 'vi' ? 'Thử lại' : 'Retry',
    close: lang === 'zh' ? '关闭' : lang === 'vi' ? 'Đóng' : 'Close',
    viewItem: lang === 'zh' ? '查看商品' : lang === 'vi' ? 'Xem sản phẩm' : 'View Item',
    back: lang === 'zh' ? '返回编辑' : lang === 'vi' ? 'Quay lại' : 'Back',
    sharedHint: lang === 'zh' ? '共享字段（所有商品共用）' : lang === 'vi' ? 'Trường chung (áp dụng cho tất cả sản phẩm)' : 'Shared fields (applied to all products)',
    productN: lang === 'zh' ? '商品' : lang === 'vi' ? 'Sản phẩm' : 'Product',
    addProduct: lang === 'zh' ? '+ 添加商品' : lang === 'vi' ? '+ Thêm sản phẩm' : '+ Add Product',
    removeProduct: lang === 'zh' ? '删除' : lang === 'vi' ? 'Xóa' : 'Remove',
    comboHint: lang === 'zh' ? '组合商品模式 · 一起发布' : lang === 'vi' ? 'Chế độ combo · Đăng cùng lúc' : 'Combo mode · Post together',
    singleHint: lang === 'zh' ? '单商品模式' : lang === 'vi' ? 'Chế độ đơn' : 'Single mode',
    titleLabel: lang === 'zh' ? '标题' : lang === 'vi' ? 'Tiêu đề' : 'Title',
    descLabel: lang === 'zh' ? '描述' : lang === 'vi' ? 'Mô tả' : 'Description',
    priceLabel: lang === 'zh' ? '价格' : lang === 'vi' ? 'Giá' : 'Price',
    condLabel: lang === 'zh' ? '状态' : lang === 'vi' ? 'Tình trạng' : 'Condition',
    qtyLabel: lang === 'zh' ? '数量' : lang === 'vi' ? 'Số lượng' : 'Quantity',
    ipLabel: lang === 'zh' ? 'IP' : 'IP',
    catLabel: lang === 'zh' ? '分类' : lang === 'vi' ? 'Danh mục' : 'Category',
    tagsLabel: lang === 'zh' ? '标签（逗号分隔）' : lang === 'vi' ? 'Tags (phẩy)' : 'Tags (comma separated)',
    cityLabel: lang === 'zh' ? '城市' : lang === 'vi' ? 'Thành phố' : 'City',
  };

  const renderSpinner = (msg) => (
    <div style={{ padding: '48px 20px', textAlign: 'center' }}>
      <div style={{
        width: '48px', height: '48px', borderRadius: '50%',
        border: '3px solid rgba(234,51,142,0.15)',
        borderTopColor: 'var(--pink)',
        margin: '0 auto 16px',
        animation: 'spin 0.8s linear infinite',
      }} />
      <div style={{ fontSize: '13px', fontWeight: '700', color: 'var(--t1)', marginBottom: '4px' }}>{msg}</div>
      <div style={{ fontSize: '10.5px', color: 'var(--t3)' }}>GLM-4-Flash</div>
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );

  return (
    <div
      onClick={handleClose}
      style={{
        position: 'fixed', inset: 0, zIndex: 9999,
        background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(6px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: '16px',
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: 'var(--s1)', borderRadius: '16px',
          width: '100%', maxWidth: '640px', maxHeight: '90vh', overflow: 'auto',
          border: '1px solid rgba(234,51,142,0.25)',
          boxShadow: '0 24px 64px rgba(0,0,0,0.6), 0 0 40px rgba(234,51,142,0.08)',
        }}
      >
        {/* Header */}
        <div style={{
          padding: '16px 20px', borderBottom: '1px solid var(--bd)',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          position: 'sticky', top: 0, background: 'var(--s1)', zIndex: 2,
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{
              width: '34px', height: '34px', borderRadius: '8px',
              background: 'linear-gradient(135deg, rgba(234,51,142,0.22), rgba(234,51,142,0.06))',
              border: '1px solid rgba(234,51,142,0.35)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: '16px',
            }}>✨</div>
            <div>
              <div style={{ fontSize: '15px', fontWeight: '800', color: 'var(--t1)' }}>{t.title}</div>
              <div style={{ fontSize: '10.5px', color: 'var(--t3)' }}>{t.subtitle}</div>
            </div>
          </div>
          <button
            onClick={handleClose}
            style={{
              width: '28px', height: '28px', borderRadius: '50%',
              background: 'transparent', border: '1px solid var(--bd)',
              color: 'var(--t3)', cursor: 'pointer', fontSize: '14px',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}
          >✕</button>
        </div>

        {/* Content */}
        <div style={{ padding: '20px' }}>
          {/* INPUT STEP */}
          {step === 'input' && (
            <div>
              <div style={{ marginBottom: '16px' }}>
                <div style={{ fontSize: '12px', fontWeight: '700', color: 'var(--t2)', marginBottom: '8px' }}>
                  {t.uploadBtn} <span style={{ color: 'var(--t3)', fontWeight: '500' }}>({imgs.length}/12)</span>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                  {imgs.map((img, idx) => (
                    <div key={idx} style={{ position: 'relative', width: '68px', height: '68px', borderRadius: '8px', overflow: 'hidden', border: '1px solid var(--bd)' }}>
                      <img src={img.preview} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      <button
                        onClick={() => handleRemoveImage(idx)}
                        style={{
                          position: 'absolute', top: '2px', right: '2px',
                          width: '18px', height: '18px', borderRadius: '50%',
                          background: 'rgba(0,0,0,0.7)', color: '#fff',
                          border: 'none', cursor: 'pointer', fontSize: '10px',
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                        }}
                      >✕</button>
                    </div>
                  ))}
                  {imgs.length < 12 && (
                    <button
                      onClick={() => fileInputRef.current?.click()}
                      style={{
                        width: '68px', height: '68px', borderRadius: '8px',
                        background: 'var(--s2)', border: '1.5px dashed rgba(234,51,142,0.3)',
                        color: 'var(--t3)', cursor: 'pointer', fontSize: '22px',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        transition: 'all 0.15s',
                      }}
                      onMouseEnter={(e) => { e.currentTarget.style.borderColor = 'rgba(234,51,142,0.6)'; e.currentTarget.style.color = 'var(--pink)'; }}
                      onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'rgba(234,51,142,0.3)'; e.currentTarget.style.color = 'var(--t3)'; }}
                    >+</button>
                  )}
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  style={{ display: 'none' }}
                  onChange={(e) => { handleAddImages(e.target.files); e.target.value = ''; }}
                />
              </div>

              <div style={{ marginBottom: '16px' }}>
                <div style={{ fontSize: '12px', fontWeight: '700', color: 'var(--t2)', marginBottom: '8px' }}>{t.textLabel}</div>
                <textarea
                  value={userText}
                  onChange={(e) => setUserText(e.target.value)}
                  placeholder={t.textPh}
                  rows={5}
                  style={{
                    width: '100%', padding: '12px 14px', boxSizing: 'border-box',
                    background: 'var(--s2)', border: '1.5px solid var(--bd)',
                    borderRadius: '10px', color: 'var(--t1)', fontSize: '13px',
                    fontFamily: 'inherit', resize: 'vertical', outline: 'none',
                    transition: 'border-color 0.2s',
                  }}
                  onFocus={(e) => { e.currentTarget.style.borderColor = 'rgba(234,51,142,0.5)'; }}
                  onBlur={(e) => { e.currentTarget.style.borderColor = 'var(--bd)'; }}
                />
              </div>

              {errorMsg && (
                <div style={{ padding: '10px 12px', marginBottom: '12px', background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', borderRadius: '8px', fontSize: '12px', color: '#f87171' }}>
                  {errorMsg}
                </div>
              )}

              <button
                onClick={handleAnalyze}
                style={{
                  width: '100%', padding: '13px',
                  background: 'linear-gradient(135deg, rgba(234,51,142,0.9), rgba(234,51,142,0.7))',
                  border: 'none', borderRadius: '10px',
                  color: '#fff', fontSize: '13px', fontWeight: '700',
                  cursor: 'pointer', transition: 'all 0.2s',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
                }}
                onMouseEnter={(e) => { e.currentTarget.style.transform = 'translateY(-1px)'; e.currentTarget.style.boxShadow = '0 8px 20px rgba(234,51,142,0.3)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.transform = 'translateY(0)'; e.currentTarget.style.boxShadow = 'none'; }}
              >
                <span>✨</span> {t.analyzeBtn}
              </button>
            </div>
          )}

          {/* EXTRACTING STEP */}
          {step === 'extracting' && renderSpinner(processMsg)}

          {/* POLISHING STEP */}
          {step === 'polishing' && renderSpinner(processMsg)}

          {/* REVIEW STEP */}
          {step === 'review' && result && (
            <div>
              {/* 模式提示 */}
              <div style={{
                padding: '10px 12px', marginBottom: '14px',
                background: result.mode === 'batch' ? 'rgba(234,51,142,0.1)' : 'rgba(100,180,255,0.08)',
                border: `1px solid ${result.mode === 'batch' ? 'rgba(234,51,142,0.25)' : 'rgba(100,180,255,0.2)'}`,
                borderRadius: '8px', fontSize: '11px',
                color: result.mode === 'batch' ? 'var(--pink)' : '#7fb8ff',
                fontWeight: '700',
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              }}>
                <span>{result.mode === 'batch' ? `${t.comboHint} · ${result.products.length} items` : `${t.singleHint}`}</span>
                <span style={{ fontSize: '10px', opacity: 0.7 }}>
                  {lang === 'zh' ? '✨ 描述已 AI 润色' : lang === 'vi' ? '✨ Mô tả đã được AI chỉnh sửa' : '✨ Descriptions AI-polished'}
                </span>
              </div>

              {/* 共享字段 */}
              <div style={{ marginBottom: '18px' }}>
                <div style={{ fontSize: '11px', fontWeight: '700', color: 'var(--t2)', marginBottom: '10px', letterSpacing: '0.5px' }}>
                  {t.sharedHint}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '10px' }}>
                  <FieldSelect
                    label={t.ipLabel}
                    value={result.ipSlug || ''}
                    onChange={(v) => updateShared('ipSlug', v)}
                    options={(ips || []).map(ip => ({
                      value: ip.slug,
                      label: lang === 'zh' ? (ip.nameZh || ip.nameEn || ip.slug) : (ip.nameEn || ip.slug),
                    }))}
                  />
                  <FieldSelect
                    label={t.catLabel}
                    value={result.categorySlug || ''}
                    onChange={(v) => updateShared('categorySlug', v)}
                    options={(categories || []).map(c => ({
                      value: c.slug,
                      label: lang === 'zh' ? (c.nameZh || c.nameEn || c.slug) : (c.nameEn || c.slug),
                    }))}
                  />
                </div>

                <FieldInput
                  label={t.cityLabel}
                  value={result.city || ''}
                  onChange={(v) => updateShared('city', v)}
                />

                <FieldInput
                  label={t.tagsLabel}
                  value={Array.isArray(result.tags) ? result.tags.join(', ') : ''}
                  onChange={(v) => updateShared('tags', v.split(',').map(s => s.trim()).filter(Boolean))}
                />
              </div>

              {/* 图片预览 */}
              {imgs.length > 0 && (
                <div style={{ marginBottom: '18px' }}>
                  <div style={{ fontSize: '11px', fontWeight: '700', color: 'var(--t2)', marginBottom: '6px' }}>
                    {lang === 'zh' ? '图片（所有商品共用）' : lang === 'vi' ? 'Ảnh (dùng chung)' : 'Images (shared)'} ({imgs.length})
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                    {imgs.map((img, idx) => (
                      <div key={idx} style={{ width: '48px', height: '48px', borderRadius: '6px', overflow: 'hidden', border: '1px solid var(--bd)' }}>
                        <img src={img.preview} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 每个商品 */}
              {result.products.map((p, idx) => (
                <div key={idx} style={{
                  marginBottom: '14px', padding: '14px',
                  background: idx === 0 ? 'rgba(234,51,142,0.06)' : 'var(--s2)',
                  border: `1px solid ${idx === 0 ? 'rgba(234,51,142,0.2)' : 'var(--bd)'}`,
                  borderRadius: '10px',
                }}>
                  <div style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                    marginBottom: '12px',
                  }}>
                    <div style={{
                      fontSize: '11px', fontWeight: '800',
                      color: idx === 0 ? 'var(--pink)' : 'var(--t1)',
                      textTransform: 'uppercase', letterSpacing: '0.8px',
                    }}>
                      {t.productN} {idx + 1} {idx === 0 && (lang === 'zh' ? '· 主商品' : lang === 'vi' ? '· chính' : '· main')}
                    </div>
                    {result.products.length > 1 && (
                      <button
                        onClick={() => removeProduct(idx)}
                        style={{
                          fontSize: '10px', padding: '3px 8px',
                          background: 'transparent', border: '1px solid rgba(239,68,68,0.3)',
                          borderRadius: '5px', color: '#f87171', cursor: 'pointer',
                        }}
                      >{t.removeProduct}</button>
                    )}
                  </div>

                  <FieldInput
                    label={t.titleLabel}
                    value={p.title || ''}
                    onChange={(v) => updateProduct(idx, 'title', v)}
                  />

                  <div style={{ marginBottom: '10px' }}>
                    <label style={{ display: 'block', fontSize: '10.5px', fontWeight: '700', color: 'var(--t2)', marginBottom: '5px' }}>{t.descLabel}</label>
                    <textarea
                      value={p.desc || ''}
                      onChange={(e) => updateProduct(idx, 'desc', e.target.value)}
                      rows={3}
                      style={{
                        width: '100%', padding: '8px 10px', boxSizing: 'border-box',
                        background: 'var(--s1)', border: '1.5px solid var(--bd)',
                        borderRadius: '8px', color: 'var(--t1)', fontSize: '12px',
                        fontFamily: 'inherit', resize: 'vertical', outline: 'none',
                        transition: 'border-color 0.2s',
                      }}
                      onFocus={(e) => { e.currentTarget.style.borderColor = 'rgba(234,51,142,0.5)'; }}
                      onBlur={(e) => { e.currentTarget.style.borderColor = 'var(--bd)'; }}
                    />
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px' }}>
                    <FieldInput
                      label={t.priceLabel}
                      value={String(p.price || '')}
                      onChange={(v) => updateProduct(idx, 'price', v)}
                    />
                    <FieldSelect
                      label={t.condLabel}
                      value={p.condKey || 'other'}
                      onChange={(v) => updateProduct(idx, 'condKey', v)}
                      options={Object.entries(COND_CMAP).map(([key, c]) => ({
                        value: key,
                        label: lang === 'zh' ? c.label_zh : lang === 'vi' ? c.label_vi : c.label_en,
                      }))}
                    />
                    <FieldInput
                      label={t.qtyLabel}
                      value={String(p.qty || 1)}
                      onChange={(v) => updateProduct(idx, 'qty', isNaN(parseInt(v, 10)) ? 1 : parseInt(v, 10))}
                    />
                  </div>
                </div>
              ))}

              {/* 添加商品按钮 */}
              <button
                onClick={addProduct}
                style={{
                  width: '100%', padding: '10px', marginBottom: '14px',
                  background: 'transparent', border: '1.5px dashed rgba(234,51,142,0.25)',
                  borderRadius: '8px', color: 'var(--pink)', fontSize: '11px', fontWeight: '700',
                  cursor: 'pointer', transition: 'all 0.15s',
                }}
                onMouseEnter={(e) => { e.currentTarget.style.borderColor = 'rgba(234,51,142,0.5)'; e.currentTarget.style.background = 'rgba(234,51,142,0.06)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'rgba(234,51,142,0.25)'; e.currentTarget.style.background = 'transparent'; }}
              >{t.addProduct}</button>

              {errorMsg && (
                <div style={{ padding: '10px 12px', marginBottom: '12px', background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', borderRadius: '8px', fontSize: '12px', color: '#f87171' }}>
                  {errorMsg}
                </div>
              )}

              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  onClick={() => { setStep('input'); setErrorMsg(''); }}
                  style={{
                    flex: 1, padding: '11px',
                    background: 'var(--s2)', border: '1px solid var(--bd)',
                    borderRadius: '10px', color: 'var(--t2)', fontSize: '12px', fontWeight: '600',
                    cursor: 'pointer', transition: 'all 0.15s',
                  }}
                >{t.back}</button>
                <button
                  onClick={handlePost}
                  style={{
                    flex: 2, padding: '11px',
                    background: 'linear-gradient(135deg, rgba(234,51,142,0.9), rgba(234,51,142,0.7))',
                    border: 'none', borderRadius: '10px',
                    color: '#fff', fontSize: '12px', fontWeight: '700',
                    cursor: 'pointer', transition: 'all 0.2s',
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.transform = 'translateY(-1px)'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.transform = 'translateY(0)'; }}
                >{t.postBtn} {result.mode === 'batch' && `(${result.products.length})`}</button>
              </div>
            </div>
          )}

          {/* POSTING STEP */}
          {step === 'posting' && renderSpinner(t.posting)}

          {/* DONE STEP */}
          {step === 'done' && (
            <div style={{ padding: '32px 20px', textAlign: 'center' }}>
              <div style={{
                width: '56px', height: '56px', borderRadius: '50%',
                background: 'rgba(34,197,94,0.15)', border: '2px solid rgba(34,197,94,0.4)',
                margin: '0 auto 16px',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: '28px', color: '#4ade80',
              }}>✓</div>
              <div style={{ fontSize: '16px', fontWeight: '800', color: 'var(--t1)', marginBottom: '6px' }}>{t.done}</div>
              {createdItems.length > 1 && (
                <div style={{ fontSize: '11px', color: 'var(--t3)', marginBottom: '6px' }}>
                  {lang === 'zh' ? `已发布 ${createdItems.length} 个商品` : lang === 'vi' ? `Đã đăng ${createdItems.length} sản phẩm` : `${createdItems.length} items posted`}
                </div>
              )}
              {createdItem && (
                <div style={{ fontSize: '10.5px', color: 'var(--t3)', marginBottom: '20px' }}>
                  ID: #{createdItem.id}
                </div>
              )}
              <div style={{ display: 'flex', gap: '8px' }}>
                {createdItem && (
                  <button
                    onClick={() => { handleClose(); if (onPosted) onPosted(createdItem); }}
                    style={{
                      flex: 1, padding: '11px',
                      background: 'linear-gradient(135deg, rgba(234,51,142,0.9), rgba(234,51,142,0.7))',
                      border: 'none', borderRadius: '10px',
                      color: '#fff', fontSize: '12px', fontWeight: '700',
                      cursor: 'pointer',
                    }}
                  >{t.viewItem}</button>
                )}
                <button
                  onClick={handleClose}
                  style={{
                    flex: 1, padding: '11px',
                    background: 'var(--s2)', border: '1px solid var(--bd)',
                    borderRadius: '10px', color: 'var(--t2)', fontSize: '12px', fontWeight: '600',
                    cursor: 'pointer',
                  }}
                >{t.close}</button>
              </div>
            </div>
          )}

          {/* ERROR STEP */}
          {step === 'error' && (
            <div style={{ padding: '32px 20px', textAlign: 'center' }}>
              <div style={{
                width: '56px', height: '56px', borderRadius: '50%',
                background: 'rgba(239,68,68,0.15)', border: '2px solid rgba(239,68,68,0.4)',
                margin: '0 auto 16px',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: '28px', color: '#f87171',
              }}>!</div>
              <div style={{ fontSize: '13px', color: 'var(--t2)', marginBottom: '20px', lineHeight: 1.6 }}>
                {errorMsg}
              </div>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  onClick={() => { setStep('input'); setErrorMsg(''); }}
                  style={{
                    flex: 1, padding: '11px',
                    background: 'linear-gradient(135deg, rgba(234,51,142,0.9), rgba(234,51,142,0.7))',
                    border: 'none', borderRadius: '10px',
                    color: '#fff', fontSize: '12px', fontWeight: '700',
                    cursor: 'pointer',
                  }}
                >{t.retry}</button>
                <button
                  onClick={handleClose}
                  style={{
                    flex: 1, padding: '11px',
                    background: 'var(--s2)', border: '1px solid var(--bd)',
                    borderRadius: '10px', color: 'var(--t2)', fontSize: '12px', fontWeight: '600',
                    cursor: 'pointer',
                  }}
                >{t.close}</button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// 子组件：输入框字段
function FieldInput({ label, value, onChange }) {
  return (
    <div style={{ marginBottom: '10px' }}>
      <label style={{ display: 'block', fontSize: '10.5px', fontWeight: '700', color: 'var(--t2)', marginBottom: '5px' }}>{label}</label>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        style={{
          width: '100%', padding: '8px 10px', boxSizing: 'border-box',
          background: 'var(--s2)', border: '1.5px solid var(--bd)',
          borderRadius: '8px', color: 'var(--t1)', fontSize: '12px',
          fontFamily: 'inherit', outline: 'none',
          transition: 'border-color 0.2s',
        }}
        onFocus={(e) => { e.currentTarget.style.borderColor = 'rgba(234,51,142,0.5)'; }}
        onBlur={(e) => { e.currentTarget.style.borderColor = 'var(--bd)'; }}
      />
    </div>
  );
}

// 子组件：下拉选择字段
function FieldSelect({ label, value, onChange, options }) {
  return (
    <div style={{ marginBottom: '10px' }}>
      <label style={{ display: 'block', fontSize: '10.5px', fontWeight: '700', color: 'var(--t2)', marginBottom: '5px' }}>{label}</label>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        style={{
          width: '100%', padding: '8px 10px', boxSizing: 'border-box',
          background: 'var(--s2)', border: '1.5px solid var(--bd)',
          borderRadius: '8px', color: 'var(--t1)', fontSize: '12px',
          fontFamily: 'inherit', outline: 'none', cursor: 'pointer',
          transition: 'border-color 0.2s',
          appearance: 'none',
          WebkitAppearance: 'none',
        }}
        onFocus={(e) => { e.currentTarget.style.borderColor = 'rgba(234,51,142,0.5)'; }}
        onBlur={(e) => { e.currentTarget.style.borderColor = 'var(--bd)'; }}
      >
        {options.map(opt => (
          <option key={opt.value} value={opt.value} style={{ background: '#1a1a1a', color: '#f2f2f2' }}>{opt.label}</option>
        ))}
      </select>
    </div>
  );
}
