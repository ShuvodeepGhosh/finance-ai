import React from 'react';
import { Sparkles, TrendingUp, AlertTriangle } from 'lucide-react';

export interface Insight {
  id: string;
  type: 'positive' | 'warning' | 'info';
  title: string;
  description: string;
}

interface AIInsightsProps {
  insights: Insight[];
}

export function AIInsights({ insights }: AIInsightsProps) {
  const getIcon = (type: string) => {
    switch (type) {
      case 'positive': return <TrendingUp size={20} />;
      case 'warning': return <AlertTriangle size={20} color="var(--warning-color)" />;
      default: return <Sparkles size={20} />;
    }
  };

  return (
    <div className="glass-panel chart-card" style={{ padding: '1.5rem', flex: 1, overflowY: 'auto', maxHeight: '500px' }}>
      <div className="chart-title">
        <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <Sparkles size={20} color="#a78bfa" />
          AI Insights
        </span>
      </div>
      
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        {insights.map(insight => (
          <div key={insight.id} className="insight-item">
            <div className="insight-icon" style={{ 
              background: insight.type === 'warning' ? 'rgba(245, 158, 11, 0.1)' : 'rgba(139, 92, 246, 0.1)' 
            }}>
              {getIcon(insight.type)}
            </div>
            <div className="insight-content">
              <h4>{insight.title}</h4>
              <p>{insight.description}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
