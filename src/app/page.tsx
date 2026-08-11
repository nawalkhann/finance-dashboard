import { SignInButton, SignUpButton, Show } from "@clerk/nextjs";
import Link from "next/link";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 px-6 text-center">
      <h1 className="text-3xl font-semibold tracking-tight">Finance Dashboard</h1>
      <p className="max-w-md text-muted">
        Connect your accounts and see where your money actually goes.
      </p>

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
    </main>
  );
}
