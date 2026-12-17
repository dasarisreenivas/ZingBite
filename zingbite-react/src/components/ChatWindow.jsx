import React, { useState, useEffect, useRef, useContext } from 'react';
import axios from 'axios';
import { Send, X, AlertTriangle, MessageSquare } from 'lucide-react';
import ZingBiteInlineLoader from './loader/ZingBiteInlineLoader';
import { AuthContext } from '../context/AuthContext';
import { getWebSocketHost } from '../utils/api';

const ChatWindow = ({ type, targetId, peerLabel, onClose }) => {
  const { user } = useContext(AuthContext);
  const [messages, setMessages] = useState([]);
  const [newMessage, setNewMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [wsStatus, setWsStatus] = useState('connecting'); // connecting, open, closed, error
  const [isPollFallback, setIsPollFallback] = useState(false);

  const socketRef = useRef(null);
  const messageEndRef = useRef(null);
  const pollTimerRef = useRef(null);
  const reconnectTimerRef = useRef(null);
  const reconnectAttemptsRef = useRef(0);
  const isMountedRef = useRef(true);
  const closingRef = useRef(false);
  const currentUserId = user?.userID ?? user?.userId ?? user?.id;

  // Format timestamp to localized time
  const formatTime = (timeStr) => {
    if (!timeStr) return '';
    const date = new Date(timeStr);
    if (isNaN(date.getTime())) return timeStr;
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  // Fetch initial history
  const fetchHistory = async () => {
    try {
      const idParam = type === 'order' ? `orderId=${targetId}` : `applicationId=${targetId}`;
      const res = await axios.get(`/api/chat?${idParam}&size=100`);
      setMessages(res.data || []);
      setError('');
    } catch (err) {
      console.error('Failed to load chat history:', err);
      setError('Failed to load previous messages.');
    } finally {
      setLoading(false);
    }
  };

  // Setup WebSocket connection
  const connectWebSocket = () => {
    if (!currentUserId || !isMountedRef.current) return;

    try {
      const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const host = getWebSocketHost();
      const wsUrl = `${wsProtocol}//${host}/zingbite/api/ws/chat/${type}/${targetId}/${currentUserId}`;

      setWsStatus('connecting');
      const socket = new WebSocket(wsUrl);
      socketRef.current = socket;

      socket.onopen = () => {
        if (!isMountedRef.current) return;
        console.log('[ChatWindow] WebSocket connected.');
        setWsStatus('open');
        setIsPollFallback(false);
        reconnectAttemptsRef.current = 0;
        // Stop polling if it was running
        if (pollTimerRef.current) {
          clearInterval(pollTimerRef.current);
          pollTimerRef.current = null;
        }
      };

      socket.onmessage = (event) => {
        if (!isMountedRef.current) return;
        try {
          const chatMsg = JSON.parse(event.data);
          setMessages((prev) => {
            // Deduplicate only when a non-null server message id is present
            if (chatMsg?.id != null && prev.some(m => m.id === chatMsg.id)) return prev;
            return [...prev, chatMsg];
          });
        } catch (err) {
          console.error('[ChatWindow] WebSocket parse error:', err);
        }
      };

      socket.onclose = (event) => {
        if (!isMountedRef.current || closingRef.current) return;
        console.log('[ChatWindow] WebSocket closed:', event.code, event.reason);
        setWsStatus('closed');
        // Attempt reconnect up to 3 times
        if (reconnectAttemptsRef.current < 3) {
          reconnectAttemptsRef.current += 1;
          console.log(`[ChatWindow] Reconnect attempt ${reconnectAttemptsRef.current}/3 in 3s...`);
          reconnectTimerRef.current = setTimeout(() => {
            reconnectTimerRef.current = null;
            connectWebSocket();
          }, 3000);
        } else {
          console.log('[ChatWindow] Max reconnect attempts reached. Falling back to polling.');
          startPollingFallback();
        }
      };

      socket.onerror = (err) => {
        if (!isMountedRef.current) return;
        console.error('[ChatWindow] WebSocket error:', err);
        setWsStatus('error');
      };

    } catch (err) {
      console.error('[ChatWindow] WebSocket setup failed:', err);
      startPollingFallback();
    }
  };

  // Polling fallback when WebSocket is unavailable
  const startPollingFallback = () => {
    setIsPollFallback(true);
    if (pollTimerRef.current) return; // Already polling
    pollTimerRef.current = setInterval(() => {
      if (document.visibilityState === 'visible') {
        fetchHistory();
      }
    }, 5000);
  };

  // Send message via WebSocket or REST fallback
  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!newMessage.trim() || !currentUserId) return;

    const userText = newMessage.trim();

    const msgPayload = {
      messageText: userText,
      receiverId: 0,
      orderId: type === 'order' ? targetId : null,
      applicationId: type === 'application' ? targetId : null
    };

    try {
      const res = await axios.post('/api/chat', msgPayload);
      setMessages((prev) => (
        res.data?.id != null && prev.some(m => m.id === res.data.id) ? prev : [...prev, res.data]
      ));
      setNewMessage('');
      setError('');
    } catch (err) {
      console.error('[ChatWindow] Failed to send message:', err);
      setError('Failed to send message. Please try again.');
    }
  };

  // Initialize on mount
  useEffect(() => {
    isMountedRef.current = true;
    closingRef.current = false;
    reconnectAttemptsRef.current = 0;
    fetchHistory();
    connectWebSocket();

    return () => {
      isMountedRef.current = false;
      closingRef.current = true;
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      if (socketRef.current) {
        socketRef.current.close();
        socketRef.current = null;
      }
      if (pollTimerRef.current) {
        clearInterval(pollTimerRef.current);
        pollTimerRef.current = null;
      }
    };
  }, [type, targetId, currentUserId]);

  // Auto-scroll to bottom on new messages
  useEffect(() => {
    messageEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Connection status indicator
  const getStatusColor = () => {
    switch (wsStatus) {
      case 'open': return '#60b246';
      case 'connecting': return '#f5a623';
      case 'closed': return isPollFallback ? '#f5a623' : '#9e9e9e';
      case 'error': return '#e23744';
      default: return '#9e9e9e';
    }
  };

  const getStatusText = () => {
    if (wsStatus === 'open') return 'Live Connected';
    if (isPollFallback) return 'Polling Mode (5s)';
    if (wsStatus === 'connecting') return 'Connecting...';
    if (wsStatus === 'error') return 'Connection Error';
    return 'Disconnected';
  };

  return (
    <>
      <style>{`
        .zb-chat-window {
          --chat-brand: var(--brand-red);
          --chat-brand-hover: var(--brand-red-hover);
          --chat-accent: #0ea5e9;
          --chat-surface: #ffffff;
          --chat-canvas: #fff7f8;
          --chat-border: rgba(247, 55, 79, 0.16);
          --chat-muted: #6b7280;
          width: min(396px, calc(100vw - 32px));
          height: min(560px, calc(100vh - 124px));
          min-height: 440px;
          display: flex;
          flex-direction: column;
          overflow: hidden;
          border: 1px solid var(--chat-border);
          border-radius: 8px;
          background: var(--chat-surface);
          box-shadow: 0 24px 58px rgba(28, 28, 28, 0.18);
          font-family: 'Inter', sans-serif;
        }
        [data-theme="dark"] .zb-chat-window {
          --chat-surface: #111111;
          --chat-canvas: #0c0c0c;
          --chat-border: rgba(255, 255, 255, 0.08);
          --chat-muted: #9ca3af;
          box-shadow: 0 24px 58px rgba(0, 0, 0, 0.55);
        }
        .zb-chat-header {
          position: relative;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding: 14px;
          background:
            radial-gradient(circle at top right, rgba(255, 255, 255, 0.26), transparent 34%),
            linear-gradient(135deg, var(--chat-brand), var(--chat-brand-hover) 78%, #fb7185);
          color: #fff;
        }
        .zb-chat-header::after {
          content: '';
          position: absolute;
          right: 0;
          bottom: 0;
          left: 0;
          height: 3px;
          background: linear-gradient(90deg, rgba(255, 255, 255, 0.78), #22c55e, #38bdf8);
          opacity: 0.84;
        }
        .zb-chat-title-wrap {
          min-width: 0;
          display: flex;
          align-items: center;
          gap: 10px;
        }
        .zb-chat-avatar {
          width: 38px;
          height: 38px;
          border-radius: 8px;
          display: grid;
          place-items: center;
          background: rgba(255, 255, 255, 0.18);
          border: 1px solid rgba(255, 255, 255, 0.22);
          box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.18);
          flex: 0 0 auto;
        }
        .zb-chat-title {
          margin: 0;
          font-size: 1rem;
          line-height: 1.15;
          letter-spacing: 0;
        }
        .zb-chat-status {
          display: flex;
          align-items: center;
          gap: 6px;
          margin-top: 4px;
          color: rgba(255, 255, 255, 0.86);
          font-size: 0.68rem;
          font-weight: 700;
        }
        .zb-chat-status-dot {
          width: 7px;
          height: 7px;
          border-radius: 999px;
          box-shadow: 0 0 0 3px rgba(255, 255, 255, 0.16);
        }
        .zb-chat-close {
          width: 34px;
          height: 34px;
          border: 1px solid rgba(255, 255, 255, 0.2);
          border-radius: 8px;
          background: rgba(255, 255, 255, 0.12);
          color: #fff;
          cursor: pointer;
          display: grid;
          place-items: center;
          flex: 0 0 auto;
        }
        .zb-chat-close:hover {
          background: rgba(255, 255, 255, 0.2);
        }
        .zb-chat-messages {
          flex: 1;
          display: flex;
          flex-direction: column;
          gap: 10px;
          min-height: 0;
          padding: 14px;
          overflow-y: auto;
          background:
            linear-gradient(180deg, rgba(247, 55, 79, 0.08), rgba(14, 165, 233, 0.035)),
            var(--chat-canvas);
        }
        .zb-chat-state {
          height: 100%;
          min-height: 260px;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 8px;
          padding: 20px;
          color: var(--chat-muted);
          text-align: center;
          font-size: 0.82rem;
          font-weight: 700;
        }
        .zb-chat-row {
          display: flex;
          flex-direction: column;
          align-items: flex-start;
          gap: 3px;
        }
        .zb-chat-row.is-me {
          align-items: flex-end;
        }
        .zb-chat-sender {
          max-width: 82%;
          margin: 0 4px;
          color: var(--chat-muted);
          font-size: 0.66rem;
          font-weight: 800;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .zb-chat-bubble {
          max-width: 82%;
          padding: 9px 10px 7px;
          border: 1px solid rgba(17, 24, 39, 0.08);
          border-radius: 8px;
          background: rgba(255, 255, 255, 0.96);
          color: #111827;
          box-shadow: 0 8px 20px rgba(17, 24, 39, 0.06);
        }
        .zb-chat-row.is-support .zb-chat-bubble {
          border-left: 3px solid var(--chat-accent);
          background: linear-gradient(180deg, #ffffff, #f0f9ff);
        }
        .zb-chat-row.is-me .zb-chat-bubble {
          border-color: transparent;
          background: linear-gradient(135deg, var(--chat-brand), var(--chat-brand-hover));
          color: #fff;
          box-shadow: 0 10px 24px rgba(247, 55, 79, 0.22);
        }
        [data-theme="dark"] .zb-chat-bubble,
        .dark .zb-chat-bubble {
          border-color: rgba(255, 255, 255, 0.08);
          background: #181818;
          color: #f4f4f5;
        }
        [data-theme="dark"] .zb-chat-row.is-support .zb-chat-bubble,
        .dark .zb-chat-row.is-support .zb-chat-bubble {
          background: linear-gradient(180deg, #181818, #0c0c0c);
        }
        .zb-chat-text {
          margin: 0;
          font-size: 0.82rem;
          line-height: 1.45;
          white-space: pre-wrap;
          overflow-wrap: anywhere;
        }
        .zb-chat-time {
          display: block;
          margin-top: 5px;
          color: rgba(107, 114, 128, 0.78);
          font-size: 0.58rem;
          font-weight: 800;
          text-align: right;
        }
        .zb-chat-row.is-me .zb-chat-time {
          color: rgba(255, 255, 255, 0.72);
        }
        .zb-chat-form {
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 10px;
          border-top: 1px solid var(--chat-border);
          background: var(--chat-surface);
        }
        .zb-chat-input {
          flex: 1;
          min-width: 0;
          height: 42px;
          border: 1px solid rgba(247, 55, 79, 0.18);
          border-radius: 8px;
          background: #fff;
          color: #111827;
          padding: 0 12px;
          font-size: 0.82rem;
          outline: none;
        }
        .zb-chat-input:focus {
          border-color: var(--chat-brand);
          box-shadow: 0 0 0 3px rgba(247, 55, 79, 0.12);
        }
        [data-theme="dark"] .zb-chat-input {
          background: #121212 !important;
          border-color: rgba(255, 255, 255, 0.1) !important;
          color: #f4f4f5 !important;
        }
        .zb-chat-send {
          width: 42px;
          height: 42px;
          border: 0;
          border-radius: 8px;
          display: grid;
          place-items: center;
          background: linear-gradient(135deg, var(--chat-brand), var(--chat-brand-hover));
          color: #fff;
          cursor: pointer;
          box-shadow: 0 10px 22px rgba(247, 55, 79, 0.26);
          flex: 0 0 auto;
        }
        .zb-chat-send:disabled {
          background: #e5e7eb;
          color: #9ca3af;
          box-shadow: none;
          cursor: default;
        }
        [data-theme="dark"] .zb-chat-send:disabled {
          background: #27272a;
          color: #71717a;
        }
        @media (max-width: 560px) {
          .zb-chat-window {
            height: min(560px, calc(100vh - 112px));
            min-height: 400px;
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .zb-chat-window * {
            scroll-behavior: auto !important;
          }
        }
      `}</style>
      <div className="zb-chat-window">
        <div className="zb-chat-header">
          <div className="zb-chat-title-wrap">
            <div className="zb-chat-avatar">
              <MessageSquare size={19} />
            </div>
            <div>
              <h3 className="zb-chat-title">{peerLabel ? `Chat: ${peerLabel}` : 'ZingBite Chat'}</h3>
              <span className="zb-chat-status">
                <span
                  className="zb-chat-status-dot"
                  style={{ backgroundColor: getStatusColor() }}
                />
                {getStatusText()}
              </span>
            </div>
          </div>
          <button type="button" onClick={onClose} className="zb-chat-close" aria-label="Close chat">
            <X size={18} />
          </button>
        </div>

        <div className="zb-chat-messages">
          {loading ? (
            <div className="zb-chat-state">
              <ZingBiteInlineLoader logoSize={28} minHeight="150px" />
            </div>
          ) : error && messages.length === 0 ? (
            <div className="zb-chat-state">
              <AlertTriangle size={30} style={{ color: '#f59e0b' }} />
              <p>{error}</p>
            </div>
          ) : messages.length === 0 ? (
            <div className="zb-chat-state">
              <MessageSquare size={30} style={{ color: 'var(--brand-red)' }} />
              <p>No messages yet. Say hello!</p>
            </div>
          ) : (
            messages.map((msg, idx) => {
              const isMe = msg.senderId === currentUserId;
              const isSupport = msg.senderId === 0;
              return (
                <div key={msg.id || idx} className={`zb-chat-row ${isMe ? 'is-me' : isSupport ? 'is-support' : ''}`}>
                  <span className="zb-chat-sender">
                    {msg.senderName || (isMe ? 'You' : 'Support')}
                    {isSupport && (
                      <span className="zb-chat-ai-badge" style={{
                        marginLeft: '6px',
                        fontSize: '0.6rem',
                        background: 'rgba(14, 165, 233, 0.15)',
                        color: '#0ea5e9',
                        padding: '1.5px 4px',
                        borderRadius: '4px',
                        fontWeight: 'bold',
                        display: 'inline-block',
                        verticalAlign: 'middle'
                      }}>AI</span>
                    )}
                  </span>
                  <div className="zb-chat-bubble">
                    <p className="zb-chat-text">{msg.messageText}</p>
                    <span className="zb-chat-time">{formatTime(msg.timestamp)}</span>
                  </div>
                </div>
              );
            })
          )}
          <div ref={messageEndRef} />
        </div>

        <form onSubmit={handleSendMessage} className="zb-chat-form">
          <input
            type="text"
            value={newMessage}
            onChange={(e) => setNewMessage(e.target.value)}
            placeholder="Type your message..."
            className="zb-chat-input"
          />
          <button
            type="submit"
            disabled={!newMessage.trim()}
            className="zb-chat-send"
            aria-label="Send message"
          >
            <Send size={16} />
          </button>
        </form>
      </div>
    </>
  );
};

export default ChatWindow;
