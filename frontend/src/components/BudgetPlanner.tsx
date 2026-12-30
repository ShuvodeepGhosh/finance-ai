import { useState, useMemo } from 'react';
import {
  Wallet,
  Sparkles,
  ArrowRightLeft,
  AlertTriangle,
  CheckCircle2,
  Pencil,
  Check,
  X,
  PiggyBank,
  RotateCcw
} from 'lucide-react';
import type { CategoryData } from './ChartsSection';

const CATEGORY_COLORS = [
  '#3b82f6',
  '#10b981',
  '#f59e0b',
  '#ef4444',
  '#8b5cf6',
  '#06b6d4',
  '#ec4899',
  '#6366f1',
  '#14b8a6',
  '#f97316'
];

const formatINR = (amount: number) =>
  `₹${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(Math.round(amount))}`;

const CATEGORY_WEIGHTS: Record<string, number> = {
  rent: 30,
  housing: 30,
  emi: 20,
  groceries: 12,
  food: 12,
  dining: 10,
  utilities: 8,
  bills: 8,
  transport: 8,
  travel: 8,
  fuel: 6,
  shopping: 10,
  health: 6,
  medical: 6,
  entertainment: 6,
  subscriptions: 4,
  education: 6,
  investment: 15,
  investments: 15,
  savings: 20
};

export function autoCalculateBudgetsFromSalary(
  salary: number,
  categoryData: CategoryData[],
  savingsPct = 20
): Record<string, number> {
  if (salary <= 0) return {};

  const categories = categoryData.map((c) => c.name);
  const hasSavingsCat = categories.some((c) => c.toLowerCase() === 'savings');
  const allCats = hasSavingsCat ? categories : [...categories, 'Savings'];

  const result: Record<string, number> = {};
  const savingsTarget = Math.round(((salary * savingsPct) / 100) / 100) * 100;
  const spendablePool = Math.max(0, salary - savingsTarget);

  const spendCats = allCats.filter((c) => c.toLowerCase() !== 'savings');
  if (spendCats.length === 0) {
    result['Savings'] = salary;
    return result;
  }

  const totalSpent = categoryData
    .filter((c) => c.name.toLowerCase() !== 'savings')
    .reduce((sum, c) => sum + Math.max(0, c.value), 0);

  const rawWeights = spendCats.map((cat) => {
    const key = cat.toLowerCase();
    const heuristic =
      Object.entries(CATEGORY_WEIGHTS).find(([k]) => key.includes(k))?.[1] ?? 8;
    const spentItem = categoryData.find((c) => c.name === cat);
    const spentShare =
      totalSpent > 0 && spentItem ? (Math.max(0, spentItem.value) / totalSpent) * 100 : heuristic;
    return {
      cat,
      weight: totalSpent > 0 ? spentShare * 0.65 + heuristic * 0.35 : heuristic
    };
  });

  const weightSum = rawWeights.reduce((s, w) => s + w.weight, 0) || 1;
  let allocatedSpend = 0;

  rawWeights.forEach((item, idx) => {
    if (idx === rawWeights.length - 1) {
      result[item.cat] = Math.max(0, spendablePool - allocatedSpend);
    } else {
      const share = Math.round(((item.weight / weightSum) * spendablePool) / 100) * 100;
      const clamped = Math.min(share, Math.max(0, spendablePool - allocatedSpend));
      result[item.cat] = clamped;
      allocatedSpend += clamped;
    }
  });

  const savingsKey =
    allCats.find((c) => c.toLowerCase() === 'savings') || 'Savings';
  result[savingsKey] = Math.max(0, salary - allocatedSpend);

  return result;
}

interface RebalanceRequest {
  targetCategory: string;
  currentBudget: number;
  proposedBudget: number;
  increaseAmount: number;
}

interface BudgetPlannerProps {
  categoryData: CategoryData[];
  inHandSalary: number;
  detectedIncome: number;
  budgets: Record<string, number>;
  onSetSalary: (salary: number, autoAllocate?: boolean) => void;
  onReplaceBudgets: (newBudgets: Record<string, number>) => void;
}

export function BudgetPlanner({
  categoryData,
  inHandSalary,
  detectedIncome,
  budgets,
  onSetSalary,
  onReplaceBudgets
}: BudgetPlannerProps) {
  const [editingSalary, setEditingSalary] = useState(false);
  const [salaryInput, setSalaryInput] = useState(
    inHandSalary > 0 ? inHandSalary.toString() : ''
  );
  const [editingCategory, setEditingCategory] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const [toast, setToast] = useState<string | null>(null);

  const [rebalance, setRebalance] = useState<RebalanceRequest | null>(null);
  const [deductions, setDeductions] = useState<Record<string, number>>({});

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const rows = useMemo(() => {
    const spentMap = new Map<string, number>();
    categoryData.forEach((c) => spentMap.set(c.name, c.value));

    const nameSet = new Set<string>([
      ...categoryData.map((c) => c.name),
      ...Object.keys(budgets)
    ]);

    return Array.from(nameSet)
      .map((name, idx) => {
        const spent = spentMap.get(name) || 0;
        const budget = budgets[name] || 0;
        const remaining = budget - spent;
        const pct = budget > 0 ? (spent / budget) * 100 : spent > 0 ? 100 : 0;
        const isSavings = name.toLowerCase() === 'savings';
        return {
          name,
          spent,
          budget,
          remaining,
          pct,
          isSavings,
          color: isSavings
            ? '#10b981'
            : CATEGORY_COLORS[idx % CATEGORY_COLORS.length]
        };
      })
      .sort((a, b) => {
        if (a.isSavings !== b.isSavings) return a.isSavings ? 1 : -1;
        return b.budget - a.budget || b.spent - a.spent;
      });
  }, [categoryData, budgets]);

  const totalAllocated = useMemo(
    () => Object.values(budgets).reduce((sum, v) => sum + Math.max(0, v), 0),
    [budgets]
  );

  const totalSpent = useMemo(
    () => categoryData.reduce((sum, c) => sum + Math.max(0, c.value), 0),
    [categoryData]
  );

  const unallocated = Math.max(0, inHandSalary - totalAllocated);
  const overAllocated = Math.max(0, totalAllocated - inHandSalary);

  const handleSaveSalary = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const val = Math.round(parseFloat(salaryInput));
    if (isNaN(val) || val <= 0) return;
    const shouldAuto = totalAllocated === 0;
    onSetSalary(val, shouldAuto);
    setEditingSalary(false);
    showToast(
      shouldAuto
        ? `Salary set to ${formatINR(val)} & budgets calculated`
        : `In-hand salary updated to ${formatINR(val)}`
    );
  };

  const handleAutoAllocate = () => {
    if (inHandSalary <= 0) return;
    const next = autoCalculateBudgetsFromSalary(inHandSalary, categoryData, 20);
    onReplaceBudgets(next);
    showToast(`Auto-split ${formatINR(inHandSalary)} across categories`);
  };

  const requestBudgetChange = (category: string, proposedRaw: number) => {
    const proposed = Math.max(0, Math.round(proposedRaw));
    const current = budgets[category] || 0;
    if (proposed === current) {
      setEditingCategory(null);
      return;
    }

    if (proposed < current) {
      const freed = current - proposed;
      onReplaceBudgets({ ...budgets, [category]: proposed });
      setEditingCategory(null);
      showToast(`${formatINR(freed)} freed from ${category}`);
      return;
    }

    const increaseAmount = proposed - current;
    if (inHandSalary > 0 && proposed > inHandSalary) {
      showToast(`Cannot exceed your ${formatINR(inHandSalary)} salary`);
      return;
    }

    const initialDeductions: Record<string, number> = {};
    if (unallocated > 0) {
      initialDeductions['__UNALLOCATED__'] = Math.min(unallocated, increaseAmount);
    }

    setRebalance({
      targetCategory: category,
      currentBudget: current,
      proposedBudget: proposed,
      increaseAmount
    });
    setDeductions(initialDeductions);
    setEditingCategory(null);
  };

  const totalDeducted = Object.values(deductions).reduce((s, v) => s + (v || 0), 0);
  const remainingToDeduct = rebalance ? rebalance.increaseAmount - totalDeducted : 0;

  const setDeductionForSource = (sourceKey: string, value: number, maxAvailable: number) => {
    const clamped = Math.max(0, Math.min(Math.round(value || 0), maxAvailable));
    setDeductions((prev) => ({ ...prev, [sourceKey]: clamped }));
  };

  const quickDeductRemaining = (sourceKey: string, maxAvailable: number) => {
    if (!rebalance) return;
    const currentVal = deductions[sourceKey] || 0;
    const needed = Math.max(0, remainingToDeduct);
    const nextVal = Math.min(maxAvailable, currentVal + needed);
    setDeductions((prev) => ({ ...prev, [sourceKey]: nextVal }));
  };

  const handleConfirmRebalance = () => {
    if (!rebalance || remainingToDeduct !== 0) return;

    const updated: Record<string, number> = { ...budgets };
    updated[rebalance.targetCategory] = rebalance.proposedBudget;

    Object.entries(deductions).forEach(([key, amt]) => {
      if (amt > 0 && key !== '__UNALLOCATED__') {
        updated[key] = Math.max(0, (updated[key] || 0) - amt);
      }
    });

    onReplaceBudgets(updated);
    setRebalance(null);
    setDeductions({});
    showToast(`Rebalanced +${formatINR(rebalance.increaseAmount)} into ${rebalance.targetCategory}`);
  };

  // First-time setup: enter monthly in-hand salary
  if (inHandSalary <= 0) {
    return (
      <div className="glass-panel" style={{ padding: '1.75rem 2rem' }}>
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '1.5rem'
          }}
        >
          <div style={{ maxWidth: '500px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--accent-color)', fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.35rem' }}>
              <Wallet size={15} />
              Monthly Budget
            </div>
            <h3 style={{ fontSize: '1.15rem', fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>
              Enter your Monthly In-Hand Salary
            </h3>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', marginTop: '0.3rem' }}>
              Your category limits will be calculated from your salary and stay locked when you rebalance.
            </p>
          </div>

          <form onSubmit={handleSaveSalary} style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', minWidth: '280px' }}>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <div style={{ position: 'relative', flex: 1 }}>
                <span style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-secondary)', fontWeight: 600 }}>
                  ₹
                </span>
                <input
                  type="number"
                  min="1000"
                  step="500"
                  value={salaryInput}
                  onChange={(e) => setSalaryInput(e.target.value)}
                  placeholder="e.g. 85000"
                  style={{
                    width: '100%',
                    padding: '0.6rem 0.75rem 0.6rem 1.7rem',
                    borderRadius: '8px',
                    border: '1px solid var(--border-color)',
                    fontSize: '0.95rem',
                    fontWeight: 600,
                    outline: 'none'
                  }}
                />
              </div>
              <button
                type="submit"
                className="btn"
                disabled={!salaryInput || parseFloat(salaryInput) <= 0}
                style={{ padding: '0.6rem 1rem', fontSize: '0.85rem' }}
              >
                <Sparkles size={15} />
                Set Budget
              </button>
            </div>

            {detectedIncome > 0 && (
              <button
                type="button"
                onClick={() => {
                  const rounded = Math.round(detectedIncome);
                  setSalaryInput(rounded.toString());
                  onSetSalary(rounded, true);
                }}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--accent-color)',
                  fontSize: '0.8rem',
                  cursor: 'pointer',
                  textAlign: 'left',
                  padding: 0
                }}
              >
                Or use detected income: <strong>{formatINR(detectedIncome)}</strong>
              </button>
            )}
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="glass-panel" style={{ padding: '1.5rem 1.75rem' }}>
      {/* Clean Single-Row Header */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '1rem',
          marginBottom: '1rem'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '1.25rem', flexWrap: 'wrap' }}>
          <h3 style={{ fontSize: '1.1rem', fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>
            Monthly Budget
          </h3>

          {/* Inline In-Hand Salary */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
            <span>Salary:</span>
            {editingSalary ? (
              <form onSubmit={handleSaveSalary} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                <input
                  type="number"
                  min="1000"
                  step="500"
                  value={salaryInput}
                  onChange={(e) => setSalaryInput(e.target.value)}
                  autoFocus
                  style={{
                    width: '96px',
                    padding: '0.2rem 0.45rem',
                    borderRadius: '6px',
                    border: '1px solid var(--accent-color)',
                    fontSize: '0.85rem',
                    fontWeight: 600,
                    outline: 'none'
                  }}
                />
                <button type="submit" style={{ background: 'var(--success-color)', color: '#fff', border: 'none', borderRadius: '5px', padding: '0.22rem', cursor: 'pointer', display: 'flex' }}>
                  <Check size={13} />
                </button>
                <button type="button" onClick={() => setEditingSalary(false)} style={{ background: 'var(--text-secondary)', color: '#fff', border: 'none', borderRadius: '5px', padding: '0.22rem', cursor: 'pointer', display: 'flex' }}>
                  <X size={13} />
                </button>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setSalaryInput(inHandSalary.toString());
                  setEditingSalary(true);
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.3rem',
                  background: 'var(--bg-secondary)',
                  border: 'none',
                  borderRadius: '6px',
                  padding: '0.25rem 0.55rem',
                  color: 'var(--text-primary)',
                  fontWeight: 600,
                  fontSize: '0.85rem',
                  cursor: 'pointer'
                }}
                title="Edit monthly in-hand salary"
              >
                {formatINR(inHandSalary)}
                <Pencil size={11} color="var(--text-secondary)" />
              </button>
            )}
          </div>
        </div>

        {/* Right: Minimal Status + Auto-Split */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
          <span
            style={{
              fontSize: '0.82rem',
              fontWeight: 600,
              color: overAllocated > 0 ? 'var(--danger-color)' : unallocated === 0 ? '#059669' : 'var(--accent-color)'
            }}
          >
            {overAllocated > 0
              ? `${formatINR(overAllocated)} over salary`
              : unallocated === 0
              ? '100% Assigned'
              : `${formatINR(unallocated)} unassigned`}
          </span>

          <button
            type="button"
            onClick={handleAutoAllocate}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              padding: '0.35rem 0.7rem',
              borderRadius: '6px',
              border: '1px solid var(--border-color)',
              background: '#ffffff',
              color: 'var(--text-secondary)',
              fontSize: '0.78rem',
              fontWeight: 500,
              cursor: 'pointer'
            }}
            title="Recalculate budgets from salary (20% savings + weighted expenses)"
          >
            <RotateCcw size={12} />
            Auto-Split
          </button>
        </div>
      </div>

      {/* Slim Segmented Allocation Bar */}
      <div
        style={{
          height: '6px',
          width: '100%',
          background: 'var(--bg-secondary)',
          borderRadius: '999px',
          overflow: 'hidden',
          display: 'flex',
          gap: '2px',
          marginBottom: '1.25rem'
        }}
      >
        {rows
          .filter((r) => r.budget > 0)
          .map((r) => {
            const denom = Math.max(inHandSalary, totalAllocated, 1);
            return (
              <div
                key={r.name}
                title={`${r.name}: ${formatINR(r.budget)} (${Math.round((r.budget / inHandSalary) * 100)}%)`}
                style={{
                  width: `${(r.budget / denom) * 100}%`,
                  background: r.color,
                  height: '100%',
                  transition: 'width 0.3s ease'
                }}
              />
            );
          })}
      </div>

      {/* Subtle Toast */}
      {toast && (
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.45rem',
            padding: '0.45rem 0.85rem',
            borderRadius: '6px',
            background: 'rgba(16, 185, 129, 0.1)',
            color: '#047857',
            fontSize: '0.8rem',
            fontWeight: 500,
            marginBottom: '1rem'
          }}
        >
          <CheckCircle2 size={14} />
          <span>{toast}</span>
        </div>
      )}

      {/* Clean Minimalist Budget Table */}
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.88rem' }}>
          <thead>
            <tr style={{ borderBottom: '1px solid var(--border-color)', color: 'var(--text-secondary)', fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              <th style={{ padding: '0.5rem 0.5rem 0.65rem 0', textAlign: 'left', fontWeight: 600, width: '24%' }}>Category</th>
              <th style={{ padding: '0.5rem 1rem 0.65rem 0.5rem', textAlign: 'left', fontWeight: 600, width: '38%' }}>Progress</th>
              <th style={{ padding: '0.5rem 0.75rem 0.65rem 0.5rem', textAlign: 'right', fontWeight: 600, width: '19%' }}>Budget</th>
              <th style={{ padding: '0.5rem 0 0.65rem 0.5rem', textAlign: 'right', fontWeight: 600, width: '19%' }}>Remaining</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const isEditing = editingCategory === row.name;
              const isOver = !row.isSavings && row.budget > 0 && row.spent > row.budget;
              const isNear = !row.isSavings && row.budget > 0 && row.pct >= 80 && !isOver;
              const barColor = row.isSavings
                ? '#10b981'
                : isOver
                ? '#ef4444'
                : isNear
                ? '#f59e0b'
                : '#3b82f6';
              const clampedWidth = Math.min(100, Math.max(0, row.pct));

              return (
                <tr key={row.name} style={{ borderBottom: '1px solid #f1f5f9' }}>
                  {/* Category */}
                  <td style={{ padding: '0.85rem 0.5rem 0.85rem 0', whiteSpace: 'nowrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                      {row.isSavings ? (
                        <PiggyBank size={15} color="#10b981" />
                      ) : (
                        <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: row.color, flexShrink: 0 }} />
                      )}
                      <span style={{ fontWeight: 500, color: 'var(--text-primary)' }}>{row.name}</span>
                    </div>
                  </td>

                  {/* Progress Bar + Spent */}
                  <td style={{ padding: '0.85rem 1rem 0.85rem 0.5rem', minWidth: '180px' }}>
                    {row.isSavings ? (
                      <span style={{ fontSize: '0.8rem', color: '#059669' }}>
                        {inHandSalary > 0 ? `${Math.round((row.budget / inHandSalary) * 100)}% of salary saved` : 'Savings goal'}
                      </span>
                    ) : (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                        <div style={{ flex: 1, height: '6px', background: '#edf2f7', borderRadius: '999px', overflow: 'hidden' }}>
                          <div
                            style={{
                              width: `${clampedWidth}%`,
                              height: '100%',
                              background: barColor,
                              borderRadius: '999px',
                              transition: 'width 0.3s ease'
                            }}
                          />
                        </div>
                        <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', minWidth: '70px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                          {formatINR(row.spent)}
                        </span>
                      </div>
                    )}
                  </td>

                  {/* Budget (click to edit) */}
                  <td style={{ padding: '0.85rem 0.75rem 0.85rem 0.5rem', textAlign: 'right', whiteSpace: 'nowrap' }}>
                    {isEditing ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          const val = parseFloat(editValue);
                          requestBudgetChange(row.name, isNaN(val) ? 0 : val);
                        }}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}
                      >
                        <input
                          type="number"
                          min="0"
                          step="100"
                          value={editValue}
                          onChange={(e) => setEditValue(e.target.value)}
                          autoFocus
                          onKeyDown={(e) => {
                            if (e.key === 'Escape') setEditingCategory(null);
                          }}
                          style={{
                            width: '82px',
                            padding: '0.2rem 0.4rem',
                            borderRadius: '6px',
                            border: '1px solid var(--accent-color)',
                            fontSize: '0.85rem',
                            fontWeight: 600,
                            textAlign: 'right',
                            outline: 'none'
                          }}
                        />
                        <button type="submit" style={{ background: 'var(--success-color)', color: '#fff', border: 'none', borderRadius: '5px', padding: '0.22rem', cursor: 'pointer', display: 'flex' }}>
                          <Check size={13} />
                        </button>
                        <button type="button" onClick={() => setEditingCategory(null)} style={{ background: 'var(--text-secondary)', color: '#fff', border: 'none', borderRadius: '5px', padding: '0.22rem', cursor: 'pointer', display: 'flex' }}>
                          <X size={13} />
                        </button>
                      </form>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCategory(row.name);
                          setEditValue(row.budget.toString());
                        }}
                        title="Click to edit budget"
                        style={{
                          background: 'transparent',
                          border: 'none',
                          borderBottom: '1px dashed #cbd5e1',
                          padding: '0.1rem 0.15rem',
                          fontWeight: 600,
                          fontSize: '0.88rem',
                          color: 'var(--text-primary)',
                          cursor: 'pointer'
                        }}
                      >
                        {formatINR(row.budget)}
                      </button>
                    )}
                  </td>

                  {/* Remaining */}
                  <td
                    style={{
                      padding: '0.85rem 0 0.85rem 0.5rem',
                      textAlign: 'right',
                      whiteSpace: 'nowrap',
                      fontWeight: 600,
                      fontSize: '0.85rem',
                      color: row.isSavings
                        ? '#059669'
                        : isOver
                        ? 'var(--danger-color)'
                        : isNear
                        ? '#d97706'
                        : '#059669'
                    }}
                  >
                    {row.isSavings
                      ? formatINR(row.budget)
                      : isOver
                      ? `-${formatINR(Math.abs(row.remaining))}`
                      : formatINR(row.remaining)}
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr style={{ borderTop: '2px solid var(--border-color)', fontWeight: 600, fontSize: '0.86rem' }}>
              <td style={{ padding: '0.85rem 0.5rem 0.25rem 0', color: 'var(--text-primary)' }}>Total</td>
              <td style={{ padding: '0.85rem 1rem 0.25rem 0.5rem', textAlign: 'right', color: 'var(--text-secondary)' }}>
                Spent: <strong style={{ color: 'var(--text-primary)' }}>{formatINR(totalSpent)}</strong>
              </td>
              <td style={{ padding: '0.85rem 0.75rem 0.25rem 0.5rem', textAlign: 'right', color: 'var(--text-primary)' }}>
                {formatINR(totalAllocated)}
              </td>
              <td
                style={{
                  padding: '0.85rem 0 0.25rem 0.5rem',
                  textAlign: 'right',
                  color: inHandSalary - totalSpent < 0 ? 'var(--danger-color)' : '#059669'
                }}
              >
                {formatINR(inHandSalary - totalSpent)}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      {/* Zero-Based Rebalance Modal */}
      {rebalance && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.5)',
            backdropFilter: 'blur(2px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: '1rem'
          }}
          onClick={() => setRebalance(null)}
        >
          <div
            className="glass-panel"
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '480px',
              maxHeight: '82vh',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
              background: '#ffffff'
            }}
          >
            <div style={{ padding: '1.25rem 1.5rem', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '1rem' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: 'var(--accent-color)', fontSize: '0.78rem', fontWeight: 600, marginBottom: '0.2rem' }}>
                  <ArrowRightLeft size={14} />
                  Rebalance Budget
                </div>
                <h4 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>
                  Move {formatINR(rebalance.increaseAmount)} to {rebalance.targetCategory}
                </h4>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
                  Choose where to deduct {formatINR(rebalance.increaseAmount)} to stay within {formatINR(inHandSalary)}.
                </p>
              </div>
              <button type="button" onClick={() => setRebalance(null)} style={{ background: 'transparent', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}>
                <X size={18} />
              </button>
            </div>

            <div
              style={{
                padding: '0.6rem 1.5rem',
                background: remainingToDeduct === 0 ? 'rgba(16, 185, 129, 0.08)' : 'rgba(245, 158, 11, 0.08)',
                borderBottom: '1px solid var(--border-color)',
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: '0.82rem',
                fontWeight: 600,
                color: remainingToDeduct === 0 ? '#047857' : '#b45309'
              }}
            >
              <span>
                {remainingToDeduct === 0
                  ? 'Balanced'
                  : remainingToDeduct > 0
                  ? `${formatINR(remainingToDeduct)} remaining to deduct`
                  : `${formatINR(Math.abs(remainingToDeduct))} over-deducted`}
              </span>
              <span>{formatINR(totalDeducted)} / {formatINR(rebalance.increaseAmount)}</span>
            </div>

            <div style={{ padding: '0.75rem 1.5rem', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              {unallocated > 0 && (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.6rem 0', borderBottom: '1px solid #f1f5f9' }}>
                  <div>
                    <div style={{ fontWeight: 600, color: 'var(--accent-color)', fontSize: '0.88rem' }}>Unassigned Salary</div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Available: {formatINR(unallocated)}</div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    {remainingToDeduct > 0 && (deductions['__UNALLOCATED__'] || 0) < unallocated && (
                      <button
                        type="button"
                        onClick={() => quickDeductRemaining('__UNALLOCATED__', unallocated)}
                        style={{ padding: '0.22rem 0.5rem', borderRadius: '5px', border: '1px solid var(--accent-color)', background: '#fff', color: 'var(--accent-color)', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer' }}
                      >
                        Use {formatINR(Math.min(unallocated - (deductions['__UNALLOCATED__'] || 0), remainingToDeduct))}
                      </button>
                    )}
                    <input
                      type="number"
                      min="0"
                      max={unallocated}
                      step="100"
                      value={deductions['__UNALLOCATED__'] || ''}
                      placeholder="0"
                      onChange={(e) => setDeductionForSource('__UNALLOCATED__', parseFloat(e.target.value), unallocated)}
                      style={{ width: '82px', padding: '0.3rem 0.45rem', borderRadius: '6px', border: '1px solid var(--border-color)', textAlign: 'right', fontWeight: 600, fontSize: '0.84rem' }}
                    />
                  </div>
                </div>
              )}

              {rows
                .filter((r) => r.name !== rebalance.targetCategory && r.budget > 0)
                .map((r) => {
                  const deductedVal = deductions[r.name] || 0;
                  const newBudgetAfter = r.budget - deductedVal;
                  const wouldBeUnderSpent = !r.isSavings && newBudgetAfter < r.spent;
                  const canAddMore = remainingToDeduct > 0 && deductedVal < r.budget;

                  return (
                    <div key={r.name} style={{ padding: '0.6rem 0', borderBottom: '1px solid #f1f5f9' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem' }}>
                        <div>
                          <div style={{ fontWeight: 500, color: 'var(--text-primary)', fontSize: '0.88rem' }}>{r.name}</div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                            {formatINR(r.budget)}
                            {deductedVal > 0 && <strong> → {formatINR(newBudgetAfter)}</strong>}
                          </div>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                          {canAddMore && (
                            <button
                              type="button"
                              onClick={() => quickDeductRemaining(r.name, r.budget)}
                              style={{ padding: '0.22rem 0.5rem', borderRadius: '5px', border: '1px solid var(--border-color)', background: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer' }}
                            >
                              -{formatINR(Math.min(r.budget - deductedVal, remainingToDeduct))}
                            </button>
                          )}
                          <input
                            type="number"
                            min="0"
                            max={r.budget}
                            step="100"
                            value={deductedVal || ''}
                            placeholder="0"
                            onChange={(e) => setDeductionForSource(r.name, parseFloat(e.target.value), r.budget)}
                            style={{ width: '82px', padding: '0.3rem 0.45rem', borderRadius: '6px', border: '1px solid var(--border-color)', textAlign: 'right', fontWeight: 600, fontSize: '0.84rem' }}
                          />
                        </div>
                      </div>
                      {wouldBeUnderSpent && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.72rem', color: '#b45309', marginTop: '0.25rem' }}>
                          <AlertTriangle size={12} />
                          <span>Below already spent ({formatINR(r.spent)})</span>
                        </div>
                      )}
                    </div>
                  );
                })}
            </div>

            <div style={{ padding: '0.9rem 1.5rem', borderTop: '1px solid var(--border-color)', display: 'flex', justifyContent: 'flex-end', gap: '0.6rem', background: 'var(--bg-primary)' }}>
              <button
                type="button"
                onClick={() => setRebalance(null)}
                style={{ padding: '0.5rem 1rem', borderRadius: '8px', border: '1px solid var(--border-color)', background: '#fff', color: 'var(--text-primary)', fontSize: '0.85rem', cursor: 'pointer' }}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn"
                disabled={remainingToDeduct !== 0}
                onClick={handleConfirmRebalance}
                style={{ padding: '0.5rem 1rem', fontSize: '0.85rem', opacity: remainingToDeduct !== 0 ? 0.5 : 1 }}
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
