"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function SyncButton() {
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  async function handleSync() {
    setSyncing(true);
    setError(null);
    try {
      const res = await fetch("/api/plaid/sync-transactions", { method: "POST" });
      if (!res.ok) throw new Error("Sync request failed");
      router.refresh();
    } catch (err) {
      console.error("Failed to sync transactions:", err);
      setError("Couldn't sync right now — try again in a moment.");
    } finally {
      setSyncing(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        onClick={handleSync}
        disabled={syncing}
        className="rounded-lg border border-border px-4 py-2 text-sm font-medium transition-colors hover:bg-surface-hover disabled:opacity-50"
      >
        {syncing ? "Syncing..." : "Sync now"}
      </button>
      {error && <p className="text-xs text-expense">{error}</p>}
    </div>
  );
}
