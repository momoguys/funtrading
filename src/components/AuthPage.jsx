import { useState } from 'react';
import { useAuth } from '../utils/AuthContext';
import { api } from '../utils/api';
import { PinkBtn, FInput } from './SharedUI';
import { required, isEmail, isPassword, isUsername, isConfirmPwd, isFb, isLine, isIg, isTg, validate, maxLen } from '../utils/validate';

const CHS = [
  { k: 'fb', icon: 'f', bg: '#1877f2', phL: 'fbPh', vFn: isFb },
  { k: 'line', icon: 'L', bg: '#06c755', phL: 'linePh', vFn: isLine },
  { k: 'ig', icon: '◈', bg: 'linear-gradient(45deg,#f09433,#dc2743,#bc1888)', phL: 'igPh', vFn: isIg },
  { k: 'tg', icon: '✈', bg: '#229ED9', phL: 'tgPh', vFn: isTg },
];

const INIT = { email: '', username: '', password: '', confirmPwd: '', region: 0, rememberMe: false, agree: false, fb: '', line: '', ig: '', tg: '' };

export default function AuthPage({ lang, tx, setPage }) {
  const { login, register } = useAuth();
  const [tab, setTab] = useState('login');
  const [f, setF] = useState(INIT);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [registerStep, setRegisterStep] = useState(0); // kept for compatibility, always 0
  const s = (k) => (e) => {
    const val = e.target.type === 'checkbox' ? e.target.checked : (k === 'region' ? +e.target.value : e.target.value);
    setF((p) => ({ ...p, [k]: val }));
    // Clear field error on change
    if (fieldErrors[k]) setFieldErrors((p) => { const n = { ...p }; delete n[k]; return n; });
  };

  const hasAnySocial = () => f.fb.trim() || f.line.trim() || f.ig.trim() || f.tg.trim();
  const { refreshUser } = useAuth();

  const handleLogin = async () => {
    setError('');
    setFieldErrors({});
    // Validate login fields
    const r1 = validate(f.email, [required, isEmail], tx);
    const r2 = validate(f.password, [required], tx);
    if (!r1.valid || !r2.valid) {
      const fe = {};
      if (!r1.valid) fe.email = r1.error;
      if (!r2.valid) fe.password = r2.error;
      setFieldErrors(fe);
      return;
    }
    try {
      setLoading(true);
      const user = await login(f.email, f.password);
      if (!user.fb && !user.line && !user.ig && !user.tg) {
        setPage('profile');
      } else {
        setPage('home');
      }
    } catch (e) {
      setError(e.message || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async () => {
    setError('');
    setFieldErrors({});
    // Validate account fields
    const fe = {};
    const checks = [
      ['email', [required, isEmail]],
      ['username', [required, isUsername]],
      ['password', [required, isPassword]],
      ['confirmPwd', [required, isConfirmPwd(f.password)]],
    ];
    for (const [k, rules] of checks) {
      const r = validate(f[k], rules, tx);
      if (!r.valid) fe[k] = r.error;
    }
    if (Object.keys(fe).length > 0) {
      setFieldErrors(fe);
      return;
    }
    try {
      setLoading(true);
      await register({
        email: f.email,
        username: f.username,
        password: f.password,
        region: f.region,
      });
      // Account created — go directly to home, social contacts can be added in profile
      setPage('home');
    } catch (e) {
      setError(e.message || 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveSocial = async () => {
    setError('');
    setFieldErrors({});
    // Social fields: optional individually, but at least one required
    if (!hasAnySocial()) {
      setFieldErrors({ social: tx.socialRequired });
      return;
    }
    const fe = {};
    for (const ch of CHS) {
      const v = f[ch.k].trim();
      if (v) {
        const r = validate(v, [ch.vFn], tx);
        if (!r.valid) fe[ch.k] = r.error;
      }
    }
    if (Object.keys(fe).length > 0) {
      setFieldErrors(fe);
      return;
    }
    try {
      setLoading(true);
      // Update profile with social contacts
      await api.updateProfile({
        fb: f.fb.trim(),
        line: f.line.trim(),
        ig: f.ig.trim(),
        tg: f.tg.trim(),
      });
      await refreshUser();
      setPage('home');
    } catch (e) {
      setError(e.message || 'Failed to save contacts');
    } finally {
      setLoading(false);
    }
  };

  const skipSocial = () => {
    setPage('home');
  };

  const showFieldErr = (k) => fieldErrors[k] ? (
    <div style={{ fontSize: '11px', color: '#fca5a5', marginTop: '-8px', marginBottom: '10px' }}>{fieldErrors[k]}</div>
  ) : null;

  return (
    <div style={{ minHeight: 'calc(100vh - 58px)', display: 'flex', alignItems: 'stretch' }}>
      {/* Left hero panel */}
      <div className="auth-hero" style={{
        flex: '0 0 42%', background: 'linear-gradient(150deg,#0a0a0a,#12001a 70%)',
        display: 'flex', flexDirection: 'column', justifyContent: 'center',
        padding: '60px 52px', position: 'relative', overflow: 'hidden'
      }}>
        <div style={{ position: 'absolute', width: '400px', height: '400px', borderRadius: '50%', background: 'radial-gradient(circle,rgba(255,0,144,0.1),transparent 65%)', top: '-120px', right: '-100px', pointerEvents: 'none' }} />
        <div style={{ position: 'relative', zIndex: 1 }}>
          <img src="/uploads/fb_avatar.png" alt="" style={{ width: '48px', height: '48px', objectFit: 'contain', marginBottom: '20px' }} />
          <div style={{ fontSize: '34px', fontWeight: '800', letterSpacing: '-0.03em', lineHeight: 1.1, marginBottom: '10px' }}>
            Fun<span style={{ color: 'var(--pink)' }}>Trading</span>
          </div>
          <div style={{ fontSize: '13px', color: 'rgba(255,255,255,0.35)', marginBottom: '30px' }}>{tx.heroTag}</div>
          {tx.heroFeatures.map(([icon, text], i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '12px' }}>
              <div style={{ width: '34px', height: '34px', background: 'rgba(255,0,144,0.08)', border: '1px solid rgba(255,0,144,0.18)', borderRadius: '10px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '15px', flexShrink: 0 }}>{icon}</div>
              <span style={{ fontSize: '13px', color: 'rgba(255,255,255,0.5)' }}>{text}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Right form panel */}
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '40px 24px' }}>
        <div style={{ width: '100%', maxWidth: '400px', animation: 'scaleIn 0.28s ease' }}>
          {/* Login/Register toggle */}
          <div style={{ display: 'flex', background: 'var(--s2)', borderRadius: '12px', padding: '4px', marginBottom: '24px', border: '1px solid var(--bd)' }}>
            {['login', 'register'].map((t) => (
              <button key={t} onClick={() => { setTab(t); setError(''); setFieldErrors({}); setRegisterStep(0); }}
                onMouseEnter={(e) => { if (tab !== t) { e.currentTarget.style.color = 'var(--t1)'; } }}
                onMouseLeave={(e) => { if (tab !== t) { e.currentTarget.style.color = 'var(--t2)'; } }}
                style={{
                flex: 1, padding: '10px', background: tab === t ? 'var(--pink)' : 'transparent',
                border: 'none', borderRadius: '9px', fontSize: '14px', fontWeight: '700',
                color: tab === t ? '#fff' : 'var(--t2)', cursor: 'pointer', transition: 'all 0.2s',
                boxShadow: tab === t ? '0 0 14px rgba(255,0,144,0.3)' : 'none'
              }}>{t === 'login' ? tx.login : tx.register}</button>
            ))}
          </div>

          {error && (
            <div style={{ background: 'rgba(220,38,38,0.1)', border: '1px solid rgba(220,38,38,0.3)', borderRadius: '10px', padding: '10px 14px', marginBottom: '14px', fontSize: '13px', color: '#fca5a5' }}>
              {error}
            </div>
          )}

          {/* Unified form — login mode */}
          {tab === 'login' ? (
            <div key="l" style={{ animation: 'fadeIn 0.25s ease' }}>
              <FInput label={tx.email} placeholder="you@example.com" type="email" value={f.email} onChange={s('email')} />
              {showFieldErr('email')}
              <FInput label={tx.password} placeholder="••••••••" type="password" value={f.password} onChange={s('password')} />
              {showFieldErr('password')}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '13px', color: 'var(--t2)' }}>
                  <input type="checkbox" checked={f.rememberMe} onChange={s('rememberMe')} style={{ accentColor: 'var(--pink)' }} />
                  {tx.rememberMe}
                </label>
                <span style={{ fontSize: '13px', color: 'var(--pink)', cursor: 'pointer', fontWeight: '600' }}>{tx.forgotPwd}</span>
              </div>
              <PinkBtn onClick={handleLogin} disabled={loading}>{loading ? <span className="spinner-sm" /> : tx.loginBtn}</PinkBtn>
              <div style={{ textAlign: 'center', fontSize: '13px', color: 'var(--t3)', marginTop: '14px' }}>
                {tx.noAccount} <span onClick={() => setTab('register')} style={{ color: 'var(--pink)', cursor: 'pointer', fontWeight: '700' }}>{tx.register}</span>
              </div>
            </div>
          ) : registerStep === 1 ? (
            /* ── Register Step 2: Social Contacts ── */
            <div key="r2" style={{ animation: 'fadeIn 0.25s ease' }}>
              <div style={{ marginBottom: '18px' }}>
                <div style={{ fontSize: '17px', fontWeight: '800', marginBottom: '4px' }}>{tx.registerStep2Title}</div>
                <div style={{ fontSize: '12px', color: 'var(--t3)' }}>{tx.registerStep2Hint}</div>
              </div>
              {showFieldErr('social')}
              {CHS.map((ch) => (
                <div key={ch.k}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '4px' }}>
                    <div style={{ width: '32px', height: '32px', borderRadius: '8px', background: ch.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontWeight: '900', fontSize: '13px', flexShrink: 0 }}>{ch.icon}</div>
                    <input value={f[ch.k]} onChange={s(ch.k)} placeholder={tx[ch.phL]} maxLength={100} style={{
                      flex: 1, padding: '9px 11px', background: 'var(--s2)', border: `1px solid ${fieldErrors[ch.k] ? 'rgba(220,38,38,0.5)' : 'var(--bd)'}`,
                      borderRadius: '8px', fontSize: '13px', color: 'var(--t1)', outline: 'none',
                      fontFamily: 'inherit', transition: 'border-color 0.2s'
                    }}
                      onFocus={(e) => { e.target.style.borderColor = fieldErrors[ch.k] ? 'rgba(220,38,38,0.5)' : 'rgba(255,0,144,0.45)'; }}
                      onBlur={(e) => { e.target.style.borderColor = fieldErrors[ch.k] ? 'rgba(220,38,38,0.5)' : 'var(--bd)'; }}
                    />
                  </div>
                  {showFieldErr(ch.k)}
                </div>
              ))}
              <PinkBtn disabled={loading} onClick={handleSaveSocial}>{loading ? <span className="spinner-sm" /> : tx.registerStep2Btn}</PinkBtn>
              <div style={{ textAlign: 'center', marginTop: '12px' }}>
                <span onClick={skipSocial} style={{ fontSize: '13px', color: 'var(--t3)', cursor: 'pointer', fontWeight: '600' }}>{tx.registerStep2Skip}</span>
              </div>
            </div>
          ) : (
            /* ── Register Step 1: Account Info ── */
            <div key="r" style={{ animation: 'fadeIn 0.25s ease' }}>
              <FInput label={tx.username} placeholder={tx.username} value={f.username} onChange={s('username')} maxLength={30} />
              {showFieldErr('username')}
              <FInput label={tx.email} placeholder="you@example.com" type="email" value={f.email} onChange={s('email')} />
              {showFieldErr('email')}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(140px,1fr))', gap: '11px' }}>
                <FInput label={tx.password} placeholder="••••••••" type="password" value={f.password} onChange={s('password')} maxLength={64} />
                <FInput label={tx.confirmPwd} placeholder="••••••••" type="password" value={f.confirmPwd} onChange={s('confirmPwd')} maxLength={64} />
              </div>
              {showFieldErr('password')}
              {showFieldErr('confirmPwd')}
              <div style={{ marginBottom: '13px' }}>
                <label style={{ display: 'block', fontSize: '11px', fontWeight: '700', color: 'var(--t2)', marginBottom: '5px', letterSpacing: '0.06em', textTransform: 'uppercase' }}>{tx.region}</label>
                <select value={f.region} onChange={s('region')} style={{ width: '100%', padding: '11px 13px', background: 'var(--s2)', border: '1px solid var(--bd)', borderRadius: '10px', fontSize: '14px', color: 'var(--t1)', outline: 'none', fontFamily: 'inherit', cursor: 'pointer' }}>
                  {tx.regions.map((r, i) => <option key={i} value={i}>{r}</option>)}
                </select>
              </div>

              <label style={{ display: 'flex', gap: '10px', alignItems: 'flex-start', marginBottom: '17px', cursor: 'pointer' }}>
                <input type="checkbox" checked={f.agree} onChange={s('agree')} style={{ marginTop: '3px', accentColor: 'var(--pink)', flexShrink: 0 }} />
                <span style={{ fontSize: '12px', color: 'var(--t3)', lineHeight: 1.6 }}>{tx.agreeTerms}</span>
              </label>
              <PinkBtn disabled={!f.agree || loading} onClick={handleRegister}>{loading ? <span className="spinner-sm" /> : tx.registerBtn}</PinkBtn>
              <div style={{ textAlign: 'center', fontSize: '13px', color: 'var(--t3)', marginTop: '14px' }}>
                {tx.alreadyHave} <span onClick={() => setTab('login')} style={{ color: 'var(--pink)', cursor: 'pointer', fontWeight: '700' }}>{tx.login}</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
