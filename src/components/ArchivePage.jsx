import { useState, useEffect } from 'react';
import { api } from '../utils/api';
import { useAuth } from '../utils/AuthContext';
import Icon from './Icon';

export default function ArchivePage({ tx, onView }) {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    api.getSellerItems(user.id)
      .then((d) => {
        const delisted = (d.items || []).filter(m => m.status === 'delisted');
        setItems(delisted);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [user]);

  if (!user) {
    return <div style={{ textAlign: 'center', padding: '80px 24px', color: 'var(--t3)' }}>{tx.loginNav}</div>;
  }

  const formatDate = (dateStr) => {
    if (!dateStr) return '-';
    const d = new Date(dateStr);
    return d.toLocaleDateString('zh-TW', { year: 'numeric', month: '2-digit', day: '2-digit' }) + ' ' +
           d.toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit' });
  };

  return (
    <div style={{ maxWidth: '960px', margin: '0 auto', padding: '28px 24px', animation: 'fadeIn 0.25s ease' }}>
      <div style={{ fontSize: '20px', fontWeight: '800', marginBottom: '20px', display: 'flex', alignItems: 'center', gap: '8px' }}>
        <span><Icon name="box" size={18} style={{ marginRight: 8 }} /></span>
        <span>{tx.statusDelisted || '已下架'}</span>
        <span style={{ fontSize: '13px', fontWeight: '500', color: 'var(--t3)', marginLeft: '4px' }}>({items.length})</span>
      </div>

      {loading ? (
        <div style={{ textAlign: 'center', padding: '60px 0', color: 'var(--t3)' }}>Loading...</div>
      ) : items.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '60px 0', color: 'var(--t3)' }}>
          <div style={{ marginBottom: '10px', opacity: 0.25 }}><Icon name="empty" size={32} /></div>
          <div style={{ fontSize: '14px' }}>{tx.empty || '暫無下架商品'}</div>
        </div>
      ) : (
        <div style={{
          background: 'var(--s1)', border: '1px solid var(--bd)', borderRadius: '14px', overflow: 'hidden'
        }}>
          {/* Table header */}
          <div style={{
            display: 'grid', gridTemplateColumns: 'minmax(160px,2fr) 120px 140px 1fr',
            gap: '12px', padding: '12px 18px', borderBottom: '1px solid var(--bd)',
            fontSize: '11px', fontWeight: '700', color: 'var(--t2)',
            textTransform: 'uppercase', letterSpacing: '0.05em', background: 'rgba(255,255,255,0.02)'
          }}>
            <div>{tx.postTitle || '商品'}</div>
            <div>{tx.sellerInfo || '發布者'}</div>
            <div>{tx.delistAt ? '下架時間' : '下架時間'}</div>
            <div>{tx.delistReasonLabel || '原因'}</div>
          </div>

          {/* Table rows */}
          {items.map((m, i) => (
            <div key={m.id}
              onClick={() => onView && onView(m)}
              style={{
                display: 'grid', gridTemplateColumns: 'minmax(160px,2fr) 120px 140px 1fr',
                gap: '12px', padding: '14px 18px', alignItems: 'center',
                borderBottom: i < items.length - 1 ? '1px solid var(--bd)' : 'none',
                cursor: 'pointer', transition: 'background 0.15s',
                opacity: 0.6, filter: 'grayscale(0.5)',
              }}
              onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.03)'; e.currentTarget.style.opacity = '0.85'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.opacity = '0.6'; }}
            >
              {/* Item info */}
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

              {/* Seller */}
              <div style={{ fontSize: '12px', color: 'var(--t3)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {m.seller?.name || '-'}
              </div>

              {/* Delist time */}
              <div style={{ fontSize: '11px', color: 'var(--t3)', fontFamily: 'monospace' }}>
                {formatDate(m.delistAt)}
              </div>

              {/* Reason */}
              <div style={{ fontSize: '11px', color: 'var(--t3)' }}>
                {m.delistReason || '-'}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
