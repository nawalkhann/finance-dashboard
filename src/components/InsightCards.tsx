import type { Insight } from "@/lib/insights";

const TONE_BORDER: Record<Insight["tone"], string> = {
  good: "border-l-positive",
  bad: "border-l-expense",
  neutral: "border-l-border",
};

export default function InsightCards({ insights }: { insights: Insight[] }) {
  if (insights.length === 0) return null;

  return (
    <section className="mb-10">
      <h2 className="mb-3 text-sm font-medium uppercase tracking-wide text-muted">Insights</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        {insights.map((insight) => (
          <div
            key={insight.id}
            className={`rounded-xl border border-border ${TONE_BORDER[insight.tone]} border-l-4 bg-surface p-4`}
          >
            <p className="font-medium">{insight.headline}</p>
            <p className="mt-1 text-sm text-muted">{insight.detail}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
