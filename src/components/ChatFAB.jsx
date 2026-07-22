import { useState, useEffect, useRef, useCallback } from 'react';
import { useAuth } from '../utils/AuthContext';
import { api } from '../utils/api';
import { useMedia } from '../utils/useMedia';

// Unified floating chat hub — list ↔ chat in same panel with transition
export default function ChatFAB({ tx, onNav, page }) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [convs, setConvs] = useState([]);
  const [newPeerId, setNewPeerId] = useState('');
  const [unreadTotal, setUnreadTotal] = useState(0);
  const panelRef = useRef();
  const isMobile = useMedia('(max-width: 768px)');

  // Chat state (inline, no separate ChatBox)
  const [chatPeer, setChatPeer] = useState(null); // {id,name,avatar,color}
  const [msgs, setMsgs] = useState([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const bottomRef = useRef();
  const inputRef = useRef();
  const fileInputRef = useRef(null);

  // Swipe-to-hide state
  const [dragOffset, setDragOffset] = useState(0);
  const dragStartY = useRef(0);
  const isDragging = useRef(false);

  // Load conversations
  const loadConvs = useCallback(async () => {
    if (!user) return;
    try {
      const d = await api.getConversations();
      setConvs(d.conversations || []);
    } catch {}
  }, [user]);

  // Poll unread count every 10s
  const pollUnread = useCallback(async () => {
    if (!user) return;
    try {
      const d = await api.getUnreadMsgCount();
      setUnreadTotal(d.count || 0);
    } catch {}
  }, [user]);

  useEffect(() => { loadConvs(); pollUnread(); }, [loadConvs, pollUnread]);
  useEffect(() => {
    const iv = setInterval(pollUnread, 10000);
    return () => clearInterval(iv);
  }, [pollUnread]);

  // Listen for external "open chat with peer" events (from ItemPage etc.)
  useEffect(() => {
    const handler = (e) => {
      const peer = e.detail;
      if (!peer) return;
      setOpen(true);
      startChat(peer);
    };
    window.addEventListener('funoshi-open-chat', handler);
    return () => window.removeEventListener('funoshi-open-chat', handler);
  }, [user]);

  // Close on outside click
  useEffect(() => {
    if (!open) return;
    const h = (e) => { if (panelRef.current && !panelRef.current.contains(e.target)) { setOpen(false); setChatPeer(null); } };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [open]);

  // Load chat history
  const loadMsgs = useCallback(async (peerId) => {
    if (!peerId || !user) return;
    try {
      const d = await api.getMessages(peerId);
      setMsgs(d.messages || []);
    } catch {}
  }, [user]);

  // Keep chatPeer ref for WebSocket callback
  const chatPeerRef = useRef(null);
  useEffect(() => { chatPeerRef.current = chatPeer; }, [chatPeer]);

  // WebSocket receive (auth via cookie) - single connection per user session
  useEffect(() => {
    if (!user) return;
    const sock = new WebSocket(`${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/ws`);
    sock.onmessage = (e) => {
      try {
        const m = JSON.parse(e.data);
        if (m.type === 'msg') {
          // If currently chatting with this peer, add to messages
          if (m.from === chatPeerRef.current?.id) {
            setMsgs((p) => [...p, m]);
          }
          // Always refresh conversations list to show new message
          loadConvs();
          pollUnread();
        }
      } catch {}
    };
    return () => { sock.close(); };
  }, [user, loadConvs, pollUnread]);

  // Auto-scroll
  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [msgs]);

  const startChat = (peer) => {
    setChatPeer(peer);
    setMsgs([]);
    loadMsgs(peer.id);
    api.markChatRead(peer.id).catch(()=>{}); // mark as read
    setText('');
  };

  const backToList = () => {
    setChatPeer(null);
    loadConvs();
  };

  // Poll for new messages every 1 second when in chat
  useEffect(() => {
    if (!user || !chatPeer) return;
    const iv = setInterval(async () => {
      try {
        const latestMsg = msgs[msgs.length - 1];
        const since = latestMsg?.created_at || latestMsg?.createdAt || '1970-01-01';
        const d = await api.getMessagesSince(chatPeer.id, since);
        if (d.messages && d.messages.length > 0) {
          // Filter out messages sent by myself to avoid duplicates
          const newMessages = d.messages.filter(m => m.sender_id !== user.id);
          if (newMessages.length > 0) {
            setMsgs((p) => [...p, ...newMessages]);
          }
        }
      } catch {}
    }, 1000);
    return () => clearInterval(iv);
  }, [user, chatPeer, msgs.length]);

  const send = async () => {
    const t = text.trim();
    if (!t || !chatPeer) return;
    
    // Prevent self-chat
    if (chatPeer.id === user.id) {
      alert(tx.cannotChatSelf || "You cannot send messages to yourself");
      return;
    }
    
    setSending(true);
    setText('');
    const now = new Date().toISOString();
    setMsgs((p) => [...p, { id: 0, content: t, from: user.id, to: chatPeer.id, fromName: user.name, createdAt: now }]);
    try {
      const result = await api.sendMessage(chatPeer.id, t);
      // Replace optimistic message with real one
      setMsgs((p) => p.map(m => m.id === 0 ? { ...m, id: result.id, created_at: result.created_at } : m));
    } catch {
      setMsgs((p) => p.filter(m => m.id !== 0));
    } finally {
      setSending(false);
      inputRef.current?.focus();
    }
  };

  const handleImageUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    const maxSize = 5 * 1024 * 1024;
    if (file.size > maxSize) {
      alert(tx?.chatImageTooBig || 'Image too large. Max size is 5MB.');
      e.target.value = '';
      return;
    }

    if (!chatPeer || chatPeer.id === user.id) {
      alert(tx?.chatSelfMsg || 'Cannot send message to yourself.');
      e.target.value = '';
      return;
    }

    setSending(true);
    const now = new Date().toISOString();
    
    const previewUrl = URL.createObjectURL(file);
    setMsgs((p) => [...p, { id: 0, type: 'image', content: previewUrl, from: user.id, to: chatPeer.id, fromName: user.name, createdAt: now }]);

    try {
      const result = await api.sendImageMessage(chatPeer.id, file);
      setMsgs((p) => p.map(m => m.id === 0 ? { ...m, id: result.id, content: result.url, mediaType: 'image', created_at: result.created_at } : m));
    } catch (err) {
      setMsgs((p) => p.filter(m => m.id !== 0));
      alert(err.message || tx?.chatImageFailed || 'Image upload failed');
    } finally {
      setSending(false);
      URL.revokeObjectURL(previewUrl);
      e.target.value = '';
    }
  };

  const handleDrop = async (e) => {
    e.preventDefault();
    const file = e.dataTransfer?.files?.[0];
    if (!file) return;
    
    if (!file.type.startsWith('image/')) {
      alert(tx?.chatInvalidFile || 'Please drop an image file.');
      return;
    }
    
    const maxSize = 5 * 1024 * 1024;
    if (file.size > maxSize) {
      alert(tx?.chatImageTooBig || 'Image too large. Max size is 5MB.');
      return;
    }

    if (!chatPeer || chatPeer.id === user.id) {
      alert(tx?.chatSelfMsg || 'Cannot send message to yourself.');
      return;
    }

    setSending(true);
    const now = new Date().toISOString();
    
    const previewUrl = URL.createObjectURL(file);
    setMsgs((p) => [...p, { id: 0, type: 'image', content: previewUrl, from: user.id, to: chatPeer.id, fromName: user.name, createdAt: now }]);

    try {
      const result = await api.sendImageMessage(chatPeer.id, file);
      setMsgs((p) => p.map(m => m.id === 0 ? { ...m, id: result.id, content: result.url, mediaType: 'image', created_at: result.created_at } : m));
    } catch (err) {
      setMsgs((p) => p.filter(m => m.id !== 0));
      alert(err.message || tx?.chatImageFailed || 'Image upload failed');
    } finally {
      setSending(false);
      URL.revokeObjectURL(previewUrl);
    }
  };

  const handleNewChat = async () => {
    const uid = newPeerId.trim();
    if (!uid) return;
    try {
      const r = await fetch(`/api/users/uid/${uid}`, { credentials: 'include' }).then(r => r.json());
      if (r?.user) {
        startChat({ id: r.user.id, name: r.user.name, avatar: r.user.avatar, color: r.user.color });
        setNewPeerId('');
      } else alert(tx?.chatUserNotFound || 'User not found');
    } catch { alert(tx?.chatUserNotFound || 'User not found'); }
  };

  const fmt = (ts) => {
    if (!ts) return '';
    return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  if (!user) return null;

  // Swipe handlers — close panel on swipe down from top area only
  const handleTouchStart = (e) => {
    isDragging.current = true;
    dragStartY.current = e.touches[0].clientY;
  };

  const handleTouchMove = (e) => {
    if (!isDragging.current) return;
    const delta = e.touches[0].clientY - dragStartY.current;
    if (delta > 0) {
      e.preventDefault();
      setDragOffset(delta);
    }
  };

  const handleTouchEnd = () => {
    if (!isDragging.current) return;
    isDragging.current = false;
    if (dragOffset > 80) {
      closePanel();
    } else {
      setDragOffset(0);
    }
  };

  const closePanel = () => {
    setOpen(false);
    setChatPeer(null);
    setDragOffset(0);
  };

  // Mark all chats as read when opening panel
  const openPanel = () => {
    setOpen(true);
    loadConvs();
    pollUnread();
    // Mark all unread conversations as read
    convs.forEach(c => {
      if (c.unread > 0) {
        api.markChatRead(c.peer_id).catch(() => {});
      }
    });
    setUnreadTotal(0);
  };

  return (
    <div ref={panelRef} className="chat-fab-root" style={{ position: 'fixed', bottom: '20px', right: '20px', zIndex: 910 }}>
      {/* Overlay for mobile */}
      {isMobile && open && (
        <div style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)',
          zIndex: 909, animation: 'fadeIn 0.2s ease'
        }} onClick={closePanel} />
      )}

      {/* Panel */}
      {open && (
        <div className="chat-fab-panel"
          style={isMobile ? {
            position: 'fixed', bottom: 0, left: 0, right: 0,
            width: '100%', maxHeight: '70vh', background: '#141414',
            borderRadius: '20px 20px 0 0', border: 'none',
            boxShadow: '0 -10px 40px rgba(0,0,0,0.5)',
            display: 'flex', flexDirection: 'column', overflow: 'hidden',
            animation: 'slideUp 0.25s ease',
            transform: dragOffset > 0 ? `translateY(${dragOffset}px)` : 'none',
            transition: dragOffset === 0 ? 'transform 0.2s ease' : 'none',
            zIndex: 910,
          } : {
            position: 'absolute', bottom: '60px', right: '0',
            width: '320px', height: '440px', background: '#141414',
            borderRadius: '16px', border: '1px solid rgba(255,255,255,0.08)',
            boxShadow: '0 20px 60px rgba(0,0,0,0.6)',
            display: 'flex', flexDirection: 'column', overflow: 'hidden',
            animation: 'scaleIn 0.18s ease',
          }}
        >
          {/* Drag handle for mobile */}
          {isMobile && (
            <div style={{
              display: 'flex', justifyContent: 'center', padding: '12px 0 8px',
              flexShrink: 0,
              touchAction: 'none',
              cursor: 'grab',
            }}
              onTouchStart={handleTouchStart}
              onTouchMove={handleTouchMove}
              onTouchEnd={handleTouchEnd}
            >
              <div style={{
                width: '40px', height: '4px', borderRadius: '2px',
                background: 'rgba(255,255,255,0.3)'
              }} />
            </div>
          )}

          {/* === VIEW: Conversation List === */}
          {!chatPeer && (
            <div style={{ display: 'flex', flexDirection: 'column', height: '100%', animation: 'fadeIn 0.18s ease' }}>
              {/* Header */}
              <div style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                padding: '14px 16px', borderBottom: '1px solid var(--bd)',
                background: 'rgba(255,255,255,0.02)', flexShrink: 0
              }}>
                <span style={{ fontSize: '14px', fontWeight: '800', color: 'var(--t1)' }}>💬 {tx?.chat || 'Messages'}</span>
                <button onClick={closePanel}
                  style={{
                    background: 'rgba(255,0,144,0.15)', border: '1px solid rgba(255,0,144,0.3)',
                    color: 'var(--pink)', cursor: 'pointer', fontSize: '14px',
                    padding: '6px 12px', borderRadius: '8px', fontWeight: '700',
                    transition: 'all 0.15s'
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,0,144,0.25)'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(255,0,144,0.15)'; }}
                >{tx?.close || 'Close'}</button>
              </div>

              {/* Start new chat */}
              <div style={{ padding: '10px 14px', borderBottom: '1px solid var(--bd)', display: 'flex', gap: '6px', flexShrink: 0 }}>
                <input value={newPeerId} onChange={(e) => setNewPeerId(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') handleNewChat(); }}
                  placeholder={tx?.chatUidPlaceholder || 'Enter UID to start chat...'}
                  style={{
                    flex: 1, padding: '7px 10px', background: 'var(--s2)', border: '1px solid var(--bd)',
                    borderRadius: '8px', fontSize: '12px', color: 'var(--t1)', outline: 'none', fontFamily: 'monospace'
                  }}
                />
                <button onClick={handleNewChat}
                  style={{ padding: '7px 12px', background: 'var(--pink)', border: 'none', borderRadius: '8px',
                    color: '#fff', fontSize: '11px', fontWeight: '700', cursor: 'pointer', whiteSpace: 'nowrap' }}>
                  {tx?.chatStart || 'Chat'}
                </button>
              </div>

              {/* List */}
              <div style={{ flex: 1, overflowY: 'auto' }}>
                {convs.length === 0 ? (
                  <div style={{ padding: '40px 16px', textAlign: 'center', color: 'var(--t3)', fontSize: '13px' }}>
                    {tx?.chatEmpty || 'No conversations yet'}
                  </div>
                ) : (
                  convs.map((c) => (
                    <div key={c.peer_id} onClick={() => startChat({ id: c.peer_id, name: c.peer_name, avatar: c.peer_avatar, color: c.peer_color })}
                      style={{
                        display: 'flex', alignItems: 'center', gap: '10px', padding: '12px 14px',
                        cursor: 'pointer', borderBottom: '1px solid rgba(255,255,255,0.04)',
                        transition: 'background 0.15s', position: 'relative'
                      }}
                      onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.03)'; }}
                      onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
                    >
                      <div style={{
                        width: '36px', height: '36px', borderRadius: '50%', flexShrink: 0,
                        background: c.peer_color || '#555', overflow: 'hidden',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        fontSize: '13px', fontWeight: '800', color: '#fff'
                      }}>
                        {c.peer_avatar
                          ? <img src={c.peer_avatar} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                          : (c.peer_name || '?')[0].toUpperCase()
                        }
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: '13px', fontWeight: '700', marginBottom: '2px' }}>{c.peer_name}</div>
                        <div style={{ fontSize: '11px', color: 'var(--t3)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {c.last_msg || tx?.chatNoMsg || 'No messages'}
                        </div>
                      </div>
                      {c.unread > 0 && (
                        <div style={{
                          width: '8px', height: '8px', borderRadius: '50%', flexShrink: 0,
                          background: 'var(--pink)', boxShadow: '0 0 6px rgba(255,0,144,0.5)'
                        }} />
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* === VIEW: Chat Window === */}
          {chatPeer && (
            <div style={{ display: 'flex', flexDirection: 'column', height: '100%', animation: 'fadeIn 0.15s ease' }}>
              {/* Chat header */}
              <div style={{
                display: 'flex', alignItems: 'center', gap: '10px', padding: '12px 14px',
                borderBottom: '1px solid var(--bd)', flexShrink: 0,
                background: 'rgba(255,255,255,0.02)'
              }}>
                <button onClick={backToList}
                  style={{
                    background: 'transparent', border: 'none', color: 'var(--t2)', cursor: 'pointer',
                    fontSize: '14px', padding: '2px 4px', transition: 'color 0.15s'
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--t1)'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--t2)'; }}
                >←</button>
                <div style={{ position: 'relative' }}>
                  <div style={{
                    width: '30px', height: '30px', borderRadius: '50%', flexShrink: 0,
                    background: chatPeer.color || '#555', overflow: 'hidden',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: '11px', fontWeight: '800', color: '#fff'
                  }}>
                    {chatPeer.avatar
                      ? <img src={chatPeer.avatar} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      : (chatPeer.name || '?')[0].toUpperCase()
                    }
                  </div>
                  {/* Red dot for unread messages */}
                  {convs.find(c => c.peer_id === chatPeer.id)?.unread > 0 && (
                    <div style={{
                      position: 'absolute', right: '-2px', bottom: '-2px',
                      width: '10px', height: '10px', borderRadius: '50%',
                      background: '#ff0090', boxShadow: '0 0 8px rgba(255,0,144,0.6)',
                      border: '2px solid #1a1a1a'
                    }} />
                  )}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: '13px', fontWeight: '700' }}>{chatPeer.name}</div>
                </div>
                <button onClick={closePanel}
                  style={{
                    background: 'rgba(255,0,144,0.15)', border: '1px solid rgba(255,0,144,0.3)',
                    color: 'var(--pink)', cursor: 'pointer', fontSize: '14px',
                    padding: '6px 12px', borderRadius: '8px', fontWeight: '700',
                    transition: 'all 0.15s'
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,0,144,0.25)'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(255,0,144,0.15)'; }}
                >{tx?.close || 'Close'}</button>
              </div>

              {/* Messages */}
              <div 
                style={{ flex: 1, overflowY: 'auto', padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: '6px' }}
                onDrop={(e) => handleDrop(e)}
                onDragOver={(e) => e.preventDefault()}
                onDragEnter={(e) => e.preventDefault()}
              >
                {msgs.map((m, i) => {
                  const mine = m.sender_id === user.id || m.from === user.id;
                  const isImage = m.type === 'image' || m.mediaType === 'image' || m.content?.startsWith('/uploads/') || m.content?.startsWith('blob:');
                  // Convert relative paths to absolute URLs
                  const imageSrc = m.content?.startsWith('/') ? `${window.location.origin}${m.content}` : m.content;
                  return (
                    <div key={m.id || `opt-${i}`} style={{ display: 'flex', justifyContent: mine ? 'flex-end' : 'flex-start' }}>
                      <div style={{
                        maxWidth: '80%', padding: isImage ? '4px' : '8px 12px', borderRadius: '14px',
                        background: mine ? 'var(--pink)' : 'rgba(255,255,255,0.06)',
                        color: mine ? '#fff' : 'var(--t1)', fontSize: '13px',
                        lineHeight: 1.45, wordBreak: 'break-word',
                        borderBottomRightRadius: mine ? '4px' : '14px',
                        borderBottomLeftRadius: mine ? '14px' : '4px',
                      }}>
                        {isImage ? (
                          <img 
                            src={imageSrc} 
                            alt="Image"
                            style={{ 
                              maxWidth: '200px', 
                              maxHeight: '200px', 
                              borderRadius: '8px',
                              objectFit: 'cover',
                              cursor: 'pointer'
                            }}
                            onClick={() => window.open(imageSrc, '_blank')}
                          />
                        ) : (
                          <div>{m.content}</div>
                        )}
                        <div style={{ fontSize: '9px', opacity: 0.5, textAlign: 'right', marginTop: '2px' }}>
                          {fmt(m.created_at || m.createdAt)}
                        </div>
                      </div>
                    </div>
                  );
                })}
                <div ref={bottomRef} />
              </div>

              {/* Input */}
              <div style={{ display: 'flex', padding: '10px 12px', borderTop: '1px solid var(--bd)', gap: '8px', flexShrink: 0 }}>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageUpload}
                  ref={fileInputRef}
                  style={{ display: 'none' }}
                />
                <button
                  onClick={() => fileInputRef.current?.click()}
                  disabled={sending}
                  style={{
                    width: '36px', height: '36px', borderRadius: '50%', flexShrink: 0,
                    background: sending ? 'var(--s3)' : 'var(--s2)',
                    border: '1px solid var(--bd)', color: sending ? 'var(--t3)' : 'var(--t2)',
                    cursor: sending ? 'not-allowed' : 'pointer',
                    fontSize: '16px', display: 'flex', alignItems: 'center', justifyContent: 'center',
                    transition: 'all 0.15s'
                  }}
                  onMouseEnter={(e) => { if (!sending) e.currentTarget.style.background = 'var(--s1)'; }}
                  onMouseLeave={(e) => { if (!sending) e.currentTarget.style.background = 'var(--s2)'; }}
                >📷</button>
                <input ref={inputRef} value={text} onChange={(e) => setText(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); send(); } }}
                  placeholder="Type a message..." maxLength={500}
                  style={{
                    flex: 1, padding: '8px 12px', background: 'var(--s2)', border: '1px solid var(--bd)',
                    borderRadius: '20px', fontSize: '13px', color: 'var(--t1)', outline: 'none', fontFamily: 'inherit'
                  }}
                  onFocus={(e) => { e.target.style.borderColor = 'rgba(255,0,144,0.4)'; }}
                  onBlur={(e) => { e.target.style.borderColor = 'var(--bd)'; }}
                />
                <button onClick={send} disabled={!text.trim() || sending}
                  style={{
                    width: '36px', height: '36px', borderRadius: '50%', flexShrink: 0,
                    background: text.trim() && !sending ? 'var(--pink)' : 'var(--s3)',
                    border: 'none', color: text.trim() && !sending ? '#fff' : 'var(--t3)',
                    cursor: text.trim() && !sending ? 'pointer' : 'not-allowed',
                    fontSize: '16px', display: 'flex', alignItems: 'center', justifyContent: 'center',
                  }}>➤</button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* FAB buttons - vertical stack */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', alignItems: 'center' }}>
        {/* Post button - white "+" on pink (hidden on item detail and post pages) */}
        {page !== 'item' && page !== 'post' && (
          <button
            onClick={() => onNav('post')}
            className="chat-fab-button"
            onMouseEnter={(e) => { e.currentTarget.style.transform = 'scale(1.08)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.transform = 'scale(1)'; }}
            style={{
              width: '52px', height: '52px', borderRadius: '50%',
              background: 'var(--pink)',
              border: '2px solid rgba(255,255,255,0.15)',
              boxShadow: '0 4px 20px rgba(255,0,144,0.35)',
              cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: '28px', fontWeight: '300', color: '#fff',
              transition: 'all 0.2s cubic-bezier(0.33,1,0.68,1)',
              position: 'relative',
            }}>
            +
          </button>
        )}

        {/* Chat button (hidden on item detail page) */}
        {page !== 'item' && (
          <button onClick={openPanel}
            className="chat-fab-button"
            onMouseEnter={(e) => { e.currentTarget.style.transform = 'scale(1.08)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.transform = 'scale(1)'; }}
            style={{
              width: '52px', height: '52px', borderRadius: '50%',
              background: 'var(--pink)',
              border: '2px solid rgba(255,255,255,0.15)',
              boxShadow: '0 4px 20px rgba(255,0,144,0.35)',
              cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: '22px', transition: 'all 0.2s cubic-bezier(0.33,1,0.68,1)',
              position: 'relative',
            }}>
            💬
            {unreadTotal > 0 && (
              <span style={{
                position: 'absolute', top: '-4px', right: '-6px',
                minWidth: '18px', height: '18px', borderRadius: '99px',
                background: '#ef4444', color: '#fff', fontSize: '10px', fontWeight: '800',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                padding: '0 5px', boxShadow: '0 0 10px rgba(239,68,68,0.5)'
              }}>{unreadTotal > 99 ? '99+' : unreadTotal}</span>
            )}
          </button>
        )}

        {/* Refresh / Random shuffle button - only on home page */}
        {page === 'home' && (
          <button
            onClick={() => { window.dispatchEvent(new CustomEvent('refreshFeed')); }}
            className="chat-fab-button"
            onMouseEnter={(e) => { e.currentTarget.style.transform = 'scale(1.08)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.transform = 'scale(1)'; }}
            style={{
              width: '52px', height: '52px', borderRadius: '50%',
              background: 'var(--pink)',
              border: '2px solid rgba(255,255,255,0.15)',
              boxShadow: '0 4px 20px rgba(255,0,144,0.35)',
              cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: '22px', transition: 'all 0.2s cubic-bezier(0.33,1,0.68,1)',
              position: 'relative',
            }}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="23 4 23 10 17 10" />
              <polyline points="1 20 1 14 7 14" />
              <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
            </svg>
          </button>
        )}
      </div>
    </div>
  );
}
