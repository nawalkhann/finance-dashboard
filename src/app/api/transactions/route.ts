import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

const PAGE_SIZE = 25;

// Powers the /transactions page: search by merchant/description, filter
// by category, sort by date or amount, paginate. Everything happens in
// the query itself rather than fetching-then-filtering in JS, so this
// stays fast even once someone has thousands of transactions.
export async function GET(request: Request) {
  const { userId: clerkId } = await auth();

  if (!clerkId) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const user = await prisma.user.findUnique({ where: { clerkId } });
  if (!user) {
    return NextResponse.json({ transactions: [], total: 0, categories: [] });
  }

  const { searchParams } = new URL(request.url);
  const search = searchParams.get("search")?.trim() ?? "";
  const category = searchParams.get("category") ?? "";
  const sort = searchParams.get("sort") ?? "date_desc";
  const page = Math.max(1, Number(searchParams.get("page") ?? "1"));

  const sortMap: Record<string, Prisma.TransactionOrderByWithRelationInput> = {
    date_desc: { date: "desc" },
    date_asc: { date: "asc" },
    amount_desc: { amount: "desc" },
    amount_asc: { amount: "asc" },
  };

  const where: Prisma.TransactionWhereInput = {
    account: { userId: user.id },
    ...(category ? { userCategory: category } : {}),
    ...(search
      ? {
          OR: [
            { merchantName: { contains: search, mode: "insensitive" } },
            { description: { contains: search, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const [transactions, total, categoryRows] = await Promise.all([
    prisma.transaction.findMany({
      where,
      orderBy: sortMap[sort] ?? sortMap.date_desc,
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: { account: { select: { accountName: true } } },
    }),
    prisma.transaction.count({ where }),
    // Distinct categories across ALL of the user's transactions (not
    // just the filtered set) so the filter dropdown always shows every
    // option, even ones with zero current results.
    prisma.transaction.findMany({
      where: { account: { userId: user.id } },
      select: { userCategory: true },
      distinct: ["userCategory"],
    }),
  ]);

  return NextResponse.json({
    transactions: transactions.map((t) => ({
      id: t.id,
      merchantName: t.merchantName,
      description: t.description,
      amount: t.amount.toNumber(),
      date: t.date.toISOString(),
      category: t.userCategory,
      accountName: t.account.accountName,
    })),
    total,
    totalPages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
    categories: categoryRows.map((c) => c.userCategory).filter((c): c is string => !!c),
  });
}
