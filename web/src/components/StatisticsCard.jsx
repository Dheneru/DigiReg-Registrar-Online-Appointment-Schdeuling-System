import React from 'react';
import { TrendingUp, TrendingDown } from 'lucide-react';

const StatisticsCard = ({ 
  title, 
  value, 
  icon: Icon, 
  trend, 
  trendValue, 
  backgroundColor = '#f0f9ff',
  borderColor = '#e0f2fe',
  isDark = false 
}) => {
  const bgColor = isDark ? '#1e293b' : backgroundColor;
  const textColor = isDark ? '#e2e8f0' : '#1e293b';
  const secondaryText = isDark ? '#94a3b8' : '#64748b';
  const borderCol = isDark ? '#334155' : borderColor;

  return (
    <div style={{
      backgroundColor: bgColor,
      border: `1px solid ${borderCol}`,
      borderRadius: '12px',
      padding: '24px',
      display: 'flex',
      flexDirection: 'column',
      gap: '16px',
      transition: 'all 0.3s ease',
      cursor: 'pointer',
      position: 'relative',
      overflow: 'hidden'
    }}
    onMouseEnter={(e) => {
      e.currentTarget.style.transform = 'translateY(-2px)';
      e.currentTarget.style.boxShadow = isDark 
        ? '0 10px 25px rgba(0, 0, 0, 0.3)' 
        : '0 10px 25px rgba(2, 6, 23, 0.08)';
    }}
    onMouseLeave={(e) => {
      e.currentTarget.style.transform = 'translateY(0)';
      e.currentTarget.style.boxShadow = 'none';
    }}>
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'flex-start'
      }}>
        <div>
          <p style={{
            fontSize: '0.875rem',
            color: secondaryText,
            margin: '0 0 8px 0',
            fontWeight: '600',
            textTransform: 'uppercase',
            letterSpacing: '0.5px'
          }}>{title}</p>
          <h3 style={{
            fontSize: '2rem',
            fontWeight: '800',
            color: textColor,
            margin: 0,
            letterSpacing: '-0.5px'
          }}>{value}</h3>
        </div>
        <div style={{
          backgroundColor: isDark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(59, 130, 246, 0.1)',
          padding: '12px',
          borderRadius: '10px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center'
        }}>
          <Icon size={24} color={isDark ? '#60a5fa' : '#3b82f6'} />
        </div>
      </div>

      {trend && (
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          fontSize: '0.85rem',
          fontWeight: '600'
        }}>
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '4px',
            color: trend === 'up' ? '#10b981' : '#ef4444'
          }}>
            {trend === 'up' ? <TrendingUp size={16} /> : <TrendingDown size={16} />}
            {trendValue}
          </div>
          <span style={{ color: secondaryText }}>vs last month</span>
        </div>
      )}
    </div>
  );
};

export default StatisticsCard;
