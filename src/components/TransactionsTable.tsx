"use client";

import { useEffect, useState } from "react";

type Transaction = {
  id: string;
  merchantName: string | null;
  description: string;
  amount: number;
  date: string;
  category: string | null;
  accountName: string;
};

type ApiResponse = {
  transactions: Transaction[];
  total: number;
  totalPages: number;
  categories: string[];
};

const SORT_OPTIONS = [
  { value: "date_desc", label: "Newest first" },
  { value: "date_asc", label: "Oldest first" },
  { value: "amount_desc", label: "Amount: high to low" },
  { value: "amount_asc", label: "Amount: low to high" },
];

function formatCategory(category: string | null) {
  return (category ?? "Uncategorized").replaceAll("_", " ").toLowerCase();
}

export default function TransactionsTable() {
  const [data, setData] = useState<ApiResponse | null>(null);
  const [loading, setLoading] = useState(true);

  // Raw input value vs. the debounced value actually sent to the API —
  // otherwise every keystroke would fire a new request.
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [sort, setSort] = useState("date_desc");
  const [page, setPage] = useState(1);

  useEffect(() => {
    const timeout = setTimeout(() => setSearch(searchInput), 350);
    return () => clearTimeout(timeout);
  }, [searchInput]);

  // Single effect owns the actual data fetch, keyed off every filter —
  // this is a subscription to an external system (the API), which is
  // exactly what effects are for.
  useEffect(() => {
    let cancelled = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);

    const params = new URLSearchParams({
      sort,
      page: String(page),
      ...(search ? { search } : {}),
      ...(category ? { category } : {}),
    });

    fetch(`/api/transactions?${params}`)
      .then((res) => res.json())
      .then((json: ApiResponse) => {
        if (!cancelled) setData(json);
      })
      .catch((err) => console.error("Failed to fetch transactions:", err))
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [search, category, sort, page]);

  // Changing a filter should snap back to page 1 — done inline in each
  // handler rather than in a separate effect, so it's one state update
  // per user action instead of a cascading render.
  function handleSearchChange(value: string) {
    setSearchInput(value);
    setPage(1);
  }
  function handleCategoryChange(value: string) {
    setCategory(value);
    setPage(1);
  }
  function handleSortChange(value: string) {
    setSort(value);
    setPage(1);
  }

  return (
    <div>
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <input
          type="text"
          placeholder="Search merchant or description..."
          value={searchInput}
          onChange={(e) => handleSearchChange(e.target.value)}
          className="flex-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-accent"
        />
        <select
          value={category}
          onChange={(e) => handleCategoryChange(e.target.value)}
          className="rounded-lg border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-accent"
        >
          <option value="">All categories</option>
          {data?.categories.map((c) => (
            <option key={c} value={c}>
              {formatCategory(c)}
            </option>
          ))}
        </select>
        <select
          value={sort}
          onChange={(e) => handleSortChange(e.target.value)}
          className="rounded-lg border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-accent"
        >
          {SORT_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      <div className="overflow-hidden rounded-xl border border-border bg-surface">
        {loading && !data ? (
          <p className="px-4 py-8 text-center text-sm text-muted">Loading...</p>
        ) : !data || data.transactions.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-muted">
            No transactions match your filters.
          </p>
        ) : (
          <div className="divide-y divide-border">
            {data.transactions.map((txn) => {
              const isIncome = txn.amount <= 0;
              return (
                <div key={txn.id} className="flex items-center justify-between gap-4 px-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{txn.merchantName ?? txn.description}</p>
                    <p className="mt-0.5 truncate text-sm text-muted">
                      {txn.accountName} &middot; {formatCategory(txn.category)}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p
                      className={`font-mono tabular-nums ${
                        isIncome ? "text-positive" : "text-negative"
                      }`}
                    >
                      {isIncome ? "+" : "-"}${Math.abs(txn.amount).toFixed(2)}
                    </p>
                    <p className="mt-0.5 text-sm text-muted">
                      {new Date(txn.date).toLocaleDateString()}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {data && data.totalPages > 1 && (
        <div className="mt-4 flex items-center justify-between text-sm">
          <button
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page === 1}
            className="rounded-lg border border-border px-3 py-1.5 transition-colors hover:bg-surface-hover disabled:opacity-40"
          >
            Previous
          </button>
          <span className="text-muted">
            Page {page} of {data.totalPages} &middot; {data.total} transactions
          </span>
          <button
            onClick={() => setPage((p) => Math.min(data.totalPages, p + 1))}
            disabled={page === data.totalPages}
            className="rounded-lg border border-border px-3 py-1.5 transition-colors hover:bg-surface-hover disabled:opacity-40"
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
