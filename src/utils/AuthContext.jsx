import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { api, setCacheUser } from '../utils/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // 监听 API 401 事件：cookie 失效或不匹配时强制登出
  useEffect(() => {
    const onAuthFail = () => {
      // 清除前端状态，不调用 api.logout() 避免循环
      setCacheUser(null);
      setUser(null);
    };
    window.addEventListener('funoshi-auth-fail', onAuthFail);
    return () => window.removeEventListener('funoshi-auth-fail', onAuthFail);
  }, []);

  useEffect(() => {
    // Check if user is logged in by calling /api/auth/me
    // The backend will read the httpOnly cookie automatically
    api.me()
      .then((data) => {
        setCacheUser(data.user?.id || null);
        setUser(data.user);
      })
      .catch(() => {
        setCacheUser(null);
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, []);

  const login = useCallback(async (email, password, rememberMe) => {
    const data = await api.login({ email, password, rememberMe });
    setCacheUser(data.user?.id || null);
    setUser(data.user);
    return data.user;
  }, []);

  const register = useCallback(async (body) => {
    const data = await api.register(body);
    setCacheUser(data.user?.id || null);
    setUser(data.user);
    return data.user;
  }, []);

  const logout = useCallback(async () => {
    // Call logout endpoint to clear httpOnly cookie
    try {
      await api.logout();
    } catch { /* ignore */ }
    setCacheUser(null);
    setUser(null);
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const data = await api.me();
      setCacheUser(data.user?.id || null);
      setUser(data.user);
    } catch { /* ignore */ }
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
