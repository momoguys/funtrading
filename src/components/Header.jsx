import R from '../i18n';
import { useAuth } from '../utils/AuthContext';

export default function AppHeader({ page, setPage, lang, setLang, tx, search, onSearch }) {
  const { user, logout } = useAuth();
  const NAV = [
    { k: 'home', l: tx.homeNav },
    { k: 'post', l: tx.postNav },
    { k: 'profile', l: tx.profileNav },
  ];

  const btnBase = {
    padding: '7px 12px', background: 'transparent', border: '1px solid transparent',
    borderRadius: '99px', fontSize: '12px', fontWeight: '500', color: 'var(--t2)',
    cursor: 'pointer', transition: 'all 0.15s', whiteSpace: 'nowrap'
  };

  return (
    <header style={{
      background: 'rgba(8,8,8,0.94)', backdropFilter: 'blur(20px)',
      borderBottom: '1px solid var(--bd)', position: 'sticky', top: 0, zIndex: 100,
      flexShrink: 0
    }}>
      <div style={{ maxWidth: '1440px', margin: '0 auto', padding: '0 24px', display: 'flex', alignItems: 'center', height: '56px', gap: '12px' }}>
        {/* Logo */}
        <div onClick={() => setPage('home')} style={{ display: 'flex', alignItems: 'center', gap: '9px', flexShrink: 0, cursor: 'pointer' }}>
          <img src="/uploads/fb_avatar.png" alt="" style={{ width: '28px', height: '28px', objectFit: 'contain' }} />
          <div style={{ lineHeight: 1 }} className="brand-text">
            <div style={{ fontSize: '15px', fontFamily: "'Archivo Black', sans-serif", fontWeight: '900', letterSpacing: '-0.02em' }}>FunTrading</div>
            <div style={{ fontSize: '8px', fontWeight: '600', color: 'var(--pink)', letterSpacing: '0.09em', textTransform: 'uppercase', marginTop: '2px' }}>by FunFusion</div>
          </div>
        </div>

        {/* Nav buttons */}
        <div style={{ display: 'flex', gap: '3px', marginLeft: 'auto', alignItems: 'center' }}>
          {NAV.map((n) => (
            <button key={n.k} onClick={() => setPage(n.k)}
              onMouseEnter={(e) => { if (page !== n.k) { e.currentTarget.style.color = 'var(--t1)'; e.currentTarget.style.background = 'rgba(255,255,255,0.05)'; } }}
              onMouseLeave={(e) => { if (page !== n.k) { e.currentTarget.style.color = 'var(--t2)'; e.currentTarget.style.background = 'transparent'; } }}
              style={{
                ...btnBase,
                background: page === n.k ? 'rgba(255,0,144,0.1)' : 'transparent',
                border: `1px solid ${page === n.k ? 'rgba(255,0,144,0.3)' : 'transparent'}`,
                fontWeight: page === n.k ? '700' : '500',
                color: page === n.k ? 'var(--pink)' : 'var(--t2)',
              }}>{n.l}</button>
          ))}

          {/* Auth: logged-in user avatar vs login button */}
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
                {user.avatar ? <img src={user.avatar} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : (user.i || user.name?.charAt(0) || '?')}
              </div>
              <button onClick={() => { logout(); }}
                onMouseEnter={(e) => { e.currentTarget.style.color = '#fca5a5'; }}
                onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--t3)'; }}
                style={{
                  ...btnBase, fontSize: '10px', padding: '5px 9px', color: 'var(--t3)',
                  border: '1px solid var(--bd)', borderRadius: '8px'
                }}>{tx.logout || '登出'}</button>
            </div>
          ) : (
            <button onClick={() => setPage('auth')}
              onMouseEnter={(e) => { e.currentTarget.style.background = '#e00080'; e.currentTarget.style.boxShadow = '0 0 20px rgba(255,0,144,0.45)'; e.currentTarget.style.transform = 'scale(1.04)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'var(--pink)'; e.currentTarget.style.boxShadow = '0 0 12px rgba(255,0,144,0.28)'; e.currentTarget.style.transform = 'scale(1)'; }}
              onMouseDown={(e) => { e.currentTarget.style.transform = 'scale(0.95)'; }}
              onMouseUp={(e) => { e.currentTarget.style.transform = 'scale(1.04)'; }}
              style={{
                padding: '7px 14px', background: 'var(--pink)', border: 'none', borderRadius: '99px',
                fontSize: '12px', fontWeight: '700', color: '#fff', cursor: 'pointer',
                boxShadow: '0 0 12px rgba(255,0,144,0.28)', whiteSpace: 'nowrap',
                transition: 'all 0.15s', marginLeft: '4px'
              }}>{tx.loginNav}</button>
          )}
        </div>

        {/* Lang switcher — dropdown */}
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
      </div>
    </header>
  );
}
