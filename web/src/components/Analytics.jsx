import React from 'react';
import { BarChart, Bar, LineChart, Line, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';

const Analytics = ({ 
  data = {}, 
  isDark = false,
  chartType = 'bar' // 'bar', 'line', 'pie'
}) => {
  const bgColor = isDark ? '#1e293b' : '#fff';
  const textColor = isDark ? '#e2e8f0' : '#1e293b';
  const secondaryText = isDark ? '#94a3b8' : '#64748b';
  const borderColor = isDark ? '#334155' : '#e2e8f0';
  const gridColor = isDark ? '#334155' : '#e2e8f0';

  const chartData = data.chartData || [
    { name: 'Pending', value: 25 },
    { name: 'Approved', value: 35 },
    { name: 'Ready', value: 20 },
    { name: 'Completed', value: 45 }
  ];

  const timelineData = data.timelineData || [
    { month: 'Jan', applications: 40, completed: 24 },
    { month: 'Feb', applications: 30, completed: 13 },
    { month: 'Mar', applications: 20, completed: 98 },
    { month: 'Apr', applications: 27, completed: 39 },
    { month: 'May', applications: 35, completed: 48 },
    { month: 'Jun', applications: 30, completed: 38 }
  ];

  const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#8b5cf6'];

  const CustomTooltip = ({ active, payload, label }) => {
    if (active && payload && payload.length) {
      return (
        <div style={{
          backgroundColor: isDark ? '#0f172a' : '#fff',
          border: `1px solid ${borderColor}`,
          borderRadius: '8px',
          padding: '12px',
          color: textColor
        }}>
          <p style={{ margin: '0 0 8px 0', fontWeight: '600' }}>{payload[0].payload.name || label}</p>
          {payload.map((entry, idx) => (
            <p key={idx} style={{ margin: 0, color: entry.color, fontSize: '0.9rem' }}>
              {entry.name}: {entry.value}
            </p>
          ))}
        </div>
      );
    }
    return null;
  };

  const renderChart = () => {
    if (chartType === 'pie') {
      return (
        <ResponsiveContainer width="100%" height={300}>
          <PieChart>
            <Pie
              data={chartData}
              cx="50%"
              cy="50%"
              labelLine={false}
              label={({ name, value }) => `${name}: ${value}`}
              outerRadius={100}
              fill="#8884d8"
              dataKey="value"
            >
              {chartData.map((entry, index) => (
                <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
              ))}
            </Pie>
            <Tooltip content={<CustomTooltip />} />
          </PieChart>
        </ResponsiveContainer>
      );
    }

    if (chartType === 'line') {
      return (
        <ResponsiveContainer width="100%" height={300}>
          <LineChart
            data={timelineData}
            margin={{ top: 5, right: 30, left: 0, bottom: 5 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
            <XAxis stroke={secondaryText} />
            <YAxis stroke={secondaryText} />
            <Tooltip content={<CustomTooltip />} />
            <Legend />
            <Line
              type="monotone"
              dataKey="applications"
              stroke="#3b82f6"
              strokeWidth={2}
              dot={{ fill: '#3b82f6', r: 4 }}
              activeDot={{ r: 6 }}
            />
            <Line
              type="monotone"
              dataKey="completed"
              stroke="#10b981"
              strokeWidth={2}
              dot={{ fill: '#10b981', r: 4 }}
              activeDot={{ r: 6 }}
            />
          </LineChart>
        </ResponsiveContainer>
      );
    }

    // Default bar chart
    return (
      <ResponsiveContainer width="100%" height={300}>
        <BarChart
          data={chartData}
          margin={{ top: 20, right: 30, left: 0, bottom: 20 }}
        >
          <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
          <XAxis stroke={secondaryText} dataKey="name" />
          <YAxis stroke={secondaryText} />
          <Tooltip content={<CustomTooltip />} />
          <Bar dataKey="value" fill="#3b82f6" radius={[8, 8, 0, 0]}>
            {chartData.map((entry, index) => (
              <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    );
  };

  return (
    <div style={{
      backgroundColor: bgColor,
      border: `1px solid ${borderColor}`,
      borderRadius: '12px',
      padding: '24px',
      width: '100%'
    }}>
      <h3 style={{
        margin: '0 0 20px 0',
        fontSize: '1.1rem',
        fontWeight: '700',
        color: textColor,
        letterSpacing: '-0.3px'
      }}>Analytics & Insights</h3>

      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
        gap: '16px',
        marginBottom: '24px'
      }}>
        <div style={{
          padding: '16px',
          backgroundColor: isDark ? '#334155' : '#f8fafc',
          borderRadius: '10px',
          textAlign: 'center'
        }}>
          <p style={{
            margin: '0 0 8px 0',
            fontSize: '0.8rem',
            color: secondaryText,
            fontWeight: '600',
            textTransform: 'uppercase'
          }}>Total Applications</p>
          <p style={{
            margin: 0,
            fontSize: '1.75rem',
            fontWeight: '700',
            color: textColor
          }}>120</p>
        </div>
        <div style={{
          padding: '16px',
          backgroundColor: isDark ? '#334155' : '#f8fafc',
          borderRadius: '10px',
          textAlign: 'center'
        }}>
          <p style={{
            margin: '0 0 8px 0',
            fontSize: '0.8rem',
            color: secondaryText,
            fontWeight: '600',
            textTransform: 'uppercase'
          }}>Completion Rate</p>
          <p style={{
            margin: 0,
            fontSize: '1.75rem',
            fontWeight: '700',
            color: '#10b981'
          }}>87%</p>
        </div>
        <div style={{
          padding: '16px',
          backgroundColor: isDark ? '#334155' : '#f8fafc',
          borderRadius: '10px',
          textAlign: 'center'
        }}>
          <p style={{
            margin: '0 0 8px 0',
            fontSize: '0.8rem',
            color: secondaryText,
            fontWeight: '600',
            textTransform: 'uppercase'
          }}>Avg. Processing Time</p>
          <p style={{
            margin: 0,
            fontSize: '1.75rem',
            fontWeight: '700',
            color: '#f59e0b'
          }}>4.2d</p>
        </div>
      </div>

      {renderChart()}
    </div>
  );
};

export default Analytics;
