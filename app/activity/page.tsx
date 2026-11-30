"use client";

import { useState } from "react";
import { Button, PageHeader, Pill, Segmented } from "@/components/ui";
import { MOCK_ACTIVITY, type ActivityEntry } from "@/lib/mock";
import { usePersisted } from "@/lib/store";

const when = new Intl.DateTimeFormat("en-AU", {
  timeZone: "Australia/Sydney",
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

export default function ActivityPage() {
  const [activity, setActivity] = usePersisted<ActivityEntry[]>("activity.v1", MOCK_ACTIVITY);
  const [kind, setKind] = useState<"all" | "launch" | "duplicate">("all");
  const shown = activity.filter((a) => kind === "all" || a.kind === kind);

  return (
    <>
      <PageHeader
        title="Activity"
        subtitle="Every launch and duplication, newest first."
        right={
          <div className="flex items-center gap-2">
            <Segmented
              value={kind}
              onChange={setKind}
              options={[
                { value: "all", label: "All" },
                { value: "launch", label: "Launches" },
                { value: "duplicate", label: "Duplications" },
              ]}
            />
            <Button variant="ghost" disabled={!activity.length} onClick={() => setActivity([])}>
              Clear
            </Button>
          </div>
        }
      />
      <ul className="space-y-3">
        {shown.map((a) => (
          <li key={a.id} className="rounded-xl border border-line bg-surface">
            <details>
              <summary className="flex cursor-pointer list-none flex-wrap items-center gap-3 px-5 py-3.5">
                <Pill tone={a.kind === "launch" ? "accent" : "neutral"}>{a.kind}</Pill>
                <span className="font-medium">{a.summary}</span>
                {a.dryRun && <Pill tone="warn">dry run</Pill>}
                <span className="ml-auto text-xs text-muted">
                  {a.account} · {when.format(new Date(a.at))}
                </span>
              </summary>
              <ul className="space-y-1 border-t border-line px-5 py-3 text-sm text-muted">
                {a.detail.map((d, i) => (
                  <li key={i}>{d}</li>
                ))}
              </ul>
            </details>
          </li>
        ))}
        {shown.length === 0 && (
          <li className="rounded-xl border border-dashed border-line px-5 py-12 text-center text-sm text-muted">
            Nothing here yet.
          </li>
        )}
      </ul>
    </>
  );
}
