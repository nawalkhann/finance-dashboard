import AppNav from "@/components/AppNav";
import TransactionsTable from "@/components/TransactionsTable";

export default function TransactionsPage() {
  return (
    <>
      <AppNav active="transactions" />
      <main className="mx-auto max-w-3xl px-6 py-12">
        <h1 className="mb-6 text-2xl font-semibold tracking-tight">Transactions</h1>
        <TransactionsTable />
      </main>
    </>
  );
}
