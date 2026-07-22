import { useState, useEffect, useRef } from 'react';
import { api } from '../utils/api';
// (EMAP removed - using fallback emoji)
import { CondBadge, TrustBadge, PinkBtn, FInput } from './SharedUI';
import Icon from './Icon';
import { useAuth } from '../utils/AuthContext';
import { getDefaultAvatar } from '../i18n';
import { isUsername, isFb, isThreads, isZalo, isWhatsapp, maxLen, validate, required } from '../utils/validate';

export default function ProfilePage({ lang, tx, onEditItem, onDelistItem, onView, onArchive, onGoHome }) {
  const { user, refreshUser } = useAuth();
  const [tab, setTab] = useState('info');
  const [avatar, setAvatar] = useState(null);
  const [prof, setProf] = useState({ name: '', bio: '' });
  const [con, setCon] = useState({ fb: '', line: '', ig: '', tg: '' });
  const [myItems, setMyItems] = useState([]);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [saveOk, setSaveOk] = useState('');
  const [nameDaysLeft, setNameDaysLeft] = useState(0);
  const [fieldErrors, setFieldErrors] = useState({});
  const fileRef = useRef();

  useEffect(() => {
    if (user) {
      setProf({ name: user.name || '', bio: user.bio || '' });
      setCon({
        fb: user.fb || '', line: user.line || '',
        ig: user.ig || '', tg: user.tg || '',
      });
      if (user.avatar) setAvatar(user.avatar);

      if (user.createdAt) {
        const createdAt = new Date(user.createdAt);
        const now = new Date();
        const fourteenDays = 14 * 24 * 60 * 60 * 1000;
        const elapsed = now - createdAt;
        if (elapsed < fourteenDays) {
          setNameDaysLeft(Math.ceil((fourteenDays - elapsed) / (24 * 60 * 60 * 1000)));
        }
      }

      api.getSellerItems(user.id).then((d) => setMyItems(d.items || [])).catch(() => {});
    }
  }, [user]);

  const handleSave = async () => {
    setSaveError('');
    setSaveOk('');
    setFieldErrors({});

    // Validate
    const fe = {};
    if (prof.name !== user.name) {
      const nr = validate(prof.name, [required, isUsername], tx);
      if (!nr.valid) fe.name = nr.error;
    }
    const br = validate(prof.bio, [maxLen(300, 'valBio')], tx);
    if (!br.valid) fe.bio = br.error;

    // Validate social fields (only non-empty ones)
    const socialChecks = [
      ['fb', isFb], ['line', isThreads], ['ig', isZalo], ['tg', isWhatsapp],
    ];
    let anySocial = false;
    for (const [k, fn] of socialChecks) {
      if (con[k] && con[k].trim()) {
        anySocial = true;
        const r = validate(con[k].trim(), [fn], tx);
        if (!r.valid) fe[k] = r.error;
      }
    }
    if (!anySocial) fe.social = tx.socialRequiredLogin;

    if (Object.keys(fe).length > 0) {
      setFieldErrors(fe);
      return;
    }

    try {
      setSaving(true);
      await api.updateProfile({ ...prof, ...con });
      await refreshUser();
      onGoHome && onGoHome();
    } catch (e) {
      setSaveError(e.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const handleAvatar = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    // Show local preview immediately
    const previewUrl = URL.createObjectURL(f);
    setAvatar(previewUrl);
    try {
      const data = await api.uploadAvatar(f);
      setAvatar(data.avatar);
      refreshUser();
    } catch (err) {
      console.error('Upload failed:', err);
      // Revert to user avatar on failure
      setAvatar(user?.avatar || null);
    } finally {
      // Cleanup: revoke the local preview URL
      URL.revokeObjectURL(previewUrl);
      // Reset file input so same file can be selected again
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  if (!user) {
    return <div style={{ textAlign: 'center', padding: '80px 24px', color: 'var(--t3)' }}>{tx.loginNav}</div>;
  }

  const CHS = [
    { k: 'fb', icon: 'f', bg: '#1877f2', ph: tx.fbPh },
    { k: 'line', icon: 'T', bg: '#000000', ph: tx.linePh },
    { k: 'ig', icon: 'Z', bg: '#0068FF', ph: tx.igPh },
    { k: 'tg', icon: 'W', bg: '#25D366', ph: tx.tgPh },
  ];

  const hasSocial = !!(con.fb.trim() || con.line.trim() || con.ig.trim() || con.tg.trim());
  const userColor = user.color || '#10b981';

  const showFE = (k) => fieldErrors[k] ? (
    <div style={{ fontSize: '11px', color: '#fca5a5', marginTop: '-8px', marginBottom: '10px' }}>{fieldErrors[k]}</div>
  ) : null;

  const clearFE = (k) => {
    if (fieldErrors[k]) setFieldErrors((p) => { const n = { ...p }; delete n[k]; return n; });
  };

  return (
    <div style={{ maxWidth: '860px', margin: '0 auto', padding: '32px 24px', animation: 'fadeIn 0.25s ease' }}>
      {/* Social warning banner */}
      {!hasSocial && (
        <div style={{
          background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.28)',
          borderRadius: '12px', padding: '14px 18px', marginBottom: '20px',
          display: 'flex', alignItems: 'center', gap: '12px', fontSize: '13px', color: '#fbbf24'
        }}>
          <span style={{ fontSize: '20px' }}>⚠️</span>
          <span>{tx.socialRequiredLogin}</span>
        </div>
      )}

      {/* Profile header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '18px', marginBottom: '28px', flexWrap: 'wrap' }}>
        <div style={{ position: 'relative' }}>
          <input type="file" accept="image/*" ref={fileRef} onChange={handleAvatar} style={{ display: 'none' }} />
          <div onClick={() => fileRef.current?.click()} style={{
            width: '80px', height: '80px', borderRadius: '50%',
            background: avatar ? 'transparent' : userColor,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: '#fff', fontSize: '24px', fontWeight: '900', cursor: 'pointer',
            overflow: 'hidden', border: `3px solid ${userColor}66`,
            boxShadow: `0 0 20px ${userColor}44`
          }}>
            {avatar ? (
              <img
                src={avatar}
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                alt=""
                onError={(e) => { e.target.src = getDefaultAvatar(user.id); }}
              />
            ) : (
              <img src={getDefaultAvatar(user.id)} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            )}
          </div>
          <div onClick={() => fileRef.current?.click()} style={{
            position: 'absolute', bottom: 0, right: 0, width: '22px', height: '22px',
            background: 'var(--pink)', borderRadius: '50%', border: '2px solid var(--bg)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', fontSize: '11px'
          }}>✎</div>
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '4px' }}>
            <span style={{ fontSize: '20px', fontWeight: '800' }}>{prof.name}</span>
            {user.verified && (
              <span style={{ fontSize: '10px', fontWeight: '700', color: 'var(--pink)', background: 'rgba(255,0,144,0.1)', padding: '2px 8px', borderRadius: '99px', border: '1px solid rgba(255,0,144,0.25)' }}>{tx.verified}</span>
            )}
          </div>
          <TrustBadge s={{ r: user.rating || 0, n: user.reviewCount || 0, v: user.verified }} vTx={tx.verified} />
          <div style={{ fontSize: '12px', color: 'var(--t3)', marginTop: '4px' }}>
            {tx.memberSince} {user.createdAt ? new Date(user.createdAt).toISOString().slice(0, 10) : '-'}
          </div>
          {user.email && (
            <div style={{ fontSize: '12px', color: 'var(--t3)', marginTop: '2px', fontFamily: 'monospace' }}>
              {user.email}
            </div>
          )}
        </div>
        <div style={{ display: 'flex', gap: '20px', flexShrink: 0 }}>
          {[{ v: myItems.length, l: tx.listingsTab }, { v: user.reviewCount || 0, l: tx.reviewsTab }, { v: (user.rating || 0).toFixed(1), l: '⭐' }].map(({ v, l }) => (
            <div key={l} style={{ textAlign: 'center' }}>
              <div style={{ fontSize: '20px', fontWeight: '800' }}>{v}</div>
              <div style={{ fontSize: '11px', color: 'var(--t3)', marginTop: '2px' }}>{l}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', borderBottom: '1px solid var(--bd)', marginBottom: '24px' }}>
        {[[tx.editProfile, 'info'], [tx.myListings, 'listings'], [tx.statusDelisted || '歸檔', 'archive']].map(([l, k]) => (
          <button key={k} onClick={() => setTab(k)}
            onMouseEnter={(e) => { if (tab !== k) { e.currentTarget.style.color = 'var(--t1)'; } }}
            onMouseLeave={(e) => { if (tab !== k) { e.currentTarget.style.color = 'var(--t2)'; } }}
            style={{
            padding: '12px 20px', background: 'transparent', border: 'none',
            borderBottom: `2px solid ${tab === k ? 'var(--pink)' : 'transparent'}`,
            color: tab === k ? 'var(--pink)' : 'var(--t2)', fontSize: '14px',
            fontWeight: tab === k ? '700' : '500', cursor: 'pointer',
            marginBottom: '-1px', transition: 'all 0.15s'
          }}>{l}</button>
        ))}
      </div>

      {/* Edit Profile Tab */}
      {tab === 'info' && (
        <div style={{ animation: 'fadeIn 0.25s ease' }}>
          {saveError && (
            <div style={{ background: 'rgba(220,38,38,0.1)', border: '1px solid rgba(220,38,38,0.3)', borderRadius: '10px', padding: '10px 14px', marginBottom: '14px', fontSize: '13px', color: '#fca5a5' }}>
              {saveError}
            </div>
          )}
          {saveOk && (
            <div style={{ background: 'rgba(16,185,129,0.1)', border: '1px solid rgba(16,185,129,0.3)', borderRadius: '10px', padding: '10px 14px', marginBottom: '14px', fontSize: '13px', color: '#6ee7b7' }}>
              {saveOk}
            </div>
          )}
          <div style={{ background: 'var(--s1)', border: '1px solid var(--bd)', borderRadius: '14px', padding: '20px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(260px,1fr))', gap: '28px' }}>
              {/* Left column - basic info */}
              <div>
                <div style={{ fontSize: '12px', fontWeight: '700', color: 'var(--t2)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '14px' }}>{tx.displayName}</div>
                <FInput placeholder={tx.displayName} value={prof.name} onChange={(e) => { setProf((p) => ({ ...p, name: e.target.value })); clearFE('name'); }} maxLength={30} disabled={nameDaysLeft > 0} />
                {showFE('name')}
                {nameDaysLeft > 0 && (
                  <div style={{ fontSize: '12px', color: 'var(--t3)', marginTop: '-6px', marginBottom: '10px', padding: '6px 10px', background: 'rgba(255,255,255,0.04)', borderRadius: '8px' }}>
                    🔒 {tx.nameChangeLimit.replace('%d', nameDaysLeft)}
                  </div>
                )}
                <FInput label={tx.bio} textarea rows={3} placeholder={`${tx.bioPh} (${tx.valBio})`} value={prof.bio} onChange={(e) => { setProf((p) => ({ ...p, bio: e.target.value })); clearFE('bio'); }} maxLength={300} />
                {showFE('bio')}
              </div>

              {/* Right column - contact channels */}
              <div>
                <div style={{ fontSize: '12px', fontWeight: '700', color: 'var(--t2)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '14px' }}>{tx.contactTitle}</div>
                <div style={{ fontSize: '11px', color: 'var(--t3)', marginBottom: '10px' }}>{tx.contactHint}</div>
                {showFE('social')}
                {!hasSocial && !fieldErrors.social && (
                  <div style={{ fontSize: '12px', color: '#f59e0b', marginBottom: '12px', padding: '8px 12px', background: 'rgba(245,158,11,0.08)', borderRadius: '8px' }}>
                    ⚠ {tx.socialRequiredLogin}
                  </div>
                )}
                {CHS.map((ch) => (
                  <div key={ch.k}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '4px' }}>
                      <div style={{ width: '32px', height: '32px', borderRadius: '8px', background: ch.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontWeight: '900', fontSize: '13px', flexShrink: 0 }}>{ch.icon}</div>
                      <input value={con[ch.k]} onChange={(e) => { setCon((c) => ({ ...c, [ch.k]: e.target.value })); clearFE(ch.k); clearFE('social'); }} placeholder={ch.ph} maxLength={100} style={{
                        flex: 1, padding: '9px 11px', background: 'var(--s2)', border: `1px solid ${fieldErrors[ch.k] ? 'rgba(220,38,38,0.5)' : 'var(--bd)'}`,
                        borderRadius: '8px', fontSize: '13px', color: 'var(--t1)', outline: 'none',
                        fontFamily: 'inherit', transition: 'border-color 0.2s'
                      }}
                        onFocus={(e) => { e.target.style.borderColor = fieldErrors[ch.k] ? 'rgba(220,38,38,0.5)' : 'rgba(255,0,144,0.45)'; }}
                        onBlur={(e) => { e.target.style.borderColor = fieldErrors[ch.k] ? 'rgba(220,38,38,0.5)' : 'var(--bd)'; }}
                      />
                    </div>
                    {showFE(ch.k)}
                  </div>
                ))}
              </div>
            </div>

            {/* Single save button + Skip */}
            <div style={{ marginTop: '20px', paddingTop: '16px', borderTop: '1px solid var(--bd)', display: 'flex', alignItems: 'center', gap: '12px' }}>
              <PinkBtn onClick={handleSave} disabled={saving} style={{ flex: 1 }}>{saving ? 'Saving...' : tx.saveChanges}</PinkBtn>
              <button
                onClick={() => { if (onGoHome) onGoHome(); }}
                onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.08)'; e.currentTarget.style.color = '#e0e0e0'; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'var(--t3)'; }}
                style={{ padding: '11px 20px', background: 'transparent', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '10px', fontSize: '13px', fontWeight: '600', color: 'var(--t3)', cursor: 'pointer', transition: 'all 0.2s' }}
              >Skip →</button>
            </div>
          </div>
        </div>
      )}

      {/* My Listings Tab - exclude delisted (they go to archive) */}
      {tab === 'listings' && (() => {
        const activeItems = myItems.filter(m => m.status !== 'delisted');
        if (activeItems.length === 0) return (
          <div style={{ animation: 'fadeIn 0.25s ease' }}>
            <div style={{ textAlign: 'center', padding: '60px 0', color: 'var(--t3)' }}>
              <div style={{ marginBottom: '10px', opacity: 0.25 }}><Icon name="box" size={32} /></div>
              <div>{tx.empty}</div>
            </div>
          </div>
        );
        return (
        <div style={{ animation: 'fadeIn 0.25s ease' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(200px,1fr))', gap: '14px' }}>
              {activeItems.map((m) => {
                const mg = m.g || m.gradient || ['#333', '#555'];
                const isSold = m.status === 'sold';
                return (
                  <div key={m.id} style={{ background: 'var(--s1)', border: '1px solid var(--bd)', borderRadius: '14px', overflow: 'hidden', opacity: isSold ? 0.5 : 1, filter: isSold ? 'grayscale(0.5)' : 'none', transition: 'all 0.2s' }}>
                    <div onClick={() => onView && onView(m)} style={{ height: '110px', background: `linear-gradient(135deg,${mg[0]},${mg[1]})`, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', position: 'relative' }}>
                      {m.images && m.images.length > 0
                        ? <img src={m.images[0]} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        : <span style={{ opacity: 0.2 }}><Icon name="box" size={36} /></span>
                      }
                      {isSold && (
                        <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.3)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                          <span style={{ fontSize: '11px', fontWeight: '700', color: '#fff', background: 'rgba(0,0,0,0.6)', padding: '3px 10px', borderRadius: '99px' }}>
                            {tx.statusSold}
                          </span>
                        </div>
                      )}
                    </div>
                    <div style={{ padding: '10px 12px' }}>
                      <div onClick={() => onView && onView(m)} style={{ cursor: 'pointer', fontSize: '12px', fontWeight: '700', marginBottom: '4px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: isSold ? 'var(--t3)' : 'inherit' }}>{m.title}</div>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                        <CondBadge cond={m.cond || m.condition} />
                        <span style={{ fontSize: '14px', fontWeight: '800', color: isSold ? 'var(--t3)' : 'var(--pink)' }}>{m.price}</span>
                      </div>
                      {!isSold && (
                        <div style={{ display: 'flex', gap: '3px' }}>
                          <button onClick={(e) => { e.stopPropagation(); onEditItem && onEditItem(m); }}
                            onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,0,144,0.18)'; }}
                            onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(255,0,144,0.08)'; }}
                            style={{ flex: 1, padding: '5px 0', background: 'rgba(255,0,144,0.08)', border: '1px solid rgba(255,0,144,0.2)', borderRadius: '6px', color: 'var(--pink)', fontSize: '9.5px', fontWeight: '600', cursor: 'pointer', transition: 'all 0.15s' }}
                          >{tx.editPrice || '改價'}</button>
                          <button onClick={(e) => { e.stopPropagation(); onDelistItem && onDelistItem(m); }}
                            onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(156,163,175,0.12)'; }}
                            onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(156,163,175,0.05)'; }}
                            style={{ flex: 1, padding: '5px 0', background: 'rgba(156,163,175,0.05)', border: '1px solid rgba(156,163,175,0.15)', borderRadius: '6px', color: 'var(--t2)', fontSize: '9.5px', fontWeight: '600', cursor: 'pointer', transition: 'all 0.15s' }}
                          >{tx.delistItem}</button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
        </div>
      );
      })()}
      {/* Archive Tab - delisted items in list form */}
      {tab === 'archive' && (
        <div style={{ animation: 'fadeIn 0.25s ease' }}>
          <ArchiveListView items={myItems.filter(m => m.status === 'delisted')} tx={tx} onView={onView} />
        </div>
      )}
    </div>
  );
}

// Inline archive list view
function ArchiveListView({ items, tx, onView }) {
  const formatDate = (dateStr) => {
    if (!dateStr) return '-';
    const d = new Date(dateStr);
    return d.toLocaleDateString('zh-TW', { year: 'numeric', month: '2-digit', day: '2-digit' }) + ' ' +
           d.toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit' });
  };

  if (items.length === 0) {
    return (
      <div style={{ textAlign: 'center', padding: '60px 0', color: 'var(--t3)' }}>
        <div style={{ marginBottom: '10px', opacity: 0.25 }}><Icon name="empty" size={32} /></div>
        <div style={{ fontSize: '14px' }}>{tx.empty || '暫無下架商品'}</div>
      </div>
    );
  }

  return (
    <div style={{
      background: 'var(--s1)', border: '1px solid var(--bd)', borderRadius: '14px', overflow: 'hidden'
    }}>
      {/* Table header */}
      <div style={{
        display: 'grid', gridTemplateColumns: 'minmax(140px,2fr) 120px 140px 1fr',
        gap: '12px', padding: '12px 18px', borderBottom: '1px solid var(--bd)',
        fontSize: '11px', fontWeight: '700', color: 'var(--t2)',
        textTransform: 'uppercase', letterSpacing: '0.05em', background: 'rgba(255,255,255,0.02)'
      }}>
        <div>{tx.titleL || '商品'}</div>
        <div>{tx.sellerInfo || '發布者'}</div>
        <div>下架時間</div>
        <div>{tx.delistReasonLabel || '原因'}</div>
      </div>

      {items.map((m, i) => (
        <div key={m.id}
          onClick={() => onView && onView(m)}
          style={{
            display: 'grid', gridTemplateColumns: 'minmax(140px,2fr) 120px 140px 1fr',
            gap: '12px', padding: '14px 18px', alignItems: 'center',
            borderBottom: i < items.length - 1 ? '1px solid var(--bd)' : 'none',
            cursor: 'pointer', transition: 'background 0.15s, opacity 0.15s',
            opacity: 0.55, filter: 'grayscale(0.5)',
          }}
          onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.03)'; e.currentTarget.style.opacity = '0.85'; }}
          onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.opacity = '0.55'; }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
            <div style={{
              width: '36px', height: '36px', borderRadius: '8px', flexShrink: 0,
              background: `linear-gradient(135deg,${(m.g || m.gradient || ['#333','#555'])[0]},${(m.g || m.gradient || ['#333','#555'])[1]})`,
              display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '14px',
              overflow: 'hidden'
            }}>
              {m.images && m.images.length > 0
                ? <img src={m.images[0]} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                : <span style={{ opacity: 0.3 }}><Icon name="box" size={14} /></span>
              }
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '13px', fontWeight: '600', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--t2)' }}>{m.title}</div>
              {m.pid && <div style={{ fontSize: '9px', color: 'var(--t3)', fontFamily: 'monospace' }}>{m.pid}</div>}
            </div>
          </div>
          <div style={{ fontSize: '12px', color: 'var(--t3)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {m.seller?.name || '-'}
          </div>
          <div style={{ fontSize: '11px', color: 'var(--t3)', fontFamily: 'monospace' }}>
            {formatDate(m.delistAt)}
          </div>
          <div style={{ fontSize: '11px', color: 'var(--t3)' }}>
            {m.delistReason || '-'}
          </div>
        </div>
      ))}
    </div>
  );
}
