import AppNav from "@/components/AppNav";
import BudgetsManager from "@/components/BudgetsManager";

export default function BudgetsPage() {
  return (
    <>
      <AppNav active="budgets" />
      <main className="mx-auto max-w-3xl px-6 py-12">
        <h1 className="mb-6 text-2xl font-semibold tracking-tight">Budgets</h1>
        <BudgetsManager />
      </main>
    </>
  );
}
