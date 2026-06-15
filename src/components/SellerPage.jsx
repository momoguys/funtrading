import { useState, useEffect } from 'react';
import { api } from '../utils/api';
// (EMAP removed - using fallback emoji)
import { CondBadge, TrustBadge, Stars } from './SharedUI';
import Icon from './Icon';
import { getDefaultAvatar } from '../i18n';
export default function SellerPage({ seller, tx, onBack, onView }) {
  const [tab, setTab] = useState('listings');
  const [items, setItems] = useState([]);
  const [reviews, setReviews] = useState([]);
  const sellerColor = seller.c || seller.color || '#333';

  useEffect(() => {
    if (seller.id) {
      api.getSellerItems(seller.id).then((d) => setItems(d.items || [])).catch(() => {});
      api.getSellerReviews(seller.id).then((d) => setReviews(d.reviews || [])).catch(() => {});
    }
  }, [seller]);

  const verified = seller.v !== undefined ? seller.v : (seller.verified || seller.isVerified);
  const initials = seller.i || seller.initials || seller.name?.charAt(0) || '?';
  const since = seller.since || (seller.createdAt ? seller.createdAt.slice(0, 7) : '-');
  const rating = seller.r || seller.rating || 0;
  const reviewCount = seller.n || seller.reviewCount || reviews.length;

  return (
    <div style={{ animation: 'fadeIn 0.25s ease' }}>
      {/* Hero banner */}
      <div style={{
        background: `linear-gradient(160deg,#0a0a0a,${sellerColor}22,#0a0a0a)`,
        borderBottom: '1px solid var(--bd)', padding: '40px 24px 28px', position: 'relative'
      }}>
        <button onClick={onBack}
          onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.12)'; e.currentTarget.style.color = 'var(--t1)'; }}
          onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.06)'; e.currentTarget.style.color = 'var(--t2)'; }}
          style={{
          position: 'absolute', top: '20px', left: '24px', padding: '7px 13px',
          background: 'rgba(255,255,255,0.06)', border: '1px solid var(--bd)',
          borderRadius: '99px', color: 'var(--t2)', fontSize: '13px', fontWeight: '600',
          cursor: 'pointer', transition: 'all 0.15s'
        }}>{tx.back}</button>
        <div style={{ maxWidth: '860px', margin: '0 auto', display: 'flex', alignItems: 'center', gap: '20px', flexWrap: 'wrap' }}>
          {/* Avatar */}
          <div style={{
            width: '72px', height: '72px', borderRadius: '50%', flexShrink: 0, overflow: 'hidden',
            boxShadow: `0 0 24px ${sellerColor}55`
          }}>
            <img src={getDefaultAvatar(seller.id)} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          </div>

          {/* Info */}
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '5px', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '22px', fontWeight: '800', letterSpacing: '-0.01em' }}>{seller.name}</span>
              {verified && (
                <span style={{ fontSize: '11px', fontWeight: '700', color: 'var(--pink)', background: 'rgba(255,0,144,0.1)', padding: '3px 10px', borderRadius: '99px', border: '1px solid rgba(255,0,144,0.25)' }}>
                  {tx.verified}
                </span>
              )}
            </div>
            <TrustBadge s={seller} vTx={tx.verified} />
            <div style={{ fontSize: '12px', color: 'var(--t3)', marginTop: '5px' }}>{tx.memberSince} {since}</div>
          </div>

          {/* Stats */}
          <div style={{ display: 'flex', gap: '20px' }}>
            {[
              { v: items.length, l: tx.listingsTab },
              { v: reviewCount, l: tx.reviewsTab },
              { v: rating.toFixed(1), l: '⭐' }
            ].map(({ v, l }) => (
              <div key={l} style={{ textAlign: 'center' }}>
                <div style={{ fontSize: '22px', fontWeight: '800' }}>{v}</div>
                <div style={{ fontSize: '11px', color: 'var(--t3)', marginTop: '2px' }}>{l}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div style={{ borderBottom: '1px solid var(--bd)' }}>
        <div style={{ maxWidth: '860px', margin: '0 auto', padding: '0 24px', display: 'flex' }}>
          {[[tx.listingsTab, 'listings'], [tx.reviewsTab, 'reviews']].map(([l, k]) => (
            <button key={k} onClick={() => setTab(k)}
              onMouseEnter={(e) => { if (tab !== k) { e.currentTarget.style.color = 'var(--t1)'; } }}
              onMouseLeave={(e) => { if (tab !== k) { e.currentTarget.style.color = 'var(--t2)'; } }}
              style={{
              padding: '14px 20px', background: 'transparent', border: 'none',
              borderBottom: `2px solid ${tab === k ? 'var(--pink)' : 'transparent'}`,
              color: tab === k ? 'var(--pink)' : 'var(--t2)', fontSize: '14px',
              fontWeight: tab === k ? '700' : '500', cursor: 'pointer',
              marginBottom: '-1px', transition: 'all 0.15s'
            }}>{l}</button>
          ))}
        </div>
      </div>

      {/* Content */}
      <div style={{ maxWidth: '860px', margin: '0 auto', padding: '24px' }}>
        {tab === 'listings' && (
          items.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '60px 0', color: 'var(--t3)' }}>
              <div style={{ marginBottom: '10px', opacity: 0.25 }}><Icon name="box" size={32} /></div>
              <div>{tx.empty}</div>
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(200px,1fr))', gap: '14px' }}>
              {items.map((m) => {
                const mg = m.g || m.gradient || ['#333', '#555'];
                return (
                  <div key={m.id} onClick={() => onView(m)} style={{
                    background: 'var(--s1)', border: '1px solid var(--bd)', borderRadius: '14px',
                    overflow: 'hidden', cursor: 'pointer', transition: 'all 0.2s'
                  }}
                    onMouseEnter={(e) => { e.currentTarget.style.borderColor = 'rgba(255,0,144,0.25)'; e.currentTarget.style.transform = 'translateY(-3px)'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'var(--bd)'; e.currentTarget.style.transform = 'translateY(0)'; }}>
                    <div style={{ height: '120px', background: `linear-gradient(135deg,${mg[0]},${mg[1]})`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      {m.images && m.images.length > 0
                        ? <img src={m.images[0]} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        : <span style={{ opacity: 0.2 }}><Icon name="box" size={38} /></span>
                      }
                    </div>
                    <div style={{ padding: '11px 12px' }}>
                      <div style={{ fontSize: '11px', fontWeight: '800', color: 'var(--pink)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '3px' }}>{m.series}</div>
                      <div style={{ fontSize: '12.5px', fontWeight: '700', lineHeight: 1.35, marginBottom: '6px' }}>{m.title}</div>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <CondBadge cond={m.cond || m.condition} />
                        <span style={{ fontSize: '15px', fontWeight: '800' }}>{m.price}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )
        )}

        {tab === 'reviews' && (
          reviews.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '60px 0', color: 'var(--t3)' }}>
              <div style={{ fontSize: '32px', marginBottom: '10px' }}>⭐</div>
              <div>{tx.noReviews}</div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {reviews.map((rev, i) => (
                <div key={i} style={{ background: 'var(--s1)', border: '1px solid var(--bd)', borderRadius: '14px', padding: '16px 18px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '10px' }}>
                    <div style={{
                      width: '34px', height: '34px', borderRadius: '50%',
                      background: `hsl(${(rev.userName || rev.user || '').charCodeAt(0) * 7 % 360},60%,45%)`,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      color: '#fff', fontSize: '11px', fontWeight: '800', flexShrink: 0
                    }}>
                      {(rev.userName || rev.user || '?').charAt(0)}
                    </div>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: '13px', fontWeight: '700' }}>{rev.userName || rev.user || 'Anonymous'}</div>
                      <Stars r={rev.rating || rev.r || 0} sz={11} />
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--t3)' }}>
                      {rev.createdAt ? new Date(rev.createdAt).toISOString().slice(0, 10) : (rev.d || '')}
                    </div>
                  </div>
                  <div style={{ fontSize: '13.5px', color: 'rgba(255,255,255,0.7)', lineHeight: 1.7 }}>
                    {rev.text || rev.comment || rev.t || ''}
                  </div>
                </div>
              ))}
            </div>
          )
        )}
      </div>
    </div>
  );
}
