"use client";

import { useCallback, useEffect, useState } from "react";
import { usePlaidLink } from "react-plaid-link";
import { useRouter } from "next/navigation";

export default function LinkAccountButton() {
  const [linkToken, setLinkToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  // Fetch a fresh link token as soon as the button mounts, so it's
  // ready the instant the user clicks "Connect a bank."
  useEffect(() => {
    fetch("/api/plaid/create-link-token", { method: "POST" })
      .then((res) => res.json())
      .then((data) => setLinkToken(data.linkToken))
      .catch((err) => console.error("Failed to get link token:", err));
  }, []);

  const onSuccess = useCallback(
    async (publicToken: string | null) => {
      if (!publicToken) return;
      setLoading(true);
      try {
        await fetch("/api/plaid/exchange-token", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ publicToken }),
        });
        // Kick off an initial transaction sync right after linking,
        // so the dashboard isn't empty when the user lands on it.
        await fetch("/api/plaid/sync-transactions", { method: "POST" });
        router.refresh();
      } catch (err) {
        console.error("Failed to complete account link:", err);
      } finally {
        setLoading(false);
      }
    },
    [router]
  );

  const { open, ready } = usePlaidLink({
    token: linkToken,
    onSuccess,
  });

  return (
    <button
      onClick={() => open()}
      disabled={!ready || loading}
      className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-accent-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
    >
      {loading ? "Linking..." : "Connect a bank account"}
    </button>
  );
}
