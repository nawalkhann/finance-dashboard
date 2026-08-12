"use client";

import { useCallback, useEffect, useState } from "react";
import { usePlaidLink, type PlaidLinkOnExit } from "react-plaid-link";
import { useRouter } from "next/navigation";

export default function LinkAccountButton() {
  const [linkToken, setLinkToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  // Fetch a fresh link token as soon as the button mounts, so it's
  // ready the instant the user clicks "Connect a bank."
  useEffect(() => {
    fetch("/api/plaid/create-link-token", { method: "POST" })
      .then((res) => {
        if (!res.ok) throw new Error("Failed to prepare link token");
        return res.json();
      })
      .then((data) => setLinkToken(data.linkToken))
      .catch((err) => {
        console.error("Failed to get link token:", err);
        setError("Couldn't start the bank connection — try refreshing the page.");
      });
  }, []);

  const onSuccess = useCallback(
    async (publicToken: string | null) => {
      if (!publicToken) return;
      setLoading(true);
      setError(null);
      try {
        const exchangeRes = await fetch("/api/plaid/exchange-token", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ publicToken }),
        });
        if (!exchangeRes.ok) throw new Error("Failed to link account");

        // Kick off an initial transaction sync right after linking, so
        // the dashboard isn't empty when the user lands on it. A sync
        // failure here isn't fatal — the account is already linked and
        // will pick up transactions on the next sync — so it's logged
        // rather than surfaced as a hard error.
        const syncRes = await fetch("/api/plaid/sync-transactions", { method: "POST" });
        if (!syncRes.ok) console.error("Initial transaction sync failed after linking");

        router.refresh();
      } catch (err) {
        console.error("Failed to complete account link:", err);
        setError("Something went wrong linking that account — please try again.");
      } finally {
        setLoading(false);
      }
    },
    [router]
  );

  // Fires if the user closes the Plaid popup early, or if Plaid itself
  // hits an error mid-flow (e.g. the sandbox credentials were rejected).
  // Without this, a failed/abandoned link just looks like nothing
  // happened, with no indication of what went wrong.
  const onExit = useCallback<PlaidLinkOnExit>((plaidError) => {
    if (plaidError) {
      console.error("Plaid Link exited with error:", plaidError);
      setError("The bank connection didn't complete — please try again.");
    }
  }, []);

  const { open, ready } = usePlaidLink({
    token: linkToken,
    onSuccess,
    onExit,
  });

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        onClick={() => open()}
        disabled={!ready || loading}
        className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-accent-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
      >
        {loading ? "Linking..." : "Connect a bank account"}
      </button>
      {error && <p className="max-w-56 text-right text-xs text-expense">{error}</p>}
    </div>
  );
}
