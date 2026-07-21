import React, { useState, useMemo } from 'react';
import { Search, Filter, X } from 'lucide-react';

// Search & Filter Component
const SearchFilter = ({ 
  data = [], 
  searchFields = [], 
  filterOptions = {}, 
  onFilterChange = null,
  isDark = false,
  placeholder = "Search..."
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [activeFilters, setActiveFilters] = useState({});
  const [showFilters, setShowFilters] = useState(false);

  const filteredData = useMemo(() => {
    let result = [...data];

    // Apply search
    if (searchTerm) {
      result = result.filter(item => {
        return searchFields.some(field => {
          const value = field.split('.').reduce((obj, key) => obj?.[key], item);
          return String(value).toLowerCase().includes(searchTerm.toLowerCase());
        });
      });
    }

    // Apply filters
    Object.entries(activeFilters).forEach(([key, value]) => {
      if (value && value.length > 0) {
        result = result.filter(item => {
          const itemValue = item[key];
          return value.includes(String(itemValue));
        });
      }
    });

    onFilterChange?.(result);
    return result;
  }, [searchTerm, activeFilters, data, searchFields, onFilterChange]);

  const bgColor = isDark ? '#1e293b' : '#fff';
  const textColor = isDark ? '#e2e8f0' : '#1e293b';
  const borderColor = isDark ? '#334155' : '#e2e8f0';
  const inputBg = isDark ? '#0f172a' : '#f8fafc';

  const toggleFilter = (key, value) => {
    setActiveFilters(prev => {
      const newFilters = { ...prev };
      if (!newFilters[key]) newFilters[key] = [];

      const index = newFilters[key].indexOf(value);
      if (index > -1) {
        newFilters[key].splice(index, 1);
      } else {
        newFilters[key].push(value);
      }

      if (newFilters[key].length === 0) {
        delete newFilters[key];
      }

      return newFilters;
    });
  };

  const clearFilters = () => {
    setActiveFilters({});
    setSearchTerm('');
  };

  const activeFilterCount = Object.values(activeFilters).reduce((sum, arr) => sum + arr.length, 0);

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      gap: '16px'
    }}>
      {/* Search Bar */}
      <div style={{
        position: 'relative',
        display: 'flex',
        gap: '10px',
        alignItems: 'center'
      }}>
        <div style={{
          flex: 1,
          position: 'relative'
        }}>
          <Search size={18} style={{
            position: 'absolute',
            left: '14px',
            top: '50%',
            transform: 'translateY(-50%)',
            color: '#64748b',
            pointerEvents: 'none'
          }} />
          <input
            type="text"
            placeholder={placeholder}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            style={{
              width: '100%',
              padding: '12px 14px 12px 42px',
              borderRadius: '10px',
              border: `1px solid ${borderColor}`,
              backgroundColor: inputBg,
              color: textColor,
              fontSize: '0.9rem',
              transition: 'all 0.2s',
              outline: 'none'
            }}
            onFocus={(e) => {
              e.target.style.borderColor = '#3b82f6';
              e.target.style.boxShadow = '0 0 0 3px rgba(59, 130, 246, 0.1)';
            }}
            onBlur={(e) => {
              e.target.style.borderColor = borderColor;
              e.target.style.boxShadow = 'none';
            }}
          />
        </div>

        <button
          onClick={() => setShowFilters(!showFilters)}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            padding: '10px 14px',
            backgroundColor: activeFilterCount > 0 ? '#3b82f6' : bgColor,
            color: activeFilterCount > 0 ? '#fff' : textColor,
            border: `1px solid ${activeFilterCount > 0 ? '#3b82f6' : borderColor}`,
            borderRadius: '10px',
            cursor: 'pointer',
            fontWeight: '600',
            fontSize: '0.9rem',
            transition: 'all 0.2s',
            whiteSpace: 'nowrap'
          }}
          onMouseEnter={(e) => {
            if (activeFilterCount === 0) {
              e.currentTarget.style.backgroundColor = isDark ? '#334155' : '#f1f5f9';
            }
          }}
          onMouseLeave={(e) => {
            if (activeFilterCount === 0) {
              e.currentTarget.style.backgroundColor = bgColor;
            }
          }}
        >
          <Filter size={16} />
          {activeFilterCount > 0 && `(${activeFilterCount})`}
        </button>

        {(searchTerm || activeFilterCount > 0) && (
          <button
            onClick={clearFilters}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '10px 14px',
              backgroundColor: 'transparent',
              color: '#ef4444',
              border: 'none',
              borderRadius: '10px',
              cursor: 'pointer',
              fontWeight: '600',
              fontSize: '0.9rem',
              transition: 'all 0.2s'
            }}
          >
            <X size={16} /> Clear
          </button>
        )}
      </div>

      {/* Filter Panel */}
      {showFilters && Object.keys(filterOptions).length > 0 && (
        <div style={{
          backgroundColor: bgColor,
          border: `1px solid ${borderColor}`,
          borderRadius: '10px',
          padding: '16px',
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: '20px',
          animation: 'slideDown 0.2s ease-out'
        }}>
          {Object.entries(filterOptions).map(([key, options]) => (
            <div key={key}>
              <label style={{
                display: 'block',
                fontSize: '0.75rem',
                fontWeight: '700',
                color: isDark ? '#94a3b8' : '#64748b',
                marginBottom: '10px',
                textTransform: 'uppercase',
                letterSpacing: '0.5px'
              }}>{key}</label>
              <div style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '8px'
              }}>
                {options.map(option => (
                  <label key={option} style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    cursor: 'pointer',
                    fontSize: '0.9rem',
                    color: textColor
                  }}>
                    <input
                      type="checkbox"
                      checked={(activeFilters[key] || []).includes(option)}
                      onChange={() => toggleFilter(key, option)}
                      style={{
                        cursor: 'pointer',
                        width: '16px',
                        height: '16px',
                        borderRadius: '4px',
                        accentColor: '#3b82f6'
                      }}
                    />
                    {option}
                  </label>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Results Count */}
      <p style={{
        margin: 0,
        fontSize: '0.85rem',
        color: isDark ? '#94a3b8' : '#64748b',
        fontWeight: '500'
      }}>
        Showing <strong>{filteredData.length}</strong> result{filteredData.length !== 1 ? 's' : ''}
      </p>

      <style>{`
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

export default SearchFilter;
