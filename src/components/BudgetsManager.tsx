"use client";

import { useEffect, useState } from "react";

type Budget = {
  id: string;
  category: string;
  monthlyLimit: number;
  spent: number;
};

type ApiResponse = {
  budgets: Budget[];
  categories: string[];
};

function formatCategory(category: string) {
  return category.replaceAll("_", " ").toLowerCase();
}

function barColor(pct: number) {
  if (pct >= 100) return "bg-expense";
  if (pct >= 80) return "bg-[color-mix(in_srgb,var(--expense)_60%,var(--positive)_40%)]";
  return "bg-positive";
}

export default function BudgetsManager() {
  const [data, setData] = useState<ApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState("");
  const [limit, setLimit] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    try {
      const res = await fetch("/api/budgets");
      const json: ApiResponse = await res.json();
      setData(json);
    } catch (err) {
      console.error("Failed to load budgets:", err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const parsedLimit = Number(limit);
    if (!category || !parsedLimit || parsedLimit <= 0) {
      setError("Pick a category and enter a limit greater than $0.");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/budgets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ category, monthlyLimit: parsedLimit }),
      });
      if (!res.ok) throw new Error("Request failed");
      setCategory("");
      setLimit("");
      await load();
    } catch (err) {
      console.error("Failed to save budget:", err);
      setError("Couldn't save that budget — try again.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    try {
      await fetch("/api/budgets", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      await load();
    } catch (err) {
      console.error("Failed to delete budget:", err);
    }
  }

  // Categories that already have a budget shouldn't clutter the
  // "add a budget" dropdown — you'd edit the existing one instead by
  // resubmitting the same category with a new limit.
  const budgetedCategories = new Set(data?.budgets.map((b) => b.category) ?? []);
  const availableCategories = (data?.categories ?? []).filter((c) => !budgetedCategories.has(c));

  return (
    <div>
      <form
        onSubmit={handleSubmit}
        className="mb-6 flex flex-col gap-3 rounded-xl border border-border bg-surface p-4 sm:flex-row sm:items-end"
      >
        <div className="flex-1">
          <label className="mb-1 block text-xs text-muted">Category</label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-accent"
          >
            <option value="">Select a category...</option>
            {availableCategories.map((c) => (
              <option key={c} value={c}>
                {formatCategory(c)}
              </option>
            ))}
          </select>
        </div>
        <div className="sm:w-40">
          <label className="mb-1 block text-xs text-muted">Monthly limit ($)</label>
          <input
            type="number"
            min="1"
            step="1"
            value={limit}
            onChange={(e) => setLimit(e.target.value)}
            placeholder="300"
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-accent"
          />
        </div>
        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-accent-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          {saving ? "Saving..." : "Add budget"}
        </button>
      </form>
      {error && <p className="mb-4 text-sm text-expense">{error}</p>}

      {loading && !data ? (
        <p className="text-sm text-muted">Loading...</p>
      ) : !data || data.budgets.length === 0 ? (
        <p className="text-sm text-muted">
          No budgets set yet. Pick a category above to start tracking one.
        </p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {data.budgets.map((budget) => {
            const pct = Math.min(100, (budget.spent / budget.monthlyLimit) * 100);
            const overBudget = budget.spent > budget.monthlyLimit;
            return (
              <div key={budget.id} className="rounded-xl border border-border bg-surface p-4">
                <div className="mb-2 flex items-center justify-between">
                  <p className="font-medium">{formatCategory(budget.category)}</p>
                  <button
                    onClick={() => handleDelete(budget.id)}
                    className="text-xs text-muted transition-colors hover:text-expense"
                  >
                    Remove
                  </button>
                </div>
                <div className="mb-1.5 h-2 overflow-hidden rounded-full bg-border">
                  <div
                    className={`h-full rounded-full transition-all ${barColor(pct)}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <p className="font-mono text-sm tabular-nums text-muted">
                  ${budget.spent.toFixed(2)} of ${budget.monthlyLimit.toFixed(2)}
                  {overBudget && (
                    <span className="ml-1 text-expense">
                      &middot; ${(budget.spent - budget.monthlyLimit).toFixed(2)} over
                    </span>
                  )}
                  {!overBudget && pct >= 80 && (
                    <span className="ml-1 text-expense">&middot; {pct.toFixed(0)}% used</span>
                  )}
                </p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
