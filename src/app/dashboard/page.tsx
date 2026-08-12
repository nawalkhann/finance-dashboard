import { auth } from "@clerk/nextjs/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import LinkAccountButton from "@/components/LinkAccountButton";
import AppNav from "@/components/AppNav";
import { CategoryBreakdownChart, MonthlyTrendChart } from "@/components/DashboardCharts";
import InsightCards from "@/components/InsightCards";
import { getInsights } from "@/lib/insights";
import { TRANSFER_CATEGORIES } from "@/lib/categories";

export default async function DashboardPage() {
  const { userId: clerkId } = await auth();

  const user = clerkId
    ? await prisma.user.findUnique({
        where: { clerkId },
        include: {
          accounts: {
            include: {
              transactions: {
                orderBy: { date: "desc" },
                take: 25, // Phase 1: just the most recent 25, pagination lives on /transactions now
              },
            },
          },
        },
      })
    : null;

  const accounts = user?.accounts ?? [];
  const allTransactions = accounts
    .flatMap((a) => a.transactions.map((t) => ({ ...t, accountName: a.accountName })))
    .sort((a, b) => b.date.getTime() - a.date.getTime())
    .slice(0, 25);

  // Plaid's accountType is "credit" or "loan" for money you owe
  // (credit cards, mortgages, student loans) and everything else
  // (checking, savings, investments) is money you actually have. A
  // flat sum of all balances is misleading — it counts a mortgage
  // balance as if it were spendable cash — so split them instead.
  const LIABILITY_TYPES = new Set(["credit", "loan"]);
  const assets = accounts
    .filter((a) => !LIABILITY_TYPES.has(a.accountType))
    .reduce((sum, a) => sum + a.currentBalance.toNumber(), 0);
  const liabilities = accounts
    .filter((a) => LIABILITY_TYPES.has(a.accountType))
    .reduce((sum, a) => sum + a.currentBalance.toNumber(), 0);
  const netWorthSplit = assets - liabilities;
  const assetAccounts = accounts.filter((a) => !LIABILITY_TYPES.has(a.accountType));
  const liabilityAccounts = accounts.filter((a) => LIABILITY_TYPES.has(a.accountType));

  // Spending by category — Plaid convention: positive amount = money
  // out, so this only sums outgoing transactions, not the whole ledger.
  const categoryBreakdown = user
    ? (
        await prisma.transaction.groupBy({
          by: ["userCategory"],
          where: {
            account: { userId: user.id },
            amount: { gt: 0 },
            userCategory: { notIn: TRANSFER_CATEGORIES },
          },
          _sum: { amount: true },
        })
      )
        .map((row) => ({
          category: row.userCategory ?? "Uncategorized",
          amount: row._sum.amount?.toNumber() ?? 0,
        }))
        .sort((a, b) => b.amount - a.amount)
        .slice(0, 8) // top 8 categories keeps the pie chart legible
    : [];

  // Monthly income vs. expenses — grouping by calendar month needs a
  // date_trunc, which groupBy can't express, so this one's raw SQL.
  const monthlyTrendRaw = user
    ? await prisma.$queryRaw<{ month: Date; income: number; expenses: number }[]>(
        Prisma.sql`
          SELECT
            date_trunc('month', t."date") AS month,
            COALESCE(SUM(CASE WHEN t."amount" < 0 THEN -t."amount" ELSE 0 END), 0)::float AS income,
            COALESCE(SUM(CASE WHEN t."amount" > 0 THEN t."amount" ELSE 0 END), 0)::float AS expenses
          FROM "transactions" t
          JOIN "accounts" a ON a.id = t."accountId"
          WHERE a."userId" = ${user.id}
            AND t."userCategory" NOT IN (${Prisma.join(TRANSFER_CATEGORIES)})
          GROUP BY month
          ORDER BY month ASC
        `
      )
    : [];

  const monthlyTrend = monthlyTrendRaw.map((row) => ({
    month: new Date(row.month).toLocaleDateString(undefined, { month: "short", year: "2-digit" }),
    income: row.income,
    expenses: row.expenses,
  }));

  const insights = user ? await getInsights(user.id) : [];

  return (
    <>
      <AppNav active="dashboard" />
      <main className="mx-auto max-w-3xl px-6 py-12">
      <div className="mb-2 flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
          {accounts.length > 0 && (
            <div className="mt-2 font-mono text-sm tabular-nums text-muted">
              <p>
                Net worth:{" "}
                <span className="font-semibold text-foreground">
                  ${netWorthSplit.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </p>
              <p className="mt-0.5 text-xs">
                Assets ${assets.toLocaleString(undefined, { maximumFractionDigits: 0 })} &middot;
                Liabilities ${liabilities.toLocaleString(undefined, { maximumFractionDigits: 0 })}
              </p>
            </div>
          )}
        </div>
        <LinkAccountButton />
      </div>

      {accounts.length === 0 ? (
        <div className="mt-10 rounded-xl border border-dashed border-border px-6 py-12 text-center">
          <p className="text-foreground">No accounts linked yet.</p>
          <p className="mt-1 text-sm text-muted">
            Connect a bank to pull in balances and transactions.
          </p>
        </div>
      ) : (
        <>
          <div className="mt-10">
            <InsightCards insights={insights} />
          </div>

          <section className="mb-10 grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-border bg-surface p-4 pt-5">
              <h2 className="mb-4 text-sm font-medium uppercase tracking-wide text-muted">
                Spending by category
              </h2>
              <CategoryBreakdownChart data={categoryBreakdown} />
            </div>
            <div className="rounded-xl border border-border bg-surface p-4 pt-5">
              <h2 className="mb-4 text-sm font-medium uppercase tracking-wide text-muted">
                Income vs. expenses
              </h2>
              <MonthlyTrendChart data={monthlyTrend} />
            </div>
          </section>

          <div className="mb-10 space-y-6">
            {assetAccounts.length > 0 && (
              <div>
                <div className="mb-2 flex items-baseline justify-between">
                  <h2 className="text-sm font-medium uppercase tracking-wide text-muted">
                    Assets
                  </h2>
                  <p className="font-mono text-sm tabular-nums text-muted">
                    ${assets.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </p>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  {assetAccounts.map((account) => (
                    <div
                      key={account.id}
                      className="rounded-xl border border-border bg-surface p-4 transition-colors hover:bg-surface-hover"
                    >
                      <p className="text-xs text-muted">{account.institutionName}</p>
                      <p className="mt-1 font-medium">{account.accountName}</p>
                      <p className="mt-2 font-mono text-lg font-semibold tabular-nums text-positive">
                        ${account.currentBalance.toString()}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {liabilityAccounts.length > 0 && (
              <div>
                <div className="mb-2 flex items-baseline justify-between">
                  <h2 className="text-sm font-medium uppercase tracking-wide text-muted">
                    Liabilities
                  </h2>
                  <p className="font-mono text-sm tabular-nums text-muted">
                    ${liabilities.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </p>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  {liabilityAccounts.map((account) => (
                    <div
                      key={account.id}
                      className="rounded-xl border border-border bg-surface p-4 transition-colors hover:bg-surface-hover"
                    >
                      <p className="text-xs text-muted">{account.institutionName}</p>
                      <p className="mt-1 font-medium">{account.accountName}</p>
                      <p className="mt-2 font-mono text-lg font-semibold tabular-nums text-expense">
                        ${account.currentBalance.toString()}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <section>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-medium uppercase tracking-wide text-muted">
                Recent transactions
              </h2>
              <a href="/transactions" className="text-sm font-medium text-accent hover:opacity-80">
                View all &rarr;
              </a>
            </div>
            <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
              {allTransactions.map((txn) => {
                const amount = txn.amount.toNumber();
                const isIncome = amount <= 0;
                return (
                  <div
                    key={txn.id}
                    className="flex items-center justify-between gap-4 px-4 py-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium">
                        {txn.merchantName ?? txn.description}
                      </p>
                      <p className="mt-0.5 truncate text-sm text-muted">
                        {txn.accountName} &middot;{" "}
                        {(txn.userCategory ?? "Uncategorized").replaceAll("_", " ").toLowerCase()}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p
                        className={`font-mono tabular-nums ${
                          isIncome ? "text-positive" : "text-negative"
                        }`}
                      >
                        {isIncome ? "+" : "-"}${Math.abs(amount).toFixed(2)}
                      </p>
                      <p className="mt-0.5 text-sm text-muted">
                        {txn.date.toLocaleDateString()}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </>
      )}
      </main>
    </>
  );
}
