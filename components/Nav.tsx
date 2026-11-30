"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMetaStatus } from "@/lib/api";

const TABS = [
  { href: "/", label: "Uploader" },
  { href: "/duplicator", label: "Duplicator" },
  { href: "/media", label: "Media" },
  { href: "/activity", label: "Activity" },
  { href: "/connection", label: "Connection" },
];

export default function Nav() {
  const path = usePathname();
  const status = useMetaStatus();
  const live = Boolean(status.data?.connected);
  // The guided setup is a screen of its own, with nothing else to click.
  if (path.startsWith("/welcome")) return null;
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-surface/90 backdrop-blur">
      <div className="mx-auto flex h-14 w-full max-w-[1280px] items-center gap-6 px-4 sm:px-6">
        <Link href="/" className="flex shrink-0 items-center gap-2 whitespace-nowrap font-semibold tracking-tight">
          <span className="grid h-7 w-7 place-items-center rounded-md bg-accent text-accent-ink">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 19V5M5 12l7-7 7 7" />
            </svg>
          </span>
          Ad Launcher
        </Link>
        <nav className="flex items-center gap-1 overflow-x-auto">
          {TABS.map((t) => {
            const active = t.href === "/" ? path === "/" : path.startsWith(t.href);
            return (
              <Link
                key={t.href}
                href={t.href}
                className={`rounded-md px-3 py-1.5 text-sm transition-colors ${
                  active
                    ? "bg-sunken font-medium text-ink"
                    : "text-muted hover:text-ink"
                }`}
              >
                {t.label}
              </Link>
            );
          })}
        </nav>
        <Link
          href="/connection"
          className="ml-auto hidden items-center gap-2 rounded-full border border-line px-3 py-1 text-xs text-muted hover:text-ink sm:flex"
        >
          <span className={`h-1.5 w-1.5 rounded-full ${live ? "bg-accent" : "bg-warn"}`} />
          {status.loading
            ? "Checking Meta…"
            : live
              ? `Connected${status.data?.name ? ` as ${status.data.name}` : ""}`
              : "Meta not connected · demo data"}
        </Link>
      </div>
    </header>
  );
}
