import { auth } from "@clerk/nextjs/server";
import { prisma } from "@/lib/prisma";
import AppNav from "@/components/AppNav";
import RecurringPaymentsList from "@/components/RecurringPaymentsList";
import { getRecurringPayments } from "@/lib/recurring";

export default async function RecurringPage() {
  const { userId: clerkId } = await auth();
  const user = clerkId ? await prisma.user.findUnique({ where: { clerkId } }) : null;
  const payments = user ? await getRecurringPayments(user.id) : [];

  return (
    <>
      <AppNav active="recurring" />
      <main className="mx-auto max-w-3xl px-6 py-12">
        <h1 className="mb-1 text-2xl font-semibold tracking-tight">Recurring payments</h1>
        <p className="mb-6 text-sm text-muted">
          Subscriptions and repeating charges detected from your transaction history.
        </p>
        <RecurringPaymentsList payments={payments} />
      </main>
    </>
  );
}
