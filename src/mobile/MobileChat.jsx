import React, { useState, useEffect, useRef, useCallback } from 'react';
import { api } from '../utils/api';
import { useAuth } from '../utils/AuthContext';

// Chat list view
export function MobileChatList({ tx, lang, onOpenChat, initialPeerId, initialPeerInfo, onClearInitialPeer }) {
  const { user } = useAuth();
  const [convs, setConvs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [messages, setMessages] = useState([]);
  const [activePeer, setActivePeer] = useState(null);
  const [peerInfo, setPeerInfo] = useState(null);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const scrollRef = useRef(null);
  const pollRef = useRef(null);

  // Fix #3a: 支持从外部直接打开指定 peer 的聊天（如从详情页进入）
  useEffect(() => {
    if (!initialPeerId) return;
    if (activePeer === initialPeerId) return;
    // 自动打开与指定 peer 的对话
    setActivePeer(initialPeerId);
    setPeerInfo(initialPeerInfo || null);
    (async () => {
      try {
        const data = await api.getMessages(initialPeerId);
        setMessages(data.messages || []);
        api.markChatRead(initialPeerId).catch(() => {});
        setTimeout(() => {
          if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
        }, 50);
      } catch (e) { console.error('Load messages failed:', e); }
    })();
  }, [initialPeerId]);

  const loadConversations = useCallback(async () => {
    try {
      const data = await api.getConversations();
      setConvs(data.conversations || []);
    } catch (e) { console.error('Load convs failed:', e); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { loadConversations(); }, [loadConversations]);

  // Poll conversations when not in active chat
  useEffect(() => {
    if (activePeer) return;
    pollRef.current = setInterval(loadConversations, 15000);
    return () => clearInterval(pollRef.current);
  }, [activePeer, loadConversations]);

  const openChat = useCallback(async (peerId, peerData) => {
    setActivePeer(peerId);
    setPeerInfo(peerData || null);
    try {
      const data = await api.getMessages(peerId);
      setMessages(data.messages || []);
      // Mark as read
      api.markChatRead(peerId).catch(() => {});
      setTimeout(() => {
        if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
      }, 50);
    } catch (e) { console.error('Load messages failed:', e); }
  }, []);

  // Poll messages in active chat
  useEffect(() => {
    if (!activePeer) return;
    pollRef.current = setInterval(async () => {
      try {
        const last = messages[messages.length - 1];
        const since = last ? last.createdAt : 0;
        const data = await api.getMessagesSince(activePeer, since);
        if (data.messages && data.messages.length > 0) {
          setMessages(prev => [...prev, ...data.messages]);
          api.markChatRead(activePeer).catch(() => {});
          setTimeout(() => {
            if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
          }, 50);
        }
      } catch (e) {}
    }, 3000);
    return () => clearInterval(pollRef.current);
  }, [activePeer, messages]);

  const handleSend = async () => {
    const content = input.trim();
    if (!content || !activePeer) return;
    setSending(true);
    setInput('');
    // Optimistic
    const tempMsg = { id: 'temp-' + Date.now(), content, from: user?.id, createdAt: new Date().toISOString(), pending: true };
    setMessages(prev => [...prev, tempMsg]);
    setTimeout(() => {
      if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }, 50);
    try {
      await api.sendMessage(activePeer, content);
      // Replace temp with real (poll will fetch it)
      setTimeout(() => {
        setMessages(prev => prev.filter(m => m.id !== tempMsg.id));
      }, 1500);
    } catch (e) {
      setMessages(prev => prev.map(m => m.id === tempMsg.id ? { ...m, pending: false, failed: true } : m));
    } finally {
      setSending(false);
    }
  };

  // Chat detail view
  if (activePeer) {
    return (
      <div style={{ height: '100%', display: 'flex', flexDirection: 'column', background: 'var(--bg)', overscrollBehavior: 'contain', touchAction: 'pan-y' }}>
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 12px', flexShrink: 0, background: 'var(--bg)', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
          <button onClick={() => { setActivePeer(null); setPeerInfo(null); setMessages([]); loadConversations(); if (onClearInitialPeer) onClearInitialPeer(); }} style={{ width: '36px', height: '36px', borderRadius: '50%', background: 'var(--s2)', border: 'none', color: 'var(--t1)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="15 18 9 12 15 6" /></svg>
          </button>
          <div style={{ width: '32px', height: '32px', borderRadius: '50%', background: 'var(--s2)', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--t2)', fontSize: '13px', fontWeight: 700, flexShrink: 0 }}>
            {peerInfo?.avatar ? <img src={peerInfo.avatar} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : (peerInfo?.name || peerInfo?.displayName || '?').charAt(0).toUpperCase()}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: '15px', fontWeight: 600, color: 'var(--t1)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{peerInfo?.name || peerInfo?.displayName || (lang === 'zh' ? '聊天' : lang === 'vi' ? 'Trò chuyện' : 'Chat')}</div>
            <div style={{ fontSize: '11px', color: 'var(--t3)' }}>{peerInfo?.uid ? `UID: ${peerInfo.uid}` : ''}</div>
          </div>
        </div>

        {/* Messages */}
        <div ref={scrollRef} style={{ flex: 1, overflowY: 'auto', padding: '12px', display: 'flex', flexDirection: 'column', gap: '8px', WebkitOverflowScrolling: 'touch', overscrollBehavior: 'contain' }}>
          {messages.length === 0 && (
            <div style={{ textAlign: 'center', color: 'var(--t3)', fontSize: '13px', padding: '40px 20px' }}>
              {lang === 'zh' ? '开始聊天吧' : lang === 'vi' ? 'Bắt đầu trò chuyện' : 'Start the conversation'}
            </div>
          )}
          {messages.map(m => {
            const mine = String(m.from) === String(user?.id);
            return (
              <div key={m.id} style={{ display: 'flex', justifyContent: mine ? 'flex-end' : 'flex-start' }}>
                <div style={{
                  maxWidth: '75%', padding: '8px 12px', borderRadius: mine ? '16px 16px 4px 16px' : '16px 16px 16px 4px',
                  background: mine ? 'var(--pink)' : 'var(--s2)', color: mine ? '#fff' : 'var(--t1)',
                  fontSize: '14px', lineHeight: 1.4, wordBreak: 'break-word',
                  opacity: m.pending ? 0.6 : 1,
                }}>
                  {m.content}
                </div>
              </div>
            );
          })}
        </div>

        {/* Input */}
        <div style={{ flexShrink: 0, padding: '8px 12px', background: 'var(--s1)', borderTop: '1px solid rgba(255,255,255,0.06)', paddingBottom: 'calc(8px + env(safe-area-inset-bottom, 0px))', display: 'flex', gap: '8px', alignItems: 'flex-end' }}>
          <textarea
            value={input}
            onChange={e => setInput(e.target.value.slice(0, 500))}
            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); } }}
            placeholder={lang === 'zh' ? '输入消息...' : lang === 'vi' ? 'Nhập tin nhắn...' : 'Type a message...'}
            rows={1}
            style={{ flex: 1, padding: '10px 12px', background: 'var(--s2)', border: '1px solid var(--bd)', borderRadius: '20px', color: 'var(--t1)', fontSize: '14px', outline: 'none', fontFamily: 'inherit', resize: 'none', maxHeight: '100px', boxSizing: 'border-box' }}
          />
          <button onClick={handleSend} disabled={!input.trim() || sending} style={{ width: '40px', height: '40px', borderRadius: '50%', background: 'var(--pink)', border: 'none', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0, opacity: (!input.trim() || sending) ? 0.4 : 1 }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="22" y1="2" x2="11" y2="13" /><polygon points="22 2 15 22 11 13 2 9 22 2" /></svg>
          </button>
        </div>
      </div>
    );
  }

  // Chat list view
  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column', background: 'var(--bg)' }}>
      {/* Header */}
      <div style={{ padding: '12px 16px 8px', flexShrink: 0, background: 'var(--bg)' }}>
        <h1 style={{ fontSize: '22px', fontWeight: 800, color: 'var(--t1)', margin: 0 }}>
          {lang === 'zh' ? '消息' : lang === 'vi' ? 'Tin nhắn' : 'Messages'}
        </h1>
      </div>

      {/* Conversations list */}
      <div style={{ flex: 1, overflowY: 'auto', WebkitOverflowScrolling: 'touch' }}>
        {loading && (
          <div style={{ display: 'flex', justifyContent: 'center', padding: '40px' }}>
            <div style={{ width: '28px', height: '28px', border: '3px solid rgba(255,255,255,0.06)', borderTopColor: 'var(--pink)', borderRadius: '50%', animation: 'spin 0.7s linear infinite' }} />
          </div>
        )}
        {!loading && convs.length === 0 && (
          <div style={{ textAlign: 'center', color: 'var(--t3)', fontSize: '14px', padding: '60px 20px' }}>
            <div style={{ fontSize: '40px', marginBottom: '12px', opacity: 0.3 }}>💬</div>
            {lang === 'zh' ? '暂无消息' : lang === 'vi' ? 'Chưa có tin nhắn' : 'No messages yet'}
          </div>
        )}
        {!loading && convs.map(c => {
          const peer = c.peer || c.user || {};
          return (
            <button key={c.peerId || peer.id} onClick={() => openChat(c.peerId || peer.id, peer)} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: '12px', padding: '12px 16px', background: 'none', border: 'none', borderBottom: '1px solid rgba(255,255,255,0.04)', cursor: 'pointer', textAlign: 'left', color: 'inherit' }}>
              <div style={{ width: '44px', height: '44px', borderRadius: '50%', background: 'var(--s2)', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--t2)', fontSize: '16px', fontWeight: 700, flexShrink: 0, position: 'relative' }}>
                {peer.avatar ? <img src={peer.avatar} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : (peer.name || peer.displayName || '?').charAt(0).toUpperCase()}
                {c.unread > 0 && (
                  <div style={{ position: 'absolute', top: '-2px', right: '-2px', minWidth: '18px', height: '18px', padding: '0 5px', borderRadius: '99px', background: 'var(--pink)', color: '#fff', fontSize: '10px', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', border: '2px solid var(--bg)' }}>{c.unread > 99 ? '99+' : c.unread}</div>
                )}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                  <div style={{ fontSize: '15px', fontWeight: 600, color: 'var(--t1)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{peer.name || peer.displayName || 'User'}</div>
                  {c.lastMessageAt && <div style={{ fontSize: '11px', color: 'var(--t3)', flexShrink: 0 }}>{timeAgoShort(c.lastMessageAt)}</div>}
                </div>
                <div style={{ fontSize: '13px', color: 'var(--t3)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginTop: '2px' }}>{c.lastMessage || ''}</div>
              </div>
            </button>
          );
        })}
      </div>

      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}

function timeAgoShort(dateStr) {
  if (!dateStr) return '';
  const diff = Date.now() - new Date(dateStr).getTime();
  const min = Math.floor(diff / 60000);
  const hr = Math.floor(diff / 3600000);
  const day = Math.floor(diff / 86400000);
  if (min < 1) return 'now';
  if (min < 60) return min + 'm';
  if (hr < 24) return hr + 'h';
  if (day < 7) return day + 'd';
  return new Date(dateStr).toLocaleDateString();
}

export default MobileChatList;
