"use client";

import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  PieChart,
  Pie,
  Cell,
  CartesianGrid,
} from "recharts";
import type { ValueType, NameType } from "recharts/types/component/DefaultTooltipContent";

// Theme-aware palette pulled from CSS variables (defined in globals.css
// for both light and dark) rather than fixed hex values — this way the
// charts stay legible and on-brand automatically in either mode instead
// of needing a second hardcoded color set.
const CATEGORY_COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
  "var(--chart-6)",
  "var(--chart-7)",
  "var(--chart-8)",
];

type CategorySlice = { category: string; amount: number };
type MonthlyPoint = { month: string; income: number; expenses: number };

function formatCategory(category: string) {
  return category.replaceAll("_", " ").toLowerCase();
}

const tooltipStyle = {
  background: "var(--surface)",
  border: "1px solid var(--border)",
  borderRadius: 8,
  fontSize: 13,
};

const legendStyle = { fontSize: 12, color: "var(--muted)" };

export function CategoryBreakdownChart({ data }: { data: CategorySlice[] }) {
  if (data.length === 0) {
    return <p className="text-sm text-muted">No spending data yet.</p>;
  }

  return (
    <ResponsiveContainer width="100%" height={300}>
      <PieChart margin={{ top: 8, right: 8, bottom: 0, left: 8 }}>
        <Pie
          data={data}
          dataKey="amount"
          nameKey="category"
          cy="45%"
          innerRadius={50}
          outerRadius={80}
          paddingAngle={2}
        >
          {data.map((entry, i) => (
            <Cell key={entry.category} fill={CATEGORY_COLORS[i % CATEGORY_COLORS.length]} />
          ))}
        </Pie>
        <Legend
          layout="horizontal"
          align="center"
          verticalAlign="bottom"
          formatter={(value: string) => (
            <span style={{ color: "var(--foreground)" }}>{formatCategory(value)}</span>
          )}
          wrapperStyle={{ ...legendStyle, paddingTop: 12 }}
        />
        <Tooltip
          formatter={(value: ValueType | undefined, name: NameType | undefined) => [
            `$${Number(value ?? 0).toFixed(2)}`,
            formatCategory(String(name ?? "")),
          ]}
          contentStyle={tooltipStyle}
        />
      </PieChart>
    </ResponsiveContainer>
  );
}

export function MonthlyTrendChart({ data }: { data: MonthlyPoint[] }) {
  if (data.length === 0) {
    return <p className="text-sm text-muted">No transaction history yet.</p>;
  }

  return (
    <ResponsiveContainer width="100%" height={260}>
      <BarChart data={data} margin={{ top: 12, right: 8, bottom: 0, left: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
        <XAxis
          dataKey="month"
          tick={{ fill: "var(--muted)", fontSize: 12 }}
          axisLine={{ stroke: "var(--border)" }}
          tickLine={false}
        />
        <YAxis
          tick={{ fill: "var(--muted)", fontSize: 12 }}
          axisLine={false}
          tickLine={false}
          width={50}
        />
        <Tooltip
          formatter={(value: ValueType | undefined) => `$${Number(value ?? 0).toFixed(2)}`}
          contentStyle={tooltipStyle}
        />
        <Legend wrapperStyle={legendStyle} />
        <Bar dataKey="income" fill="var(--positive)" radius={[4, 4, 0, 0]} />
        <Bar dataKey="expenses" fill="var(--expense)" radius={[4, 4, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}
