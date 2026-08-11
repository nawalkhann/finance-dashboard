import { prisma } from "@/lib/prisma";
import { TRANSFER_CATEGORIES } from "@/lib/categories";

export type RecurringPayment = {
  key: string;
  name: string;
  category: string;
  amount: number;
  frequency: "weekly" | "biweekly" | "monthly" | "yearly";
  occurrences: number;
  lastDate: string;
  nextExpected: string;
  monthlyEquivalent: number;
};

const FREQUENCIES: { label: RecurringPayment["frequency"]; days: number; tolerance: number }[] = [
  { label: "weekly", days: 7, tolerance: 2 },
  { label: "biweekly", days: 14, tolerance: 3 },
  { label: "monthly", days: 30, tolerance: 5 },
  { label: "yearly", days: 365, tolerance: 15 },
];

// Normalizes any frequency to a monthly cost so different subscriptions
// can be compared and summed on one scale (a weekly $12 charge and a
// yearly $99 charge aren't directly comparable without this).
function toMonthlyEquivalent(amount: number, frequency: RecurringPayment["frequency"]) {
  switch (frequency) {
    case "weekly":
      return amount * 4.345; // average weeks per month
    case "biweekly":
      return amount * 2.17;
    case "monthly":
      return amount;
    case "yearly":
      return amount / 12;
  }
}

// Heuristic, not machine learning: group transactions by merchant, then
// keep only groups where both the amount and the gap between charges
// are consistent enough to look like a subscription rather than
// coincidentally-similar one-off purchases (e.g. two different Uber
// rides that happen to be 30 days apart isn't "recurring").
export async function getRecurringPayments(userId: string): Promise<RecurringPayment[]> {
  const rows = await prisma.transaction.findMany({
    where: {
      account: { userId },
      amount: { gt: 0 },
      // Same exclusion applied everywhere else in the app — a transfer
      // between your own accounts (a CD deposit, an internal sweep)
      // isn't a subscription cost, even if it happens to repeat monthly.
      userCategory: { notIn: TRANSFER_CATEGORIES },
    },
    select: { merchantName: true, description: true, amount: true, date: true, userCategory: true },
    orderBy: { date: "asc" },
  });

  const groups = new Map<
    string,
    { displayName: string; amount: number; date: Date; category: string | null }[]
  >();

  for (const row of rows) {
    const displayName = (row.merchantName ?? row.description).trim();
    const key = displayName.toLowerCase();
    if (!groups.has(key)) groups.set(key, []);
    groups
      .get(key)!
      .push({ displayName, amount: row.amount.toNumber(), date: row.date, category: row.userCategory });
  }

  const results: RecurringPayment[] = [];

  for (const [key, rawEntries] of groups) {
    // Collapse same-day charges from the same merchant into one entry.
    // A real subscription doesn't bill twice in a day — same-day
    // repeats are almost always a data artifact (e.g. an account
    // linked more than once), and left in, they inject 0-day gaps
    // that throw off the interval-consistency check below.
    const byDate = new Map<
      string,
      { displayName: string; amount: number; date: Date; category: string | null }
    >();
    for (const entry of rawEntries) {
      const dateKey = entry.date.toISOString().slice(0, 10);
      if (!byDate.has(dateKey)) byDate.set(dateKey, entry);
    }
    const entries = Array.from(byDate.values()).sort((a, b) => a.date.getTime() - b.date.getTime());

    if (entries.length < 2) continue;

    // Amount consistency: subscriptions charge (roughly) the same
    // amount every time — more than ~10% swing and it's probably not
    // a subscription, just a merchant you happen to visit often.
    const amounts = entries.map((e) => e.amount);
    const avgAmount = amounts.reduce((a, b) => a + b, 0) / amounts.length;
    if (avgAmount <= 0) continue;
    const maxAmountDeviation = Math.max(...amounts.map((a) => Math.abs(a - avgAmount)));
    if (maxAmountDeviation / avgAmount > 0.1) continue;

    // Interval consistency: compute the gap between consecutive
    // charges and see if it matches a known cadence within tolerance.
    const intervals: number[] = [];
    for (let i = 1; i < entries.length; i++) {
      const days = (entries[i].date.getTime() - entries[i - 1].date.getTime()) / 86_400_000;
      intervals.push(days);
    }
    const avgInterval = intervals.reduce((a, b) => a + b, 0) / intervals.length;
    const match = FREQUENCIES.find((f) => Math.abs(avgInterval - f.days) <= f.tolerance);
    if (!match) continue;

    const maxIntervalDeviation = Math.max(...intervals.map((i) => Math.abs(i - avgInterval)));
    if (maxIntervalDeviation > match.tolerance * 2) continue;

    const last = entries[entries.length - 1];
    results.push({
      key,
      name: last.displayName,
      category: last.category ?? "OTHER",
      amount: avgAmount,
      frequency: match.label,
      occurrences: entries.length,
      lastDate: last.date.toISOString(),
      nextExpected: new Date(last.date.getTime() + match.days * 86_400_000).toISOString(),
      monthlyEquivalent: toMonthlyEquivalent(avgAmount, match.label),
    });
  }

  return results.sort((a, b) => b.monthlyEquivalent - a.monthlyEquivalent);
}
