import React from 'react';

const StatusTimeline = ({ 
  request, 
  isDark = false,
  compact = false 
}) => {
  const statuses = ['pending', 'approved', 'ready', 'completed'];
  const statusLabels = {
    pending: 'Submitted',
    approved: 'Under Review',
    ready: 'Ready for Pickup',
    completed: 'Completed'
  };
  const statusColors = {
    pending: '#f59e0b',
    approved: '#3b82f6',
    ready: '#10b981',
    completed: '#8b5cf6'
  };

  const currentStatusIndex = statuses.indexOf(request?.status || 'pending');
  const bgColor = isDark ? '#1e293b' : '#fff';
  const textColor = isDark ? '#e2e8f0' : '#1e293b';
  const lineColor = isDark ? '#334155' : '#e2e8f0';

  const getStatusIcon = (status) => {
    if (status === 'pending') return '📋';
    if (status === 'approved') return '👀';
    if (status === 'ready') return '✓';
    return '✓✓';
  };

  const progressPercent =
    currentStatusIndex <= 0
      ? '0%'
      : currentStatusIndex <= 1
      ? '33%'
      : currentStatusIndex <= 2
      ? '66%'
      : '100%';

  if (compact) {
    return (
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: '12px',
        padding: '12px 16px',
        backgroundColor: bgColor,
        borderRadius: '10px',
        border: `1px solid ${lineColor}`
      }}>
        <div style={{
          fontSize: '1.5rem'
        }}>{getStatusIcon(request?.status)}</div>
        <div>
          <p style={{
            margin: '0 0 2px 0',
            fontSize: '0.75rem',
            color: isDark ? '#94a3b8' : '#64748b',
            fontWeight: '600',
            textTransform: 'uppercase'
          }}>Current Status</p>
          <p style={{
            margin: 0,
            fontSize: '0.95rem',
            color: textColor,
            fontWeight: '600'
          }}>{statusLabels[request?.status] || 'Unknown'}</p>
        </div>
      </div>
    );
  }

  return (
    <div style={{
      backgroundColor: bgColor,
      borderRadius: '12px',
      border: `1px solid ${lineColor}`,
      padding: '32px',
      width: '100%'
    }}>
      <h3 style={{
        margin: '0 0 24px 0',
        fontSize: '1.1rem',
        fontWeight: '700',
        color: textColor,
        letterSpacing: '-0.3px'
      }}>Application Timeline</h3>

      <div style={{
        position: 'relative',
        marginBottom: '40px'
      }}>
        <div style={{
          position: 'absolute',
          top: '20px',
          left: 0,
          right: 0,
          height: '4px',
          backgroundColor: lineColor,
          borderRadius: '2px',
          zIndex: 0
        }} />

        <div style={{
          position: 'absolute',
          top: '20px',
          left: 0,
          height: '4px',
          backgroundColor: statusColors[request?.status] || '#d1d5db',
          borderRadius: '2px',
          zIndex: 1,
          transition: 'width 0.4s ease',
          width: progressPercent
        }} />

        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(4, 1fr)',
          gap: '16px',
          position: 'relative',
          zIndex: 2
        }}>
          {statuses.map((status, idx) => {
            const isActive = idx <= currentStatusIndex;
            const isCurrent = status === request?.status;

            return (
              <div key={status} style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '8px'
              }}>
                <div style={{
                  width: '40px',
                  height: '40px',
                  borderRadius: '50%',
                  backgroundColor: isActive ? statusColors[status] : (isDark ? '#334155' : '#e5e7eb'),
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: isActive ? '#fff' : (isDark ? '#94a3b8' : '#64748b'),
                  fontSize: '1.2rem',
                  fontWeight: 'bold',
                  boxShadow: isCurrent ? `0 0 0 6px ${isDark ? 'rgba(255,255,255,0.1)' : 'rgba(59,130,246,0.1)'}` : 'none',
                  transition: 'all 0.3s ease'
                }}>
                  {getStatusIcon(status)}
                </div>
                <p style={{
                  margin: '0 0 4px 0',
                  fontSize: '0.8rem',
                  fontWeight: '600',
                  color: isActive ? statusColors[status] : (isDark ? '#94a3b8' : '#94a3b8'),
                  textAlign: 'center'
                }}>{statusLabels[status]}</p>
                {isCurrent && (
                  <span style={{
                    fontSize: '0.65rem',
                    color: isDark ? '#60a5fa' : '#3b82f6',
                    fontWeight: '700',
                    textTransform: 'uppercase',
                    letterSpacing: '0.5px'
                  }}>Now</span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '12px',
        paddingTop: '20px',
        borderTop: `1px solid ${lineColor}`
      }}>
        <p style={{
          margin: 0,
          fontSize: '0.85rem',
          color: isDark ? '#94a3b8' : '#64748b',
          fontWeight: '600',
          textTransform: 'uppercase',
          letterSpacing: '0.5px'
        }}>Timeline Details</p>
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
          gap: '16px'
        }}>
          <div>
            <p style={{
              margin: '0 0 4px 0',
              fontSize: '0.75rem',
              color: isDark ? '#94a3b8' : '#64748b',
              fontWeight: '600'
            }}>Submitted</p>
            <p style={{
              margin: 0,
              fontSize: '0.9rem',
              color: textColor,
              fontWeight: '600'
            }}>{request?.created_at?.split('T')[0] || 'N/A'}</p>
          </div>
          <div>
            <p style={{
              margin: '0 0 4px 0',
              fontSize: '0.75rem',
              color: isDark ? '#94a3b8' : '#64748b',
              fontWeight: '600'
            }}>Current Status</p>
            <p style={{
              margin: 0,
              fontSize: '0.9rem',
              color: statusColors[request?.status] || '#d1d5db',
              fontWeight: '600'
            }}>{statusLabels[request?.status] || 'Unknown'}</p>
          </div>
          {request?.ready_date && (
            <div>
              <p style={{
                margin: '0 0 4px 0',
                fontSize: '0.75rem',
                color: isDark ? '#94a3b8' : '#64748b',
                fontWeight: '600'
              }}>Ready Date</p>
              <p style={{
                margin: 0,
                fontSize: '0.9rem',
                color: textColor,
                fontWeight: '600'
              }}>{request.ready_date || 'Pending'}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default StatusTimeline;
