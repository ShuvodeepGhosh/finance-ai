import { useState } from 'react';
import axios from 'axios';
import { UploadSection } from './components/UploadSection';
import { SummaryCards } from './components/SummaryCards';
import { CategoryExpensesChart, CashFlowTrendChart } from './components/ChartsSection';
import { BudgetPlanner, autoCalculateBudgetsFromSalary } from './components/BudgetPlanner';
import { Layout } from './components/Layout';
import { TransactionsTable } from './components/TransactionsTable';
import type { Transaction } from './components/TransactionsTable';
import { AIInsights } from './components/AIInsights';
import type { Insight } from './components/AIInsights';
import { Download } from 'lucide-react';
import './index.css';

function App() {
  const [hasData, setHasData] = useState(false);
  const [loading, setLoading] = useState(false);
  const [recalculating, setRecalculating] = useState(false);
  const [fileName, setFileName] = useState('');
  const [activeTab, setActiveTab] = useState<'dashboard' | 'transactions'>('dashboard');
  const [customCategories, setCustomCategories] = useState<string[]>([]);
  const [inHandSalary, setInHandSalary] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('finance_inhand_salary');
      return saved ? parseFloat(saved) || 0 : 0;
    } catch {
      return 0;
    }
  });
  const [budgets, setBudgets] = useState<Record<string, number>>(() => {
    try {
      const saved = localStorage.getItem('finance_budgets');
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  const handleReplaceBudgets = (newBudgets: Record<string, number>) => {
    setBudgets(newBudgets);
    localStorage.setItem('finance_budgets', JSON.stringify(newBudgets));
  };

  const handleSetSalary = (salary: number, autoAllocate = false) => {
    setInHandSalary(salary);
    localStorage.setItem('finance_inhand_salary', salary.toString());
    if (autoAllocate && salary > 0 && categoryData.length > 0) {
      const calculated = autoCalculateBudgetsFromSalary(salary, categoryData, 20);
      handleReplaceBudgets(calculated);
    }
  };

  // Real data state
  const [summaryData, setSummaryData] = useState<any>(null);
  const [trendData, setTrendData] = useState<any[]>([]);
  const [categoryData, setCategoryData] = useState<any[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [insights, setInsights] = useState<Insight[]>([]);
  const [error, setError] = useState<string | null>(null);

  // Column Mapping Fallback State
  const [mappingRequired, setMappingRequired] = useState(false);
  const [previewRows, setPreviewRows] = useState<string[][]>([]);
  const [tempFilename, setTempFilename] = useState('');
  const [selectedHeaderRow, setSelectedHeaderRow] = useState<number | null>(null);
  const [columnMappings, setColumnMappings] = useState<Record<string, number>>({
    date: -1,
    description: -1,
    debit: -1,
    credit: -1,
    balance: -1
  });

  const [enableAI, setEnableAI] = useState(false);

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
    setMappingRequired(false);

    const formData = new FormData();
    formData.append('file', file);
    formData.append('disable_ai', (!enableAI).toString());

    try {
      const response = await axios.post(`${API_BASE}/api/analyze`, formData, {
        headers: {
          'Content-Type': 'multipart/form-data'
        }
      });

      if (response.data.error && response.data.status !== 'MAPPING_REQUIRED') {
        setError(response.data.error);
        return;
      }

      if (response.data.status === 'MAPPING_REQUIRED') {
        setPreviewRows(response.data.preview_rows || []);
        setTempFilename(response.data.temp_filename || '');
        setMappingRequired(true);
        setSelectedHeaderRow(null);
        setColumnMappings({
          date: -1,
          description: -1,
          debit: -1,
          credit: -1,
          balance: -1
        });
        return;
      }

      const { summary, trendData, categoryData, transactions, insights } = response.data;

      setSummaryData(summary);
      setTrendData(trendData);
      setCategoryData(categoryData);
      setTransactions(transactions);
      setInsights(insights);

      if (inHandSalary > 0 && Object.keys(budgets).length === 0 && categoryData?.length > 0) {
        handleReplaceBudgets(autoCalculateBudgetsFromSalary(inHandSalary, categoryData, 20));
      }

      setHasData(true);
    } catch (err: any) {
      setError(err.message || "Failed to upload and analyze the file.");
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmMapping = async () => {
    if (selectedHeaderRow === null) {
      setError("Please select the header row first by clicking on it.");
      return;
    }
    const { date, description, debit, credit, balance } = columnMappings;
    if (date < 0 || description < 0 || debit < 0 || credit < 0 || balance < 0) {
      setError("Please map all fields (Date, Description, Debit, Credit, Balance) to a column.");
      return;
    }

    setLoading(true);
    setError(null);

    const formData = new FormData();
    formData.append('temp_filename', tempFilename);
    formData.append('disable_ai', (!enableAI).toString());
    formData.append('mapping', JSON.stringify({
      header_row_idx: selectedHeaderRow,
      date,
      description,
      debit,
      credit,
      balance
    }));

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

      if (inHandSalary > 0 && Object.keys(budgets).length === 0 && categoryData?.length > 0) {
        handleReplaceBudgets(autoCalculateBudgetsFromSalary(inHandSalary, categoryData, 20));
      }

      setHasData(true);
      setMappingRequired(false);
    } catch (err: any) {
      setError(err.message || "Failed to parse file with custom mapping.");
    } finally {
      setLoading(false);
    }
  };

  const handleRecalculate = async (
    updatedTransactions: Transaction[],
    rulesToUpdate?: { merchant: string; category: string }[],
    overrideEnableAI?: boolean
  ) => {
    setRecalculating(true);
    setError(null);
    const aiVal = overrideEnableAI !== undefined ? overrideEnableAI : enableAI;
    try {
      const response = await axios.post(`${API_BASE}/api/recalculate`, {
        transactions: updatedTransactions,
        updateRules: rulesToUpdate,
        disable_ai: !aiVal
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

  if (mappingRequired && !hasData) {
    return (
      <Layout activeTab={activeTab} onTabChange={setActiveTab} hasData={hasData}>
        <div className="dashboard-container" style={{ maxWidth: '1000px', margin: '2rem auto', width: '100%' }}>
          <header style={{ marginBottom: '2rem' }}>
            <h1 style={{ fontSize: '1.75rem', fontWeight: 600, color: 'var(--text-primary)' }}>
              Map Bank Statement Columns
            </h1>
            <p style={{ color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
              We could not automatically detect the columns of your statement. Please select the row that contains headers and map the required fields.
            </p>
          </header>

          {error && (
            <div style={{ padding: '1rem', background: 'rgba(239, 68, 68, 0.1)', border: '1px solid var(--danger-color)', color: 'var(--danger-color)', borderRadius: '8px', marginBottom: '1.5rem' }}>
              <strong>Error:</strong> {error}
            </div>
          )}

          <div className="glass-panel" style={{ padding: '2rem', display: 'flex', flexDirection: 'column', gap: '2rem' }}>
            {/* Step 1: Select Header Row */}
            <div>
              <h3 style={{ fontSize: '1.1rem', fontWeight: 600, marginBottom: '0.75rem' }}>
                Step 1: Click on the row containing the column headers (e.g. Date, Narration, etc.)
              </h3>
              <div style={{ overflowX: 'auto', border: '1px solid var(--border-color)', borderRadius: '8px', maxHeight: '350px' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                  <thead>
                    <tr style={{ background: 'var(--bg-secondary)', borderBottom: '2px solid var(--border-color)' }}>
                      <th style={{ padding: '0.75rem', width: '60px', color: 'var(--text-secondary)', fontSize: '0.8rem', textAlign: 'center' }}>Row</th>
                      {previewRows[0]?.map((_, colIdx) => (
                        <th key={colIdx} style={{ padding: '0.75rem', color: 'var(--text-secondary)', fontSize: '0.8rem' }}>Col {colIdx + 1}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {previewRows.map((row, rowIdx) => {
                      const isSelected = selectedHeaderRow === rowIdx;
                      return (
                        <tr
                          key={rowIdx}
                          onClick={() => {
                            setSelectedHeaderRow(rowIdx);
                            setColumnMappings({
                              date: -1,
                              description: -1,
                              debit: -1,
                              credit: -1,
                              balance: -1
                            });
                          }}
                          style={{
                            cursor: 'pointer',
                            background: isSelected ? 'rgba(59, 130, 246, 0.15)' : 'transparent',
                            borderBottom: '1px solid var(--border-color)',
                            transition: 'background 0.2s',
                          }}
                        >
                          <td style={{ padding: '0.75rem', color: 'var(--text-secondary)', fontWeight: 600, textAlign: 'center', background: isSelected ? 'rgba(59, 130, 246, 0.1)' : 'var(--bg-secondary)', borderRight: '1px solid var(--border-color)' }}>
                            {rowIdx}
                          </td>
                          {row.map((cell, cellIdx) => (
                            <td key={cellIdx} style={{ padding: '0.75rem', whiteSpace: 'nowrap', fontWeight: isSelected ? 600 : 400 }}>
                              {cell || <span style={{ color: '#ccc', fontStyle: 'italic' }}>empty</span>}
                            </td>
                          ))}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Step 2: Map Columns */}
            {selectedHeaderRow !== null && (
              <div>
                <h3 style={{ fontSize: '1.1rem', fontWeight: 600, marginBottom: '1rem' }}>
                  Step 2: Map each field to its corresponding column
                </h3>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '1.5rem' }}>
                  {[
                    { key: 'date', label: 'Transaction Date' },
                    { key: 'description', label: 'Description / Narration' },
                    { key: 'debit', label: 'Debit Amount (Withdrawals)' },
                    { key: 'credit', label: 'Credit Amount (Deposits)' },
                    { key: 'balance', label: 'Balance' }
                  ].map((field) => (
                    <div key={field.key} className="glass-panel" style={{ padding: '1rem', background: 'var(--bg-primary)' }}>
                      <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.5rem', color: 'var(--text-primary)' }}>{field.label}</label>
                      <select
                        value={columnMappings[field.key]}
                        onChange={(e) => {
                          const val = parseInt(e.target.value);
                          setColumnMappings(prev => ({ ...prev, [field.key]: val }));
                        }}
                        style={{
                          width: '100%',
                          padding: '0.75rem',
                          borderRadius: '8px',
                          border: '1px solid var(--border-color)',
                          background: 'var(--bg-card)',
                          color: 'var(--text-primary)',
                          fontWeight: 500,
                          outline: 'none'
                        }}
                      >
                        <option value={-1}>-- Select Column --</option>
                        {previewRows[selectedHeaderRow]?.map((cell, colIdx) => (
                          <option key={colIdx} value={colIdx}>
                            Column {colIdx + 1}: {cell || `[Empty Header]`}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Actions */}
            <div style={{ display: 'flex', gap: '1rem', justifyContent: 'flex-end', marginTop: '1rem' }}>
              <button
                onClick={() => {
                  setMappingRequired(false);
                  setError(null);
                }}
                style={{ background: 'transparent', border: '1px solid var(--border-color)', color: 'var(--text-primary)', padding: '0.75rem 1.5rem', borderRadius: '8px', cursor: 'pointer', fontWeight: 500 }}
              >
                Cancel
              </button>
              <button
                className="btn"
                onClick={handleConfirmMapping}
                disabled={loading || selectedHeaderRow === null || Object.values(columnMappings).some(v => v < 0)}
                style={{ opacity: (loading || selectedHeaderRow === null || Object.values(columnMappings).some(v => v < 0)) ? 0.6 : 1 }}
              >
                {loading ? 'Analyzing...' : 'Confirm & Parse'}
              </button>
            </div>
          </div>
        </div>
      </Layout>
    );
  }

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
            <div style={{ display: 'flex', gap: '1.5rem', alignItems: 'center' }} className="no-print">
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', color: 'var(--text-secondary)', fontWeight: 500 }}>
                <input
                  type="checkbox"
                  checked={enableAI}
                  onChange={async (e) => {
                    const val = e.target.checked;
                    setEnableAI(val);
                    handleRecalculate(transactions, undefined, val);
                  }}
                  style={{ width: '16px', height: '16px', cursor: 'pointer' }}
                />
                AI Insights
              </label>
              <button
                onClick={() => {
                  setHasData(false);
                  setActiveTab('dashboard');
                  setMappingRequired(false);
                }}
                style={{ background: 'transparent', border: '1px solid var(--border-color)', color: 'var(--text-primary)', padding: '0.75rem 1.5rem', borderRadius: '8px', cursor: 'pointer', fontWeight: 500 }}
              >
                Upload New
              </button>
              <button className="btn" onClick={() => window.print()}>
                <Download size={18} />
                Export PDF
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
              Upload your bank statement to generate your dashboard (Keep only the transactions, remove any extra text below or above the transactions)
            </h2>
            {!loading && (
              <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '1.5rem' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', color: 'var(--text-secondary)', fontWeight: 500 }}>
                  <input
                    type="checkbox"
                    checked={enableAI}
                    onChange={(e) => setEnableAI(e.target.checked)}
                    style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                  />
                  Enable AI Insights (Gemini)
                </label>
              </div>
            )}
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

                <BudgetPlanner
                  categoryData={categoryData}
                  inHandSalary={inHandSalary}
                  detectedIncome={summaryData?.totalIncome || 0}
                  budgets={budgets}
                  onSetSalary={handleSetSalary}
                  onReplaceBudgets={handleReplaceBudgets}
                />

                <CategoryExpensesChart
                  categoryData={categoryData}
                  transactions={transactions}
                />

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
