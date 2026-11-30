"use client";

import { useEffect, useState } from "react";
import RunLog from "@/components/RunLog";
import { Button, Pill } from "@/components/ui";
import type { RunItem } from "@/lib/meta/types";
import type { LogLine } from "@/lib/useRun";

export interface RunMeta {
  startedAt: number;
  totalAds: number;
  accountId: string;
  dryRun: boolean;
}

const LEVEL = { campaign: "campaigns", adset: "adsets", ad: "ads" } as const;
const PARAM = { campaign: "selected_campaign_ids", adset: "selected_adset_ids", ad: "selected_ad_ids" } as const;

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

function Row({ item, accountId, depth }: { item: RunItem; accountId: string; depth: number }) {
  const href = item.id
    ? `https://adsmanager.facebook.com/adsmanager/manage/${LEVEL[item.type]}?act=${accountId.replace(
        "act_",
        "",
      )}&${PARAM[item.type]}=${item.id}`
    : null;
  return (
    <div className="flex items-start gap-2 py-1.5 text-sm" style={{ paddingLeft: depth * 20 }}>
      <span className={`mt-0.5 w-4 shrink-0 text-center ${item.error ? "text-danger" : "text-accent"}`}>
        {item.error ? "✕" : "✓"}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className={`truncate ${item.type === "ad" ? "font-mono text-[13px]" : "font-medium"}`}>
            {item.name}
          </span>
          {item.type !== "ad" && <Pill tone={item.isNew ? "accent" : "neutral"}>{item.isNew ? "new" : "existing"}</Pill>}
          {item.id && <span className="font-mono text-[11px] text-muted">{item.id}</span>}
        </div>
        {item.error && <div className="mt-0.5 text-xs text-danger">{item.error}</div>}
      </div>
      {href && (
        <a
          href={href}
          target="_blank"
          rel="noreferrer"
          className="shrink-0 text-xs font-medium text-accent underline-offset-2 hover:underline"
        >
          Open
        </a>
      )}
    </div>
  );
}

export default function LaunchPanel({
  meta,
  running,
  log,
  items,
  onClose,
}: {
  meta: RunMeta;
  running: boolean;
  log: LogLine[];
  items: RunItem[];
  onClose: () => void;
}) {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setElapsed(Math.round((Date.now() - meta.startedAt) / 1000)), 500);
    return () => clearInterval(id);
  }, [running, meta.startedAt]);

  const campaigns = items.filter((i) => i.type === "campaign");
  const adSets = items.filter((i) => i.type === "adset");
  const ads = items.filter((i) => i.type === "ad");
  const made = ads.filter((a) => !a.error).length;
  const failed = ads.filter((a) => a.error).length;
  const crashed = !running && log.some((l) => l.text.startsWith("Failed:"));
  const bad = failed > 0 || crashed;
  const handled = meta.dryRun ? (running ? 0 : meta.totalAds) : made + failed;
  const pct = meta.totalAds ? Math.min(100, (handled / meta.totalAds) * 100) : 0;
  const last = log[log.length - 1]?.text.trim();

  return (
    <section className="rounded-xl border border-line bg-surface p-5">
      <div className="flex flex-wrap items-center gap-3">
        {running && (
          <span
            aria-hidden
            className="h-4 w-4 animate-spin rounded-full border-2 border-accent border-t-transparent motion-reduce:animate-none"
          />
        )}
        <h2 className="text-[15px] font-semibold tracking-tight">
          {running ? "Creating ads" : bad ? "Finished with problems" : "Launch finished"}
        </h2>
        {meta.dryRun && <Pill tone="warn">dry run</Pill>}
        {!running && !meta.dryRun && <Pill tone={bad ? "warn" : "accent"}>{bad ? "check below" : "all created"}</Pill>}
        <span className="ml-auto font-mono text-xs tabular-nums text-muted">{clock(elapsed)}</span>
        {!running && (
          <Button size="sm" variant="ghost" onClick={onClose}>
            Close
          </Button>
        )}
      </div>

      <div className="mt-4 flex items-center justify-between text-xs text-muted">
        <span className="truncate pr-3">{running ? last : `${handled} of ${meta.totalAds} ads handled`}</span>
        <span className="shrink-0 font-mono tabular-nums">
          {handled} / {meta.totalAds}
        </span>
      </div>
      <div className="relative mt-1.5 h-2 overflow-hidden rounded-full bg-sunken">
        <div
          className={`h-full rounded-full transition-[width] duration-500 ease-out ${bad ? "bg-warn" : "bg-accent"}`}
          style={{ width: `${pct}%` }}
        />
        {running && (
          <span className="absolute inset-y-0 left-0 block w-1/4 animate-slide rounded-full bg-accent/40 motion-reduce:animate-none" />
        )}
      </div>

      {!meta.dryRun && (
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {(
            [
              ["Campaigns", campaigns.length],
              ["Ad sets", adSets.length],
              ["Ads created", made],
              ["Failed", failed],
            ] as const
          ).map(([k, v]) => (
            <div key={k} className="rounded-lg bg-sunken px-3 py-2.5">
              <div
                className={`font-mono text-xl font-semibold tabular-nums ${
                  k === "Failed" && v > 0 ? "text-danger" : ""
                }`}
              >
                {v}
              </div>
              <div className="text-xs text-muted">{k}</div>
            </div>
          ))}
        </div>
      )}

      {campaigns.length > 0 && (
        <div className="mt-4 max-h-[26rem] divide-y divide-line overflow-y-auto rounded-lg border border-line px-3">
          {campaigns.map((c, ci) => (
            <div key={`${c.id}-${ci}`} className="py-1">
              <Row item={c} accountId={meta.accountId} depth={0} />
              {adSets
                .filter((s) => s.parent === c.id)
                .map((s, si) => (
                  <div key={`${s.id}-${si}`}>
                    <Row item={s} accountId={meta.accountId} depth={1} />
                    {ads
                      .filter((a) => a.parent === s.id)
                      .map((a, ai) => (
                        <Row key={`${a.id ?? a.name}-${ai}`} item={a} accountId={meta.accountId} depth={2} />
                      ))}
                  </div>
                ))}
            </div>
          ))}
        </div>
      )}

      <details className="mt-4" open={meta.dryRun || crashed}>
        <summary className="cursor-pointer text-xs font-medium text-muted">Full log</summary>
        <div className="mt-2">
          <RunLog log={log} />
        </div>
      </details>
    </section>
  );
}
