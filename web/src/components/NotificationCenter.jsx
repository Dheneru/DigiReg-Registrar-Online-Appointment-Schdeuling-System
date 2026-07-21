import React, { useState, useCallback, createContext, useContext } from 'react';
import { Bell, X, CheckCircle, AlertCircle, Info, Clock } from 'lucide-react';

// Notification Context
const NotificationContext = createContext();

export const useNotifications = () => {
  const context = useContext(NotificationContext);
  if (!context) {
    throw new Error('useNotifications must be used within NotificationProvider');
  }
  return context;
};

export const NotificationProvider = ({ children }) => {
  const [notifications, setNotifications] = useState([]);

  const addNotification = useCallback((message, type = 'info', duration = 5000) => {
    const id = Date.now();
    const notification = { id, message, type };

    setNotifications(prev => [...prev, notification]);

    if (duration > 0) {
      setTimeout(() => {
        removeNotification(id);
      }, duration);
    }

    return id;
  }, []);

  const removeNotification = useCallback((id) => {
    setNotifications(prev => prev.filter(notif => notif.id !== id));
  }, []);

  return (
    <NotificationContext.Provider value={{ notifications, addNotification, removeNotification }}>
      {children}
    </NotificationContext.Provider>
  );
};

// Toast Notification Component
const Toast = ({ notification, isDark, onRemove }) => {
  const baseColor = {
    success: '#10b981',
    error: '#ef4444',
    warning: '#f59e0b',
    info: '#3b82f6'
  }[notification.type] || '#3b82f6';

  const bgColor = isDark ? '#1e293b' : '#fff';
  const textColor = isDark ? '#e2e8f0' : '#1e293b';
  const borderColor = baseColor;

  const getIcon = (type) => {
    switch (type) {
      case 'success':
        return <CheckCircle size={20} color={baseColor} />;
      case 'error':
        return <AlertCircle size={20} color={baseColor} />;
      case 'warning':
        return <AlertCircle size={20} color={baseColor} />;
      default:
        return <Info size={20} color={baseColor} />;
    }
  };

  return (
    <div style={{
      backgroundColor: bgColor,
      border: `2px solid ${borderColor}`,
      borderRadius: '10px',
      padding: '16px 20px',
      display: 'flex',
      alignItems: 'center',
      gap: '12px',
      boxShadow: '0 10px 25px rgba(0, 0, 0, 0.1)',
      animation: 'slideInRight 0.3s ease-out',
      minWidth: '300px'
    }}>
      {getIcon(notification.type)}
      <p style={{
        margin: 0,
        fontSize: '0.9rem',
        color: textColor,
        fontWeight: '500',
        flex: 1
      }}>{notification.message}</p>
      <button
        onClick={() => onRemove(notification.id)}
        style={{
          background: 'none',
          border: 'none',
          cursor: 'pointer',
          padding: '4px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: isDark ? '#94a3b8' : '#64748b',
          fontSize: '0.9rem'
        }}
      >
        <X size={18} />
      </button>
    </div>
  );
};

// Notification Center Component
const NotificationCenter = ({ isDark = false, unreadCount = 0, onNotificationClick = null }) => {
  const [showCenter, setShowCenter] = useState(false);
  const { notifications, removeNotification } = useNotifications();

  const allNotifications = [
    { id: 1, message: 'Your document request has been approved', type: 'success', timestamp: '2 hours ago' },
    { id: 2, message: 'New appointment available on March 1st', type: 'info', timestamp: '1 day ago' },
    { id: 3, message: 'Your TOR will be ready soon', type: 'warning', timestamp: '3 days ago' },
    ...notifications.map((n, i) => ({ ...n, timestamp: 'Just now', id: 1000 + i }))
  ];

  const bgColor = isDark ? '#0f172a' : '#f8fafc';
  const textColor = isDark ? '#e2e8f0' : '#1e293b';
  const secondaryText = isDark ? '#94a3b8' : '#64748b';
  const cardBg = isDark ? '#1e293b' : '#fff';
  const borderColor = isDark ? '#334155' : '#e2e8f0';

  return (
    <div style={{ position: 'relative' }}>
      <button
        onClick={() => setShowCenter(!showCenter)}
        style={{
          position: 'relative',
          background: 'none',
          border: 'none',
          cursor: 'pointer',
          padding: '8px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: textColor,
          transition: 'all 0.2s'
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.color = '#3b82f6';
          e.currentTarget.style.transform = 'scale(1.1)';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.color = textColor;
          e.currentTarget.style.transform = 'scale(1)';
        }}
      >
        <Bell size={24} />
        {unreadCount > 0 && (
          <span style={{
            position: 'absolute',
            top: '2px',
            right: '2px',
            width: '20px',
            height: '20px',
            borderRadius: '50%',
            backgroundColor: '#ef4444',
            color: '#fff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '0.7rem',
            fontWeight: 'bold'
          }}>{unreadCount > 9 ? '9+' : unreadCount}</span>
        )}
      </button>

      {showCenter && (
        <div style={{
          position: 'absolute',
          top: '50px',
          right: 0,
          width: '380px',
          maxHeight: '600px',
          backgroundColor: cardBg,
          border: `1px solid ${borderColor}`,
          borderRadius: '12px',
          boxShadow: '0 20px 50px rgba(0, 0, 0, 0.2)',
          zIndex: 1000,
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          animation: 'slideDown 0.3s ease-out'
        }}>
          {/* Header */}
          <div style={{
            padding: '20px',
            borderBottom: `1px solid ${borderColor}`,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center'
          }}>
            <h3 style={{
              margin: 0,
              fontSize: '1rem',
              fontWeight: '700',
              color: textColor
            }}>Notifications</h3>
            <button
              onClick={() => setShowCenter(false)}
              style={{
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                padding: '4px',
                color: secondaryText
              }}
            >
              <X size={18} />
            </button>
          </div>

          {/* Notifications List */}
          <div style={{
            overflowY: 'auto',
            flex: 1,
            display: 'flex',
            flexDirection: 'column'
          }}>
            {allNotifications.length === 0 ? (
              <div style={{
                padding: '40px 20px',
                textAlign: 'center'
              }}>
                <Bell size={32} color={secondaryText} style={{ marginBottom: '12px' }} />
                <p style={{
                  margin: 0,
                  color: secondaryText,
                  fontSize: '0.9rem'
                }}>No notifications yet</p>
              </div>
            ) : (
              allNotifications.map((notif) => {
                const getNotifTypeColor = (type) => {
                  switch (type) {
                    case 'success': return '#10b981';
                    case 'error': return '#ef4444';
                    case 'warning': return '#f59e0b';
                    default: return '#3b82f6';
                  }
                };

                return (
                  <div
                    key={notif.id}
                    onClick={() => onNotificationClick?.(notif)}
                    style={{
                      padding: '16px 20px',
                      borderBottom: `1px solid ${borderColor}`,
                      cursor: 'pointer',
                      transition: 'all 0.2s',
                      backgroundColor: cardBg
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.backgroundColor = isDark ? '#334155' : '#f1f5f9';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.backgroundColor = cardBg;
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
                      <div style={{
                        width: '8px',
                        height: '8px',
                        borderRadius: '50%',
                        backgroundColor: getNotifTypeColor(notif.type),
                        marginTop: '6px',
                        flexShrink: 0
                      }} />
                      <div style={{ flex: 1 }}>
                        <p style={{
                          margin: '0 0 4px 0',
                          fontSize: '0.9rem',
                          fontWeight: '600',
                          color: textColor
                        }}>{notif.message}</p>
                        <p style={{
                          margin: 0,
                          fontSize: '0.75rem',
                          color: secondaryText,
                          display: 'flex',
                          alignItems: 'center',
                          gap: '4px'
                        }}>
                          <Clock size={12} /> {notif.timestamp}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Footer */}
          {allNotifications.length > 0 && (
            <div style={{
              padding: '12px 20px',
              textAlign: 'center',
              borderTop: `1px solid ${borderColor}`
            }}>
              <button style={{
                background: 'none',
                border: 'none',
                color: '#3b82f6',
                cursor: 'pointer',
                fontSize: '0.85rem',
                fontWeight: '600',
                padding: 0
              }}>View All Notifications →</button>
            </div>
          )}
        </div>
      )}

      <style>{`
        @keyframes slideInRight {
          from {
            opacity: 0;
            transform: translateX(20px);
          }
          to {
            opacity: 1;
            transform: translateX(0);
          }
        }

        @keyframes slideDown {
          from {
            opacity: 0;
            transform: translateY(-10px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
      `}</style>
    </div>
  );
};

export { NotificationCenter, Toast };
export default NotificationCenter;
