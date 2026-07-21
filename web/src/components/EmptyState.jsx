import React from 'react';
import { AlertCircle, Search, Inbox, FileText, Zap } from 'lucide-react';

const emptyStates = {
  noResults: {
    icon: Search,
    title: 'No Results Found',
    description: 'Try adjusting your search or filter criteria',
    action: 'Clear filters'
  },
  noAppointments: {
    icon: Inbox,
    title: 'No Appointments Yet',
    description: 'You haven\'t scheduled any appointments. Start by booking your first appointment today!',
    action: 'Book Appointment'
  },
  noDocuments: {
    icon: FileText,
    title: 'No Documents Found',
    description: 'No documents have been requested yet. Request a document to get started.',
    action: 'Request Document'
  },
  noNotifications: {
    icon: AlertCircle,
    title: 'All Caught Up!',
    description: 'You don\'t have any new notifications at the moment.',
    action: null
  },
  error: {
    icon: Zap,
    title: 'Something Went Wrong',
    description: 'We encountered an error. Please try again later.',
    action: 'Retry'
  }
};

const EmptyState = ({
  type = 'noResults',
  isDark = false,
  onAction = null,
  customIcon = null,
  customTitle = null,
  customDescription = null,
  customActionText = null
}) => {
  const state = emptyStates[type] || emptyStates.noResults;
  const Icon = customIcon || state.icon;
  const title = customTitle || state.title;
  const description = customDescription || state.description;
  const actionText = customActionText || state.action;

  const bgColor = isDark ? '#0f172a' : '#f8fafc';
  const textColor = isDark ? '#e2e8f0' : '#1e293b';
  const secondaryText = isDark ? '#94a3b8' : '#64748b';
  const cardBg = isDark ? '#1e293b' : '#fff';
  const borderColor = isDark ? '#334155' : '#e2e8f0';

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '60px 40px',
      backgroundColor: bgColor,
      borderRadius: '16px',
      border: `2px dashed ${borderColor}`,
      textAlign: 'center',
      minHeight: '400px'
    }}>
      <div style={{
        width: '80px',
        height: '80px',
        borderRadius: '50%',
        backgroundColor: isDark ? '#334155' : '#f1f5f9',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: '24px'
      }}>
        <Icon size={40} color={secondaryText} />
      </div>

      <h2 style={{
        fontSize: '1.5rem',
        fontWeight: '700',
        color: textColor,
        margin: '0 0 12px 0',
        letterSpacing: '-0.3px'
      }}>{title}</h2>

      <p style={{
        fontSize: '0.95rem',
        color: secondaryText,
        margin: '0 0 32px 0',
        maxWidth: '400px',
        lineHeight: '1.6'
      }}>{description}</p>

      {actionText && onAction && (
        <button
          onClick={onAction}
          style={{
            padding: '12px 24px',
            backgroundColor: '#3b82f6',
            color: '#fff',
            border: 'none',
            borderRadius: '10px',
            fontWeight: '700',
            cursor: 'pointer',
            fontSize: '0.9rem',
            transition: 'all 0.2s',
            letterSpacing: '-0.3px'
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.backgroundColor = '#2563eb';
            e.currentTarget.style.transform = 'translateY(-2px)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.backgroundColor = '#3b82f6';
            e.currentTarget.style.transform = 'translateY(0)';
          }}
        >
          {actionText}
        </button>
      )}
    </div>
  );
};

export default EmptyState;
