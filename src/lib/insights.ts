import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { TRANSFER_CATEGORIES } from "@/lib/categories";

const EXCLUDE_TRANSFERS = Prisma.sql`AND t."userCategory" NOT IN (${Prisma.join(TRANSFER_CATEGORIES)})`;

export type Insight = {
  id: string;
  headline: string;
  detail: string;
  // "good" / "bad" drive the accent color the card renders with;
  // "neutral" for observations that aren't clearly positive or negative
  // (e.g. weekend vs. weekday spending is just a pattern, not a verdict).
  tone: "good" | "bad" | "neutral";
};

function formatCategory(category: string) {
  return category.replaceAll("_", " ").toLowerCase();
}

// Every insight generator below is wrapped individually so one query
// failing (e.g. not enough historical data yet) doesn't take down the
// whole section — it just means fewer cards render, not a broken page.
export async function getInsights(userId: string): Promise<Insight[]> {
  const insights: Insight[] = [];

  await Promise.all([
    addTotalSpendChange(userId, insights),
    addBiggestCategoryMover(userId, insights),
    addTopCategoryShare(userId, insights),
    addWeekendVsWeekday(userId, insights),
  ]);

  return insights;
}

async function addTotalSpendChange(userId: string, insights: Insight[]) {
  try {
    const rows = await prisma.$queryRaw<{ month: Date; total: number }[]>(Prisma.sql`
      SELECT date_trunc('month', t."date") AS month,
             COALESCE(SUM(CASE WHEN t."amount" > 0 THEN t."amount" ELSE 0 END), 0)::float AS total
      FROM "transactions" t
      JOIN "accounts" a ON a.id = t."accountId"
      WHERE a."userId" = ${userId} ${EXCLUDE_TRANSFERS}
      GROUP BY month
      ORDER BY month DESC
      LIMIT 2
    `);

    if (rows.length < 2 || rows[1].total <= 0) return;

    const [current, previous] = rows;
    const pctChange = ((current.total - previous.total) / previous.total) * 100;
    if (Math.abs(pctChange) < 2) return; // not worth surfacing under 2%

    const direction = pctChange > 0 ? "up" : "down";
    insights.push({
      id: "total-spend-change",
      headline: `Total spending is ${direction} ${Math.abs(pctChange).toFixed(0)}% this month`,
      detail: `$${current.total.toFixed(2)} so far, vs $${previous.total.toFixed(2)} last month.`,
      tone: pctChange > 0 ? "bad" : "good",
    });
  } catch (err) {
    console.error("Insight (total spend change) failed:", err);
  }
}

async function addBiggestCategoryMover(userId: string, insights: Insight[]) {
  try {
    const rows = await prisma.$queryRaw<{ category: string | null; month: Date; total: number }[]>(
      Prisma.sql`
        SELECT t."userCategory" AS category,
               date_trunc('month', t."date") AS month,
               SUM(t."amount")::float AS total
        FROM "transactions" t
        JOIN "accounts" a ON a.id = t."accountId"
        WHERE a."userId" = ${userId} AND t."amount" > 0 ${EXCLUDE_TRANSFERS}
        GROUP BY category, month
        ORDER BY month DESC
      `
    );

    const months = Array.from(new Set(rows.map((r) => r.month.getTime()))).sort((a, b) => b - a);
    if (months.length < 2) return;

    const [latestMonth, previousMonth] = months;
    const latest = new Map(
      rows.filter((r) => r.month.getTime() === latestMonth).map((r) => [r.category ?? "uncategorized", r.total])
    );
    const previous = new Map(
      rows.filter((r) => r.month.getTime() === previousMonth).map((r) => [r.category ?? "uncategorized", r.total])
    );

    let biggest: { category: string; pctChange: number; current: number; previous: number } | null = null;

    for (const [category, current] of latest) {
      const prev = previous.get(category);
      if (!prev || prev <= 0) continue; // avoid infinite/meaningless % on brand-new categories
      const pctChange = ((current - prev) / prev) * 100;
      if (!biggest || Math.abs(pctChange) > Math.abs(biggest.pctChange)) {
        biggest = { category, pctChange, current, previous: prev };
      }
    }

    if (!biggest || Math.abs(biggest.pctChange) < 3) return;

    const direction = biggest.pctChange > 0 ? "more" : "less";
    insights.push({
      id: "biggest-category-mover",
      headline: `You spent ${Math.abs(biggest.pctChange).toFixed(0)}% ${direction} on ${formatCategory(
        biggest.category
      )} this month`,
      detail: `$${biggest.current.toFixed(2)} this month, vs $${biggest.previous.toFixed(2)} last month.`,
      tone: biggest.pctChange > 0 ? "bad" : "good",
    });
  } catch (err) {
    console.error("Insight (biggest category mover) failed:", err);
  }
}

async function addTopCategoryShare(userId: string, insights: Insight[]) {
  try {
    // Use the most recent month that actually has data, not the literal
    // current calendar month — sandbox/demo data won't always be dated
    // up through today, and this insight should still work either way.
    const rows = await prisma.$queryRaw<{ category: string | null; total: number }[]>(Prisma.sql`
      WITH latest_month AS (
        SELECT date_trunc('month', MAX(t."date"))::date AS month
        FROM "transactions" t
        JOIN "accounts" a ON a.id = t."accountId"
        WHERE a."userId" = ${userId}
      )
      SELECT t."userCategory" AS category, SUM(t."amount")::float AS total
      FROM "transactions" t
      JOIN "accounts" a ON a.id = t."accountId"
      CROSS JOIN latest_month
      WHERE a."userId" = ${userId} AND t."amount" > 0 ${EXCLUDE_TRANSFERS}
        AND date_trunc('month', t."date") = latest_month.month
      GROUP BY category
      ORDER BY total DESC
    `);

    if (rows.length === 0) return;

    const grandTotal = rows.reduce((sum, r) => sum + r.total, 0);
    if (grandTotal <= 0) return;

    const top = rows[0];
    const share = (top.total / grandTotal) * 100;
    if (share < 15) return; // only worth calling out if it's a real concentration

    insights.push({
      id: "top-category-share",
      headline: `${formatCategory(top.category ?? "uncategorized")} is ${share.toFixed(0)}% of this month's spending`,
      detail: `$${top.total.toFixed(2)} of $${grandTotal.toFixed(2)} total.`,
      tone: "neutral",
    });
  } catch (err) {
    console.error("Insight (top category share) failed:", err);
  }
}

async function addWeekendVsWeekday(userId: string, insights: Insight[]) {
  try {
    const rows = await prisma.$queryRaw<{ is_weekend: boolean; total: number; days: number }[]>(Prisma.sql`
      SELECT (EXTRACT(DOW FROM t."date") IN (0, 6)) AS is_weekend,
             SUM(t."amount")::float AS total,
             COUNT(DISTINCT t."date")::int AS days
      FROM "transactions" t
      JOIN "accounts" a ON a.id = t."accountId"
      WHERE a."userId" = ${userId} AND t."amount" > 0 ${EXCLUDE_TRANSFERS}
      GROUP BY is_weekend
    `);

    const weekend = rows.find((r) => r.is_weekend);
    const weekday = rows.find((r) => !r.is_weekend);
    if (!weekend || !weekday || weekend.days === 0 || weekday.days === 0) return;

    const weekendAvg = weekend.total / weekend.days;
    const weekdayAvg = weekday.total / weekday.days;
    if (weekdayAvg <= 0) return;

    const ratio = weekendAvg / weekdayAvg;
    if (ratio < 1.1) return; // not a meaningful enough pattern to call out

    insights.push({
      id: "weekend-vs-weekday",
      headline: `Weekend spending averages ${ratio.toFixed(1)}x weekdays`,
      detail: `$${weekendAvg.toFixed(2)}/day on weekends vs $${weekdayAvg.toFixed(2)}/day on weekdays.`,
      tone: "neutral",
    });
  } catch (err) {
    console.error("Insight (weekend vs weekday) failed:", err);
  }
}
