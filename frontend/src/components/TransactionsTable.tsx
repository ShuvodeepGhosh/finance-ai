import { useState, useEffect, useMemo } from 'react';
import type { ChangeEvent } from 'react';
import { 
  ChevronLeft, 
  ChevronRight, 
  ChevronDown, 
  ChevronUp, 
  Layers, 
  List, 
  CheckSquare, 
  X,
  Search
} from 'lucide-react';

export interface Transaction {
  id: string;
  date: string;
  description: string;
  merchant?: string;
  amount: number;
  type: string;
  category: string;
  flags?: string[];
}

interface TransactionsTableProps {
  transactions: Transaction[];
  customCategories: string[];
  onAddCustomCategory: (newCategory: string) => void;
  onRecalculate: (
    updatedTransactions: Transaction[],
    rulesToUpdate?: { merchant: string; category: string }[]
  ) => void;
  recalculating: boolean;
}

const DEFAULT_CATEGORIES = [
  "Food",
  "Transport",
  "Shopping",
  "Bills",
  "Groceries",
  "Subscriptions",
  "Tea and ciggaretts",
  "Personal expenses",
  "Investments",
  "Rent",
  "Cash Withdrawal",
  "Income",
  "Others"
];

export function TransactionsTable({ 
  transactions, 
  customCategories, 
  onAddCustomCategory, 
  onRecalculate, 
  recalculating 
}: TransactionsTableProps) {
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'list' | 'merchant'>('list');
  const [selectedTxnIds, setSelectedTxnIds] = useState<Set<string>>(new Set());
  const [bulkCategory, setBulkCategory] = useState('');
  const [bulkSaveRule, setBulkSaveRule] = useState(true);
  const [expandedMerchants, setExpandedMerchants] = useState<Set<string>>(new Set());
  const [merchantSaveRules, setMerchantSaveRules] = useState<{ [merchant: string]: boolean }>({});
  
  // Custom Category Form State
  const [showAddCategory, setShowAddCategory] = useState(false);
  const [newCatName, setNewCatName] = useState('');

  const ITEMS_PER_PAGE = 7;

  // Reset selections/filters when new statement transactions are loaded
  const transactionIdsKey = useMemo(() => {
    return transactions.map(t => t.id).join(',');
  }, [transactions]);

  useEffect(() => {
    setSelectedCategory('All');
    setSearchQuery('');
    setCurrentPage(1);
    setSelectedTxnIds(new Set());
    setExpandedMerchants(new Set());
    setMerchantSaveRules({});
    setShowAddCategory(false);
    setNewCatName('');
  }, [transactionIdsKey]);

  // Compute all available categories (predefined + custom + statement ones)
  const allCategoriesList = useMemo(() => {
    return Array.from(new Set([...DEFAULT_CATEGORIES, ...customCategories, ...transactions.map(t => t.category)]));
  }, [transactions, customCategories]);

  // Filtered transactions for standard List View (includes search filtering)
  const filteredTransactions = useMemo(() => {
    let result = transactions;
    if (selectedCategory !== 'All') {
      result = result.filter(t => t.category === selectedCategory);
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter(t => 
        (t.description || '').toLowerCase().includes(q) || 
        (t.merchant || '').toLowerCase().includes(q)
      );
    }
    return result;
  }, [transactions, selectedCategory, searchQuery]);

  // Grouped transactions for Merchant View (includes category and search filtering)
  const groupedByMerchant = useMemo(() => {
    const groups: { [merchant: string]: { transactions: Transaction[]; totalSpent: number; currentCategory: string } } = {};
    
    let list = transactions;
    if (selectedCategory !== 'All') {
      list = list.filter(t => t.category === selectedCategory);
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(t => 
        (t.description || '').toLowerCase().includes(q) || 
        (t.merchant || '').toLowerCase().includes(q)
      );
    }

    list.forEach(t => {
      const m = t.merchant || 'Others';
      if (!groups[m]) {
        groups[m] = { transactions: [], totalSpent: 0, currentCategory: t.category };
      }
      groups[m].transactions.push(t);
      if (t.type === 'debit') {
        groups[m].totalSpent += t.amount;
      } else {
        groups[m].totalSpent -= t.amount;
      }
    });

    return Object.entries(groups).map(([merchant, details]) => ({
      merchant,
      ...details
    })).sort((a, b) => b.totalSpent - a.totalSpent);
  }, [transactions, selectedCategory, searchQuery]);

  // Compute pagination bounds based on current view mode
  const totalPages = useMemo(() => {
    const itemCount = viewMode === 'list' ? filteredTransactions.length : groupedByMerchant.length;
    return Math.max(1, Math.ceil(itemCount / ITEMS_PER_PAGE));
  }, [viewMode, filteredTransactions, groupedByMerchant]);

  // Slice item lists based on current page
  const paginatedTransactions = useMemo(() => {
    return filteredTransactions.slice(
      (currentPage - 1) * ITEMS_PER_PAGE,
      currentPage * ITEMS_PER_PAGE
    );
  }, [filteredTransactions, currentPage]);

  const paginatedMerchants = useMemo(() => {
    return groupedByMerchant.slice(
      (currentPage - 1) * ITEMS_PER_PAGE,
      currentPage * ITEMS_PER_PAGE
    );
  }, [groupedByMerchant, currentPage]);

  // Format currency helpers
  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(Math.abs(amount));
  };

  const handleCategoryChange = (e: ChangeEvent<HTMLSelectElement>) => {
    setSelectedCategory(e.target.value);
    setCurrentPage(1);
  };

  const handleViewModeToggle = (mode: 'list' | 'merchant') => {
    setViewMode(mode);
    setCurrentPage(1);
    setSelectedTxnIds(new Set());
  };

  // Selection handlers
  const handleToggleSelectTxn = (id: string) => {
    const next = new Set(selectedTxnIds);
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    setSelectedTxnIds(next);
  };

  const handleToggleSelectAll = () => {
    const next = new Set(selectedTxnIds);
    const paginatedIds = paginatedTransactions.map(t => t.id);
    const allSelected = paginatedIds.every(id => next.has(id));

    if (allSelected) {
      paginatedIds.forEach(id => next.delete(id));
    } else {
      paginatedIds.forEach(id => next.add(id));
    }
    setSelectedTxnIds(next);
  };

  // Batch Category Update Handler
  const handleApplyBulkCategory = () => {
    if (!bulkCategory) return;
    
    const updated = transactions.map(t => {
      if (selectedTxnIds.has(t.id)) {
        return { ...t, category: bulkCategory };
      }
      return t;
    });

    const rulesToUpdate: { merchant: string; category: string }[] = [];
    if (bulkSaveRule) {
      const selectedMerchants = Array.from(
        new Set(transactions.filter(t => selectedTxnIds.has(t.id)).map(t => t.merchant))
      );
      selectedMerchants.forEach(m => {
        if (m && m !== 'Others') {
          rulesToUpdate.push({ merchant: m, category: bulkCategory });
        }
      });
    }

    onRecalculate(updated, rulesToUpdate);
    setSelectedTxnIds(new Set());
  };

  // Individual Row Category Change Handler (List View)
  const handleSingleCategoryChange = (txnId: string, newCategory: string) => {
    const txn = transactions.find(t => t.id === txnId);
    if (!txn) return;

    const updated = transactions.map(t => t.id === txnId ? { ...t, category: newCategory } : t);
    const rulesToUpdate = txn.merchant && txn.merchant !== 'Others' 
      ? [{ merchant: txn.merchant, category: newCategory }] 
      : [];

    onRecalculate(updated, rulesToUpdate);
  };

  // Single Merchant Category Change Handler (Merchant View)
  const handleMerchantCategoryChange = (merchant: string, newCategory: string) => {
    const updated = transactions.map(t => {
      const m = t.merchant || 'Others';
      if (m.toLowerCase() === merchant.toLowerCase()) {
        return { ...t, category: newCategory };
      }
      return t;
    });

    const rulesToUpdate: { merchant: string; category: string }[] = [];
    const shouldSaveRule = merchantSaveRules[merchant] !== false; // Default to true
    if (shouldSaveRule && merchant !== 'Others') {
      rulesToUpdate.push({ merchant, category: newCategory });
    }

    onRecalculate(updated, rulesToUpdate);
  };

  const handleToggleMerchantSaveRule = (merchant: string) => {
    setMerchantSaveRules(prev => ({
      ...prev,
      [merchant]: prev[merchant] === false ? true : false
    }));
  };

  const toggleExpandMerchant = (merchant: string) => {
    const next = new Set(expandedMerchants);
    if (next.has(merchant)) {
      next.delete(merchant);
    } else {
      next.add(merchant);
    }
    setExpandedMerchants(next);
  };

  // Inline Category Creator Action
  const handleCreateCategory = () => {
    if (newCatName.trim()) {
      onAddCustomCategory(newCatName.trim());
      setNewCatName('');
      setShowAddCategory(false);
    }
  };

  return (
    <div className="glass-panel chart-card" style={{ padding: 0, overflow: 'hidden', position: 'relative' }}>
      {/* Top Header with Filters, Search, and View Toggle */}
      <div style={{ padding: '1.25rem', borderBottom: '1px solid var(--border-color)', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <h3 style={{ margin: 0 }}>Transactions</h3>
            
            {/* Segmented View Mode Toggle */}
            <div className="toggle-group">
              <button 
                className={`toggle-btn ${viewMode === 'list' ? 'active' : ''}`}
                onClick={() => handleViewModeToggle('list')}
                title="Individual list view"
              >
                <List size={14} style={{ marginRight: '4px', verticalAlign: 'middle' }} />
                List
              </button>
              <button 
                className={`toggle-btn ${viewMode === 'merchant' ? 'active' : ''}`}
                onClick={() => handleViewModeToggle('merchant')}
                title="Group by merchant view"
              >
                <Layers size={14} style={{ marginRight: '4px', verticalAlign: 'middle' }} />
                By Merchant
              </button>
            </div>

            {/* Custom Category Inline Builder */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', position: 'relative' }}>
              {showAddCategory ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: '8px', padding: '2px 6px' }}>
                  <input 
                    type="text" 
                    placeholder="New category..." 
                    value={newCatName}
                    onChange={(e) => setNewCatName(e.target.value)}
                    style={{ background: 'transparent', border: 'none', color: 'var(--text-primary)', outline: 'none', padding: '0.2rem', fontSize: '0.85rem', width: '120px' }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleCreateCategory();
                      if (e.key === 'Escape') setShowAddCategory(false);
                    }}
                    autoFocus
                  />
                  <button 
                    onClick={handleCreateCategory} 
                    style={{ background: 'var(--accent-color)', color: '#fff', border: 'none', padding: '0.25rem 0.6rem', borderRadius: '6px', cursor: 'pointer', fontSize: '0.8rem', fontWeight: 500 }}
                  >
                    Add
                  </button>
                  <button 
                    onClick={() => setShowAddCategory(false)} 
                    style={{ background: 'transparent', color: 'var(--text-secondary)', border: 'none', cursor: 'pointer', fontSize: '0.8rem', padding: '0.25rem' }}
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button 
                  onClick={() => setShowAddCategory(true)}
                  style={{
                    background: 'var(--bg-secondary)',
                    border: '1px solid var(--border-color)',
                    color: 'var(--text-primary)',
                    padding: '0.4rem 0.8rem',
                    borderRadius: '6px',
                    fontSize: '0.85rem',
                    cursor: 'pointer',
                    fontWeight: 500,
                    transition: 'var(--transition)'
                  }}
                >
                  + Custom Category
                </button>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <select 
              value={selectedCategory} 
              onChange={handleCategoryChange}
              style={{ 
                background: 'var(--bg-secondary)', 
                border: '1px solid var(--border-color)', 
                color: 'var(--text-primary)', 
                padding: '0.4rem 0.8rem', 
                borderRadius: '6px', 
                fontSize: '0.85rem',
                cursor: 'pointer',
                outline: 'none'
              }}
            >
              <option value="All">All Categories</option>
              {allCategoriesList.map(cat => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
            <span style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
              {viewMode === 'list' 
                ? (selectedCategory === 'All' && !searchQuery
                    ? `${transactions.length} Total` 
                    : `${filteredTransactions.length} of ${transactions.length}`)
                : `${groupedByMerchant.length} Merchants`}
            </span>
          </div>
        </div>

        {/* Real-time Search Box */}
        <div className="sidebar-search">
          <Search size={16} color="var(--text-secondary)" />
          <input 
            type="text" 
            placeholder="Search transactions..." 
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setCurrentPage(1);
            }}
          />
          {searchQuery && (
            <X 
              size={16} 
              color="var(--text-secondary)" 
              style={{ cursor: 'pointer' }} 
              onClick={() => setSearchQuery('')} 
            />
          )}
        </div>
      </div>
      
      {/* Table / List Container */}
      <div className="table-container">
        {viewMode === 'list' ? (
          /* STANDARD LIST VIEW */
          <table className="transactions-table">
            <thead>
              <tr>
                <th style={{ width: '40px', textAlign: 'center' }}>
                  <input 
                    type="checkbox"
                    className="custom-checkbox"
                    checked={paginatedTransactions.length > 0 && paginatedTransactions.every(t => selectedTxnIds.has(t.id))}
                    onChange={handleToggleSelectAll}
                  />
                </th>
                <th>Date</th>
                <th>Description</th>
                <th>Category</th>
                <th>Amount</th>
                <th>Flags</th>
              </tr>
            </thead>
            <tbody>
              {paginatedTransactions.map((txn) => (
                <tr key={txn.id} style={{ background: selectedTxnIds.has(txn.id) ? 'rgba(59, 130, 246, 0.04)' : '' }}>
                  <td style={{ textAlign: 'center' }}>
                    <input 
                      type="checkbox"
                      className="custom-checkbox"
                      checked={selectedTxnIds.has(txn.id)}
                      onChange={() => handleToggleSelectTxn(txn.id)}
                    />
                  </td>
                  <td style={{ color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>{txn.date}</td>
                  <td style={{ fontWeight: 500, maxWidth: '250px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={txn.description}>{txn.description}</td>
                  <td>
                    <select
                      value={txn.category}
                      onChange={(e) => handleSingleCategoryChange(txn.id, e.target.value)}
                      disabled={recalculating}
                      style={{
                        background: 'rgba(255, 255, 255, 0.7)',
                        border: '1px solid var(--border-color)',
                        color: 'var(--text-primary)',
                        padding: '4px 8px',
                        borderRadius: '6px',
                        fontSize: '0.85rem',
                        cursor: 'pointer',
                        outline: 'none',
                        transition: 'var(--transition)'
                      }}
                    >
                      {allCategoriesList.map(cat => (
                        <option key={cat} value={cat}>{cat}</option>
                      ))}
                    </select>
                  </td>
                  <td style={{ color: txn.type === 'credit' ? 'var(--success-color)' : 'var(--text-primary)', fontWeight: 600 }}>
                    {txn.type === 'credit' ? '+' : '-'}{formatCurrency(txn.amount)}
                  </td>
                  <td>
                    {txn.flags && txn.flags.map(flag => (
                      <span key={flag} className={`badge ${flag === 'HighSpend' ? 'danger' : ''}`}>
                        {flag}
                      </span>
                    ))}
                  </td>
                </tr>
              ))}
              {paginatedTransactions.length === 0 && (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-secondary)' }}>
                    No transactions found
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        ) : (
          /* GROUPED BY MERCHANT VIEW */
          <div style={{ display: 'flex', flexDirection: 'column', minWidth: '650px' }}>
            {/* Header row */}
            <div style={{ display: 'flex', background: 'var(--bg-secondary)', borderBottom: '1px solid var(--border-color)', padding: '0.75rem 1.5rem', fontWeight: 600, color: 'var(--text-secondary)', fontSize: '0.8rem', textTransform: 'uppercase' }}>
              <div style={{ flex: 2 }}>Merchant</div>
              <div style={{ flex: 1, textAlign: 'center' }}>Transactions</div>
              <div style={{ flex: 1.5, textAlign: 'right' }}>Total Spending</div>
              <div style={{ flex: 3.5, textAlign: 'right', paddingRight: '2rem' }}>Category Mapping</div>
            </div>

            {/* Merchant accordion list */}
            {paginatedMerchants.map(({ merchant, transactions: txnList, totalSpent, currentCategory }) => {
              const isExpanded = expandedMerchants.has(merchant);
              const isSaveRuleChecked = merchantSaveRules[merchant] !== false;
              
              return (
                <div key={merchant} className="merchant-card">
                  {/* Header Row */}
                  <div className="merchant-header" onClick={() => toggleExpandMerchant(merchant)}>
                    <div className="merchant-title-col">
                      {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                      <span style={{ fontWeight: 600, fontSize: '0.95rem' }}>{merchant}</span>
                    </div>
                    
                    <div style={{ flex: 1, textAlign: 'center', color: 'var(--text-secondary)' }}>
                      {txnList.length}
                    </div>

                    <div style={{ flex: 1.5, textAlign: 'right', fontWeight: 600, color: totalSpent > 0 ? 'var(--text-primary)' : 'var(--success-color)' }}>
                      {totalSpent > 0 ? '-' : '+'}{formatCurrency(Math.abs(totalSpent))}
                    </div>

                    {/* Category Selector + Save Option */}
                    <div className="merchant-actions-col" onClick={(e) => e.stopPropagation()}>
                      {merchant !== 'Others' && (
                        <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.75rem', color: 'var(--text-secondary)', cursor: 'pointer' }}>
                          <input 
                            type="checkbox"
                            className="custom-checkbox"
                            style={{ width: '13px', height: '13px' }}
                            checked={isSaveRuleChecked}
                            onChange={() => handleToggleMerchantSaveRule(merchant)}
                          />
                          Save rule
                        </label>
                      )}
                      
                      <select
                        value={currentCategory}
                        disabled={recalculating}
                        onChange={(e) => handleMerchantCategoryChange(merchant, e.target.value)}
                        style={{
                          background: 'rgba(255, 255, 255, 0.7)',
                          border: '1px solid var(--border-color)',
                          color: 'var(--text-primary)',
                          padding: '4px 8px',
                          borderRadius: '6px',
                          fontSize: '0.85rem',
                          cursor: 'pointer',
                          outline: 'none',
                          minWidth: '130px'
                        }}
                      >
                        {allCategoriesList.map(cat => (
                          <option key={cat} value={cat}>{cat}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Accordion Content (Sub-table) */}
                  {isExpanded && (
                    <div className="merchant-details">
                      <table style={{ width: '100%', borderCollapse: 'collapse', background: '#ffffff', borderRadius: '8px', border: '1px solid var(--border-color)', overflow: 'hidden' }}>
                        <thead>
                          <tr style={{ background: 'var(--bg-secondary)', borderBottom: '1px solid var(--border-color)' }}>
                            <th style={{ padding: '0.5rem 1rem', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Date</th>
                            <th style={{ padding: '0.5rem 1rem', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Description</th>
                            <th style={{ padding: '0.5rem 1rem', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', textAlign: 'right' }}>Amount</th>
                          </tr>
                        </thead>
                        <tbody>
                          {txnList.map(t => (
                            <tr key={t.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                              <td style={{ padding: '0.5rem 1rem', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>{t.date}</td>
                              <td style={{ padding: '0.5rem 1rem', fontSize: '0.8rem', fontWeight: 500 }} title={t.description}>{t.description}</td>
                              <td style={{ padding: '0.5rem 1rem', fontSize: '0.8rem', fontWeight: 600, textAlign: 'right', color: t.type === 'credit' ? 'var(--success-color)' : 'var(--text-primary)' }}>
                                {t.type === 'credit' ? '+' : '-'}{formatCurrency(t.amount)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              );
            })}
            
            {paginatedMerchants.length === 0 && (
              <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-secondary)' }}>
                No merchants found
              </div>
            )}
          </div>
        )}
      </div>

      {/* Pagination Controls */}
      {totalPages > 1 && (
        <div style={{ padding: '1rem', borderTop: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
            Showing page {currentPage} of {totalPages}
          </span>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button 
              onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', color: currentPage === 1 ? 'var(--border-color)' : 'var(--text-primary)', padding: '0.4rem', borderRadius: '6px', cursor: currentPage === 1 ? 'not-allowed' : 'pointer', display: 'flex', alignItems: 'center' }}
            >
              <ChevronLeft size={16} />
            </button>
            <button 
              onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
              style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', color: currentPage === totalPages ? 'var(--border-color)' : 'var(--text-primary)', padding: '0.4rem', borderRadius: '6px', cursor: currentPage === totalPages ? 'not-allowed' : 'pointer', display: 'flex', alignItems: 'center' }}
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      )}

      {/* FLOATING BULK ACTION BAR */}
      {selectedTxnIds.size > 0 && (
        <div className="bulk-bar" style={{ bottom: '2rem', padding: '1rem 2rem', gap: '1.5rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--text-primary)', fontWeight: 600, fontSize: '0.9rem' }}>
            <CheckSquare size={18} style={{ color: 'var(--accent-color)' }} />
            <span>{selectedTxnIds.size} transactions selected</span>
          </div>

          <div style={{ height: '20px', width: '1px', background: 'var(--border-color)' }}></div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>Categorize as:</span>
            <select
              value={bulkCategory}
              onChange={(e) => setBulkCategory(e.target.value)}
              style={{
                background: 'var(--bg-primary)',
                border: '1px solid var(--border-color)',
                color: 'var(--text-primary)',
                padding: '0.4rem 0.8rem',
                borderRadius: '6px',
                fontSize: '0.85rem',
                outline: 'none',
                cursor: 'pointer',
                minWidth: '140px'
              }}
            >
              <option value="">Select category...</option>
              {allCategoriesList.map(cat => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>

            <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.85rem', color: 'var(--text-secondary)', cursor: 'pointer', userSelect: 'none' }}>
              <input 
                type="checkbox"
                className="custom-checkbox"
                checked={bulkSaveRule}
                onChange={() => setBulkSaveRule(!bulkSaveRule)}
              />
              Save rules
            </label>

            <button
              onClick={handleApplyBulkCategory}
              disabled={!bulkCategory || recalculating}
              className="btn"
              style={{
                padding: '0.4rem 1rem',
                fontSize: '0.85rem',
                borderRadius: '6px',
                cursor: !bulkCategory || recalculating ? 'not-allowed' : 'pointer',
                opacity: !bulkCategory || recalculating ? 0.6 : 1
              }}
            >
              Apply Changes
            </button>

            <button
              onClick={() => setSelectedTxnIds(new Set())}
              style={{
                background: 'transparent',
                border: 'none',
                color: 'var(--text-secondary)',
                cursor: 'pointer',
                padding: '0.25rem',
                display: 'flex',
                alignItems: 'center'
              }}
            >
              <X size={18} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
