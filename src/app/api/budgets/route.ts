import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { TRANSFER_CATEGORIES } from "@/lib/categories";

async function getUser(clerkId: string) {
  return prisma.user.findUnique({ where: { clerkId } });
}

// Returns every budget the user has set, each joined with how much
// they've actually spent in that category this calendar month — the
// spend total is computed here (not cached on the Budget row) so it's
// always current as new transactions sync in.
export async function GET() {
  const { userId: clerkId } = await auth();
  if (!clerkId) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const user = await getUser(clerkId);
  if (!user) return NextResponse.json({ budgets: [] });

  const budgets = await prisma.budget.findMany({ where: { userId: user.id } });

  const spendRows = await prisma.$queryRaw<{ category: string | null; spent: number }[]>(
    Prisma.sql`
      SELECT t."userCategory" AS category, SUM(t."amount")::float AS spent
      FROM "transactions" t
      JOIN "accounts" a ON a.id = t."accountId"
      WHERE a."userId" = ${user.id}
        AND t."amount" > 0
        AND t."userCategory" NOT IN (${Prisma.join(TRANSFER_CATEGORIES)})
        AND date_trunc('month', t."date") = date_trunc(
          'month',
          (SELECT MAX(t2."date") FROM "transactions" t2 JOIN "accounts" a2 ON a2.id = t2."accountId" WHERE a2."userId" = ${user.id})
        )
      GROUP BY category
    `
  );
  const spendByCategory = new Map(spendRows.map((r) => [r.category, r.spent]));

  const categoryRows = await prisma.transaction.findMany({
    where: { account: { userId: user.id }, userCategory: { notIn: TRANSFER_CATEGORIES } },
    select: { userCategory: true },
    distinct: ["userCategory"],
  });

  return NextResponse.json({
    budgets: budgets.map((b) => ({
      id: b.id,
      category: b.category,
      monthlyLimit: b.monthlyLimit.toNumber(),
      spent: spendByCategory.get(b.category) ?? 0,
    })),
    categories: categoryRows.map((c) => c.userCategory).filter((c): c is string => !!c),
  });
}

// Upserts a budget for a category — setting a limit for a category
// that already has one just updates it, matching the schema's
// one-budget-per-category-per-user constraint.
export async function POST(request: Request) {
  const { userId: clerkId } = await auth();
  if (!clerkId) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const user = await getUser(clerkId);
  if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });

  const { category, monthlyLimit } = await request.json();
  if (!category || typeof monthlyLimit !== "number" || monthlyLimit <= 0) {
    return NextResponse.json({ error: "Invalid category or limit" }, { status: 400 });
  }

  const budget = await prisma.budget.upsert({
    where: { userId_category: { userId: user.id, category } },
    update: { monthlyLimit },
    create: { userId: user.id, category, monthlyLimit },
  });

  return NextResponse.json({ budget });
}

export async function DELETE(request: Request) {
  const { userId: clerkId } = await auth();
  if (!clerkId) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const user = await getUser(clerkId);
  if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });

  const { id } = await request.json();
  await prisma.budget.deleteMany({ where: { id, userId: user.id } }); // scoped to userId so you can't delete someone else's budget by guessing an id

  return NextResponse.json({ success: true });
}
