import React, { useState, useCallback } from 'react';
import { useAuth } from '../utils/AuthContext';

const LANGS = [
  { code: 'zh', label: '中文' },
  { code: 'vi', label: 'Tiếng Việt' },
  { code: 'en', label: 'English' },
  { code: 'th', label: 'ไทย' },
];

export default function MobileAuth({ lang, tx, onSuccess, onLangChange }) {
  const { login, register } = useAuth();
  const [mode, setMode] = useState('login'); // login | register
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [username, setUsername] = useState('');
  const [region, setRegion] = useState(0);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!email || !password) {
      setError(tx.valRequired || 'Required');
      return;
    }
    if (mode === 'register') {
      if (password !== confirmPwd) {
        setError(tx.valConfirmPwd || 'Passwords do not match');
        return;
      }
      if (!username || username.length < 5) {
        setError(tx.valUsername || 'Display name 5-30 characters');
        return;
      }
    }
    setLoading(true);
    try {
      if (mode === 'login') {
        await login(email, password, true);
      } else {
        await register({ email, password, name: username, region });
      }
      onSuccess();
    } catch (e) {
      setError(e.message || 'Failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column', background: 'var(--bg)' }}>
      <div style={{ flex: 1, overflowY: 'auto', padding: '20px 16px', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
        {/* Logo */}
        <div style={{ textAlign: 'center', marginBottom: '32px' }}>
          <div style={{ fontSize: '40px', marginBottom: '8px' }}>🛍️</div>
          <h1 style={{ fontSize: '24px', fontWeight: 800, color: 'var(--t1)', margin: 0 }}>FunOshi</h1>
          <p style={{ fontSize: '13px', color: 'var(--t3)', marginTop: '4px' }}>{tx.heroTag || 'Fandom Merch Platform'}</p>
        </div>

        {/* Tabs */}
        <div style={{ display: 'flex', gap: '0', marginBottom: '20px', background: 'var(--s1)', borderRadius: '10px', padding: '3px' }}>
          <button onClick={() => setMode('login')} style={{
            flex: 1, padding: '10px', borderRadius: '8px', border: 'none',
            background: mode === 'login' ? 'var(--pink)' : 'transparent',
            color: mode === 'login' ? '#fff' : 'var(--t2)',
            fontSize: '14px', fontWeight: 600, cursor: 'pointer', transition: 'all 0.15s',
          }}>{tx.login || 'Login'}</button>
          <button onClick={() => setMode('register')} style={{
            flex: 1, padding: '10px', borderRadius: '8px', border: 'none',
            background: mode === 'register' ? 'var(--pink)' : 'transparent',
            color: mode === 'register' ? '#fff' : 'var(--t2)',
            fontSize: '14px', fontWeight: 600, cursor: 'pointer', transition: 'all 0.15s',
          }}>{tx.register || 'Register'}</button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {mode === 'register' && (
            <input value={username} onChange={e => setUsername(e.target.value.slice(0, 30))} placeholder={tx.username || 'Display Name'} style={{ padding: '12px 14px', background: 'var(--s1)', border: '1px solid var(--bd)', borderRadius: '10px', color: 'var(--t1)', fontSize: '15px', outline: 'none', fontFamily: 'inherit' }} />
          )}
          {mode === 'register' && (
            <select value={region} onChange={e => setRegion(+e.target.value)} style={{ padding: '12px 14px', background: 'var(--s1)', border: '1px solid var(--bd)', borderRadius: '10px', color: 'var(--t1)', fontSize: '15px', outline: 'none', fontFamily: 'inherit', appearance: 'none', backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%23888' stroke-width='2'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E")`, backgroundRepeat: 'no-repeat', backgroundPosition: 'right 12px center' }}>
              {tx.regions?.map((r, i) => <option key={i} value={i}>{r}</option>)}
            </select>
          )}
          <input value={email} onChange={e => setEmail(e.target.value)} placeholder={tx.email || 'Email'} type="email" autoCapitalize="none" style={{ padding: '12px 14px', background: 'var(--s1)', border: '1px solid var(--bd)', borderRadius: '10px', color: 'var(--t1)', fontSize: '15px', outline: 'none', fontFamily: 'inherit' }} />
          <input value={password} onChange={e => setPassword(e.target.value)} placeholder={tx.password || 'Password'} type="password" style={{ padding: '12px 14px', background: 'var(--s1)', border: '1px solid var(--bd)', borderRadius: '10px', color: 'var(--t1)', fontSize: '15px', outline: 'none', fontFamily: 'inherit' }} />
          {mode === 'register' && (
            <input value={confirmPwd} onChange={e => setConfirmPwd(e.target.value)} placeholder={tx.confirmPwd || 'Confirm Password'} type="password" style={{ padding: '12px 14px', background: 'var(--s1)', border: '1px solid var(--bd)', borderRadius: '10px', color: 'var(--t1)', fontSize: '15px', outline: 'none', fontFamily: 'inherit' }} />
          )}
          {error && <div style={{ padding: '8px 12px', background: 'rgba(255,80,80,0.1)', borderRadius: '8px', color: '#ff5050', fontSize: '13px' }}>{error}</div>}
          <button type="submit" disabled={loading} style={{
            padding: '14px', borderRadius: '12px', background: 'var(--pink)', border: 'none',
            color: '#fff', fontSize: '16px', fontWeight: 700, cursor: loading ? 'default' : 'pointer',
            opacity: loading ? 0.6 : 1,
          }}>
            {loading ? '...' : (mode === 'login' ? tx.loginBtn || 'Sign In' : tx.registerBtn || 'Create Account')}
          </button>
        </form>

        {/* Language */}
        <div style={{ marginTop: '24px', textAlign: 'center' }}>
          <div style={{ fontSize: '12px', color: 'var(--t3)', marginBottom: '8px' }}>{lang === 'zh' ? '语言' : lang === 'vi' ? 'Ngôn ngữ' : 'Language'}</div>
          <div style={{ display: 'flex', gap: '6px', justifyContent: 'center', flexWrap: 'wrap' }}>
            {LANGS.map(l => (
              <button key={l.code} onClick={() => onLangChange(l.code)} style={{
                padding: '4px 10px', borderRadius: '99px',
                background: lang === l.code ? 'var(--pink)' : 'var(--s2)',
                color: lang === l.code ? '#fff' : 'var(--t2)',
                border: 'none', fontSize: '12px', fontWeight: 600, cursor: 'pointer',
              }}>{l.label}</button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
