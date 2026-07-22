import React, { useState, useCallback, useEffect, useRef } from 'react';
import { useAuth } from '../utils/AuthContext';
import { api } from '../utils/api';
import R from '../i18n';
import { SUPPORTED_LANGS } from '../utils/slug';
import MobileHome from './MobileHome';
import MobileItem from './MobileItem';
import MobileSearch from './MobileSearch';
import MobilePost from './MobilePost';
import MobileProfile from './MobileProfile';
import MobileAuth from './MobileAuth';
import MobileChat from './MobileChat';

// Bottom tab bar icons
const TAB_ICONS = {
  home: (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 9.5L12 3l9 6.5V20a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1V9.5z" />
    </svg>
  ),
  search: (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
    </svg>
  ),
  post: (
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" />
    </svg>
  ),
  fav: (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
    </svg>
  ),
  chat: (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
    </svg>
  ),
  profile: (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" />
    </svg>
  ),
};

const TABS = ['home', 'search', 'post', 'chat', 'profile'];

export default function MobileApp({ lang: initialLang }) {
  const { user } = useAuth();
  const [lang, setLang] = useState(() => {
    try {
      const saved = localStorage.getItem('ft_lang');
      if (saved && SUPPORTED_LANGS.includes(saved)) return saved;
    } catch {}
    const nav = navigator.language || '';
    if (/^vi\b/i.test(nav)) return 'vi';
    if (/^zh\b/i.test(nav)) return 'zh';
    if (/^th\b/i.test(nav)) return 'th';
    return 'en';
  });

  const [tab, setTab] = useState('home');
  const [stack, setStack] = useState([]); // page stack for detail views: [{ page: 'item', item }]
  const [selItem, setSelItem] = useState(null);
  const [favIds, setFavIds] = useState([]);
  const [categories, setCategories] = useState([]);
  const [ips, setIps] = useState([]);
  const [tagDefs, setTagDefs] = useState([]);
  const [refreshSignal, setRefreshSignal] = useState(0);
  // Fix #3a: 保存从详情页带入的聊天 peerId，用于打开聊天页时自动定位对话
  const [chatPeerId, setChatPeerId] = useState(null);
  const [chatPeerInfo, setChatPeerInfo] = useState(null);
  const tx = R[lang] || R.en;

  // Load seed data
  useEffect(() => {
    api.getCategories().then(d => setCategories(d.categories || [])).catch(() => {});
    api.getIps().then(d => setIps(d.ips || [])).catch(() => {});
    api.getTags().then(d => setTagDefs(d.tags || [])).catch(() => {});
  }, []);

  // Load favorites
  useEffect(() => {
    if (user) {
      api.getFavorites().then(d => setFavIds(d.favorites || [])).catch(() => {});
    } else {
      setFavIds([]);
    }
  }, [user]);

  // Persist lang
  useEffect(() => {
    try { localStorage.setItem('ft_lang', lang); } catch {}
  }, [lang]);

  // Update URL to /mobile
  useEffect(() => {
    if (!window.location.pathname.startsWith('/mobile')) {
      window.history.replaceState({}, '', '/mobile');
    }
  }, []);

  // Handle ?chat=peerId deep link from item page
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const chatPeer = params.get('chat');
    const chatName = params.get('chatName');
    const chatAvatar = params.get('chatAvatar');
    if (chatPeer && user) {
      setChatPeerId(chatPeer);
      if (chatName || chatAvatar) {
        setChatPeerInfo({ name: chatName || '', avatar: chatAvatar || '' });
      }
      setTab('chat');
      // Clean URL — 使用 replaceState 替换历史记录，避免后退回到详情页
      // Fix #3b: 用 replaceState 清除 chat 参数，防止浏览器后退返回到详情页
      window.history.replaceState({}, '', '/mobile');
    }
  }, [user]);

  const pushPage = useCallback((page, data) => {
    setStack(prev => [...prev, { page, ...data }]);
  }, []);

  const popPage = useCallback(() => {
    setStack(prev => prev.slice(0, -1));
  }, []);

  const openItem = useCallback((item) => {
    setSelItem(item);
    pushPage('item', { item });
  }, [pushPage]);

  // Fix #3: 从详情页打开聊天 — 不产生新的浏览器历史记录，避免下拉/后退异常返回
  const openChatWithSeller = useCallback((peerId, peerInfo) => {
    setChatPeerId(peerId);
    setChatPeerInfo(peerInfo || null);
    // 清空详情页栈，切到 chat tab
    setStack([]);
    setTab('chat');
  }, []);

  const switchTab = useCallback((newTab) => {
    if (newTab === 'post' && !user) {
      setTab('auth');
      return;
    }
    if (newTab === 'chat' && !user) {
      setTab('auth');
      return;
    }
    if (newTab === 'profile' && !user) {
      setTab('auth');
      return;
    }
    setStack([]);
    setTab(newTab);
  }, [user]);

  const toggleFav = useCallback(async (itemId) => {
    if (!user) return;
    try {
      if (favIds.includes(itemId)) {
        await api.removeFavorite(itemId);
        setFavIds(prev => prev.filter(id => id !== itemId));
      } else {
        await api.addFavorite(itemId);
        setFavIds(prev => [...prev, itemId]);
      }
    } catch (e) {
      console.error('Toggle fav failed:', e);
    }
  }, [user, favIds]);

  const onPosted = useCallback((item) => {
    setRefreshSignal(s => s + 1);
    setStack([]);
    setTab('home');
    if (item) openItem(item);
  }, [openItem]);

  // Current detail page (top of stack)
  const detailPage = stack.length > 0 ? stack[stack.length - 1] : null;

  // Render detail page on top of tab content
  return (
    <div style={{
      width: '100vw', height: '100vh', height: '100dvh',
      overflow: 'hidden', position: 'relative',
      background: 'var(--bg)', display: 'flex', flexDirection: 'column',
      maxWidth: '480px', margin: '0 auto',
      boxShadow: '0 0 0 1px rgba(255,255,255,0.04)',
    }}>
      {/* Main content area */}
      <div style={{ flex: 1, overflow: 'hidden', position: 'relative' }}>
        {/* Tab content (hidden when detail page is open) */}
        <div style={{
          position: 'absolute', inset: 0,
          display: detailPage ? 'none' : 'block',
          overflow: 'hidden',
        }}>
          {tab === 'home' && (
            <MobileHome lang={lang} tx={tx} onView={openItem} favIds={favIds} onToggleFav={toggleFav}
              categories={categories} ips={ips} tagDefs={tagDefs} refreshSignal={refreshSignal}
              onSearch={() => switchTab('search')} onPost={() => switchTab('post')} />
          )}
          {tab === 'search' && (
            <MobileSearch lang={lang} tx={tx} onView={openItem} favIds={favIds} onToggleFav={toggleFav}
              categories={categories} ips={ips} tagDefs={tagDefs} />
          )}
          {tab === 'post' && user && (
            <MobilePost lang={lang} tx={tx} categories={categories} ips={ips} tagDefs={tagDefs}
              onPosted={onPosted} onBack={() => switchTab('home')} />
          )}
          {tab === 'chat' && user && (
            <MobileChat lang={lang} tx={tx}
              initialPeerId={chatPeerId}
              initialPeerInfo={chatPeerInfo}
              onClearInitialPeer={() => { setChatPeerId(null); setChatPeerInfo(null); }} />
          )}
          {tab === 'profile' && user && (
            <MobileProfile lang={lang} tx={tx} onView={openItem} user={user}
              onEditItem={(item) => openItem(item)} refreshSignal={refreshSignal}
              onLangChange={setLang} onShowFav={() => { setTab('home'); }} />
          )}
          {tab === 'auth' && !user && (
            <MobileAuth lang={lang} tx={tx} onSuccess={() => switchTab('home')} onLangChange={setLang} />
          )}
        </div>

        {/* Detail page (slides in from right) */}
        {detailPage && (
          <div style={{
            position: 'absolute', inset: 0, zIndex: 100,
            background: 'var(--bg)',
            animation: 'slideInRight 0.25s ease-out',
          }}>
            {detailPage.page === 'item' && (
              <MobileItem item={detailPage.item} tx={tx} lang={lang}
                onBack={popPage} onView={openItem} favIds={favIds} onToggleFav={toggleFav}
                categories={categories} ips={ips} tagDefs={tagDefs}
                onOpenChat={openChatWithSeller} />
            )}
          </div>
        )}
      </div>

      {/* Bottom Tab Bar */}
      {!detailPage && (
        <nav style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-around',
          height: '56px', flexShrink: 0,
          background: 'rgba(20,20,22,0.95)',
          backdropFilter: 'blur(20px)',
          borderTop: '1px solid rgba(255,255,255,0.06)',
          paddingBottom: 'env(safe-area-inset-bottom, 0px)',
        }}>
          {TABS.map(t => {
            const active = tab === t;
            const isPostBtn = t === 'post';
            if (isPostBtn) {
              return (
                <button key={t} onClick={() => switchTab(t)}
                  style={{
                    flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center',
                    background: 'none', border: 'none', cursor: 'pointer',
                    WebkitTapHighlightColor: 'transparent',
                  }}>
                  <div style={{
                    width: '48px', height: '48px', borderRadius: '50%',
                    background: 'var(--pink)', color: '#fff',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    boxShadow: '0 4px 16px rgba(234,51,142,0.4)',
                  }}>
                    {TAB_ICONS.post}
                  </div>
                </button>
              );
            }
            return (
              <button key={t} onClick={() => switchTab(t)}
                style={{
                  flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                  gap: '2px', background: 'none', border: 'none', cursor: 'pointer',
                  color: active ? 'var(--pink)' : 'rgba(255,255,255,0.35)',
                  transition: 'color 0.15s',
                  WebkitTapHighlightColor: 'transparent',
                }}>
                {TAB_ICONS[t]}
              </button>
            );
          })}
        </nav>
      )}

      <style>{`
        @keyframes slideInRight {
          from { transform: translateX(100%); }
          to { transform: translateX(0); }
        }
      `}</style>
    </div>
  );
}
