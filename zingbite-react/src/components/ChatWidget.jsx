import React, { useState, useEffect, useContext } from 'react';
import { MessageSquare, X } from 'lucide-react';
import axios from 'axios';
import ChatWindow from './ChatWindow';
import { AuthContext } from '../context/AuthContext';

const ChatWidget = ({ type, targetId, peerLabel, initialOpen = false, inFrame = false, onClose }) => {
  const [isOpen, setIsOpen] = useState(initialOpen);
  const [hasUnread, setHasUnread] = useState(false);
  const { user } = useContext(AuthContext);
  const currentUserId = user?.userID ?? user?.userId ?? user?.id;

  useEffect(() => {
    if (isOpen) {
      setHasUnread(false);
      localStorage.setItem(`chat_last_viewed_${type}_${targetId}`, String(Date.now()));
      return;
    }

    const checkNewMessages = async () => {
      try {
        const idParam = type === 'order' ? `orderId=${targetId}` : `applicationId=${targetId}`;
        const res = await axios.get(`/api/chat?${idParam}&size=5`);
        const messages = res.data || [];
        if (messages.length === 0) return;

        const lastViewed = Number(localStorage.getItem(`chat_last_viewed_${type}_${targetId}`) || 0);
        
        // Find if there is any message sent by someone else after our lastViewed timestamp
        const hasNew = messages.some(msg => {
          const isFromMe = msg.senderId === currentUserId;
          const msgTime = new Date(msg.timestamp).getTime();
          return !isFromMe && msgTime > lastViewed;
        });

        if (hasNew) {
          setHasUnread(true);
        }
      } catch (err) {
        console.warn('[ChatWidget] Failed to check new messages:', err);
      }
    };

    // Check immediately on mount/close
    checkNewMessages();

    // Poll every 10 seconds
    const interval = setInterval(checkNewMessages, 10000);
    return () => clearInterval(interval);
  }, [isOpen, type, targetId, currentUserId]);

  return (
    <>
      <style>{`
        .chat-widget-fab {
          position: fixed;
          right: 88px;
          bottom: 24px;
          width: 56px;
          height: 56px;
          border-radius: 50%;
          background:
            radial-gradient(circle at 68% 20%, rgba(255, 255, 255, 0.38), transparent 26%),
            linear-gradient(145deg, var(--brand-red), var(--brand-red-hover));
          color: white;
          border: none;
          box-shadow: 0 18px 38px rgba(247, 55, 79, 0.34);
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          z-index: 999;
          isolation: isolate;
          transition: transform 0.24s var(--ease-premium), box-shadow 0.24s var(--ease-premium), background 0.24s var(--ease-premium);
        }
        .chat-widget-fab::before {
          content: '';
          position: absolute;
          inset: -6px;
          z-index: -1;
          border: 1px solid rgba(247, 55, 79, 0.26);
          border-radius: inherit;
          opacity: 0;
          transform: scale(0.84);
          transition: opacity 0.24s var(--ease-premium), transform 0.24s var(--ease-premium);
        }
        .chat-widget-fab.is-open {
          background:
            radial-gradient(circle at 68% 20%, rgba(255, 255, 255, 0.22), transparent 26%),
            linear-gradient(145deg, #1f2937, #111827);
          box-shadow: 0 16px 34px rgba(17, 24, 39, 0.28);
        }
        .chat-widget-fab:hover {
          transform: translateY(-2px) scale(1.04);
          box-shadow: 0 22px 46px rgba(247, 55, 79, 0.42);
        }
        .chat-widget-fab:hover::before {
          opacity: 1;
          transform: scale(1);
        }
        .chat-widget-fab:focus-visible {
          outline: 3px solid rgba(247, 55, 79, 0.24);
          outline-offset: 4px;
        }
        .chat-panel-container {
          position: fixed;
          right: 88px;
          bottom: 92px;
          width: min(396px, calc(100vw - 32px));
          z-index: 998;
          display: flex;
          flex-direction: column;
          overflow: hidden;
          border-radius: 8px !important;
          animation: chatPanelPop 0.24s var(--ease-premium) both !important;
        }
        @keyframes chatPanelPop {
          from { opacity: 0; transform: translateY(14px) scale(0.98); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
        @media (max-width: 560px) {
          .chat-panel-container {
            right: 16px !important;
            bottom: 88px !important;
            width: calc(100% - 32px) !important;
          }
          .chat-widget-fab {
            right: 16px !important;
            bottom: 16px !important;
          }
        }
        .chat-widget-fab.in-frame {
          position: absolute !important;
          right: 24px !important;
          bottom: 24px !important;
        }
        .chat-panel-container.in-frame {
          position: absolute !important;
          right: 24px !important;
          bottom: 88px !important;
        }
        .chat-notification-badge {
          position: absolute;
          top: -2px;
          right: -2px;
          width: 14px;
          height: 14px;
          background-color: #ef4444;
          border: 2px solid white;
          border-radius: 50%;
        }
      `}</style>

      {/* FAB Trigger Button */}
      <button 
        className={`chat-widget-fab ${isOpen ? 'is-open' : ''} ${inFrame ? 'in-frame' : ''}`}
        onClick={() => {
          const next = !isOpen;
          setIsOpen(next);
          if (next) {
            setHasUnread(false);
            localStorage.setItem(`chat_last_viewed_${type}_${targetId}`, String(Date.now()));
          } else {
            if (onClose) onClose();
          }
        }}
        aria-label={isOpen ? 'Close chat' : 'Open chat'}
        title={isOpen ? 'Close chat' : 'Open chat'}
      >
        {isOpen ? <X size={20} /> : <MessageSquare size={20} />}
        {!isOpen && hasUnread && <span className="chat-notification-badge" />}
      </button>

      {/* Chat Window Panel */}
      {isOpen && (
        <div className={`chat-panel-container ${inFrame ? 'in-frame' : ''}`} role="dialog" aria-label="ZingBite chat">
          <ChatWindow 
            type={type}
            targetId={targetId}
            peerLabel={peerLabel}
            onClose={() => {
              setIsOpen(false);
              if (onClose) onClose();
            }}
          />
        </div>
      )}
    </>
  );
};

export default ChatWidget;
