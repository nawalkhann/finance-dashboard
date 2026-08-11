import Link from "next/link";
import { UserButton } from "@clerk/nextjs";

type Page = "dashboard" | "transactions" | "budgets" | "recurring";

const NAV_ITEMS: { page: Page; label: string; href: string }[] = [
  { page: "dashboard", label: "Dashboard", href: "/dashboard" },
  { page: "transactions", label: "Transactions", href: "/transactions" },
  { page: "budgets", label: "Budgets", href: "/budgets" },
  { page: "recurring", label: "Recurring", href: "/recurring" },
];

export default function AppNav({ active }: { active: Page }) {
  const linkClass = (isActive: boolean) =>
    `text-sm font-medium transition-colors ${
      isActive ? "text-foreground" : "text-muted hover:text-foreground"
    }`;

  return (
    <nav className="border-b border-border">
      <div className="mx-auto flex max-w-3xl items-center justify-between px-6 py-4">
        <div className="flex items-center gap-6">
          {NAV_ITEMS.map((item) => (
            <Link key={item.page} href={item.href} className={linkClass(active === item.page)}>
              {item.label}
            </Link>
          ))}
        </div>
        <UserButton afterSignOutUrl="/" />
      </div>
    </nav>
  );
}
