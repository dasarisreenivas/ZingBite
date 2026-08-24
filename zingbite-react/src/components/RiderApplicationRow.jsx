import React from 'react';
import { Check, FileText, Loader, MessageSquare, X } from 'lucide-react';
import { Avatar } from './ui';

const statusClassName = (value) => (
  String(value ?? 'unknown')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'unknown'
);

const RiderApplicationRow = React.memo(({ app, actionLoading, onChat, onUpdateStatus, onUpdateRiderStatus }) => {
  const appStatus = app.status || 'Applied';
  const riderStatus = app.riderStatus || 'Pending';
  const appLoading = actionLoading === `app-${app.id}`;
  const riderLoading = actionLoading === `rider-${app.userId}`;

  return (
    <tr className="admin-rider-row">
      <td className="admin-table-td-overview">
        <div className="admin-overview-cell">
          <Avatar name={app.candidateName} size="sm" />
          <div className="admin-overview-info">
            <strong>{app.candidateName || 'Unnamed candidate'}</strong>
            <span>{app.email || 'No email'}</span>
          </div>
        </div>
      </td>
      <td>
        <span>{app.email || 'No email'}</span>
        <small>{app.phone || 'No phone'}</small>
      </td>
      <td>{app.appliedDate || 'N/A'}</td>
      <td>
        {app.resumeUrl ? (
          <a className="admin-link-action" href={app.resumeUrl} target="_blank" rel="noreferrer">
            <FileText size={14} aria-hidden="true" />
            Resume
          </a>
        ) : (
          <span className="admin-muted">No file</span>
        )}
      </td>
      <td>
        <button type="button" className="admin-inline-action neutral" onClick={() => onChat(app.id)}>
          <MessageSquare size={14} aria-hidden="true" />
          Chat
        </button>
      </td>
      <td>
        <span className={`status-badge status-${statusClassName(appStatus)}`}>
          {appStatus}
        </span>
      </td>
      <td>
        <div className="admin-rider-status-cell">
          <span className={`status-badge status-${statusClassName(riderStatus)}`}>
            {riderStatus}
          </span>
          <div className="admin-action-row">
            <button
              type="button"
              className="admin-inline-action approve"
              disabled={riderLoading || riderStatus === 'Active'}
              onClick={() => onUpdateRiderStatus(app.userId, 'Active')}
            >
              {riderLoading ? <Loader className="spin" size={14} aria-hidden="true" /> : <Check size={14} aria-hidden="true" />}
              Active
            </button>
            <button
              type="button"
              className="admin-inline-action danger"
              disabled={riderLoading || riderStatus === 'Suspended'}
              onClick={() => onUpdateRiderStatus(app.userId, 'Suspended')}
            >
              <X size={14} aria-hidden="true" />
              Suspend
            </button>
          </div>
        </div>
      </td>
      <td>
        <div className="admin-action-row">
          <button
            type="button"
            className="admin-inline-action approve"
            disabled={appLoading || appStatus === 'Offer Extended'}
            onClick={() => onUpdateStatus(app.id, 'Offer Extended')}
          >
            {appLoading ? <Loader className="spin" size={14} aria-hidden="true" /> : <Check size={14} aria-hidden="true" />}
            Offer
          </button>
          <button
            type="button"
            className="admin-inline-action danger"
            disabled={appLoading || appStatus === 'Rejected'}
            onClick={() => onUpdateStatus(app.id, 'Rejected')}
          >
            <X size={14} aria-hidden="true" />
            Reject
          </button>
        </div>
      </td>
    </tr>
  );
});

RiderApplicationRow.displayName = 'RiderApplicationRow';
export default RiderApplicationRow;
