import React, { useState } from 'react';
import axios from 'axios';
import { UploadSection } from './components/UploadSection';
import { SummaryCards } from './components/SummaryCards';
import { CategoryExpensesChart, CashFlowTrendChart } from './components/ChartsSection';
import { Layout } from './components/Layout';
import { TransactionsTable } from './components/TransactionsTable';
import type { Transaction } from './components/TransactionsTable';
import { AIInsights } from './components/AIInsights';
import type { Insight } from './components/AIInsights';
import { Download, CheckSquare } from 'lucide-react';
import './index.css';

function App() {
  const [hasData, setHasData] = useState(false);
  const [loading, setLoading] = useState(false);
  const [recalculating, setRecalculating] = useState(false);
  const [fileName, setFileName] = useState('');
  const [activeTab, setActiveTab] = useState<'dashboard' | 'transactions'>('dashboard');
  const [customCategories, setCustomCategories] = useState<string[]>([]);
  
  // Real data state
  const [summaryData, setSummaryData] = useState<any>(null);
  const [trendData, setTrendData] = useState<any[]>([]);
  const [categoryData, setCategoryData] = useState<any[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [insights, setInsights] = useState<Insight[]>([]);
  const [error, setError] = useState<string | null>(null);

  const handleAddCustomCategory = (newCat: string) => {
    if (newCat && !customCategories.includes(newCat)) {
      setCustomCategories(prev => [...prev, newCat]);
    }
  };

  const API_BASE = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1' 
    ? 'http://localhost:8000' 
    : '';

  const handleUpload = async (file: File) => {
    setFileName(file.name);
    setLoading(true);
    setError(null);
    
    const formData = new FormData();
    formData.append('file', file);

    try {
      const response = await axios.post(`${API_BASE}/api/analyze`, formData, {
        headers: {
          'Content-Type': 'multipart/form-data'
        }
      });
      
      if (response.data.error) {
        setError(response.data.error);
        return;
      }

      const { summary, trendData, categoryData, transactions, insights } = response.data;
      
      setSummaryData(summary);
      setTrendData(trendData);
      setCategoryData(categoryData);
      setTransactions(transactions);
      setInsights(insights);
      
      setHasData(true);
    } catch (err: any) {
      setError(err.message || "Failed to upload and analyze the file.");
    } finally {
      setLoading(false);
    }
  };

  const handleRecalculate = async (
    updatedTransactions: Transaction[],
    rulesToUpdate?: { merchant: string; category: string }[]
  ) => {
    setRecalculating(true);
    setError(null);
    try {
      const response = await axios.post(`${API_BASE}/api/recalculate`, {
        transactions: updatedTransactions,
        updateRules: rulesToUpdate
      });

      if (response.data.error) {
        setError(response.data.error);
        return;
      }

      const { summary, trendData, categoryData, transactions: newTxns, insights } = response.data;
      
      setSummaryData(summary);
      setTrendData(trendData);
      setCategoryData(categoryData);
      setTransactions(newTxns);
      setInsights(insights);
    } catch (err: any) {
      setError(err.message || "Failed to recalculate data.");
    } finally {
      setRecalculating(false);
    }
  };

  return (
    <Layout activeTab={activeTab} onTabChange={setActiveTab} hasData={hasData}>
      <div className="dashboard-container">
        <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h1 style={{ fontSize: '1.75rem', fontWeight: 600, marginBottom: '0.25rem', color: 'var(--text-primary)' }}>
              {activeTab === 'dashboard' ? 'Overview' : 'Transactions'}
            </h1>
            <p style={{ color: 'var(--text-secondary)' }}>
              {activeTab === 'dashboard' ? 'Welcome back. Here is your financial summary.' : 'Manage, search, and categorize your transactions.'}
            </p>
          </div>
          
          {hasData && (
            <div style={{ display: 'flex', gap: '1rem' }}>
              <button 
                onClick={() => {
                  setHasData(false);
                  setActiveTab('dashboard');
                }} 
                style={{ background: 'transparent', border: '1px solid var(--border-color)', color: 'var(--text-primary)', padding: '0.75rem 1.5rem', borderRadius: '8px', cursor: 'pointer', fontWeight: 500 }}
              >
                Upload New
              </button>
              <button className="btn">
                <Download size={18} />
                Export Report
              </button>
            </div>
          )}
        </header>

        {error && (
          <div style={{ padding: '1rem', background: 'rgba(239, 68, 68, 0.1)', border: '1px solid var(--danger-color)', color: 'var(--danger-color)', borderRadius: '8px' }}>
            <strong>Error:</strong> {error}
          </div>
        )}

        {!hasData ? (
          <div style={{ marginTop: '2rem', maxWidth: '800px', margin: '2rem auto', width: '100%' }}>
            <h2 style={{ textAlign: 'center', marginBottom: '2rem', color: 'var(--text-secondary)' }}>
              Upload your bank statement to generate your dashboard
            </h2>
            {loading ? (
              <div className="upload-card">
                <div style={{ fontSize: '1.2rem', fontWeight: 500, color: 'var(--text-primary)' }}>Analyzing statement with AI...</div>
                <div style={{ marginTop: '1rem', color: 'var(--text-secondary)' }}>Please wait</div>
              </div>
            ) : (
              <UploadSection onUpload={handleUpload} />
            )}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
            <div style={{ padding: '1rem', background: 'rgba(59, 130, 246, 0.1)', border: '1px solid rgba(59, 130, 246, 0.2)', borderRadius: '8px', color: 'var(--accent-color)', fontWeight: 500 }}>
              Showing analysis for: {fileName}
            </div>
            
            {activeTab === 'dashboard' ? (
              /* DASHBOARD TAB CONTENT */
              <>
                {summaryData && <SummaryCards data={summaryData} transactionsCount={transactions.length} />}
                
                <CategoryExpensesChart categoryData={categoryData} />

                <div className="main-grid" style={{ opacity: recalculating ? 0.6 : 1, transition: 'opacity 0.2s ease-in-out' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                    <CashFlowTrendChart trendData={trendData} />
                  </div>
                  
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                    <AIInsights insights={insights} />
                  </div>
                </div>
              </>
            ) : (
              /* TRANSACTIONS REGISTRY TAB CONTENT */
              <div style={{ opacity: recalculating ? 0.6 : 1, transition: 'opacity 0.2s ease-in-out' }}>
                <TransactionsTable 
                  transactions={transactions} 
                  customCategories={customCategories}
                  onAddCustomCategory={handleAddCustomCategory}
                  onRecalculate={handleRecalculate} 
                  recalculating={recalculating} 
                />
              </div>
            )}
          </div>
        )}
      </div>
    </Layout>
  );
}

export default App;
