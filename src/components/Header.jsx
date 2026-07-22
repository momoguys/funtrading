import R, { getDefaultAvatar } from '../i18n';
import { useAuth } from '../utils/AuthContext';
import { tactile } from './SharedUI';
import { api } from '../utils/api';
import { useState, useEffect, useRef } from 'react';
import { useMedia } from '../utils/useMedia';
import AIInputModal from './AIInputModal';

export default function AppHeader({ page, setPage, lang, setLang, tx, search, onSearch, onViewItem, categories, ips, tagDefs, onAIPosted }) {
  const { user, logout } = useAuth();
  const [notifOpen, setNotifOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [notifs, setNotifs] = useState([]);
  const [aiModalOpen, setAiModalOpen] = useState(false);
  const notifRef = useRef();
  const isMobile = useMedia('(max-width: 768px)');

  const toggleSidebar = () => {
    window.dispatchEvent(new CustomEvent('toggle-sidebar'));
  };

  useEffect(() => {
    if (!user) { setUnread(0); setNotifs([]); return; }
    const fetchUnread = async () => {
      try {
        const d = await api.getUnreadCount();
        setUnread(d.count || 0);
      } catch { /* silent */ }
    };
    fetchUnread();
    const iv = setInterval(fetchUnread, 30000);
    return () => clearInterval(iv);
  }, [user]);

  useEffect(() => {
    if (!notifOpen) return;
    const h = (e) => { if (notifRef.current && !notifRef.current.contains(e.target)) setNotifOpen(false); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [notifOpen]);

  const openNotifs = async () => {
    try {
      const d = await api.getNotifications();
      setNotifs(d.notifications || []);
    } catch { /* silent */ }
    setNotifOpen(!notifOpen);
  };

  const markOne = async (id, itemId, commentId) => {
    try { await api.markNotifRead(id); setUnread((u) => Math.max(0, u - 1)); } catch {}
    setNotifOpen(false);
    if (itemId && onViewItem) {
      try {
        const d = await api.getItem(itemId);
        if (d.item) {
          window._scrollToComment = commentId || true;
          onViewItem(d.item);
        }
      } catch { /* ignore */ }
    }
  };

  const markAll = async () => {
    try { await api.markAllNotifRead(); setUnread(0); } catch {}
    setNotifOpen(false);
  };

  const formatNotifTime = (ts) => {
    const d = new Date(ts);
    const now = new Date();
    const diff = now - d;
    if (diff < 3600000) return `${Math.floor(diff / 60000)}m`;
    if (diff < 86400000) return `${Math.floor(diff / 3600000)}h`;
    return d.toLocaleDateString();
  };

  const noiseSvg = `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='200' height='200'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.7' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='0.04'/%3E%3C/svg%3E`;

  return (
    <>
    <header className="app-header" style={{
      position: 'sticky', top: 0, zIndex: 100, flexShrink: 0,
      backdropFilter: 'blur(20px)',
      backgroundColor: 'rgba(8,8,8,0.93)',
      backgroundImage: `
        url("${noiseSvg}"),
        radial-gradient(ellipse 80% 70% at 15% 30%, rgba(255,0,144,0.06) 0%, transparent 55%),
        radial-gradient(ellipse 60% 90% at 85% 70%, rgba(100,0,255,0.05) 0%, transparent 60%)
      `.replace(/\n\s+/g, ' '),
      backgroundSize: `
        200px 200px,
        100% 100%, 100% 100%
      `.replace(/\n\s+/g, ' '),
      backgroundPosition: '0 0, 0 0, 0 0, 0 0, 0 0, 0 0, 0 0, 0 0',
      padding: isMobile ? '22px 0 12px 0' : '30px 0 20px 0',
    }}>
      <div style={{
        maxWidth: '1440px', margin: '0 auto',
        padding: '0 16px',
        display: 'flex', alignItems: 'center', justifyContent: isMobile ? 'space-between' : 'center',
        gap: '12px',
        minHeight: isMobile ? '44px' : '68px',
      }}>
        {isMobile && page === 'home' && (
          <button className="hamburger-menu" onClick={toggleSidebar}
            onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.08)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
            style={{
              width: '36px', height: '36px', borderRadius: '10px',
              background: 'transparent', border: '1px solid var(--bd)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              cursor: 'pointer', transition: 'background 0.15s',
              flexShrink: 0, padding: 0,
            }}
            aria-label="Toggle menu"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.7)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <line x1="3" y1="6" x2="21" y2="6" />
              <line x1="3" y1="12" x2="21" y2="12" />
              <line x1="3" y1="18" x2="21" y2="18" />
            </svg>
          </button>
        )}

        {!isMobile && (
          <div onClick={() => setPage('home')} className="header-logo" style={{ display: 'flex', alignItems: 'center', gap: '9px', flexShrink: 0, cursor: 'pointer' }}>
            <img src="/backgroud/logo_FUN.png" alt="FunOshi" style={{ height: '68px', width: 'auto', display: 'block' }} />
          </div>
        )}

        {!isMobile && (
        <div className="header-slogan" style={{ display: 'flex', alignItems: 'center', gap: '6px', marginLeft: '32px', fontSize: '12px', color: 'rgba(255,255,255,0.85)', fontWeight: '500', letterSpacing: '0.02em', whiteSpace: 'nowrap' }}>
          <div className="header-buy-sell" style={{ display: 'flex', alignItems: 'center', background: 'rgba(255,255,255,0.04)', borderRadius: '99px', padding: '2px', gap: '0px' }}>
            <button onClick={() => setPage('home')} {...tactile}
              onMouseEnter={(e) => { if (page !== 'home') { e.currentTarget.style.color = 'var(--t1)'; } }}
              onMouseLeave={(e) => { if (page !== 'home') { e.currentTarget.style.color = 'var(--t3)'; e.currentTarget.style.transform = ''; } }}
              style={{ padding: '3px 10px', border: 'none', borderRadius: '99px', fontSize: '9px', fontWeight: page === 'home' ? '700' : '500', color: page === 'home' ? '#fff' : 'var(--t3)', background: page === 'home' ? 'var(--pink)' : 'transparent', cursor: 'pointer', transition: 'all 0.2s cubic-bezier(0.33, 1, 0.68, 1)', whiteSpace: 'nowrap' }}>BUY</button>
            <button onClick={() => setPage('post')} {...tactile}
              onMouseEnter={(e) => { if (page !== 'post') { e.currentTarget.style.color = 'var(--t1)'; } }}
              onMouseLeave={(e) => { if (page !== 'post') { e.currentTarget.style.color = 'var(--t3)'; e.currentTarget.style.transform = ''; } }}
              style={{ padding: '3px 10px', border: 'none', borderRadius: '99px', fontSize: '9px', fontWeight: page === 'post' ? '700' : '500', color: page === 'post' ? '#fff' : 'var(--t3)', background: page === 'post' ? 'var(--pink)' : 'transparent', cursor: 'pointer', transition: 'all 0.2s cubic-bezier(0.33, 1, 0.68, 1)', whiteSpace: 'nowrap' }}>SELL</button>
          </div>
          <span>merch to fund more merch 🎁🤦</span>
        </div>
        )}

        <div style={{ flex: 1, minWidth: isMobile ? '0' : '12px' }} />

        {/* Mobile login button */}
        {isMobile && !user && (
          <button onClick={() => setPage('auth')}
            {...tactile}
            style={{
              padding: '6px 14px', borderRadius: '99px', background: 'var(--pink)',
              fontSize: '12px', fontWeight: '700', color: '#fff', cursor: 'pointer',
              border: '1px solid rgba(255,255,255,0.14)',
              whiteSpace: 'nowrap', flexShrink: 0
            }}>{tx.loginNav}</button>
        )}

        {/* Mobile user avatar when logged in */}
        {isMobile && user && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
            <div onClick={() => setPage('profile')} style={{
              width: '30px', height: '30px', borderRadius: '50%', flexShrink: 0,
              background: user.color || 'var(--pink)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              color: '#fff', fontSize: '11px', fontWeight: '800', cursor: 'pointer',
              border: '2px solid rgba(255,0,144,0.3)', overflow: 'hidden'
            }}>
              {user.avatar ? <img src={user.avatar} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <img src={getDefaultAvatar(user.id)} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />}
            </div>
            <button onClick={() => { logout(); }}
              {...tactile}
              style={{
                padding: '4px 10px', borderRadius: '99px',
                fontSize: '10px', fontWeight: '600', color: 'var(--t3)',
                border: '1px solid var(--bd)',
                background: 'transparent', cursor: 'pointer',
                flexShrink: 0
              }}>{tx.logout || '登出'}</button>
          </div>
        )}

        {!isMobile && (
          <div style={{ display: 'flex', alignItems: 'center' }}>
            {user ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginLeft: '4px' }}>
                <div onClick={() => setPage('profile')} style={{
                  width: '30px', height: '30px', borderRadius: '50%',
                  background: user.color || 'var(--pink)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  color: '#fff', fontSize: '11px', fontWeight: '800', cursor: 'pointer',
                  border: '2px solid rgba(255,0,144,0.3)', transition: 'all 0.15s',
                  flexShrink: 0, overflow: 'hidden'
                }}
                  onMouseEnter={(e) => { e.currentTarget.style.boxShadow = '0 0 12px rgba(255,0,144,0.4)'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.boxShadow = 'none'; }}
                >
                  {user.avatar ? <img src={user.avatar} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <img src={getDefaultAvatar(user.id)} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />}
                </div>
                <button onClick={() => { logout(); }}
                  {...tactile}
                  onMouseEnter={(e) => { e.currentTarget.style.color = '#fca5a5'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--t3)'; e.currentTarget.style.transform = ''; }}
                  style={{
                    fontSize: '10px', padding: '5px 9px', color: 'var(--t3)',
                    border: '1px solid var(--bd)', borderRadius: '8px',
                    background: 'transparent', cursor: 'pointer', transition: 'color 0.2s'
                  }}>{tx.logout || '登出'}</button>
              </div>
            ) : (
              <button onClick={() => setPage('auth')}
                {...tactile}
                onMouseEnter={(e) => { e.currentTarget.style.background = '#e00080'; e.currentTarget.style.boxShadow = '0 0 20px rgba(255,0,144,0.45)'; e.currentTarget.style.transform = 'scale(1.04)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = 'var(--pink)'; e.currentTarget.style.boxShadow = 'none'; e.currentTarget.style.transform = 'scale(1)'; }}
                style={{
                  padding: '7px 14px', borderRadius: '99px', background: 'var(--pink)',
                  fontSize: '12px', fontWeight: '700', color: '#fff', cursor: 'pointer',
                  border: '1px solid rgba(255,255,255,0.14)',
                  whiteSpace: 'nowrap', marginLeft: '4px', transition: 'all 0.2s cubic-bezier(0.33, 1, 0.68, 1)'
                }}>{tx.loginNav}</button>
            )}
          </div>
        )}

        {user && (
          <div ref={notifRef} style={{ flexShrink: 0, position: 'relative' }}>
            <button onClick={openNotifs}
              onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--t1)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--t2)'; }}
              style={{
                width: '34px', height: '34px', borderRadius: '50%',
                background: notifOpen ? 'rgba(255,255,255,0.06)' : 'transparent',
                border: '1px solid transparent', color: 'var(--t2)', cursor: 'pointer',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: '16px', transition: 'all 0.15s', position: 'relative'
              }}>
              🔔
              {unread > 0 && (
                <span style={{
                  position: 'absolute', top: '-2px', right: '-4px',
                  minWidth: '16px', height: '16px', borderRadius: '99px',
                  background: 'var(--pink)', color: '#fff', fontSize: '9px', fontWeight: '800',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  padding: '0 4px', boxShadow: '0 0 8px rgba(255,0,144,0.4)'
                }}>{unread > 99 ? '99+' : unread}</span>
              )}
            </button>

            {notifOpen && (
              <div style={{
                position: 'absolute', top: '42px', right: '0',
                width: '320px', maxHeight: '400px', overflowY: 'auto',
                background: '#151515', borderRadius: '14px',
                border: '1px solid rgba(255,255,255,0.1)',
                boxShadow: '0 20px 50px rgba(0,0,0,0.6)',
                zIndex: 200, animation: 'scaleIn 0.18s ease',
              }}>
                <div style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  padding: '12px 16px', borderBottom: '1px solid var(--bd)'
                }}>
                  <span style={{ fontSize: '13px', fontWeight: '800', color: 'var(--t1)' }}>
                    {tx.notifications || 'Notifications'}
                  </span>
                  {unread > 0 && (
                    <button onClick={markAll}
                      style={{
                        fontSize: '11px', color: 'var(--pink)', background: 'transparent',
                        border: 'none', cursor: 'pointer', fontWeight: '600'
                      }}>{tx.markAllRead || 'Mark all read'}</button>
                  )}
                </div>

                {notifs.length === 0 ? (
                  <div style={{ padding: '24px 16px', textAlign: 'center', color: 'var(--t3)', fontSize: '13px' }}>
                    {tx.noNotifications || 'No notifications yet'}
                  </div>
                ) : (
                  <div>
                    {notifs.map((n) => (
                      <div key={n.id} onClick={() => markOne(n.id, n.related_item_id, n.comment_id)}
                        style={{
                          padding: '11px 16px', cursor: 'pointer', display: 'flex', gap: '10px',
                          alignItems: 'flex-start', borderBottom: '1px solid rgba(255,255,255,0.04)',
                          background: n.is_read ? 'transparent' : 'rgba(255,0,144,0.04)',
                          transition: 'background 0.15s'
                        }}
                        onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.04)'; }}
                        onMouseLeave={(e) => { e.currentTarget.style.background = n.is_read ? 'transparent' : 'rgba(255,0,144,0.04)'; }}
                      >
                        {!n.is_read && (
                          <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: 'var(--pink)', flexShrink: 0, marginTop: '5px' }} />
                        )}
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: '12px', color: 'var(--t1)', lineHeight: 1.5, marginBottom: '3px' }}>
                            {n.message}
                          </div>
                          <span style={{ fontSize: '10px', color: 'var(--t3)' }}>
                            {n.type === 'comment' ? '💬 ' : ''}{formatNotifTime(n.created_at)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* AI Smart Post button */}
        {user && (
          <button
            onClick={() => setAiModalOpen(true)}
            title={lang === 'zh' ? 'AI 智能发布' : lang === 'vi' ? 'Đăng tin AI' : 'AI Smart Post'}
            style={{
              width: '34px', height: '34px', borderRadius: '50%',
              background: 'linear-gradient(135deg, rgba(234,51,142,0.18), rgba(234,51,142,0.06))',
              border: '1px solid rgba(234,51,142,0.35)',
              color: 'var(--pink)', cursor: 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: '15px', transition: 'all 0.15s', flexShrink: 0,
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = 'linear-gradient(135deg, rgba(234,51,142,0.35), rgba(234,51,142,0.15))';
              e.currentTarget.style.transform = 'scale(1.08)';
              e.currentTarget.style.boxShadow = '0 0 14px rgba(234,51,142,0.4)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'linear-gradient(135deg, rgba(234,51,142,0.18), rgba(234,51,142,0.06))';
              e.currentTarget.style.transform = 'scale(1)';
              e.currentTarget.style.boxShadow = 'none';
            }}
          >
            ✨
          </button>
        )}

        {!isMobile && (
          <div style={{ flexShrink: 0 }}>
            <select value={lang} onChange={(e) => setLang(e.target.value)}
              style={{
                padding: '5px 8px', background: 'var(--s2)', border: '1px solid var(--bd)',
                borderRadius: '8px', fontSize: '11px', fontWeight: '600', color: 'var(--t2)',
                cursor: 'pointer', outline: 'none', fontFamily: 'inherit',
                appearance: 'none', WebkitAppearance: 'none',
                backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='10' viewBox='0 0 24 24' fill='none' stroke='%23888' stroke-width='2.5'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E")`,
                backgroundRepeat: 'no-repeat', backgroundPosition: 'right 6px center', paddingRight: '22px'
              }}>
              {Object.entries(R).map(([k, v]) => (
                <option key={k} value={k} style={{ background: '#1a1a1a', color: '#f2f2f2' }}>{v.label}</option>
              ))}
            </select>
          </div>
        )}
      </div>
    </header>
    <div style={{
      height: '20px',
      backgroundColor: 'rgba(8,8,8,0.93)',
      borderBottom: '1px solid var(--bd)',
      position: 'sticky',
      top: '0',
      zIndex: 99,
      marginTop: '-1px',
    }} />
    <AIInputModal
      open={aiModalOpen}
      onClose={() => setAiModalOpen(false)}
      lang={lang}
      tx={tx}
      categories={categories}
      ips={ips}
      tagDefs={tagDefs}
      onPosted={onAIPosted}
    />
    </>
  );
}
