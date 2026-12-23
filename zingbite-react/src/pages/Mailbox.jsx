import { mailboxSnippet } from '../utils/mailboxSnippet';
import { useState, useEffect, useContext, useRef, useCallback } from 'react';
import axios from 'axios';
import ZingBiteInlineLoader from '../components/loader/ZingBiteInlineLoader';
import {
  Mail,
  Loader,
  Calendar,
  CheckCircle,
  AlertCircle,
  HelpCircle,
  Inbox,
  Search,
  RefreshCw,
  ShieldCheck,
  Radio,
  Send,
  WifiOff
} from 'lucide-react';
import { AuthContext } from '../context/AuthContext';
import useSSE from '../hooks/useSSE';
import '../styles/mailbox.css';

const recipientLabel = email => email.recipientEmail || (
  email.userId == null ? 'Recipient unavailable' : `User #${email.userId}`
);

const getApiPath = (path) => (
  window.location.pathname.startsWith('/zingbite') ? `/zingbite${path}` : path
);

const getMailboxErrorMessage = (err) => (
  err.response?.data?.error
    || err.response?.data?.message
    || 'Mailbox is temporarily unavailable. Please try again.'
);

const escapeHtml = (value) => String(value || '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;');

const hasHtmlMarkup = (value) => /<\/?[a-z][\s\S]*>/i.test(String(value || ''));

const emailFrameStyles = `
  * { box-sizing: border-box; }
  body {
    margin: 0;
    background: #fff;
    color: #1f2937;
    font: 14px/1.6 Arial, Helvetica, sans-serif;
  }
  .mailbox-body {
    padding: 24px;
  }
  h1, h2, h3, p {
    margin: 0 0 14px;
  }
  h1, h2, h3 {
    color: #111827;
    font-family: Arial, Helvetica, sans-serif;
    line-height: 1.2;
  }
  h2 {
    font-size: 22px;
  }
  b, strong {
    color: #111827;
    font-weight: 800;
  }
  div {
    max-width: 100%;
    font-family: inherit;
  }
  pre {
    margin: 0;
    white-space: pre-wrap;
    word-break: break-word;
    font: inherit;
  }
`;

const getEmailSrcDoc = (body) => {
  const content = hasHtmlMarkup(body)
    ? body
    : `<pre>${escapeHtml(body || 'No message content available.')}</pre>`;

  return `
    <!doctype html>
    <html>
      <head>
        <meta charset="utf-8" />
        <style>${emailFrameStyles}</style>
      </head>
      <body>
        <main class="mailbox-body">${content}</main>
      </body>
    </html>
  `;
};

const normalizeStatus = (status) => String(status || 'PENDING').trim().toUpperCase();
const getStatusLabel = (status) => normalizeStatus(status).replace(/_/g, ' ');
const getLiveStatusLabel = (connected, reconnecting) => {
  if (connected) return 'Live updates';
  if (reconnecting) return 'Reconnecting';
  return 'Refresh fallback';
};

const Mailbox = () => {
  const { user } = useContext(AuthContext);
  const [emails, setEmails] = useState([]);
  const [selectedEmail, setSelectedEmail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showAllSystem, setShowAllSystem] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [lastUpdated, setLastUpdated] = useState(null);
  const [adminSubject, setAdminSubject] = useState('');
  const [adminMessage, setAdminMessage] = useState('');
  const [adminRecipient, setAdminRecipient] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [adminSendState, setAdminSendState] = useState({ loading: false, error: '', success: '' });

  const pollTimerRef = useRef(null);
  const isFetchingRef = useRef(false);
  const emailsCountRef = useRef(0);

  const fetchEmails = useCallback(async ({ background = false } = {}) => {
    if (!user) {
      setEmails([]);
      setSelectedEmail(null);
      setError('Please sign in to view your mailbox.');
      setLoading(false);
      return;
    }

    if (isFetchingRef.current) return;
    isFetchingRef.current = true;
    if (!background) setLoading(true);

    try {
      const allParam = showAllSystem ? '?all=true' : '';
      const res = await axios.get(`/api/emails${allParam}`);
      const nextEmails = Array.isArray(res.data) ? res.data : [];
      emailsCountRef.current = nextEmails.length;
      setEmails(nextEmails);
      setLastUpdated(new Date());
      setError('');
    } catch (err) {
      console.error('Failed to fetch mailbox emails:', err);
      if (!background || emailsCountRef.current === 0) {
        setError(getMailboxErrorMessage(err));
      }
    } finally {
      if (!background) setLoading(false);
      isFetchingRef.current = false;
    }
  }, [showAllSystem, user]);

  useEffect(() => {
    fetchEmails();

    pollTimerRef.current = setInterval(() => {
      if (document.visibilityState === 'visible') {
        fetchEmails({ background: true });
      }
    }, 30000);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        fetchEmails({ background: true });
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      if (pollTimerRef.current) clearInterval(pollTimerRef.current);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [fetchEmails]);

  const mailboxSsePath = user ? getApiPath('/api/stream?topic=mailbox') : null;
  const { connected: liveConnected, reconnecting: liveReconnecting } = useSSE(mailboxSsePath, (event) => {
    try {
      const payload = JSON.parse(event.data);

      if (payload?.event === 'email_status_updated') {
        const emailId = Number(payload.emailId);
        if (!Number.isFinite(emailId)) return;

        setEmails((currentEmails) => {
          const emailIndex = currentEmails.findIndex((email) => Number(email.id) === emailId);
          if (emailIndex < 0) return currentEmails;

          const nextEmails = [...currentEmails];
          const email = nextEmails[emailIndex];
          nextEmails[emailIndex] = {
            ...email,
            status: payload.status || email.status,
            sentDate: payload.sentDate || email.sentDate
          };
          return nextEmails;
        });
        setLastUpdated(new Date());
        return;
      }

      if (payload?.event === 'email_created') {
        fetchEmails({ background: true });
      }
    } catch (err) {
      console.error('[Mailbox] Failed to parse mailbox stream event:', err);
    }
  }, { enabled: !!user });

  useEffect(() => {
    setSelectedEmail((current) => {
      if (!current) return current;
      return emails.find((email) => email.id === current.id) || null;
    });
  }, [emails]);

  const formatDate = (dateStr) => {
    if (!dateStr) return 'N/A';
    const date = new Date(dateStr);
    if (isNaN(date.getTime())) return dateStr;
    return date.toLocaleDateString([], { month: 'short', day: 'numeric' }) + ' ' +
           date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const formatLastUpdated = (date) => (
    date
      ? date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      : 'pending'
  );

  const getStatusStyle = (status) => {
    switch (normalizeStatus(status)) {
      case 'SENT':
        return { backgroundColor: 'rgba(96,178,70,0.12)', color: '#60b246', icon: <CheckCircle size={12} /> };
      case 'FAILED':
        return { backgroundColor: 'rgba(226,55,68,0.12)', color: '#e23744', icon: <AlertCircle size={12} /> };
      case 'DISABLED':
        return { backgroundColor: 'rgba(158,158,158,0.12)', color: '#9e9e9e', icon: <HelpCircle size={12} /> };
      default:
        return { backgroundColor: 'rgba(245,166,35,0.12)', color: '#f5a623', icon: <HelpCircle size={12} /> };
    }
  };

  const isSuperAdmin = user?.role === 'super_admin';

  const handleSendAdminMail = async (event) => {
    event.preventDefault();
    const subject = adminSubject.trim();
    const message = adminMessage.trim();
    const recipient = adminRecipient.trim();
    if (!subject || !message) {
      setAdminSendState({ loading: false, error: 'Subject and message are required.', success: '' });
      return;
    }
    if (isSuperAdmin && !recipient) {
      setAdminSendState({ loading: false, error: 'Recipient email or user ID is required.', success: '' });
      return;
    }

    setAdminSendState({ loading: true, error: '', success: '' });
    try {
      await axios.post('/api/emails', isSuperAdmin
        ? { action: 'sendToUser', recipient, subject, message }
        : { action: 'sendToAdmin', subject, message }, { timeout: 15000 });
      setAdminSubject('');
      setAdminMessage('');
      setAdminRecipient('');
      setAdminSendState({ loading: false, error: '', success: isSuperAdmin ? 'Sent to user.' : 'Sent to ZingBite admin.' });
      fetchEmails({ background: true });
    } catch (err) {
      setAdminSendState({
        loading: false,
        error: getMailboxErrorMessage(err),
        success: ''
      });
    }
  };

  const filteredEmails = emails.filter((email) => {
    const status = normalizeStatus(email.status);
    if (statusFilter === 'SENT' && status !== 'SENT') return false;
    if (statusFilter === 'ATTENTION' && !['FAILED', 'DISABLED'].includes(status)) return false;

    const query = searchTerm.trim().toLowerCase();
    if (!query) return true;
    return [
      email.subject,
      email.recipientEmail,
      email.status,
      mailboxSnippet(email.body)
    ].some((value) => String(value || '').toLowerCase().includes(query));
  });

  const sentCount = emails.filter(email => normalizeStatus(email.status) === 'SENT').length;
  const attentionCount = emails.filter(email => ['FAILED', 'DISABLED'].includes(normalizeStatus(email.status))).length;
  const mailboxStats = [
    { key: 'ALL', label: 'Total', count: emails.length, tone: '' },
    { key: 'SENT', label: 'Sent', count: sentCount, tone: 'success' },
    { key: 'ATTENTION', label: 'Attention', count: attentionCount, tone: 'danger' }
  ];
  const selectedStatusStyle = selectedEmail ? getStatusStyle(selectedEmail.status) : null;
  const mailboxOwner = user?.email || user?.username || 'your account';
  const messageCountLabel = `${emails.length} ${emails.length === 1 ? 'message' : 'messages'}`;
  const liveStatusLabel = getLiveStatusLabel(liveConnected, liveReconnecting);
  const LastStatusIcon = liveConnected ? Radio : WifiOff;

  return (
    <section className="mailbox-page">
      <div className={`mailbox-shell ${user?.role === 'super_admin' ? 'has-admin-row' : ''}`}>
        <header className="mailbox-header">
          <div className="mailbox-heading">
            <div className="mailbox-icon">
              <Mail size={24} />
            </div>
            <div className="mailbox-title-block">
              <div className="mailbox-badges">
                <span className="mailbox-badge primary">
                  <LastStatusIcon size={12} /> {liveStatusLabel}
                </span>
                <span className="mailbox-badge">
                  <ShieldCheck size={12} /> Email archive
                </span>
              </div>
              <h1>Mailbox</h1>
              <p>{messageCountLabel} for {mailboxOwner} - Updated {formatLastUpdated(lastUpdated)}</p>
            </div>
          </div>

          <form className="mailbox-compose" onSubmit={handleSendAdminMail}>
            <div className="mailbox-compose-title">
              <Send size={17} />
              <strong>{isSuperAdmin ? 'Message user' : 'Message ZingBite admin'}</strong>
            </div>
            {isSuperAdmin && (
              <label>
                <span>Recipient</span>
                <input
                  type="text"
                  value={adminRecipient}
                  onChange={(event) => setAdminRecipient(event.target.value)}
                  maxLength={180}
                  placeholder="User email or ID"
                />
              </label>
            )}
            <label>
              <span>Subject</span>
              <input
                type="text"
                value={adminSubject}
                onChange={(event) => setAdminSubject(event.target.value)}
                maxLength={140}
                placeholder="Order, account, or payout issue"
              />
            </label>
            <label>
              <span>Message</span>
              <textarea
                value={adminMessage}
                onChange={(event) => setAdminMessage(event.target.value)}
                maxLength={3000}
                rows={3}
                placeholder="Write your message"
              />
            </label>
            <div className="mailbox-compose-footer">
              <p className={adminSendState.error ? 'error' : ''}>
                {adminSendState.error || adminSendState.success || `${adminMessage.trim().length}/3000`}
              </p>
              <button type="submit" disabled={adminSendState.loading}>
                {adminSendState.loading ? <Loader size={15} className="spin" /> : <Send size={15} />}
                {isSuperAdmin ? 'Send to user' : 'Send to admin'}
              </button>
            </div>
          </form>
        </header>

        {user?.role === 'super_admin' && (
          <div className="mailbox-admin-row">
            <input
              type="checkbox"
              id="show-all-system"
              checked={showAllSystem}
              onChange={(e) => setShowAllSystem(e.target.checked)}
            />
            <label htmlFor="show-all-system">Show all system email records (Super Admin)</label>
          </div>
        )}

        <div className="mailbox-grid">
          <aside className="mailbox-list-panel" aria-label="Mailbox messages">
            <div className="mailbox-list-tools">
              <div className="mailbox-stats-grid">
                {mailboxStats.map((stat) => (
                  <button
                    key={stat.key}
                    type="button"
                    className={`mailbox-stat ${stat.tone} ${statusFilter === stat.key ? 'active' : ''}`}
                    onClick={() => setStatusFilter(stat.key)}
                    aria-pressed={statusFilter === stat.key}
                  >
                    <span>{stat.label}</span>
                    <strong>{stat.count}</strong>
                  </button>
                ))}
              </div>

              {attentionCount > 0 && (
                <p className="mailbox-delivery-help">
                  Attention includes unsent emails. Disabled means outgoing email was turned off.
                  Failed means delivery was unsuccessful. Contact support if you need a copy.
                </p>
              )}

              <div className="mailbox-search-grid">
                <label className="mailbox-search">
                  <Search size={16} />
                  <input
                    type="search"
                    value={searchTerm}
                    onChange={(event) => setSearchTerm(event.target.value)}
                    aria-label="Search mailbox" placeholder="Search mailbox"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => fetchEmails()}
                  className="mailbox-refresh"
                  aria-label="Refresh mailbox"
                  disabled={loading}
                >
                  <RefreshCw size={16} className={loading ? 'spin' : ''} />
                </button>
              </div>
            </div>

            <div className="mailbox-message-list">
              {loading ? (
                <div className="mailbox-list-state" role="status" aria-live="polite">
                  <ZingBiteInlineLoader message="Loading mailbox..." logoSize={32} minHeight="200px" />
                </div>
              ) : error ? (
                <div className="mailbox-list-state error" role="alert">
                  <AlertCircle size={28} />
                  <h3>Unable to load mailbox</h3>
                  <p>{error}</p>
                  <button type="button" className="mailbox-state-button" onClick={() => fetchEmails()}>
                    Try again
                  </button>
                </div>
              ) : filteredEmails.length === 0 ? (
                <div className="mailbox-list-state muted">
                  <Inbox size={40} />
                  <h3>{emails.length === 0 ? 'No email records yet' : 'No matching emails'}</h3>
                  <p>
                    {emails.length === 0
                      ? 'Transactional email records will appear here as soon as they are created.'
                      : 'Try another subject, recipient, or delivery status.'}
                  </p>
                </div>
              ) : (
                filteredEmails.map((email) => {
                  const isSelected = selectedEmail?.id === email.id;
                  const statusStyle = getStatusStyle(email.status);
                  const statusLabel = getStatusLabel(email.status);
                  return (
                    <button
                      key={email.id}
                      type="button"
                      onClick={() => setSelectedEmail(email)}
                      className={`mailbox-message ${isSelected ? 'selected' : ''}`}
                    >
                      <div className="mailbox-message-meta">
                        <span>To: {recipientLabel(email)}</span>
                        <time>
                          <Calendar size={10} />
                          {formatDate(email.sentDate)}
                        </time>
                      </div>
                      <strong>{email.subject || 'Untitled message'}</strong>
                      <div className="mailbox-message-footer">
                        <span>{mailboxSnippet(email.body) || 'No preview text available.'}</span>
                        <em style={{ backgroundColor: statusStyle.backgroundColor, color: statusStyle.color }}>
                          {statusStyle.icon} {statusLabel}
                        </em>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </aside>

          <section className="mailbox-preview-panel" aria-label="Email content">
            {selectedEmail ? (
              <article className="mailbox-email-card">
                <div className="mailbox-email-header">
                  <div className="mailbox-email-badges">
                    {selectedStatusStyle && (
                      <span style={{
                        backgroundColor: selectedStatusStyle.backgroundColor,
                        color: selectedStatusStyle.color
                      }}>
                        {selectedStatusStyle.icon} {getStatusLabel(selectedEmail.status)}
                      </span>
                    )}
                    <time>{formatDate(selectedEmail.sentDate)}</time>
                  </div>
                  <h2>{selectedEmail.subject || 'Untitled message'}</h2>
                  <dl>
                    <div>
                      <dt>From:</dt>
                      <dd>ZingBite Operations &lt;support@zingbite.com&gt;</dd>
                    </div>
                    <div>
                      <dt>To:</dt>
                      <dd>{recipientLabel(selectedEmail)}</dd>
                    </div>
                    <div>
                      <dt>Recorded:</dt>
                      <dd>{formatDate(selectedEmail.sentDate)}</dd>
                    </div>
                  </dl>
                </div>

                <div className="mailbox-frame-wrap">
                  <iframe
                    title={`Email content: ${selectedEmail.subject || 'Untitled message'}`}
                    sandbox=""
                    srcDoc={getEmailSrcDoc(selectedEmail.body)}
                  />
                </div>
              </article>
            ) : (
              <div className="mailbox-empty-preview">
                <div>
                  <Mail size={38} />
                </div>
                <h2>Select an email</h2>
                <p>Delivery details and message content will appear here.</p>
              </div>
            )}
          </section>
        </div>
      </div>
    </section>
  );
};

export default Mailbox;
