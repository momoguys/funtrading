import { useState, useEffect, useRef, useCallback } from 'react';
import { useAuth } from '../utils/AuthContext';
import { api } from '../utils/api';

// P2P chat box — HTTP send (reliable), WS receive (real-time)
export default function ChatBox({ peer, tx, onClose, standalone, style: extStyle }) {
  const { user } = useAuth();
  const [msgs, setMsgs] = useState([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const bottomRef = useRef();
  const inputRef = useRef();

  // Load history
  const loadHistory = useCallback(async () => {
    if (!peer || !user) return;
    try {
      const d = await api.getMessages(peer.id);
      setMsgs(d.messages || []);
    } catch {}
  }, [peer, user]);

  useEffect(() => { loadHistory(); }, [loadHistory]);

  // Auto-scroll
  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [msgs]);

  // Keep peer ref for WebSocket callback
  const peerRef = useRef(null);
  useEffect(() => { peerRef.current = peer; }, [peer]);

  // WebSocket — receive only (auth via cookie) - single connection per user session
  useEffect(() => {
    if (!user) return;
    const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const sock = new WebSocket(`${protocol}//${location.host}/ws`);
    sock.onmessage = (e) => {
      try {
        const m = JSON.parse(e.data);
        if (m.type === 'msg' && m.from === peerRef.current?.id) {
          // Real-time incoming message
          setMsgs((p) => [...p, m]);
        }
      } catch {}
    };
    return () => { sock.close(); };
  }, [user]);

  // Send via HTTP (works even if peer offline)
  const send = async () => {
    const t = text.trim();
    if (!t || !peer) return;
    
    // Prevent self-chat
    if (peer.id === user.id) {
      alert(tx.cannotChatSelf || "You cannot send messages to yourself");
      return;
    }
    
    setSending(true);
    setText('');
    // Optimistic: add to UI immediately
    const now = new Date().toISOString();
    setMsgs((p) => [...p, { id: 0, content: t, from: user.id, to: peer.id, fromName: user.name, createdAt: now }]);
    try {
      await api.sendMessage(peer.id, t);
      loadHistory(); // Refresh with real IDs
    } catch {
      // Remove optimistic if failed
      setMsgs((p) => p.filter(m => m.id !== 0));
    } finally {
      setSending(false);
      inputRef.current?.focus();
    }
  };

  const fmt = (ts) => {
    if (!ts) return '';
    const d = new Date(ts);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  return (
    <div style={{
      position: 'fixed', bottom: standalone ? 'auto' : '20px', right: standalone ? 'auto' : '20px', zIndex: 940,
      width: '340px', height: '460px', background: '#141414',
      borderRadius: '16px', border: '1px solid rgba(255,255,255,0.08)',
      boxShadow: '0 20px 60px rgba(0,0,0,0.6)',
      display: 'flex', flexDirection: 'column', overflow: 'hidden',
      animation: 'scaleIn 0.22s ease',
      ...(extStyle || {}),
    }}>
      {/* Header */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: '10px', padding: '12px 16px',
        borderBottom: '1px solid var(--bd)', flexShrink: 0,
        background: 'rgba(255,255,255,0.02)'
      }}>
        <div style={{
          width: '30px', height: '30px', borderRadius: '50%', flexShrink: 0,
          background: peer?.color || '#555', overflow: 'hidden',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: '11px', fontWeight: '800', color: '#fff'
        }}>
          {peer?.avatar
            ? <img src={peer.avatar} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            : (peer?.name || '?')[0].toUpperCase()
          }
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: '13px', fontWeight: '700' }}>{peer?.name}</div>
        </div>
        <button onClick={onClose}
          style={{
            background: 'transparent', border: 'none', color: 'var(--t3)',
            cursor: 'pointer', fontSize: '16px', padding: '2px 4px'
          }}>✕</button>
      </div>

      {/* Messages */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
        {msgs.map((m, i) => {
          const mine = m.sender_id === user.id || m.from === user.id;
          const isImage = m.type === 'image' || m.mediaType === 'image' || m.content?.startsWith('/uploads/');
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
                  <img src={m.content} alt="" style={{ display: 'block', maxWidth: '100%', maxHeight: '200px', borderRadius: '10px', cursor: 'pointer' }}
                    onClick={(e) => { e.stopPropagation(); window.open(m.content, '_blank'); }} />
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
        <input ref={inputRef} value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); send(); } }}
          placeholder="Type a message..."
          maxLength={500}
          style={{
            flex: 1, padding: '8px 12px', background: 'var(--s2)', border: '1px solid var(--bd)',
            borderRadius: '20px', fontSize: '13px', color: 'var(--t1)', outline: 'none',
            fontFamily: 'inherit'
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
            transition: 'all 0.15s'
          }}>➤</button>
      </div>
    </div>
  );
}
