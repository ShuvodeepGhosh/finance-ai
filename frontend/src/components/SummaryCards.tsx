import React from 'react';

interface SummaryData {
  totalIncome: number;
  totalExpense: number;
  netSavings: number;
}

interface SummaryCardsProps {
  data: SummaryData;
  transactionsCount: number;
}

export function SummaryCards({ data, transactionsCount }: SummaryCardsProps) {
  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(amount);
  };

  return (
    <div className="summary-grid">
      <div className="glass-panel summary-card">
        <div className="summary-card-title">Income</div>
        <div className="summary-card-value income">{formatCurrency(data.totalIncome)}</div>
      </div>
      
      <div className="glass-panel summary-card">
        <div className="summary-card-title">Expenses</div>
        <div className="summary-card-value expense">{formatCurrency(data.totalExpense)}</div>
      </div>

      <div className="glass-panel summary-card">
        <div className="summary-card-title">Balance</div>
        <div className="summary-card-value" style={{ color: 'var(--success-color)' }}>{formatCurrency(data.netSavings)}</div>
      </div>

      <div className="glass-panel summary-card">
        <div className="summary-card-title">Transactions</div>
        <div className="summary-card-value" style={{ color: 'var(--text-primary)' }}>
          {transactionsCount}
        </div>
      </div>
    </div>
  );
}
