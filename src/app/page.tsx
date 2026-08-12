import { SignInButton, SignUpButton, Show } from "@clerk/nextjs";
import Link from "next/link";

const FEATURES = [
  "Link real (or sandbox) bank accounts via Plaid",
  "Spending charts, budgets, and recurring-payment detection",
  "Rule-based insights — no AI, just SQL doing the work",
];

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 px-6 py-16 text-center">
      <h1 className="text-3xl font-semibold tracking-tight">Finance Dashboard</h1>
      <p className="max-w-md text-muted">
        Connect your accounts and see where your money actually goes.
      </p>

      <ul className="flex max-w-sm flex-col gap-2 text-left text-sm text-muted">
        {FEATURES.map((feature) => (
          <li key={feature} className="flex gap-2">
            <span className="text-accent">&bull;</span>
            {feature}
          </li>
        ))}
      </ul>

      <Show when="signed-out">
        <div className="flex gap-3">
          <SignInButton mode="modal">
            <button className="rounded-lg border border-border px-4 py-2 text-sm font-medium transition-colors hover:bg-surface-hover">
              Sign in
            </button>
          </SignInButton>
          <SignUpButton mode="modal">
            <button className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-accent-foreground transition-opacity hover:opacity-90">
              Sign up
            </button>
          </SignUpButton>
        </div>
      </Show>

      <Show when="signed-in">
        <Link
          href="/dashboard"
          className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-accent-foreground transition-opacity hover:opacity-90"
        >
          Go to dashboard
        </Link>
      </Show>

      <p className="max-w-sm text-xs text-muted">
        Trying this out? Sign up, then on the dashboard click &quot;Connect a bank
        account,&quot; search for <strong>Platypus Bank</strong>, and log in with
        username <strong>user_good</strong> / password <strong>pass_good</strong> — this
        is Plaid&apos;s sandbox, no real bank details are used anywhere in this demo.
      </p>
    </main>
  );
}
