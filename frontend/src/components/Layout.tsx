import React from 'react';
import { PiggyBank, User, BarChart3, Receipt } from 'lucide-react';

interface LayoutProps {
  children: React.ReactNode;
  activeTab: 'dashboard' | 'transactions';
  onTabChange: (tab: 'dashboard' | 'transactions') => void;
  hasData: boolean;
}

export function Layout({ children, activeTab, onTabChange, hasData }: LayoutProps) {
  return (
    <div className="app-layout">
      {/* Left Navigation Sidebar */}
      <aside className="sidebar">
        <div className="sidebar-header">
          <PiggyBank color="var(--accent-color)" size={24} />
          <h2>Finance AI</h2>
        </div>
        
        <nav style={{ flex: 1 }}>
          <div 
            className={`nav-item ${activeTab === 'dashboard' ? 'active' : ''}`}
            onClick={() => onTabChange('dashboard')}
          >
            <BarChart3 size={18} />
            <span>Dashboard</span>
          </div>
          
          <div 
            className={`nav-item ${activeTab === 'transactions' ? 'active' : ''}`}
            onClick={() => {
              if (hasData) {
                onTabChange('transactions');
              }
            }}
            style={{ 
              opacity: hasData ? 1 : 0.5, 
              cursor: hasData ? 'pointer' : 'not-allowed' 
            }}
            title={hasData ? 'View Transactions' : 'Upload a statement first'}
          >
            <Receipt size={18} />
            <span>Transactions</span>
          </div>
        </nav>
      </aside>

      {/* Main Content Area */}
      <main className="main-content">
        {/* Topbar */}
        <header className="topbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <h2 style={{ fontSize: '1.25rem', fontWeight: 600, margin: 0, color: 'var(--text-primary)' }}>
              {activeTab === 'dashboard' ? 'Financial Dashboard' : 'Transaction Registry'}
            </h2>
          </div>
          
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginLeft: 'auto' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
              <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', padding: '0.5rem', borderRadius: '50%', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <User size={18} />
              </div>
            </div>
          </div>
        </header>

        {/* View Content */}
        {children}
      </main>
    </div>
  );
}
