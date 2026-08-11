import type { RecurringPayment } from "@/lib/recurring";

const FREQUENCY_LABEL: Record<RecurringPayment["frequency"], string> = {
  weekly: "Weekly",
  biweekly: "Every 2 weeks",
  monthly: "Monthly",
  yearly: "Yearly",
};

// Bank-provided merchant/description strings are often raw and ugly —
// trailing artifacts like "*//", or ALL CAPS text that reads as
// shouting next to normal names like "Uber". Display-only cleanup;
// the underlying data used for detection stays untouched.
function cleanDisplayName(name: string) {
  const trimmed = name.trim().replace(/[*/#]+$/g, "").trim();
  const isShouting = trimmed === trimmed.toUpperCase() && /[A-Z]/.test(trimmed);
  if (!isShouting) return trimmed;
  return trimmed.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatCategory(category: string) {
  return category.replaceAll("_", " ").toLowerCase();
}

function initials(name: string) {
  return name.trim().charAt(0).toUpperCase() || "?";
}

export default function RecurringPaymentsList({ payments }: { payments: RecurringPayment[] }) {
  if (payments.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border px-6 py-12 text-center">
        <p className="text-foreground">No recurring payments detected yet.</p>
        <p className="mt-1 text-sm text-muted">
          This needs at least 2 similarly-timed, similarly-priced charges from the same
          merchant to recognize a pattern — check back after a bit more transaction history.
        </p>
      </div>
    );
  }

  const totalMonthly = payments.reduce((sum, p) => sum + p.monthlyEquivalent, 0);

  // Group by spending category rather than frequency — "how much am I
  // recurringly spending on food" is the question someone deciding
  // what to cancel actually has, not "what's charged weekly vs monthly."
  const byCategory = new Map<string, RecurringPayment[]>();
  for (const p of payments) {
    if (!byCategory.has(p.category)) byCategory.set(p.category, []);
    byCategory.get(p.category)!.push(p);
  }

  const categorySections = Array.from(byCategory.entries())
    .map(([category, items]) => ({
      category,
      items: items.sort((a, b) => b.monthlyEquivalent - a.monthlyEquivalent),
      subtotal: items.reduce((sum, p) => sum + p.monthlyEquivalent, 0),
    }))
    .sort((a, b) => b.subtotal - a.subtotal);

  return (
    <div>
      <div className="mb-6 rounded-xl border border-border bg-surface p-4">
        <p className="text-xs uppercase tracking-wide text-muted">Estimated monthly cost</p>
        <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">
          ${totalMonthly.toFixed(2)}
        </p>
        <p className="mt-1 text-sm text-muted">
          Across {payments.length} recurring payment{payments.length === 1 ? "" : "s"} in{" "}
          {categorySections.length} categor{categorySections.length === 1 ? "y" : "ies"}
        </p>
      </div>

      <div className="space-y-6">
        {categorySections.map((section) => (
          <div key={section.category}>
            <div className="mb-2 flex items-baseline justify-between">
              <h2 className="text-sm font-medium uppercase tracking-wide text-muted">
                {formatCategory(section.category)}
              </h2>
              <p className="font-mono text-sm tabular-nums text-muted">
                ${section.subtotal.toFixed(2)}/mo
              </p>
            </div>
            <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
              {section.items.map((p) => {
                const displayName = cleanDisplayName(p.name);
                return (
                  <div key={p.key} className="flex items-center gap-3 px-4 py-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-hover text-sm font-medium text-muted">
                      {initials(displayName)}
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{displayName}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <span className="rounded-full border border-border px-2 py-0.5 text-xs text-muted">
                          {FREQUENCY_LABEL[p.frequency]}
                        </span>
                        <span className="text-xs text-muted">
                          next{" "}
                          {new Date(p.nextExpected).toLocaleDateString(undefined, {
                            month: "short",
                            day: "numeric",
                          })}
                        </span>
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      <p className="font-mono tabular-nums">${p.amount.toFixed(2)}</p>
                      <p className="mt-0.5 text-sm text-muted">
                        &asymp;${p.monthlyEquivalent.toFixed(2)}/mo
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
