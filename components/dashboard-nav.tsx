"use client";

import { useQuery } from "convex/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { api } from "@/convex/_generated/api";

const LINKS = [
  { href: "/dashboard", label: "All tools" },
  { href: "/dashboard/listings", label: "My listings" },
  { href: "/dashboard/requests", label: "My requests" },
  { href: "/dashboard/incoming", label: "Incoming requests" },
];

export function DashboardNav() {
  const pathname = usePathname();
  const me = useQuery(api.users.current, {});

  return (
    <nav className="flex flex-wrap gap-2">
      {LINKS.map((link) => {
        const active = pathname === link.href;
        return (
          <Link
            key={link.href}
            href={link.href}
            className={`rounded-full px-3 py-1.5 text-sm ${
              active
                ? "bg-accent text-white"
                : "border border-line bg-card text-foreground"
            }`}
          >
            {link.label}
          </Link>
        );
      })}
      {me?.role === "admin" ? (
        <Link
          href="/dashboard/admin"
          className={`rounded-full px-3 py-1.5 text-sm ${
            pathname === "/dashboard/admin"
              ? "bg-accent text-white"
              : "border border-line bg-card text-foreground"
          }`}
        >
          Admin
        </Link>
      ) : null}
    </nav>
  );
}
