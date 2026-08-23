import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import type { Transaction } from './TransactionsTable';

import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  LabelList
} from 'recharts';

export interface IncomeExpenseData {
  month: string;
  income: number;
  expense: number;
}

export interface CategoryData {
  name: string;
  value: number;
}

const COLORS = ['#3182ce', '#38a169', '#dd6b20', '#e53e3e', '#805ad5', '#319795', '#b7791f', '#d53f8c'];

const CustomTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    return (
      <div className="glass-panel" style={{ padding: '10px', background: '#ffffff', border: '1px solid var(--border-color)', color: 'var(--text-primary)' }}>
        <p style={{ margin: 0, fontWeight: 600 }}>{label || payload[0].name}</p>
        {payload.map((p: any, idx: number) => (
          <p key={idx} style={{ margin: 0, color: p.color || p.fill }}>
            {p.name}: ₹{new Intl.NumberFormat('en-IN').format(p.value)}
          </p>
        ))}
      </div>
    );
  }
  return null;
};

export function CategoryExpensesChart({ 
  categoryData, 
  transactions 
}: { 
  categoryData: CategoryData[]; 
  transactions: Transaction[];
}) {
  const [expandedCategory, setExpandedCategory] = useState<string | null>(null);
  const totalExpenses = categoryData.reduce((sum, item) => sum + item.value, 0);

  return (
    <div className="glass-panel chart-card" style={{ minHeight: 'auto', padding: '1.5rem' }}>
      <h3 className="chart-title" style={{ marginBottom: '1.5rem', fontSize: '1.1rem', fontWeight: 600 }}>Spending by Category</h3>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-around', flexWrap: 'wrap', gap: '2rem' }}>
        <div style={{ width: '220px', height: '220px', position: 'relative' }}>
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={categoryData}
                cx="50%"
                cy="50%"
                innerRadius={65}
                outerRadius={95}
                paddingAngle={4}
                dataKey="value"
                stroke="none"
              >
                {categoryData.map((_, index) => (
                  <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                ))}
              </Pie>
              <Tooltip content={<CustomTooltip />} />
            </PieChart>
          </ResponsiveContainer>
        </div>
        
        <div style={{ flex: 1, minWidth: '280px', maxHeight: '350px', overflowY: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border-color)', color: 'var(--text-secondary)' }}>
                <th style={{ padding: '0.5rem 0', textAlign: 'left', fontWeight: 500 }}>Category</th>
                <th style={{ padding: '0.5rem 0', textAlign: 'right', fontWeight: 500 }}>Amount</th>
                <th style={{ padding: '0.5rem 0', textAlign: 'right', fontWeight: 500, paddingLeft: '1rem' }}>Percentage</th>
              </tr>
            </thead>
            <tbody>
              {categoryData.map((entry, index) => {
                const color = COLORS[index % COLORS.length];
                const pct = totalExpenses > 0 ? ((entry.value / totalExpenses) * 100).toFixed(1) : '0.0';
                const isExpanded = expandedCategory === entry.name;
                const filteredTxns = transactions.filter(
                  t => t.category?.toLowerCase() === entry.name?.toLowerCase()
                );

                return (
                  <>
                    <tr 
                      key={entry.name} 
                      onClick={() => setExpandedCategory(isExpanded ? null : entry.name)}
                      style={{ 
                        borderBottom: '1px solid var(--border-color)', 
                        cursor: 'pointer',
                        background: isExpanded ? 'rgba(59, 130, 246, 0.05)' : 'transparent',
                        transition: 'background 0.2s ease'
                      }}
                    >
                      <td style={{ padding: '0.5rem 0', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: color, display: 'inline-block' }}></span>
                        <span style={{ fontWeight: 500, color: 'var(--text-primary)' }}>{entry.name}</span>
                        {isExpanded ? <ChevronUp size={14} style={{ color: 'var(--text-secondary)' }} /> : <ChevronDown size={14} style={{ color: 'var(--text-secondary)' }} />}
                      </td>
                      <td style={{ padding: '0.5rem 0', textAlign: 'right', color: 'var(--text-primary)', fontWeight: 500 }}>
                        ₹{new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(entry.value)}
                      </td>
                      <td style={{ padding: '0.5rem 0', textAlign: 'right', color: 'var(--text-secondary)', paddingLeft: '1rem', fontWeight: 600 }}>
                        {pct}%
                      </td>
                    </tr>
                    {isExpanded && (
                      <tr key={`${entry.name}-details`}>
                        <td colSpan={3} style={{ padding: '0.5rem 0.5rem 1rem 0.5rem', background: 'rgba(59, 130, 246, 0.02)' }}>
                          <div style={{
                            background: 'var(--bg-primary)',
                            border: '1px solid var(--border-color)',
                            borderRadius: '8px',
                            padding: '0.75rem',
                            maxHeight: '200px',
                            overflowY: 'auto'
                          }}>
                            {filteredTxns.length === 0 ? (
                              <div style={{ color: 'var(--text-secondary)', textAlign: 'center', padding: '0.5rem' }}>
                                No transactions found
                              </div>
                            ) : (
                              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                                <thead>
                                  <tr style={{ borderBottom: '1px solid var(--border-color)', color: 'var(--text-secondary)' }}>
                                    <th style={{ padding: '0.25rem 0', textAlign: 'left', fontWeight: 500 }}>Date</th>
                                    <th style={{ padding: '0.25rem 0', textAlign: 'left', fontWeight: 500, paddingLeft: '0.5rem' }}>Description</th>
                                    <th style={{ padding: '0.25rem 0', textAlign: 'right', fontWeight: 500 }}>Amount</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {filteredTxns.map((t) => (
                                    <tr key={t.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                                      <td style={{ padding: '0.4rem 0', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>{t.date}</td>
                                      <td style={{ padding: '0.4rem 0.5rem', color: 'var(--text-primary)', fontWeight: 500, wordBreak: 'break-word' }}>
                                        {t.merchant || t.description}
                                      </td>
                                      <td style={{ padding: '0.4rem 0', textAlign: 'right', fontWeight: 600, color: t.amount < 0 ? 'var(--danger-color)' : 'var(--success-color)', whiteSpace: 'nowrap' }}>
                                        ₹{new Intl.NumberFormat('en-IN').format(t.amount)}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function BudgetTrackerCard({
  categoryData,
  budgets,
  onUpdateBudget
}: {
  categoryData: CategoryData[];
  budgets: Record<string, number>;
  onUpdateBudget: (category: string, limit: number) => void;
}) {
  const [editingCategory, setEditingCategory] = useState<string | null>(null);
  const [budgetValue, setBudgetValue] = useState<string>('');

  const chartData = categoryData.map(c => {
    const budget = budgets[c.name] !== undefined ? budgets[c.name] : 5000;
    return {
      name: c.name,
      Spent: c.value,
      Budget: budget,
    };
  });

  return (
    <div className="glass-panel chart-card" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.5rem', height: '100%', minHeight: 'auto' }}>
      <h3 className="chart-title" style={{ fontSize: '1.1rem', fontWeight: 600, marginBottom: '0.5rem' }}>Budget Tracker</h3>
      
      <div style={{ height: '240px', width: '100%' }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" vertical={false} />
            <XAxis dataKey="name" stroke="var(--text-secondary)" tick={{ fill: 'var(--text-secondary)', fontSize: '0.75rem' }} />
            <YAxis stroke="var(--text-secondary)" tick={{ fill: 'var(--text-secondary)', fontSize: '0.75rem' }} />
            <Tooltip 
              formatter={(value: any, name: any) => [
                `₹${new Intl.NumberFormat('en-IN').format(value)}`, 
                name
              ]}
              contentStyle={{ background: '#ffffff', border: '1px solid var(--border-color)', borderRadius: '8px' }}
            />
            <Legend />
            <Bar dataKey="Spent" fill="#3182ce">
              {chartData.map((entry, index) => {
                const isOver = entry.Budget > 0 && entry.Spent > entry.Budget;
                return <Cell key={`cell-${index}`} fill={isOver ? 'var(--danger-color)' : 'var(--accent-color)'} />;
              })}
              <LabelList dataKey="Spent" position="top" formatter={(v: any) => v && v > 0 ? `₹${new Intl.NumberFormat('en-IN').format(v)}` : ''} style={{ fontSize: '0.7rem', fill: 'var(--text-primary)', fontWeight: 500 }} />
            </Bar>
            <Bar dataKey="Budget" fill="#cbd5e1">
              <LabelList dataKey="Budget" position="top" formatter={(v: any) => v && v > 0 ? `₹${new Intl.NumberFormat('en-IN').format(v)}` : ''} style={{ fontSize: '0.7rem', fill: 'var(--text-secondary)', fontWeight: 500 }} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div style={{ maxHeight: '250px', overflowY: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
          <thead>
            <tr style={{ borderBottom: '1px solid var(--border-color)', color: 'var(--text-secondary)', textAlign: 'left' }}>
              <th style={{ padding: '0.5rem 0', fontWeight: 500 }}>Category</th>
              <th style={{ padding: '0.5rem 0', fontWeight: 500, textAlign: 'right' }}>Spent</th>
              <th style={{ padding: '0.5rem 0', fontWeight: 500, textAlign: 'right', paddingLeft: '1rem' }}>Limit</th>
              <th style={{ padding: '0.5rem 0', fontWeight: 500, textAlign: 'center' }}>Status</th>
            </tr>
          </thead>
          <tbody>
            {categoryData.map((entry) => {
              const limit = budgets[entry.name] !== undefined ? budgets[entry.name] : 5000;
              const isOver = limit > 0 && entry.value > limit;
              const isEditing = editingCategory === entry.name;

              return (
                <tr key={entry.name} style={{ borderBottom: '1px solid var(--border-color)' }}>
                  <td style={{ padding: '0.5rem 0', fontWeight: 500, color: 'var(--text-primary)', textAlign: 'left' }}>{entry.name}</td>
                  <td style={{ padding: '0.5rem 0', textAlign: 'right', color: 'var(--text-primary)', fontWeight: 500 }}>
                    ₹{new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(entry.value)}
                  </td>
                  <td style={{ padding: '0.5rem 0', textAlign: 'right', paddingLeft: '1rem', verticalAlign: 'middle' }}>
                    {isEditing ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          const val = parseFloat(budgetValue);
                          onUpdateBudget(entry.name, isNaN(val) ? 0 : val);
                          setEditingCategory(null);
                        }}
                        style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '0.25rem' }}
                      >
                        <input
                          type="number"
                          value={budgetValue}
                          onChange={(e) => setBudgetValue(e.target.value)}
                          style={{
                            width: '70px',
                            padding: '0.15rem 0.3rem',
                            fontSize: '0.75rem',
                            borderRadius: '4px',
                            border: '1px solid var(--border-color)',
                            outline: 'none',
                            background: 'var(--bg-primary)',
                            color: 'var(--text-primary)',
                            textAlign: 'right'
                          }}
                          placeholder="Limit"
                          autoFocus
                        />
                        <button type="submit" style={{ background: 'var(--success-color)', color: '#fff', border: 'none', borderRadius: '4px', padding: '0.15rem 0.3rem', fontSize: '0.75rem', cursor: 'pointer' }}>✓</button>
                        <button type="button" onClick={() => setEditingCategory(null)} style={{ background: 'var(--text-secondary)', color: '#fff', border: 'none', borderRadius: '4px', padding: '0.15rem 0.3rem', fontSize: '0.75rem', cursor: 'pointer' }}>X</button>
                      </form>
                    ) : (
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '0.4rem' }}>
                        <span style={{ color: limit > 0 ? 'var(--text-primary)' : 'var(--text-secondary)', fontWeight: limit > 0 ? 500 : 400 }}>
                          {limit > 0 ? `₹${new Intl.NumberFormat('en-IN').format(limit)}` : 'No limit'}
                        </span>
                        <span
                          onClick={() => {
                            setEditingCategory(entry.name);
                            setBudgetValue(limit > 0 ? limit.toString() : '');
                          }}
                          style={{ color: 'var(--accent-color)', cursor: 'pointer', fontSize: '0.75rem', textDecoration: 'underline' }}
                        >
                          {limit > 0 ? 'Edit' : 'Set'}
                        </span>
                      </div>
                    )}
                  </td>
                  <td style={{ padding: '0.5rem 0', textAlign: 'center' }}>
                    {limit > 0 ? (
                      <span style={{
                        padding: '0.15rem 0.4rem',
                        borderRadius: '4px',
                        fontSize: '0.7rem',
                        fontWeight: 600,
                        background: isOver ? 'rgba(229, 62, 98, 0.1)' : 'rgba(56, 161, 105, 0.1)',
                        color: isOver ? 'var(--danger-color)' : 'var(--success-color)'
                      }}>
                        {isOver ? 'Exceeded' : 'Within Budget'}
                      </span>
                    ) : (
                      <span style={{ color: 'var(--text-secondary)', fontSize: '0.75rem' }}>-</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function CashFlowTrendChart({ trendData }: { trendData: IncomeExpenseData[] }) {
  return (
    <div className="glass-panel chart-card" style={{ padding: '1.5rem' }}>
      <h3 className="chart-title" style={{ fontSize: '1.1rem', fontWeight: 600 }}>Cash Flow Trend</h3>
      <div className="chart-container" style={{ minHeight: 300 }}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={trendData} margin={{ top: 15, right: 10, left: -20, bottom: 0 }}>
            <defs>
              <linearGradient id="colorIncome" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="var(--accent-color)" stopOpacity={0.2}/>
                <stop offset="95%" stopColor="var(--accent-color)" stopOpacity={0}/>
              </linearGradient>
              <linearGradient id="colorExpense" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="var(--danger-color)" stopOpacity={0.2}/>
                <stop offset="95%" stopColor="var(--danger-color)" stopOpacity={0}/>
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" vertical={false} />
            <XAxis dataKey="month" stroke="var(--text-secondary)" tick={{ fill: 'var(--text-secondary)' }} axisLine={false} tickLine={false} />
            <YAxis stroke="var(--text-secondary)" tick={{ fill: 'var(--text-secondary)' }} axisLine={false} tickLine={false} />
            <Tooltip content={<CustomTooltip />} />
            <Legend wrapperStyle={{ paddingTop: '20px' }} />
            <Area type="monotone" dataKey="income" name="Income" stroke="var(--accent-color)" fillOpacity={1} fill="url(#colorIncome)" strokeWidth={2} />
            <Area type="monotone" dataKey="expense" name="Expense" stroke="var(--danger-color)" fillOpacity={1} fill="url(#colorExpense)" strokeWidth={2} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
