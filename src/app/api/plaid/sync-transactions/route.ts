import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { plaidClient } from "@/lib/plaid";
import { prisma } from "@/lib/prisma";
import { decryptToken } from "@/lib/encryption";

// Plaid recommends /transactions/sync over the older /transactions/get:
// instead of re-fetching everything by date range each time, you pass
// a "cursor" (like a bookmark) and Plaid only sends what changed since
// last time — added, modified, or removed transactions. We store the
// cursor per-account so repeat syncs stay cheap.
export async function POST() {
  const { userId: clerkId } = await auth();

  if (!clerkId) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const user = await prisma.user.findUnique({
    where: { clerkId },
    include: { accounts: true },
  });

  if (!user) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  // Sandbox note: multiple accounts can share the same Plaid item
  // (same bank connection), so dedupe by item to avoid syncing the
  // same item's transactions once per account.
  const uniqueItems = Array.from(
    new Map(user.accounts.map((a) => [a.plaidItemId, a])).values()
  );

  let totalAdded = 0;
  let totalModified = 0;
  let totalRemoved = 0;

  for (const account of uniqueItems) {
    let cursor = account.plaidCursor ?? undefined;
    let hasMore = true;

    while (hasMore) {
      const response = await plaidClient.transactionsSync({
        // The stored value is encrypted (or, for accounts linked
        // before encryption was added, legacy plaintext) — decryptToken
        // handles both, so this always ends up with the real token
        // Plaid expects, right at the point of use, never stored
        // decrypted anywhere.
        access_token: decryptToken(account.plaidAccessToken),
        cursor,
      });

      const { added, modified, removed, next_cursor, has_more } = response.data;

      for (const txn of added) {
        const matchingAccount = user.accounts.find(
          (a) => a.plaidAccountId === txn.account_id
        );
        if (!matchingAccount) continue;

        await prisma.transaction.upsert({
          where: { plaidTransactionId: txn.transaction_id },
          update: {},
          create: {
            accountId: matchingAccount.id,
            plaidTransactionId: txn.transaction_id,
            merchantName: txn.merchant_name ?? null,
            description: txn.name,
            amount: txn.amount,
            isoCurrencyCode: txn.iso_currency_code ?? "USD",
            date: new Date(txn.date),
            plaidCategory: txn.personal_finance_category?.primary ?? null,
            userCategory: txn.personal_finance_category?.primary ?? null,
            pending: txn.pending,
          },
        });
      }

      for (const txn of modified) {
        await prisma.transaction.updateMany({
          where: { plaidTransactionId: txn.transaction_id },
          data: {
            amount: txn.amount,
            pending: txn.pending,
            description: txn.name,
          },
        });
      }

      for (const txn of removed) {
        await prisma.transaction.deleteMany({
          where: { plaidTransactionId: txn.transaction_id },
        });
      }

      totalAdded += added.length;
      totalModified += modified.length;
      totalRemoved += removed.length;

      cursor = next_cursor;
      hasMore = has_more;
    }

    await prisma.account.update({
      where: { id: account.id },
      data: { plaidCursor: cursor },
    });
  }

  return NextResponse.json({
    added: totalAdded,
    modified: totalModified,
    removed: totalRemoved,
  });
}
