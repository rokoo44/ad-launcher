"use client";

import { useMemo, useState } from "react";
import RunLog from "@/components/RunLog";
import { Button, Card, Check, Field, PageHeader, Pill, inputCls, textareaCls } from "@/components/ui";
import { streamRun, useFetch, useMetaStatus } from "@/lib/api";
import type { DuplicateRequest } from "@/lib/meta/types";
import {
  ACCOUNTS as DEMO_ACCOUNTS,
  MOCK_ACTIVITY,
  TREE as DEMO_TREE,
  type Account,
  type ActivityEntry,
  type Campaign,
} from "@/lib/mock";

const NO_TREE: Campaign[] = [];
const NO_ACCOUNT: Account = { id: "", name: "Loading…", currency: "" };
import { usePersisted } from "@/lib/store";
import { useRun } from "@/lib/useRun";

export default function DuplicatorPage() {
  const [accountId, setAccountId] = useState("");
  const [armed, setArmed] = useState(false);
  const [sources, setSources] = useState<string[]>([]);
  const [targets, setTargets] = useState<string[]>([]);
  const [pasted, setPasted] = useState("");
  const [q, setQ] = useState("");
  const [suffix, setSuffix] = useState("");
  const [paused, setPaused] = useState(true);
  const [, setActivity] = usePersisted<ActivityEntry[]>("activity.v1", MOCK_ACTIVITY);
  const run = useRun();

  const status = useMetaStatus();
  const live = Boolean(status.data?.connected);
  const demo = !status.loading && !live;
  const accountsQ = useFetch<Account[]>(live ? "/api/meta/accounts" : null);
  const accounts = demo ? DEMO_ACCOUNTS : (accountsQ.data ?? []);
  const account = accounts.find((a) => a.id === accountId) ?? accounts[0] ?? NO_ACCOUNT;
  const treeQ = useFetch<Campaign[]>(live && account.id ? `/api/meta/tree?account=${account.id}` : null);
  const tree = demo ? (DEMO_TREE[account.id] ?? NO_TREE) : (treeQ.data ?? NO_TREE);
  const loadError = accountsQ.error ?? treeQ.error;
  const { ads, adSets } = useMemo(() => {
    return {
      ads: tree.flatMap((c) =>
        c.adSets.flatMap((s) => s.ads.map((a) => ({ ...a, path: `${c.name} › ${s.name}` }))),
      ),
      adSets: tree.flatMap((c) => c.adSets.map((s) => ({ ...s, campaign: c.name }))),
    };
  }, [tree]);

  const pastedIds = pasted
    .split(/[\s,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const shownAds = ads.filter((a) => `${a.name} ${a.path} ${a.postId}`.toLowerCase().includes(q.toLowerCase()));
  const sourceCount = sources.length + pastedIds.length;
  const copies = sourceCount * targets.length;
  const toggle = (list: string[], id: string) =>
    list.includes(id) ? list.filter((x) => x !== id) : [...list, id];

  const record = (count: number, dest: { campaign: string; name: string }[], dryRun: boolean, failed = false) =>
    setActivity((a) => [
      {
        id: crypto.randomUUID(),
        at: new Date().toISOString(),
        kind: "duplicate",
        account: account.name,
        summary: `${failed ? "Failed: " : ""}${count} ad${count === 1 ? "" : "s"} copied to ${dest.length} ad set${
          dest.length === 1 ? "" : "s"
        }`,
        detail: [...dest.map((d) => `To: ${d.campaign} › ${d.name}`), "Post IDs kept"],
        dryRun,
      },
      ...a,
    ]);

  const duplicateLive = async () => {
    const dest = adSets.filter((s) => targets.includes(s.id));
    const body: DuplicateRequest = {
      accountId: account.id,
      adIds: sources,
      postIds: pastedIds,
      adSetIds: targets,
      suffix,
      paused,
    };
    run.begin();
    let ok = false;
    try {
      ok = await streamRun("/api/meta/duplicate", body, run.push);
    } catch (e) {
      run.push(`Failed: ${e instanceof Error ? e.message : "unknown error"}`);
    }
    run.end();
    record(sourceCount, dest, false, !ok);
  };

  const onCreate = () => {
    if (!live) return duplicate();
    if (armed) {
      setArmed(false);
      return duplicateLive();
    }
    setArmed(true);
    setTimeout(() => setArmed(false), 6000);
  };

  const duplicate = () => {
    const picked = ads.filter((a) => sources.includes(a.id));
    const dest = adSets.filter((s) => targets.includes(s.id));
    const steps = ["Dry run started (Meta not connected, nothing is sent)"];
    for (const d of dest) {
      steps.push(`Ad set: ${d.campaign} › ${d.name}`);
      picked.forEach((a) => steps.push(`  Copy ${a.name}${suffix} (post ${a.postId})${paused ? " (paused)" : ""}`));
      pastedIds.forEach((id) => steps.push(`  Copy post ${id}${paused ? " (paused)" : ""}`));
    }
    steps.push(`Done: ${copies} cop${copies === 1 ? "y" : "ies"} created`);
    run.start(steps, () => record(sourceCount, dest, true));
  };

  return (
    <>
      <PageHeader
        title="Duplicator"
        subtitle="Copy winning ads into other ad sets by post ID, so likes, comments and shares carry over."
        right={
          <select
            aria-label="Ad account"
            value={account.id}
            onChange={(e) => {
              setAccountId(e.target.value);
              setSources([]);
              setTargets([]);
            }}
            className={`${inputCls} w-56!`}
          >
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name} ({a.currency})
              </option>
            ))}
          </select>
        }
      />
      {loadError && (
        <p className="mb-4 rounded-lg bg-warn-soft px-4 py-3 text-sm text-warn">
          Meta returned an error while loading your account: {loadError}
        </p>
      )}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-6">
          <Card
            step={1}
            title="Ads to copy"
            right={<Pill tone={sourceCount ? "accent" : "neutral"}>{sourceCount} selected</Pill>}
          >
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search by ad, campaign or post ID"
              className={inputCls}
            />
            <ul className="max-h-72 divide-y divide-line overflow-y-auto rounded-lg border border-line">
              {shownAds.map((a) => (
                <li key={a.id}>
                  <label className="flex cursor-pointer items-center gap-3 px-3 py-2 hover:bg-sunken">
                    <input
                      type="checkbox"
                      className="h-4 w-4"
                      checked={sources.includes(a.id)}
                      onChange={() => setSources((s) => toggle(s, a.id))}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm">{a.name}</span>
                      <span className="block truncate text-xs text-muted">{a.path}</span>
                    </span>
                    <span className="hidden font-mono text-[11px] text-muted sm:block">{a.postId}</span>
                    <Pill tone={a.status === "ACTIVE" ? "accent" : "neutral"}>{a.status.toLowerCase()}</Pill>
                  </label>
                </li>
              ))}
              {shownAds.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted">Nothing matches.</li>}
            </ul>
            <Field label="Or paste post IDs" hint="One per line, or separated by commas.">
              <textarea
                rows={2}
                value={pasted}
                onChange={(e) => setPasted(e.target.value)}
                placeholder="1000000001_9077777771"
                className={`${textareaCls} font-mono`}
              />
            </Field>
          </Card>

          <Card
            step={2}
            title="Destination ad sets"
            right={<Pill tone={targets.length ? "accent" : "neutral"}>{targets.length} selected</Pill>}
          >
            <ul className="divide-y divide-line rounded-lg border border-line">
              {adSets.map((s) => (
                <li key={s.id}>
                  <label className="flex cursor-pointer items-center gap-3 px-3 py-2 hover:bg-sunken">
                    <input
                      type="checkbox"
                      className="h-4 w-4"
                      checked={targets.includes(s.id)}
                      onChange={() => setTargets((t) => toggle(t, s.id))}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm">{s.name}</span>
                      <span className="block truncate text-xs text-muted">{s.campaign}</span>
                    </span>
                    <span className="text-xs text-muted">{s.ads.length} ads</span>
                  </label>
                </li>
              ))}
            </ul>
          </Card>

          <Card step={3} title="Options">
            <Field label="Add to the end of each ad name" className="max-w-xs">
              <input value={suffix} onChange={(e) => setSuffix(e.target.value)} placeholder="_copy" className={inputCls} />
            </Field>
            <Check checked={paused} onChange={setPaused} label="Create copies paused" />
          </Card>
        </div>

        <aside className="space-y-4 rounded-xl border border-line bg-surface p-5 lg:sticky lg:top-20">
          <h2 className="text-[15px] font-semibold tracking-tight">Copy summary</h2>
          <div className="grid grid-cols-3 gap-2">
            {[
              ["Ads", sourceCount],
              ["Ad sets", targets.length],
              ["Copies", copies],
            ].map(([k, v]) => (
              <div key={k} className="rounded-lg bg-sunken px-3 py-2.5">
                <div className="font-mono text-xl font-semibold tabular-nums">{v}</div>
                <div className="text-xs text-muted">{k}</div>
              </div>
            ))}
          </div>
          <Button variant="primary" size="lg" className="w-full" disabled={!copies || run.running} onClick={onCreate}>
            {run.running
              ? "Running…"
              : `${armed ? "Click again to create" : "Create"} ${copies} cop${copies === 1 ? "y" : "ies"}${
                  live ? "" : " (dry run)"
                }`}
          </Button>
          <p className="text-center text-xs text-muted">
            {live
              ? `Creates the copies in ${account.name} through the Meta API.`
              : "Meta isn’t connected, so this plays the copy without sending anything."}
          </p>
          <RunLog log={run.log} />
        </aside>
      </div>
    </>
  );
}
