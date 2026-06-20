import React, { useState } from 'react';
import { COND_CMAP, getDefaultAvatar } from '../i18n';

/* ── Tactile press behaviour for buttons (taste-skill: scale(0.97) on :active) ── */
export const tactile = {
  onMouseDown: (e) => { e.currentTarget.style.transform = 'scale(0.97)'; },
  onMouseUp: (e) => { e.currentTarget.style.transform = ''; },
  onMouseLeave: (e) => { e.currentTarget.style.transform = ''; },
};

/* ── Stars ── */
export function Stars({ r, sz = 12 }) {
  return (
    <div style={{ display: 'flex', gap: '1px' }}>
      {[1, 2, 3, 4, 5].map((i) => (
        <svg key={i} width={sz} height={sz} viewBox="0 0 24 24" fill={i <= Math.round(r) ? '#fbbf24' : 'rgba(255,255,255,0.15)'}>
          <path d="M12 2L14.39 8.26L21 9.27L16.5 13.97L17.77 21L12 17.27L6.23 21L7.5 13.97L3 9.27L9.61 8.26Z" />
        </svg>
      ))}
    </div>
  );
}

/* ── TrustBadge ── */
export function TrustBadge({ s, vTx, compact }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
      <Stars r={s.r || s.rating || 0} />
      <span style={{ fontSize: '12px', fontWeight: '700' }}>{(s.r || s.rating || 0).toFixed(1)}</span>
      {!compact && <span style={{ fontSize: '11px', color: 'var(--t3)' }}>({s.n || s.reviewCount || 0})</span>}
    </div>
  );
}

/* ── CondBadge ── */
export function CondBadge({ cond, lang }) {
  const st = COND_CMAP[cond] || { bg: 'rgba(255,255,255,0.06)', c: 'rgba(255,255,255,0.5)', b: 'rgba(255,255,255,0.1)' };
  const label = lang ? (st[`label_${lang}`] || cond) : cond;
  return (
    <span style={{ fontSize: '10px', fontWeight: '700', padding: '3px 9px', borderRadius: '99px', background: st.bg, color: st.c, border: `1px solid ${st.b}` }}>
      {label}
    </span>
  );
}

/* ── FInput ── */
export function FInput({ label, textarea, rows, style: s, disabled, ...rest }) {
  const fo = disabled ? {} : { borderColor: 'rgba(255,0,144,0.45)', boxShadow: '0 0 0 3px rgba(255,0,144,0.07)' };
  const bl = { borderColor: 'var(--bd)', boxShadow: 'none' };
  const bs = {
    width: '100%', padding: '11px 13px', background: disabled ? 'var(--s1)' : 'var(--s2)',
    border: '1px solid var(--bd)', borderRadius: '10px', fontSize: '14px',
    color: disabled ? 'var(--t3)' : 'var(--t1)', outline: 'none', fontFamily: 'inherit',
    transition: 'border-color 0.2s', cursor: disabled ? 'not-allowed' : 'text',
    opacity: disabled ? 0.55 : 1, ...(s || {})
  };
  const handleFocus = (e) => {
    if (!disabled) {
      Object.assign(e.target.style, fo);
      // Scroll element to center of viewport
      e.target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };
  return (
    <div style={{ marginBottom: '13px' }}>
      {label && <label style={{ display: 'block', fontSize: '11px', fontWeight: '700', color: 'var(--t2)', marginBottom: '5px', letterSpacing: '0.06em', textTransform: 'uppercase' }}>{label}</label>}
      {textarea
        ? <textarea rows={rows || 4} disabled={disabled} {...rest} style={bs} onFocus={handleFocus} onBlur={(e) => { if (!disabled) Object.assign(e.target.style, bl); }} />
        : <input disabled={disabled} {...rest} style={bs} onFocus={handleFocus} onBlur={(e) => { if (!disabled) Object.assign(e.target.style, bl); }} />
      }
    </div>
  );
}

/* ── PinkBtn ── */
export function PinkBtn({ children, disabled, onClick, style }) {
  return (
    <button onClick={onClick} disabled={!!disabled} style={{
      padding: '12px 0', background: disabled ? 'var(--s3)' : 'var(--pink)',
      border: 'none', borderRadius: '12px', fontSize: '14px', fontWeight: '700',
      color: disabled ? 'var(--t3)' : '#fff', cursor: disabled ? 'not-allowed' : 'pointer',
      boxShadow: !disabled ? '0 0 18px rgba(255,0,144,0.25)' : 'none',
      transition: 'all 0.15s', width: '100%', ...style
    }}
      onMouseEnter={(e) => { if (!disabled) { e.currentTarget.style.background = '#e00080'; e.currentTarget.style.boxShadow = '0 0 24px rgba(255,0,144,0.45)'; e.currentTarget.style.transform = 'scale(1.015)'; } }}
      onMouseLeave={(e) => { if (!disabled) { e.currentTarget.style.background = 'var(--pink)'; e.currentTarget.style.boxShadow = '0 0 18px rgba(255,0,144,0.25)'; e.currentTarget.style.transform = 'scale(1)'; } }}
      onMouseDown={(e) => { if (!disabled) { e.currentTarget.style.transform = 'scale(0.97)'; e.currentTarget.style.boxShadow = '0 0 8px rgba(255,0,144,0.3)'; } }}
      onMouseUp={(e) => { if (!disabled) { e.currentTarget.style.transform = 'scale(1.015)'; e.currentTarget.style.boxShadow = '0 0 24px rgba(255,0,144,0.45)'; } }}
    >{children}</button>
  );
}

/* ── GhostBtn ── */
export function GhostBtn({ children, onClick, style }) {
  return (
    <button onClick={onClick} style={{
      padding: '11px 0', background: 'var(--s2)', border: '1px solid var(--bd)',
      borderRadius: '12px', fontSize: '14px', fontWeight: '600', color: 'var(--t2)',
      cursor: 'pointer', width: '100%', transition: 'all 0.15s cubic-bezier(0.33, 1, 0.68, 1)', ...style
    }}
      onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--s3)'; e.currentTarget.style.borderColor = 'rgba(255,255,255,0.18)'; e.currentTarget.style.color = 'var(--t1)'; }}
      onMouseLeave={(e) => { e.currentTarget.style.background = 'var(--s2)'; e.currentTarget.style.borderColor = 'var(--bd)'; e.currentTarget.style.color = 'var(--t2)'; }}
      onMouseDown={(e) => { e.currentTarget.style.transform = 'scale(0.97)'; e.currentTarget.style.background = 'rgba(255,255,255,0.06)'; }}
      onMouseUp={(e) => { e.currentTarget.style.transform = 'scale(1)'; e.currentTarget.style.background = 'var(--s3)'; }}
    >{children}</button>
  );
}

/* ── StepBar ── */
export function StepBar({ steps, current }) {
  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', marginBottom: '26px' }}>
      {steps.map((s, i) => (
        <React.Fragment key={i}>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '5px', flex: '0 0 auto', minWidth: '52px' }}>
            <div style={{
              width: '30px', height: '30px', borderRadius: '50%', display: 'flex', alignItems: 'center',
              justifyContent: 'center', fontSize: '12px', fontWeight: '700', transition: 'all 0.3s',
              background: i < current ? 'var(--pink)' : i === current ? 'rgba(255,0,144,0.12)' : 'var(--s2)',
              border: `2px solid ${i <= current ? 'var(--pink)' : 'var(--bd)'}`,
              color: i < current ? '#fff' : i === current ? 'var(--pink)' : 'var(--t3)',
              boxShadow: i === current ? '0 0 12px rgba(255,0,144,0.3)' : 'none'
            }}>
              {i < current ? '✓' : i + 1}
            </div>
            <span style={{ fontSize: '10px', fontWeight: i === current ? '700' : '500', color: i === current ? 'var(--pink)' : 'var(--t3)', whiteSpace: 'nowrap' }}>{s}</span>
          </div>
          {i < steps.length - 1 && (
            <div style={{ flex: 1, height: '2px', background: i < current ? 'var(--pink)' : 'var(--bd)', marginTop: '14px', transition: 'background 0.3s' }} />
          )}
        </React.Fragment>
      ))}
    </div>
  );
}

/* ── SafetyModal ── */
export function SafetyModal({ item, tx, onClose }) {
  const [agreed, setAgreed] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const rBg = { hi: 'rgba(220,38,38,0.08)', md: 'rgba(234,179,8,0.06)', lo: 'rgba(255,255,255,0.03)' };
  const rBd = { hi: 'rgba(220,38,38,0.2)', md: 'rgba(234,179,8,0.15)', lo: 'rgba(255,255,255,0.07)' };
  const seller = item.s || item.seller || {};
  const g = item.g || item.gradient || ['#333', '#555'];

  // Handle chat with seller
  const handleChat = () => {
    window.dispatchEvent(new CustomEvent('funoshi-open-chat', {
      detail: { id: seller.id, name: seller.name, avatar: seller.avatar, color: seller.color }
    }));
    onClose();
  };

  return (
    <div onClick={(e) => { if (e.target === e.currentTarget) onClose(); }} style={{
      position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.72)', backdropFilter: 'blur(8px)',
      zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center',
      padding: '16px', animation: 'fadeIn 0.2s ease', cursor: 'pointer'
    }}>
      <div style={{
        background: '#151515', borderRadius: '20px', width: '100%', maxWidth: '460px',
        maxHeight: '92vh', overflowY: 'auto',
        boxShadow: '0 0 0 1px rgba(255,0,144,0.2),0 40px 80px rgba(0,0,0,0.6)',
        animation: 'scaleIn 0.22s ease'
      }}>
        {/* Header */}
        <div style={{ background: 'linear-gradient(135deg,#7f0000,#ef4444)', padding: '20px 24px', borderRadius: '20px 20px 0 0', display: 'flex', alignItems: 'center', gap: '13px' }}>
          <div style={{ width: '42px', height: '42px', flexShrink: 0, background: 'rgba(255,255,255,0.15)', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
              <line x1="12" y1="9" x2="12" y2="13" /><line x1="12" y1="17" x2="12.01" y2="17" />
            </svg>
          </div>
          <div>
            <div style={{ color: '#fff', fontSize: '16px', fontWeight: '800', marginBottom: '2px' }}>{tx.modalTitle}</div>
            <div style={{ color: 'rgba(255,255,255,0.7)', fontSize: '12px' }}>{tx.modalSub}</div>
          </div>
        </div>

        {/* Body */}
        <div style={{ padding: '18px 22px 22px' }}>
          {/* Item preview */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 12px', background: 'var(--s2)', borderRadius: '10px', border: '1px solid var(--bd)', marginBottom: '14px' }}>
            <div style={{ width: '36px', height: '36px', borderRadius: '8px', flexShrink: 0, background: `linear-gradient(135deg,${g[0]},${g[1]})`, overflow: 'hidden' }}>
              {item.images && item.images.length > 0 ? (
                <img src={item.images[0]} alt="" draggable="false" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
              ) : null}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: '13px', fontWeight: '700', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.title}</div>
              <div style={{ fontSize: '12px', color: 'var(--t2)', marginTop: '1px' }}>{item.price} · {item.cond || item.condition}</div>
            </div>
          </div>

          {/* Disclaimer header */}
          <div style={{ fontSize: '10px', fontWeight: '800', color: 'var(--t3)', letterSpacing: '0.07em', textTransform: 'uppercase', marginBottom: '8px' }}>{tx.disclaimer}</div>

          {/* Risk items */}
          {tx.risks.map((r, i) => (
            <div key={i} style={{
              display: 'flex', gap: '9px', alignItems: 'flex-start', padding: '8px 10px',
              marginBottom: i < tx.risks.length - 1 ? '5px' : 0, borderRadius: '9px',
              background: rBg[r.lv], border: `1px solid ${rBd[r.lv]}`
            }}>
              <span style={{ fontSize: '13px', flexShrink: 0 }}>{r.i}</span>
              <span style={{ fontSize: '12px', color: 'rgba(255,255,255,0.65)', lineHeight: 1.55 }}>{r.t}</span>
            </div>
          ))}

          {/* Agreement checkbox */}
          <label style={{
            display: 'flex', gap: '10px', alignItems: 'flex-start', padding: '12px 14px',
            borderRadius: '12px', border: `2px solid ${agreed ? 'var(--pink)' : 'var(--bd2)'}`,
            background: agreed ? 'rgba(255,0,144,0.06)' : 'var(--s2)', cursor: 'pointer',
            margin: '13px 0', transition: 'all 0.2s'
          }}>
            <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)}
              style={{ width: '16px', height: '16px', marginTop: '2px', cursor: 'pointer', accentColor: 'var(--pink)', flexShrink: 0 }} />
            <span style={{ fontSize: '12px', color: 'rgba(255,255,255,0.65)', lineHeight: 1.6 }}>{tx.agree}</span>
          </label>

          {/* Revealed contact info */}
          {revealed && (
            <div style={{
              padding: '13px 15px', borderRadius: '12px', border: '1px solid rgba(255,0,144,0.3)',
              background: 'rgba(255,0,144,0.06)', marginBottom: '13px', animation: 'scaleIn 0.25s ease'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '9px', marginBottom: '11px' }}>
                <div style={{
                  width: '34px', height: '34px', borderRadius: '50%',
                  background: seller.c || seller.color || '#333', flexShrink: 0,
                  overflow: 'hidden'
                }}>
                  <img src={getDefaultAvatar(seller.id)} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                </div>
                <div>
                  <div style={{ fontSize: '13px', fontWeight: '700', marginBottom: '2px' }}>{seller.name}</div>
                  <TrustBadge s={seller} vTx={tx.verified} compact />
                </div>
                {/* Chat with Seller button */}
                <button
                  onClick={handleChat}
                  style={{
                    marginLeft: 'auto', padding: '6px 12px', borderRadius: '8px',
                    background: 'rgba(255,0,144,0.18)', border: '1px solid rgba(255,0,144,0.35)',
                    color: 'var(--pink)', fontSize: '12px', fontWeight: '700',
                    cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '5px',
                    flexShrink: 0,
                  }}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm0 14H5.17L4 17.17V4h16v12z"/>
                  </svg>
                  Chat
                </button>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {seller.fb && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '9px', padding: '8px 11px', background: 'var(--s2)', borderRadius: '9px', border: '1px solid var(--bd)' }}>
                    <div style={{ width: '26px', height: '26px', borderRadius: '6px', background: '#1877f2', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontWeight: '900', fontSize: '13px', flexShrink: 0 }}>f</div>
                    <span style={{ fontSize: '13px', fontWeight: '700', color: '#60a5fa' }}>{seller.fb}</span>
                  </div>
                )}
                {seller.line && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '9px', padding: '8px 11px', background: 'var(--s2)', borderRadius: '9px', border: '1px solid var(--bd)' }}>
                    <div style={{ width: '26px', height: '26px', borderRadius: '6px', background: '#06c755', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontWeight: '900', fontSize: '12px', flexShrink: 0 }}>L</div>
                    <span style={{ fontSize: '13px', fontWeight: '700', color: '#4ade80' }}>{seller.line}</span>
                  </div>
                )}
                {seller.ig && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '9px', padding: '8px 11px', background: 'var(--s2)', borderRadius: '9px', border: '1px solid var(--bd)' }}>
                    <div style={{ width: '26px', height: '26px', borderRadius: '6px', background: 'linear-gradient(45deg,#f09433,#dc2743,#bc1888)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontWeight: '900', fontSize: '12px', flexShrink: 0 }}>◈</div>
                    <span style={{ fontSize: '13px', fontWeight: '700', color: '#e879f9' }}>{seller.ig}</span>
                  </div>
                )}
                {seller.tg && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '9px', padding: '8px 11px', background: 'var(--s2)', borderRadius: '9px', border: '1px solid var(--bd)' }}>
                    <div style={{ width: '26px', height: '26px', borderRadius: '6px', background: '#229ED9', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontWeight: '900', fontSize: '12px', flexShrink: 0 }}>✈</div>
                    <span style={{ fontSize: '13px', fontWeight: '700', color: '#38bdf8' }}>{seller.tg}</span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Bottom buttons */}
          <div style={{ display: 'flex', gap: '9px' }}>
            <GhostBtn onClick={onClose} style={{ flex: '0 0 70px', padding: '10px 0', fontSize: '13px' }}>{tx.cancel}</GhostBtn>
            {!revealed ? (
              <PinkBtn disabled={!agreed} onClick={() => { if (agreed) setRevealed(true); }} style={{ flex: 1, padding: '10px 0', fontSize: '13px' }}>
                {agreed ? tx.confirm : tx.notYet}
              </PinkBtn>
            ) : (
              <button onClick={onClose}
                {...tactile}
                onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,0,144,0.2)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(255,0,144,0.12)'; e.currentTarget.style.transform = ''; }}
                style={{
                flex: 1, padding: '10px 0', background: 'rgba(255,0,144,0.12)',
                border: '1px solid rgba(255,0,144,0.35)', borderRadius: '12px',
                fontSize: '13px', fontWeight: '700', color: 'var(--pink)', cursor: 'pointer',
                transition: 'all 0.15s'
              }}>{tx.confirmed}</button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
