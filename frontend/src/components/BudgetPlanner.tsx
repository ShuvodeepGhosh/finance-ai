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
  Plus,
  Minus,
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

// Default weight heuristics for auto-allocating a salaried person's budget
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

  // Combine actual spending ratio (60%) + heuristic category weight (40%) for realistic initial limits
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

  // Rebalance modal state
  const [rebalance, setRebalance] = useState<RebalanceRequest | null>(null);
  const [deductions, setDeductions] = useState<Record<string, number>>({});

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  // Build unified category list (spent categories + any budgeted categories like Savings)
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
        ? `Salary set to ${formatINR(val)} & budgets auto-allocated`
        : `In-hand salary updated to ${formatINR(val)}`
    );
  };

  const handleAutoAllocate = () => {
    if (inHandSalary <= 0) return;
    const next = autoCalculateBudgetsFromSalary(inHandSalary, categoryData, 20);
    onReplaceBudgets(next);
    showToast(`Budget auto-calculated across categories from ${formatINR(inHandSalary)} salary`);
  };

  // Triggered whenever user tries to change a category's budget
  const requestBudgetChange = (category: string, proposedRaw: number) => {
    const proposed = Math.max(0, Math.round(proposedRaw));
    const current = budgets[category] || 0;
    if (proposed === current) {
      setEditingCategory(null);
      return;
    }

    // Decreasing budget -> immediately frees funds back into Unallocated (Ready to Assign)
    if (proposed < current) {
      const freed = current - proposed;
      onReplaceBudgets({ ...budgets, [category]: proposed });
      setEditingCategory(null);
      showToast(`${formatINR(freed)} freed from ${category} → Ready to Assign`);
      return;
    }

    // Increasing budget -> check if it fits in Unallocated or needs deduction from other categories
    const increaseAmount = proposed - current;
    if (inHandSalary > 0 && proposed > inHandSalary) {
      showToast(`A single category cannot exceed your ${formatINR(inHandSalary)} in-hand salary`);
      return;
    }

    // Always open the Rebalance modal when increasing so user explicitly chooses where funds come from
    // (Pre-fill from Unallocated if available, otherwise let them pick categories to deduct from)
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

    const deductedSources: string[] = [];
    Object.entries(deductions).forEach(([key, amt]) => {
      if (amt > 0 && key !== '__UNALLOCATED__') {
        updated[key] = Math.max(0, (updated[key] || 0) - amt);
        deductedSources.push(`${key} (-${formatINR(amt)})`);
      } else if (amt > 0 && key === '__UNALLOCATED__') {
        deductedSources.push(`Unallocated (-${formatINR(amt)})`);
      }
    });

    onReplaceBudgets(updated);
    setRebalance(null);
    setDeductions({});
    showToast(
      `${rebalance.targetCategory} increased by +${formatINR(rebalance.increaseAmount)} via ${deductedSources.join(', ')}`
    );
  };

  // Setup state when in-hand salary isn't configured yet
  if (inHandSalary <= 0) {
    return (
      <div
        className="glass-panel"
        style={{
          padding: '2rem',
          background: 'linear-gradient(135deg, #ffffff 0%, #f8faff 100%)',
          border: '1px solid rgba(59, 130, 246, 0.25)'
        }}
      >
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '1.5rem'
          }}
        >
          <div style={{ maxWidth: '560px' }}>
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.5rem',
                padding: '0.3rem 0.75rem',
                borderRadius: '999px',
                background: 'rgba(59, 130, 246, 0.1)',
                color: 'var(--accent-color)',
                fontSize: '0.75rem',
                fontWeight: 600,
                marginBottom: '0.75rem'
              }}
            >
              <Wallet size={14} />
              Zero-Based Salary Budget
            </div>
            <h3 style={{ fontSize: '1.3rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.4rem' }}>
              Set your Monthly In-Hand Salary
            </h3>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', lineHeight: 1.5 }}>
              Every rupee gets a job. Enter your monthly take-home salary to automatically calculate realistic category limits—and keep your total budget strictly capped when you rebalance.
            </p>
          </div>

          <form
            onSubmit={handleSaveSalary}
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '0.75rem',
              minWidth: '300px',
              flex: '0 1 360px'
            }}
          >
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <div style={{ position: 'relative', flex: 1 }}>
                <span
                  style={{
                    position: 'absolute',
                    left: '0.85rem',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: 'var(--text-secondary)',
                    fontWeight: 600
                  }}
                >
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
                    padding: '0.75rem 0.75rem 0.75rem 1.85rem',
                    borderRadius: '8px',
                    border: '1px solid var(--border-color)',
                    fontSize: '1rem',
                    fontWeight: 600,
                    color: 'var(--text-primary)',
                    background: '#ffffff',
                    outline: 'none'
                  }}
                />
              </div>
              <button
                type="submit"
                className="btn"
                disabled={!salaryInput || parseFloat(salaryInput) <= 0}
                style={{
                  whiteSpace: 'nowrap',
                  opacity: !salaryInput || parseFloat(salaryInput) <= 0 ? 0.5 : 1
                }}
              >
                <Sparkles size={16} />
                Build Budget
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
                  border: '1px dashed var(--accent-color)',
                  color: 'var(--accent-color)',
                  padding: '0.5rem 0.75rem',
                  borderRadius: '8px',
                  fontSize: '0.82rem',
                  fontWeight: 500,
                  cursor: 'pointer',
                  textAlign: 'center'
                }}
              >
                Use detected statement income: <strong>{formatINR(detectedIncome)}</strong>
              </button>
            )}
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="glass-panel" style={{ padding: '1.75rem', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      {/* Top Header */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          gap: '1rem'
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <h3 style={{ fontSize: '1.2rem', fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>
              Salary Budget Planner
            </h3>
            <span
              style={{
                fontSize: '0.72rem',
                fontWeight: 600,
                padding: '0.2rem 0.55rem',
                borderRadius: '999px',
                background: 'rgba(59, 130, 246, 0.1)',
                color: 'var(--accent-color)'
              }}
            >
              Zero-Based
            </span>
          </div>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', marginTop: '0.25rem' }}>
            Fixed to your monthly in-hand salary. Increasing any category rebalances from another so you never exceed your income.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={handleAutoAllocate}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              padding: '0.5rem 0.85rem',
              borderRadius: '8px',
              border: '1px solid var(--border-color)',
              background: 'var(--bg-primary)',
              color: 'var(--text-primary)',
              fontSize: '0.82rem',
              fontWeight: 500,
              cursor: 'pointer'
            }}
            title="Recalculate smart category limits based on your in-hand salary (20% savings + weighted expenses)"
          >
            <RotateCcw size={14} />
            Auto-Split Salary
          </button>
        </div>
      </div>

      {/* Toast Notification */}
      {toast && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            padding: '0.65rem 1rem',
            borderRadius: '8px',
            background: 'rgba(16, 185, 129, 0.1)',
            border: '1px solid rgba(16, 185, 129, 0.3)',
            color: '#047857',
            fontSize: '0.85rem',
            fontWeight: 500
          }}
        >
          <CheckCircle2 size={16} />
          <span>{toast}</span>
        </div>
      )}

      {/* 4 Summary Metrics Strip (Monarch Money style) */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: '1rem'
        }}
      >
        {/* In-Hand Salary */}
        <div
          style={{
            padding: '1rem 1.15rem',
            borderRadius: '10px',
            background: 'var(--bg-primary)',
            border: '1px solid var(--border-color)'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              In-Hand Salary
            </span>
            {!editingSalary && (
              <button
                type="button"
                onClick={() => {
                  setSalaryInput(inHandSalary.toString());
                  setEditingSalary(true);
                }}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--accent-color)',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.2rem',
                  fontSize: '0.75rem',
                  fontWeight: 600
                }}
              >
                <Pencil size={12} />
                Edit
              </button>
            )}
          </div>
          {editingSalary ? (
            <form onSubmit={handleSaveSalary} style={{ display: 'flex', gap: '0.35rem', alignItems: 'center' }}>
              <input
                type="number"
                min="1000"
                step="500"
                value={salaryInput}
                onChange={(e) => setSalaryInput(e.target.value)}
                autoFocus
                style={{
                  width: '100%',
                  padding: '0.35rem 0.5rem',
                  borderRadius: '6px',
                  border: '1px solid var(--accent-color)',
                  fontSize: '0.95rem',
                  fontWeight: 700,
                  outline: 'none'
                }}
              />
              <button
                type="submit"
                style={{ background: 'var(--success-color)', color: '#fff', border: 'none', borderRadius: '6px', padding: '0.35rem', cursor: 'pointer', display: 'flex' }}
              >
                <Check size={15} />
              </button>
              <button
                type="button"
                onClick={() => setEditingSalary(false)}
                style={{ background: 'var(--text-secondary)', color: '#fff', border: 'none', borderRadius: '6px', padding: '0.35rem', cursor: 'pointer', display: 'flex' }}
              >
                <X size={15} />
              </button>
            </form>
          ) : (
            <div style={{ fontSize: '1.35rem', fontWeight: 700, color: 'var(--text-primary)' }}>
              {formatINR(inHandSalary)}
            </div>
          )}
        </div>

        {/* Allocated */}
        <div
          style={{
            padding: '1rem 1.15rem',
            borderRadius: '10px',
            background: 'var(--bg-primary)',
            border: '1px solid var(--border-color)'
          }}
        >
          <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '0.35rem' }}>
            Budgeted
          </div>
          <div style={{ fontSize: '1.35rem', fontWeight: 700, color: overAllocated > 0 ? 'var(--danger-color)' : 'var(--accent-color)' }}>
            {formatINR(totalAllocated)}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.15rem' }}>
            {inHandSalary > 0 ? Math.round((totalAllocated / inHandSalary) * 100) : 0}% of salary
          </div>
        </div>

        {/* Ready to Assign / Unallocated */}
        <div
          style={{
            padding: '1rem 1.15rem',
            borderRadius: '10px',
            background: overAllocated > 0
              ? 'rgba(239, 68, 68, 0.08)'
              : unallocated === 0
              ? 'rgba(16, 185, 129, 0.08)'
              : 'rgba(59, 130, 246, 0.06)',
            border: `1px solid ${
              overAllocated > 0
                ? 'rgba(239, 68, 68, 0.3)'
                : unallocated === 0
                ? 'rgba(16, 185, 129, 0.3)'
                : 'rgba(59, 130, 246, 0.25)'
            }`
          }}
        >
          <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '0.35rem' }}>
            {overAllocated > 0 ? 'Over-Allocated' : 'Ready to Assign'}
          </div>
          <div
            style={{
              fontSize: '1.35rem',
              fontWeight: 700,
              color: overAllocated > 0 ? 'var(--danger-color)' : unallocated === 0 ? '#059669' : 'var(--accent-color)'
            }}
          >
            {overAllocated > 0 ? `-${formatINR(overAllocated)}` : formatINR(unallocated)}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.15rem' }}>
            {overAllocated > 0
              ? 'Reduce a category or click Auto-Split'
              : unallocated === 0
              ? '100% of salary assigned'
              : 'Available to assign'}
          </div>
        </div>

        {/* Total Spent vs Salary */}
        <div
          style={{
            padding: '1rem 1.15rem',
            borderRadius: '10px',
            background: 'var(--bg-primary)',
            border: '1px solid var(--border-color)'
          }}
        >
          <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '0.35rem' }}>
            Spent So Far
          </div>
          <div
            style={{
              fontSize: '1.35rem',
              fontWeight: 700,
              color: totalSpent > inHandSalary ? 'var(--danger-color)' : 'var(--text-primary)'
            }}
          >
            {formatINR(totalSpent)}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.15rem' }}>
            {inHandSalary > 0
              ? `${Math.max(0, inHandSalary - totalSpent) > 0 ? `${formatINR(inHandSalary - totalSpent)} left of salary` : `Exceeded salary by ${formatINR(totalSpent - inHandSalary)}`}`
              : ''}
          </div>
        </div>
      </div>

      {/* Segmented Salary Allocation Bar */}
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', color: 'var(--text-secondary)', marginBottom: '0.45rem' }}>
          <span style={{ fontWeight: 600 }}>Salary Allocation Breakdown</span>
          <span>{formatINR(totalAllocated)} / {formatINR(inHandSalary)}</span>
        </div>
        <div
          style={{
            height: '12px',
            width: '100%',
            background: 'var(--bg-secondary)',
            borderRadius: '999px',
            overflow: 'hidden',
            display: 'flex',
            gap: '2px'
          }}
        >
          {rows
            .filter((r) => r.budget > 0)
            .map((r) => {
              const denom = Math.max(inHandSalary, totalAllocated, 1);
              const widthPct = (r.budget / denom) * 100;
              return (
                <div
                  key={r.name}
                  title={`${r.name}: ${formatINR(r.budget)} (${Math.round((r.budget / inHandSalary) * 100)}%)`}
                  style={{
                    width: `${widthPct}%`,
                    background: r.color,
                    height: '100%',
                    transition: 'width 0.3s ease'
                  }}
                />
              );
            })}
        </div>
      </div>

      {/* Category Rows (YNAB / Monarch Money Progress-Bar List) */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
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
          const clampedBarWidth = Math.min(100, Math.max(0, row.pct));
          const salarySharePct =
            inHandSalary > 0 ? Math.round((row.budget / inHandSalary) * 100) : 0;

          return (
            <div
              key={row.name}
              style={{
                padding: '0.9rem 1.1rem',
                borderRadius: '10px',
                border: `1px solid ${isOver ? 'rgba(239, 68, 68, 0.3)' : 'var(--border-color)'}`,
                background: isOver ? 'rgba(239, 68, 68, 0.025)' : '#ffffff',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.55rem'
              }}
            >
              {/* Row Top Line */}
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '0.75rem'
                }}
              >
                {/* Category Name + Share Badge */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', minWidth: '160px' }}>
                  {row.isSavings ? (
                    <PiggyBank size={16} color="#10b981" />
                  ) : (
                    <span
                      style={{
                        width: '10px',
                        height: '10px',
                        borderRadius: '50%',
                        background: row.color,
                        flexShrink: 0
                      }}
                    />
                  )}
                  <span style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.95rem' }}>
                    {row.name}
                  </span>
                  <span
                    style={{
                      fontSize: '0.72rem',
                      color: 'var(--text-secondary)',
                      background: 'var(--bg-secondary)',
                      padding: '0.1rem 0.45rem',
                      borderRadius: '999px',
                      fontWeight: 500
                    }}
                  >
                    {salarySharePct}%
                  </span>
                </div>

                {/* Right Controls: Spent | Budget (Editable + Nudge) | Remaining */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '1.25rem',
                    flexWrap: 'wrap',
                    marginLeft: 'auto'
                  }}
                >
                  {!row.isSavings && (
                    <div style={{ textAlign: 'right', minWidth: '80px' }}>
                      <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
                        Spent
                      </div>
                      <div style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.9rem' }}>
                        {formatINR(row.spent)}
                      </div>
                    </div>
                  )}

                  {/* Budget Editor */}
                  <div style={{ textAlign: 'right', minWidth: '150px' }}>
                    <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', textTransform: 'uppercase', marginBottom: '0.1rem' }}>
                      {row.isSavings ? 'Target Saved' : 'Budget'}
                    </div>
                    {isEditing ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          const val = parseFloat(editValue);
                          requestBudgetChange(row.name, isNaN(val) ? 0 : val);
                        }}
                        style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '0.25rem' }}
                      >
                        <input
                          type="number"
                          min="0"
                          step="100"
                          value={editValue}
                          onChange={(e) => setEditValue(e.target.value)}
                          autoFocus
                          style={{
                            width: '86px',
                            padding: '0.2rem 0.4rem',
                            borderRadius: '6px',
                            border: '1px solid var(--accent-color)',
                            fontSize: '0.85rem',
                            fontWeight: 600,
                            textAlign: 'right',
                            outline: 'none'
                          }}
                        />
                        <button
                          type="submit"
                          style={{ background: 'var(--success-color)', color: '#fff', border: 'none', borderRadius: '5px', padding: '0.25rem', cursor: 'pointer', display: 'flex' }}
                          title="Save"
                        >
                          <Check size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingCategory(null)}
                          style={{ background: 'var(--text-secondary)', color: '#fff', border: 'none', borderRadius: '5px', padding: '0.25rem', cursor: 'pointer', display: 'flex' }}
                          title="Cancel"
                        >
                          <X size={14} />
                        </button>
                      </form>
                    ) : (
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '0.35rem' }}>
                        <button
                          type="button"
                          onClick={() => requestBudgetChange(row.name, Math.max(0, row.budget - 500))}
                          disabled={row.budget <= 0}
                          title="Decrease by ₹500"
                          style={{
                            width: '22px',
                            height: '22px',
                            borderRadius: '6px',
                            border: '1px solid var(--border-color)',
                            background: 'var(--bg-primary)',
                            color: 'var(--text-secondary)',
                            cursor: row.budget > 0 ? 'pointer' : 'not-allowed',
                            opacity: row.budget > 0 ? 1 : 0.4,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center'
                          }}
                        >
                          <Minus size={12} />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCategory(row.name);
                            setEditValue(row.budget.toString());
                          }}
                          title="Click to edit exact budget"
                          style={{
                            background: 'transparent',
                            border: 'none',
                            padding: '0.1rem 0.25rem',
                            cursor: 'pointer',
                            fontWeight: 700,
                            fontSize: '0.92rem',
                            color: 'var(--text-primary)',
                            borderBottom: '1px dashed var(--border-color)'
                          }}
                        >
                          {formatINR(row.budget)}
                        </button>
                        <button
                          type="button"
                          onClick={() => requestBudgetChange(row.name, row.budget + 500)}
                          title="Increase by ₹500 (will rebalance)"
                          style={{
                            width: '22px',
                            height: '22px',
                            borderRadius: '6px',
                            border: '1px solid var(--border-color)',
                            background: 'var(--bg-primary)',
                            color: 'var(--accent-color)',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center'
                          }}
                        >
                          <Plus size={12} />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Remaining / Status Pill */}
                  <div style={{ textAlign: 'right', minWidth: '105px' }}>
                    {row.isSavings ? (
                      <span
                        style={{
                          display: 'inline-block',
                          padding: '0.25rem 0.6rem',
                          borderRadius: '999px',
                          fontSize: '0.76rem',
                          fontWeight: 600,
                          background: 'rgba(16, 185, 129, 0.12)',
                          color: '#047857'
                        }}
                      >
                        Savings Goal
                      </span>
                    ) : (
                      <span
                        style={{
                          display: 'inline-block',
                          padding: '0.25rem 0.6rem',
                          borderRadius: '999px',
                          fontSize: '0.76rem',
                          fontWeight: 600,
                          background: isOver
                            ? 'rgba(239, 68, 68, 0.12)'
                            : isNear
                            ? 'rgba(245, 158, 11, 0.15)'
                            : 'rgba(16, 185, 129, 0.12)',
                          color: isOver ? '#b91c1c' : isNear ? '#b45309' : '#047857'
                        }}
                      >
                        {isOver
                          ? `${formatINR(Math.abs(row.remaining))} over`
                          : `${formatINR(row.remaining)} left`}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Progress Bar */}
              {!row.isSavings && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  <div
                    style={{
                      flex: 1,
                      height: '8px',
                      background: 'var(--bg-secondary)',
                      borderRadius: '999px',
                      overflow: 'hidden'
                    }}
                  >
                    <div
                      style={{
                        width: `${clampedBarWidth}%`,
                        height: '100%',
                        background: barColor,
                        borderRadius: '999px',
                        transition: 'width 0.3s ease'
                      }}
                    />
                  </div>
                  <span
                    style={{
                      fontSize: '0.74rem',
                      fontWeight: 600,
                      color: isOver ? 'var(--danger-color)' : 'var(--text-secondary)',
                      minWidth: '38px',
                      textAlign: 'right'
                    }}
                  >
                    {row.budget > 0 ? `${Math.round(row.pct)}%` : '—'}
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Zero-Based Rebalance Modal */}
      {rebalance && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.55)',
            backdropFilter: 'blur(3px)',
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
              maxWidth: '540px',
              maxHeight: '85vh',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
              background: '#ffffff'
            }}
          >
            {/* Modal Header */}
            <div
              style={{
                padding: '1.25rem 1.5rem',
                borderBottom: '1px solid var(--border-color)',
                display: 'flex',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                gap: '1rem'
              }}
            >
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--accent-color)', fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.25rem' }}>
                  <ArrowRightLeft size={15} />
                  Rebalance Fixed Salary Budget
                </div>
                <h4 style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>
                  Add {formatINR(rebalance.increaseAmount)} to {rebalance.targetCategory}
                </h4>
                <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
                  {formatINR(rebalance.currentBudget)} → <strong>{formatINR(rebalance.proposedBudget)}</strong>. Choose where to deduct{' '}
                  <strong>{formatINR(rebalance.increaseAmount)}</strong> to stay within your {formatINR(inHandSalary)} salary.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRebalance(null)}
                style={{ background: 'transparent', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', padding: '0.25rem' }}
              >
                <X size={20} />
              </button>
            </div>

            {/* Balance Status Bar */}
            <div
              style={{
                padding: '0.75rem 1.5rem',
                background: remainingToDeduct === 0 ? 'rgba(16, 185, 129, 0.1)' : 'rgba(245, 158, 11, 0.1)',
                borderBottom: '1px solid var(--border-color)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                fontSize: '0.85rem',
                fontWeight: 600,
                color: remainingToDeduct === 0 ? '#047857' : '#b45309'
              }}
            >
              <span>
                {remainingToDeduct === 0
                  ? 'Balanced! Ready to apply.'
                  : remainingToDeduct > 0
                  ? `Select ${formatINR(remainingToDeduct)} more to deduct`
                  : `Deducted ${formatINR(Math.abs(remainingToDeduct))} too much`}
              </span>
              <span>
                {formatINR(totalDeducted)} / {formatINR(rebalance.increaseAmount)}
              </span>
            </div>

            {/* Source Categories List */}
            <div style={{ padding: '1rem 1.5rem', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
              {/* Unallocated Salary Source (if any) */}
              {unallocated > 0 && (
                <div
                  style={{
                    padding: '0.75rem 0.9rem',
                    borderRadius: '8px',
                    border: '1px solid rgba(59, 130, 246, 0.3)',
                    background: 'rgba(59, 130, 246, 0.04)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '0.75rem'
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600, color: 'var(--accent-color)', fontSize: '0.9rem' }}>
                      Ready to Assign (Unallocated)
                    </div>
                    <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                      Available: {formatINR(unallocated)}
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    {remainingToDeduct > 0 && (deductions['__UNALLOCATED__'] || 0) < unallocated && (
                      <button
                        type="button"
                        onClick={() => quickDeductRemaining('__UNALLOCATED__', unallocated)}
                        style={{
                          padding: '0.25rem 0.55rem',
                          borderRadius: '6px',
                          border: '1px solid var(--accent-color)',
                          background: '#ffffff',
                          color: 'var(--accent-color)',
                          fontSize: '0.75rem',
                          fontWeight: 600,
                          cursor: 'pointer'
                        }}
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
                      onChange={(e) =>
                        setDeductionForSource('__UNALLOCATED__', parseFloat(e.target.value), unallocated)
                      }
                      style={{
                        width: '88px',
                        padding: '0.35rem 0.5rem',
                        borderRadius: '6px',
                        border: '1px solid var(--border-color)',
                        textAlign: 'right',
                        fontWeight: 600,
                        fontSize: '0.85rem'
                      }}
                    />
                  </div>
                </div>
              )}

              {/* Other Categories */}
              {rows
                .filter((r) => r.name !== rebalance.targetCategory && r.budget > 0)
                .map((r) => {
                  const deductedVal = deductions[r.name] || 0;
                  const newBudgetAfter = r.budget - deductedVal;
                  const wouldBeUnderSpent = !r.isSavings && newBudgetAfter < r.spent;
                  const canAddMore = remainingToDeduct > 0 && deductedVal < r.budget;

                  return (
                    <div
                      key={r.name}
                      style={{
                        padding: '0.75rem 0.9rem',
                        borderRadius: '8px',
                        border: `1px solid ${deductedVal > 0 ? 'var(--accent-color)' : 'var(--border-color)'}`,
                        background: deductedVal > 0 ? 'rgba(59, 130, 246, 0.03)' : '#ffffff',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '0.35rem'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem' }}>
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                            <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: r.color }} />
                            <span style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.9rem' }}>
                              {r.name}
                            </span>
                          </div>
                          <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', marginTop: '0.1rem' }}>
                            Budget: {formatINR(r.budget)}
                            {!r.isSavings && ` • Spent: ${formatINR(r.spent)}`}
                            {deductedVal > 0 && (
                              <strong style={{ color: 'var(--text-primary)' }}>
                                {' '}
                                → {formatINR(newBudgetAfter)}
                              </strong>
                            )}
                          </div>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                          {canAddMore && (
                            <button
                              type="button"
                              onClick={() => quickDeductRemaining(r.name, r.budget)}
                              style={{
                                padding: '0.25rem 0.55rem',
                                borderRadius: '6px',
                                border: '1px solid var(--border-color)',
                                background: 'var(--bg-primary)',
                                color: 'var(--text-primary)',
                                fontSize: '0.75rem',
                                fontWeight: 600,
                                cursor: 'pointer',
                                whiteSpace: 'nowrap'
                              }}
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
                            onChange={(e) =>
                              setDeductionForSource(r.name, parseFloat(e.target.value), r.budget)
                            }
                            style={{
                              width: '88px',
                              padding: '0.35rem 0.5rem',
                              borderRadius: '6px',
                              border: '1px solid var(--border-color)',
                              textAlign: 'right',
                              fontWeight: 600,
                              fontSize: '0.85rem'
                            }}
                          />
                        </div>
                      </div>

                      {wouldBeUnderSpent && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.74rem', color: '#b45309' }}>
                          <AlertTriangle size={13} />
                          <span>New limit ({formatINR(newBudgetAfter)}) is below already-spent ({formatINR(r.spent)})</span>
                        </div>
                      )}
                    </div>
                  );
                })}
            </div>

            {/* Modal Footer */}
            <div
              style={{
                padding: '1rem 1.5rem',
                borderTop: '1px solid var(--border-color)',
                display: 'flex',
                justifyContent: 'flex-end',
                gap: '0.75rem',
                background: 'var(--bg-primary)'
              }}
            >
              <button
                type="button"
                onClick={() => setRebalance(null)}
                style={{
                  padding: '0.6rem 1.1rem',
                  borderRadius: '8px',
                  border: '1px solid var(--border-color)',
                  background: '#ffffff',
                  color: 'var(--text-primary)',
                  fontWeight: 500,
                  cursor: 'pointer'
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn"
                disabled={remainingToDeduct !== 0}
                onClick={handleConfirmRebalance}
                style={{
                  opacity: remainingToDeduct !== 0 ? 0.5 : 1,
                  cursor: remainingToDeduct !== 0 ? 'not-allowed' : 'pointer'
                }}
              >
                <Check size={16} />
                Confirm & Rebalance
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
