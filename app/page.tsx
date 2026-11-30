"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import LaunchPanel, { type RunMeta } from "@/components/LaunchPanel";
import MediaThumb from "@/components/MediaThumb";
import TemplatePicker from "@/components/TemplatePicker";
import {
  Button,
  Card,
  Check,
  Choice,
  Field,
  PageHeader,
  Pill,
  Segmented,
  Sub,
  inputCls,
  textareaCls,
} from "@/components/ui";
import {
  DEFAULT_BUILD,
  dateTokens,
  launchSteps,
  planLaunch,
  resolveTemplate,
  type Build,
  type Plan,
  type Preset,
} from "@/lib/launch";
import { ACCEPTED, formatBytes, groupMedia, toMediaItem, type MediaItem } from "@/lib/media";
import { streamRun, useFetch, useMetaStatus } from "@/lib/api";
import { ENHANCEMENTS, type LaunchRequest, type RunItem } from "@/lib/meta/types";
import { useUploads, type UploadState } from "@/lib/uploads";
import {
  ACCOUNTS as DEMO_ACCOUNTS,
  CTAS,
  IG_ACCOUNTS as DEMO_IG,
  MOCK_ACTIVITY,
  PAGES as DEMO_PAGES,
  TREE as DEMO_TREE,
  type Account,
  type ActivityEntry,
  type Campaign,
} from "@/lib/mock";
import { useDateTokens, usePersisted } from "@/lib/store";
import { useSession } from "@/lib/session";
import { useRun } from "@/lib/useRun";

const NO_PRESETS: Preset[] = [];
const NO_MEDIA: MediaItem[] = [];
const NO_TREE: Campaign[] = [];
const NO_ACCOUNT: Account = { id: "", name: "Loading…", currency: "" };
type Named = { id: string; name: string };
const GROUP_TITLE = { image: "Images", video: "Videos" } as const;

const Spinner = ({ className = "" }: { className?: string }) => (
  <span
    aria-hidden
    className={`inline-block h-3 w-3 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-none ${className}`}
  />
);

/** The combined upload state of the files that make up one ad. */
function groupState(states: (UploadState | undefined)[]): UploadState | undefined {
  const known = states.filter(Boolean) as UploadState[];
  if (!known.length) return undefined;
  const error = known.find((s) => s.status === "error");
  if (error) return error;
  const moving = known.filter((s) => s.status === "uploading");
  if (moving.length) {
    // Average across the ratios, counting finished ones as complete.
    const sum = known.reduce((n, s) => n + (s.status === "done" ? 1 : (s.progress ?? 0)), 0);
    return { status: "uploading", progress: sum / known.length };
  }
  if (known.some((s) => s.status === "queued")) return { status: "queued" };
  if (known.some((s) => s.status === "ready")) return { status: "ready" };
  return { status: "done" };
}

function TextList({
  label,
  values,
  onChange,
  placeholder,
  multiline,
}: {
  label: string;
  values: string[];
  onChange: (v: string[]) => void;
  placeholder: string;
  multiline?: boolean;
}) {
  const setAt = (i: number, v: string) => onChange(values.map((x, j) => (j === i ? v : x)));
  return (
    <div>
      <div className="mb-1 flex items-center justify-between">
        <span className="text-xs font-medium text-muted">{label}</span>
        <Button
          size="sm"
          variant="ghost"
          disabled={values.length >= 5}
          onClick={() => onChange([...values, ""])}
        >
          + Add variation
        </Button>
      </div>
      <div className="space-y-2">
        {values.map((v, i) => (
          <div key={i} className="flex items-start gap-2">
            {multiline ? (
              <textarea
                rows={4}
                value={v}
                onChange={(e) => setAt(i, e.target.value)}
                placeholder={placeholder}
                className={textareaCls}
              />
            ) : (
              <input
                value={v}
                onChange={(e) => setAt(i, e.target.value)}
                placeholder={placeholder}
                className={inputCls}
              />
            )}
            {values.length > 1 && (
              <Button
                variant="ghost"
                aria-label={`Remove ${label} ${i + 1}`}
                onClick={() => onChange(values.filter((_, j) => j !== i))}
              >
                ✕
              </Button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function Tokens({ tokens, onInsert }: { tokens: string[]; onInsert: (t: string) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
      Insert:
      {tokens.map((t) => (
        <button
          key={t}
          type="button"
          onClick={() => onInsert(`{${t}}`)}
          className="rounded bg-sunken px-1.5 py-0.5 font-mono text-[11px] text-ink hover:bg-accent-soft"
        >
          {`{${t}}`}
        </button>
      ))}
    </div>
  );
}

function Summary({
  plan,
  currency,
  build,
  running,
  onRun,
  live,
  accountName,
  wait,
  children,
}: {
  plan: Plan;
  currency: string;
  build: Build;
  running: boolean;
  onRun: () => void;
  live: boolean;
  accountName: string;
  /** Why the launch has to wait, when files are not in Meta yet. */
  wait?: string;
  children: React.ReactNode;
}) {
  const ready = plan.issues.length === 0;
  const [armed, setArmed] = useState(false);
  const count = `${plan.adCount} ad${plan.adCount === 1 ? "" : "s"}`;
  // A real launch takes two clicks: the first one arms the button for a few seconds.
  const click = () => {
    if (!live || armed) {
      setArmed(false);
      onRun();
      return;
    }
    setArmed(true);
    setTimeout(() => setArmed(false), 6000);
  };
  const first = plan.campaigns[0];
  return (
    <div className="space-y-4 rounded-xl border border-line bg-surface p-5">
      <div className="flex items-center justify-between">
        <h2 className="text-[15px] font-semibold tracking-tight">Launch summary</h2>
        <Pill tone={build.paused ? "neutral" : "accent"}>{build.paused ? "paused" : "live"}</Pill>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {[
          ["Campaigns", plan.campaignCount],
          ["Ad sets", plan.adSetCount],
          ["Ads", plan.adCount],
        ].map(([k, v]) => (
          <div key={k} className="rounded-lg bg-sunken px-3 py-2.5">
            <div className="font-mono text-xl font-semibold tabular-nums">{v}</div>
            <div className="text-xs text-muted">{k}</div>
          </div>
        ))}
      </div>

      {first && (
        <div className="max-h-72 overflow-y-auto rounded-lg border border-line p-3 text-sm">
          <div className="flex items-center gap-2">
            <span className="truncate font-medium">{first.name}</span>
            {first.isNew && <Pill tone="accent">new</Pill>}
            {plan.campaignCount > 1 && <Pill>×{plan.campaignCount}</Pill>}
          </div>
          {build.campaignMode !== "existing" && build.budgetLevel === "campaign" && Number(build.budget) > 0 && (
            <div className="text-xs text-muted">
              {currency} {build.budget} {build.budgetType}
            </div>
          )}
          <ul className="mt-2 space-y-2 border-l border-line pl-3">
            {first.adSets.map((s, i) => (
              <li key={i}>
                <div className="flex items-center gap-2">
                  <span className="truncate">{s.name}</span>
                  {s.isNew && <Pill tone="accent">new</Pill>}
                  <span className="ml-auto shrink-0 text-xs text-muted">
                    {s.ads.length} ad{s.ads.length === 1 ? "" : "s"}
                  </span>
                </div>
                <ul className="mt-1 space-y-0.5 border-l border-line pl-3">
                  {s.ads.slice(0, 6).map((a) => (
                    <li key={a.key} className="flex items-center gap-1.5 text-xs text-muted">
                      <span className="truncate font-mono">{a.name}</span>
                      {a.variants.length > 1 && <Pill>{a.variants.length} ratios</Pill>}
                      {a.headlines.length + a.primaryTexts.length > 2 && <Pill>flex text</Pill>}
                    </li>
                  ))}
                  {s.ads.length > 6 && (
                    <li className="text-xs text-muted">and {s.ads.length - 6} more</li>
                  )}
                  {s.ads.length === 0 && <li className="text-xs text-muted">No ads yet</li>}
                </ul>
              </li>
            ))}
          </ul>
        </div>
      )}

      {!ready && (
        <ul className="space-y-1 rounded-lg bg-warn-soft px-3 py-2.5 text-xs text-warn">
          {plan.issues.map((i) => (
            <li key={i}>• {i}</li>
          ))}
        </ul>
      )}

      <Button
        variant="primary"
        size="lg"
        className="w-full"
        disabled={!ready || running || Boolean(wait)}
        onClick={click}
      >
        {running
          ? "Running…"
          : !live
            ? `Create ${count} (dry run)`
            : armed
              ? `Click again to create ${count}`
              : `Create ${count}`}
      </Button>
      <p className={`text-center text-xs ${wait ? "font-medium text-warn" : "text-muted"}`}>
        {wait
          ? wait
          : live
          ? `Creates the ads in ${accountName} through the Meta API.`
          : "Meta isn’t connected, so this plays the launch without sending anything."}
      </p>
      {children}
    </div>
  );
}

export default function UploaderPage() {
  const [build, setBuild] = usePersisted<Build>("build.v1", DEFAULT_BUILD);
  const [presets, setPresets] = usePersisted<Preset[]>("presets.v1", NO_PRESETS);
  const [queue, setQueue] = usePersisted<MediaItem[]>("queue.v1", NO_MEDIA);
  const [, setActivity] = usePersisted<ActivityEntry[]>("activity.v1", MOCK_ACTIVITY);
  const [local, setLocal] = useSession<MediaItem[]>("local-media", NO_MEDIA);
  const [dragging, setDragging] = useState(false);
  const [rejected, setRejected] = useState<string[]>([]);
  const [presetName, setPresetName] = useState("");
  const [presetNote, setPresetNote] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const run = useRun();
  const [results, setResults] = useState<RunItem[]>([]);
  const [runMeta, setRunMeta] = useState<RunMeta | null>(null);
  const panel = useRef<HTMLDivElement>(null);

  const set = <K extends keyof Build>(key: K, value: Build[K]) =>
    setBuild((b) => ({ ...b, [key]: value }));

  const status = useMetaStatus();
  const live = Boolean(status.data?.connected);
  const demo = !status.loading && !live;
  const accountsQ = useFetch<Account[]>(live ? "/api/meta/accounts" : null);
  const accounts = demo ? DEMO_ACCOUNTS : (accountsQ.data ?? []);
  const account = accounts.find((a) => a.id === build.accountId) ?? accounts[0] ?? NO_ACCOUNT;
  const treeQ = useFetch<Campaign[]>(live && account.id ? `/api/meta/tree?account=${account.id}` : null);
  const tree = useMemo(
    () => (demo ? (DEMO_TREE[account.id] ?? NO_TREE) : (treeQ.data ?? NO_TREE)),
    [demo, account.id, treeQ.data],
  );
  const idQ = useFetch<{ pages: Named[]; igAccounts: Named[] }>(live ? "/api/meta/identities" : null);
  const pages = demo ? DEMO_PAGES : (idQ.data?.pages ?? []);
  const igAccounts = demo ? DEMO_IG : (idQ.data?.igAccounts ?? []);
  const pageId = pages.some((p) => p.id === build.pageId) ? build.pageId : (pages[0]?.id ?? "");
  const igId = igAccounts.some((p) => p.id === build.igId) ? build.igId : (igAccounts[0]?.id ?? "");
  const loadError = accountsQ.error ?? treeQ.error ?? idQ.error;
  const media = useMemo(() => [...queue, ...local], [queue, local]);
  const groups = useMemo(() => groupMedia(media), [media]);
  const tpl = useMemo(() => resolveTemplate(tree, build.template), [tree, build.template]);
  const dates = useDateTokens(dateTokens);
  const plan = useMemo(() => planLaunch(build, groups, tpl, dates), [build, groups, tpl, dates]);
  const uploads = useUploads(account.id, media, live);
  const tracked = media.map((m) => uploads.stateOf(m)).filter(Boolean) as UploadState[];
  const uploaded = tracked.filter((s) => s.status === "done").length;
  const uploadErrors = tracked.filter((s) => s.status === "error").length;
  const notSent = tracked.filter((s) => s.status === "ready").length;
  const uploading = tracked.some((s) => s.status === "queued" || s.status === "uploading");

  const addFiles = (files: FileList | File[]) => {
    const bad: string[] = [];
    const next: MediaItem[] = [];
    for (const f of Array.from(files)) {
      const item = toMediaItem(f);
      if (!item) bad.push(f.name);
      else if (![...media, ...next].some((m) => m.id === item.id)) next.push(item);
    }
    setRejected(bad);
    if (next.length) setLocal((l) => [...l, ...next]);
  };

  const removeGroup = (base: string, kind: string) => {
    local
      .filter((m) => m.base === base && m.kind === kind && m.url)
      .forEach((m) => URL.revokeObjectURL(m.url!));
    setLocal((l) => l.filter((m) => !(m.base === base && m.kind === kind)));
    setQueue((q) => q.filter((m) => !(m.base === base && m.kind === kind)));
  };

  const clearMedia = () => {
    local.forEach((m) => m.url && URL.revokeObjectURL(m.url));
    setLocal([]);
    setQueue([]);
  };

  const setOverride = (key: string, field: "headline" | "primary", value: string) =>
    setBuild((b) => ({
      ...b,
      overrides: {
        ...b.overrides,
        [key]: { ...(b.overrides[key] ?? { headline: "", primary: "" }), [field]: value },
      },
    }));

  const toggleEnhancement = (key: string) =>
    set(
      "enhancements",
      build.enhancements.includes(key)
        ? build.enhancements.filter((k) => k !== key)
        : [...build.enhancements, key],
    );
  const allEnhancements = Object.entries(ENHANCEMENTS).flatMap(([g, list]) =>
    list.map((f) => `${g}:${f.key}`),
  );

  const flashPreset = (text: string) => {
    setPresetNote(text);
    setTimeout(() => setPresetNote(""), 3500);
  };
  const savePreset = () => {
    const name = presetName.trim();
    if (!name) return;
    setPresets((p) => [...p.filter((x) => x.name !== name), { id: crypto.randomUUID(), name, build }]);
    setPresetName("");
    flashPreset(`Saved “${name}”`);
  };
  // The preset whose settings are on screen right now, if any.
  const buildKey = JSON.stringify(build);
  const activePreset = presets.find((p) => JSON.stringify(p.build) === buildKey);

  const record = (dryRun: boolean, failed = false) =>
    setActivity((a) => [
      {
        id: crypto.randomUUID(),
        at: new Date().toISOString(),
        kind: "launch",
        account: account.name,
        summary: `${failed ? "Failed: " : ""}${plan.adCount} ad${plan.adCount === 1 ? "" : "s"} into ${
          plan.adSetCount
        } ad set${plan.adSetCount === 1 ? "" : "s"}`,
        detail: [
          `Campaign: ${plan.campaigns[0]?.name ?? ""}${plan.campaignCount > 1 ? ` (×${plan.campaignCount})` : ""}`,
          ...(plan.campaigns[0]?.adSets ?? []).slice(0, 5).map((s) => `Ad set: ${s.name} (${s.ads.length} ads)`),
          `${plan.fileCount} files`,
          build.paused ? "Ads created paused" : "Ads created live",
        ],
        dryRun,
      },
      ...a,
    ]);

  const launch = async () => {
    setResults([]);
    setRunMeta({ startedAt: Date.now(), totalAds: plan.adCount, accountId: account.id, dryRun: !live });
    setTimeout(() => panel.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
    if (!live) {
      run.start(launchSteps(plan, media, build), () => record(true));
      return;
    }
    run.begin();
    let ok = false;
    let failedAds = 0;
    try {
      // 1. The files started uploading when they were added; wait for any still on their way.
      const refs = new Map<string, { hash?: string; videoId?: string }>();
      const waiting = media.filter((m) => uploads.stateOf(m)?.status !== "done").length;
      run.push(
        waiting
          ? `Waiting for ${waiting} file${waiting === 1 ? "" : "s"} to finish uploading to Meta`
          : `All ${media.length} file${media.length === 1 ? " is" : "s are"} already in Meta`,
      );
      for (const m of media) refs.set(m.id, await uploads.ensure(m));
      // 2. Hand the plan to the server, which creates everything and streams progress back.
      const num = (v: string) => (Number(v) > 0 ? Number(v) : undefined);
      const body: LaunchRequest = {
        accountId: account.id,
        currency: account.currency,
        templateAdId: tpl.ad!.id,
        campaigns: plan.campaigns.map((c) => ({
          name: c.name,
          isNew: c.isNew,
          adSets: c.adSets.map((s) => ({
            name: s.name,
            isNew: s.isNew,
            ads: s.ads.map((a) => ({
              key: a.key,
              name: a.name,
              kind: a.variants[0].kind,
              assets: a.variants.map((v) => ({ ratio: v.ratio, ...refs.get(v.id) })),
              headlines: a.headlines,
              primaryTexts: a.primaryTexts,
            })),
          })),
        })),
        budget:
          build.campaignMode !== "existing" && build.budgetLevel === "campaign" && num(build.budget)
            ? { type: build.budgetType, amount: Number(build.budget) }
            : undefined,
        minSpend: build.adSetMode !== "existing" ? num(build.minSpend) : undefined,
        maxSpend: build.adSetMode !== "existing" ? num(build.maxSpend) : undefined,
        pageId,
        igId: igId || undefined,
        description: build.descriptions.map((d) => d.trim()).find(Boolean),
        cta: build.cta,
        url: build.url.trim(),
        displayUrl: build.displayUrl.trim() || undefined,
        enhancements: build.enhancements,
        paused: build.paused,
        startAt: build.scheduled && build.startAt ? new Date(build.startAt).toISOString() : undefined,
      };
      ok = await streamRun("/api/meta/launch", body, (text, item) => {
        run.push(text);
        if (item) {
          setResults((r) => [...r, item]);
          if (item.error) failedAds += 1;
        }
      });
    } catch (e) {
      run.push(`Failed: ${e instanceof Error ? e.message : "unknown error"}`);
    }
    run.end();
    record(false, !ok || failedAds > 0);
  };

  const firstAdSets = plan.campaigns[0]?.adSets ?? [];

  return (
    <>
      <PageHeader
        title="Uploader"
        subtitle="Drop creatives, copy settings from an existing ad, and launch the batch in one go."
        right={
          <div className="flex items-center gap-2">
            <select
              aria-label="Ad account"
              value={account.id}
              onChange={(e) => setBuild((b) => ({ ...b, accountId: e.target.value, template: {} }))}
              className={`${inputCls} w-56!`}
            >
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.currency})
                </option>
              ))}
            </select>
            <Button variant="ghost" onClick={() => setBuild({ ...DEFAULT_BUILD, accountId: account.id })}>
              Reset
            </Button>
          </div>
        }
      />

      {demo && (
        <p className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-warn-soft px-4 py-3 text-sm text-warn">
          You’re looking at demo data, so nothing here reaches Meta yet.
          <Link href="/welcome" className="font-medium underline underline-offset-2">
            Connect your ad accounts
          </Link>
        </p>
      )}
      {loadError && (
        <p className="mb-4 rounded-lg bg-warn-soft px-4 py-3 text-sm text-warn">
          Meta returned an error while loading your account: {loadError}
        </p>
      )}
      {runMeta && (
        <div ref={panel} className="mb-6 scroll-mt-20">
          <LaunchPanel
            meta={runMeta}
            running={run.running}
            log={run.log}
            items={results}
            onClose={() => setRunMeta(null)}
          />
        </div>
      )}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-6">
          {/* 1. Media */}
          <Card
            step={1}
            title="Creatives"
            hint="Name the ratios (hook_4x5.mp4, hook_9x16.mp4) and matching files become one ad."
            right={
              media.length > 0 && (
                <Button size="sm" variant="ghost" onClick={clearMedia}>
                  Clear all
                </Button>
              )
            }
          >
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                addFiles(e.dataTransfer.files);
              }}
              className={`grid place-items-center rounded-lg border-2 border-dashed px-4 py-9 text-center transition-colors ${
                dragging ? "border-accent bg-accent-soft/50" : "border-line"
              }`}
            >
              <input
                ref={fileInput}
                type="file"
                multiple
                hidden
                accept={ACCEPTED.map((e) => `.${e}`).join(",")}
                onChange={(e) => {
                  if (e.target.files) addFiles(e.target.files);
                  e.target.value = "";
                }}
              />
              <p className="text-sm">
                Drag and drop files here, or{" "}
                <button
                  type="button"
                  onClick={() => fileInput.current?.click()}
                  className="font-medium text-accent underline-offset-2 hover:underline"
                >
                  browse
                </button>
              </p>
              <p className="mt-1 text-xs text-muted">
                JPG, PNG, WEBP, GIF, MP4, MOV, M4V
              </p>
            </div>
            {rejected.length > 0 && (
              <p className="rounded-lg bg-warn-soft px-3 py-2 text-xs text-warn">
                Skipped unsupported files: {rejected.join(", ")}
              </p>
            )}
            {tracked.length > 0 && (
              <div className="rounded-lg bg-sunken px-3 py-2.5">
                <div className="flex items-center gap-2 text-sm">
                  {uploading ? (
                    <Spinner className="text-accent" />
                  ) : notSent ? null : (
                    <span className={uploadErrors ? "text-danger" : "text-accent"}>{uploadErrors ? "!" : "✓"}</span>
                  )}
                  <span className="font-medium">
                    {uploading
                      ? "Uploading to Meta"
                      : notSent
                        ? `${notSent} file${notSent === 1 ? "" : "s"} ready, nothing sent to Meta yet`
                        : uploadErrors
                        ? `${uploadErrors} file${uploadErrors === 1 ? "" : "s"} didn’t upload`
                        : "Everything is in Meta"}
                  </span>
                  <span className="ml-auto font-mono text-xs tabular-nums text-muted">
                    {uploaded} of {tracked.length} files
                  </span>
                  {notSent > 0 && !uploading && (
                    <Button size="sm" variant="primary" onClick={uploads.start}>
                      Upload to Meta
                    </Button>
                  )}
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line">
                  <div
                    className="h-full rounded-full bg-accent transition-[width] duration-500 ease-out"
                    style={{
                      width: `${
                        (tracked.reduce((n, s) => n + (s.status === "done" ? 1 : (s.progress ?? 0)), 0) /
                          tracked.length) *
                        100
                      }%`,
                    }}
                  />
                </div>
              </div>
            )}
            {groups.length > 0 && (
              <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line">
                {groups.map((g) => {
                  const state = groupState(g.variants.map((v) => uploads.stateOf(v)));
                  return (
                  <li key={`${g.kind}:${g.base}`} className="relative flex items-center gap-3 px-3 py-2.5">
                    <div className="relative flex shrink-0 -space-x-2">
                      {g.variants.slice(0, 3).map((v) => (
                        <MediaThumb
                          key={v.id}
                          item={v}
                          className={`h-11 w-11 ring-2 ring-surface transition-opacity ${
                            state?.status === "uploading" || state?.status === "queued" ? "opacity-50" : ""
                          }`}
                        />
                      ))}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-mono text-sm">{g.base}</div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted">
                        <Pill>{g.kind}</Pill>
                        {g.variants.map((v) => (
                          <Pill key={v.id} tone={v.ratio ? "accent" : "neutral"}>
                            {v.ratio ?? "auto"}
                          </Pill>
                        ))}
                        <span>{formatBytes(g.variants.reduce((n, v) => n + v.size, 0))}</span>
                        {g.variants.some((v) => v.source === "library") && <span>from library</span>}
                      </div>
                      {state?.status === "error" && (
                        <div className="mt-1 text-xs text-danger">{state.error}</div>
                      )}
                    </div>
                    {state?.status === "uploading" && (
                      <span className="flex shrink-0 items-center gap-1.5 text-xs text-accent">
                        <Spinner /> Uploading{state.progress ? ` ${Math.round(state.progress * 100)}%` : ""}
                      </span>
                    )}
                    {state?.status === "queued" && <span className="shrink-0 text-xs text-muted">Waiting</span>}
                    {state?.status === "ready" && <span className="shrink-0 text-xs text-muted">Not uploaded</span>}
                    {state?.status === "done" && g.variants.some((v) => v.source === "local") && (
                      <span className="shrink-0 text-xs font-medium text-accent">✓ In Meta</span>
                    )}
                    {state?.status === "error" && (
                      <Button
                        size="sm"
                        onClick={() => g.variants.forEach((v) => uploads.stateOf(v)?.status === "error" && uploads.retry(v))}
                      >
                        Retry
                      </Button>
                    )}
                    {state?.status === "uploading" && (
                      <span className="pointer-events-none absolute inset-x-0 bottom-0 h-0.5 overflow-hidden">
                        {state.progress ? (
                          <span
                            className="block h-full bg-accent transition-[width] duration-500 ease-out"
                            style={{ width: `${state.progress * 100}%` }}
                          />
                        ) : (
                          <span className="block h-full w-1/4 animate-slide rounded-full bg-accent motion-reduce:animate-none" />
                        )}
                      </span>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Remove ${g.base}`}
                      onClick={() => removeGroup(g.base, g.kind)}
                    >
                      ✕
                    </Button>
                  </li>
                  );
                })}
              </ul>
            )}
          </Card>

          {/* 2. Template */}
          <Card
            step={2}
            title="Template ad"
            hint="Targeting, optimisation, placements and tracking are copied from the ad you pick."
            right={
              presets.length > 0 && (
                <select
                  aria-label="Load preset"
                  value={activePreset?.id ?? ""}
                  onChange={(e) => {
                    const p = presets.find((x) => x.id === e.target.value);
                    if (!p) return;
                    setBuild(p.build);
                    flashPreset(`Loaded “${p.name}”`);
                  }}
                  className={`${inputCls} w-52!`}
                >
                  <option value="">{activePreset ? "Load preset…" : "Load preset… (none loaded)"}</option>
                  {presets.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              )
            }
          >
            <TemplatePicker tree={tree} value={build.template} onChange={(v) => set("template", v)} />
            {tpl.ad && (
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg bg-sunken px-3 py-2.5 text-sm">
                <span className="text-muted">Copying from</span>
                <span>{tpl.campaign?.name}</span>
                <span className="text-muted">›</span>
                <span>{tpl.adSet?.name}</span>
                <span className="text-muted">›</span>
                <span className="font-medium">{tpl.ad.name}</span>
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <input
                value={presetName}
                onChange={(e) => setPresetName(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && savePreset()}
                placeholder="Preset name"
                className={`${inputCls} w-52!`}
              />
              <Button onClick={savePreset} disabled={!presetName.trim()}>
                Save whole setup as preset
              </Button>
              {presets.length > 0 && (
                <Button variant="ghost" onClick={() => setPresets([])}>
                  Delete presets
                </Button>
              )}
              {presetNote ? (
                <span className="animate-rise text-sm font-medium text-accent motion-reduce:animate-none">
                  ✓ {presetNote}
                </span>
              ) : activePreset ? (
                <span className="text-sm text-muted">Using preset “{activePreset.name}”</span>
              ) : presets.length > 0 ? (
                <span className="text-sm text-muted">Changed since the last preset</span>
              ) : null}
            </div>
          </Card>

          {/* 3. Structure */}
          <Card step={3} title="Structure" hint="Where the new ads go and what they’re called.">
            <Sub title="Campaign">
              <Choice
                name="campaign"
                value="existing"
                current={build.campaignMode}
                onSelect={(v) => set("campaignMode", v)}
                label="Use the template’s campaign"
                hint={tpl.campaign?.name}
              />
              {(["new", "multiple"] as const).map((mode) => (
                <Choice
                  key={mode}
                  name="campaign"
                  value={mode}
                  current={build.campaignMode}
                  onSelect={(v) => set("campaignMode", v)}
                  label={mode === "new" ? "Create a new campaign" : "Create several new campaigns"}
                  hint={mode === "multiple" ? "Each one gets the full set of ad sets and ads." : undefined}
                >
                  <Field label="Campaign name">
                    <input
                      value={build.campaignName}
                      onChange={(e) => set("campaignName", e.target.value)}
                      className={inputCls}
                    />
                  </Field>
                  <Tokens
                    tokens={["date", "short_date"]}
                    onInsert={(t) => set("campaignName", build.campaignName + t)}
                  />
                  <div className="flex flex-wrap items-end gap-3">
                    {mode === "multiple" && (
                      <Field label="How many" className="w-24">
                        <input
                          type="number"
                          min={2}
                          max={20}
                          value={build.campaignCount}
                          onChange={(e) => set("campaignCount", Number(e.target.value))}
                          className={inputCls}
                        />
                      </Field>
                    )}
                    <div>
                      <span className="mb-1 block text-xs font-medium text-muted">Budget set on</span>
                      <Segmented
                        value={build.budgetLevel}
                        onChange={(v) => set("budgetLevel", v)}
                        options={[
                          { value: "campaign", label: "Campaign" },
                          { value: "adset", label: "Ad sets" },
                        ]}
                      />
                    </div>
                    {build.budgetLevel === "campaign" && (
                      <>
                        <Field label={`Budget (${account.currency})`} className="w-32">
                          <input
                            inputMode="decimal"
                            value={build.budget}
                            onChange={(e) => set("budget", e.target.value.replace(/[^\d.]/g, ""))}
                            placeholder="100"
                            className={inputCls}
                          />
                        </Field>
                        <Segmented
                          value={build.budgetType}
                          onChange={(v) => set("budgetType", v)}
                          options={[
                            { value: "daily", label: "Daily" },
                            { value: "lifetime", label: "Lifetime" },
                          ]}
                        />
                      </>
                    )}
                  </div>
                </Choice>
              ))}
            </Sub>

            <Sub title="Ad sets">
              <Choice
                name="adset"
                value="existing"
                current={build.adSetMode}
                onSelect={(v) => set("adSetMode", v)}
                label={
                  build.campaignMode === "existing"
                    ? "Add to the template’s ad set"
                    : "One ad set, copied from the template"
                }
                hint={tpl.adSet?.name}
              />
              {(
                [
                  ["new", "Create one new ad set", "All ads go into it."],
                  ["perUpload", "One ad set per creative", "Each creative gets its own ad set."],
                  ["autoDivide", "Auto-divide into ad sets", "Split the batch into ad sets of a fixed size."],
                ] as const
              ).map(([mode, label, hint]) => (
                <Choice
                  key={mode}
                  name="adset"
                  value={mode}
                  current={build.adSetMode}
                  onSelect={(v) => set("adSetMode", v)}
                  label={label}
                  hint={hint}
                >
                  <Field label="Ad set name">
                    <input
                      value={build.adSetName}
                      onChange={(e) => set("adSetName", e.target.value)}
                      className={inputCls}
                    />
                  </Field>
                  <Tokens
                    tokens={["date", "short_date"]}
                    onInsert={(t) => set("adSetName", build.adSetName + t)}
                  />
                  <div className="flex flex-wrap gap-3">
                    {mode === "autoDivide" && (
                      <Field label="Ads per ad set" className="w-28">
                        <input
                          type="number"
                          min={1}
                          value={build.adsPerAdSet}
                          onChange={(e) => set("adsPerAdSet", Number(e.target.value))}
                          className={inputCls}
                        />
                      </Field>
                    )}
                    <Field label={`Min spend (${account.currency})`} className="w-32">
                      <input
                        inputMode="decimal"
                        value={build.minSpend}
                        onChange={(e) => set("minSpend", e.target.value.replace(/[^\d.]/g, ""))}
                        className={inputCls}
                      />
                    </Field>
                    <Field label={`Max spend (${account.currency})`} className="w-32">
                      <input
                        inputMode="decimal"
                        value={build.maxSpend}
                        onChange={(e) => set("maxSpend", e.target.value.replace(/[^\d.]/g, ""))}
                        className={inputCls}
                      />
                    </Field>
                  </div>
                </Choice>
              ))}
            </Sub>

            <Sub title="Ad names">
              <Check
                checked={build.useNamePattern}
                onChange={(v) => set("useNamePattern", v)}
                label="Use a custom name pattern"
                hint="Off: each ad is named after its file."
              />
              {build.useNamePattern && (
                <div className="space-y-2 pl-6">
                  <input
                    value={build.namePattern}
                    onChange={(e) => set("namePattern", e.target.value)}
                    className={`${inputCls} font-mono`}
                  />
                  <Tokens
                    tokens={["file", "index", "date", "short_date", "type", "ratios"]}
                    onInsert={(t) => set("namePattern", build.namePattern + t)}
                  />
                  {firstAdSets[0]?.ads[0] && (
                    <p className="text-xs text-muted">
                      First ad: <span className="font-mono text-ink">{firstAdSets[0].ads[0].name}</span>
                    </p>
                  )}
                </div>
              )}
            </Sub>
          </Card>

          {/* 4. Identity */}
          <Card step={4} title="Profile" hint="Who the ads run as.">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Facebook Page">
                <select value={pageId} onChange={(e) => set("pageId", e.target.value)} className={inputCls}>
                  {pages.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Instagram account">
                <select value={igId} onChange={(e) => set("igId", e.target.value)} className={inputCls}>
                  {igAccounts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
          </Card>

          {/* 5. Copy */}
          <Card
            step={5}
            title="Ad text"
            right={
              <Segmented
                value={build.textMode}
                onChange={(v) => set("textMode", v)}
                options={[
                  { value: "common", label: "Same for all" },
                  { value: "perAdSet", label: "Per ad set" },
                  { value: "perAd", label: "Per ad" },
                ]}
              />
            }
          >
            {build.textMode === "common" && (
              <div className="flex flex-wrap items-center gap-3 text-sm">
                <span className="text-muted">Several variations become</span>
                <Segmented
                  value={build.textStyle}
                  onChange={(v) => set("textStyle", v)}
                  options={[
                    { value: "flexible", label: "Flexible text in one ad" },
                    { value: "separate", label: "Separate ads" },
                  ]}
                />
              </div>
            )}
            <TextList
              label={build.textMode === "common" ? "Headlines" : "Default headlines"}
              values={build.headlines}
              onChange={(v) => set("headlines", v)}
              placeholder="Headline"
            />
            <TextList
              label={build.textMode === "common" ? "Primary texts" : "Default primary texts"}
              values={build.primaryTexts}
              onChange={(v) => set("primaryTexts", v)}
              placeholder="Primary text"
              multiline
            />

            {build.textMode !== "common" && (
              <Sub title={build.textMode === "perAd" ? "Text per ad" : "Text per ad set"}>
                {(build.textMode === "perAd"
                  ? groups.map((g) => ({ key: g.base, label: g.base }))
                  : firstAdSets.map((s, i) => ({ key: `set:${i}`, label: s.name }))
                ).map((row) => (
                  <div key={row.key} className="grid gap-2 rounded-lg border border-line p-3 sm:grid-cols-[160px_1fr]">
                    <div className="truncate pt-2 font-mono text-xs">{row.label}</div>
                    <div className="space-y-2">
                      <input
                        value={build.overrides[row.key]?.headline ?? ""}
                        onChange={(e) => setOverride(row.key, "headline", e.target.value)}
                        placeholder="Headline (blank uses the default)"
                        className={inputCls}
                      />
                      <textarea
                        rows={2}
                        value={build.overrides[row.key]?.primary ?? ""}
                        onChange={(e) => setOverride(row.key, "primary", e.target.value)}
                        placeholder="Primary text (blank uses the default)"
                        className={textareaCls}
                      />
                    </div>
                  </div>
                ))}
                {groups.length === 0 && (
                  <p className="text-sm text-muted">Add creatives above to write text for each one.</p>
                )}
              </Sub>
            )}

            <TextList
              label="Link descriptions"
              values={build.descriptions}
              onChange={(v) => set("descriptions", v)}
              placeholder="Link description (optional)"
            />
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Call to action">
                <select value={build.cta} onChange={(e) => set("cta", e.target.value)} className={inputCls}>
                  {CTAS.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </Field>
              <Field label="Website URL">
                <input
                  type="url"
                  value={build.url}
                  onChange={(e) => set("url", e.target.value)}
                  placeholder="https://example.com/offer"
                  className={inputCls}
                />
              </Field>
              <Field label="Display URL">
                <input
                  value={build.displayUrl}
                  onChange={(e) => set("displayUrl", e.target.value)}
                  placeholder="example.com"
                  className={inputCls}
                />
              </Field>
            </div>
          </Card>

          {/* 6. Enhancements */}
          <Card
            step={6}
            title="Creative enhancements"
            hint="Everything is off unless you tick it."
            right={
              <div className="flex items-center gap-2">
                <Pill tone={build.enhancements.length ? "warn" : "neutral"}>
                  {build.enhancements.length} on
                </Pill>
                <Button size="sm" variant="ghost" onClick={() => set("enhancements", allEnhancements)}>
                  All
                </Button>
                <Button size="sm" variant="ghost" onClick={() => set("enhancements", [])}>
                  None
                </Button>
              </div>
            }
          >
            <div className="grid gap-6 sm:grid-cols-2">
              {(Object.keys(ENHANCEMENTS) as (keyof typeof ENHANCEMENTS)[]).map((group) => (
                <Sub key={group} title={GROUP_TITLE[group]}>
                  {ENHANCEMENTS[group].map((f) => (
                    <Check
                      key={f.key}
                      checked={build.enhancements.includes(`${group}:${f.key}`)}
                      onChange={() => toggleEnhancement(`${group}:${f.key}`)}
                      label={f.label}
                    />
                  ))}
                </Sub>
              ))}
            </div>
          </Card>

          {/* 7. Publish */}
          <Card step={7} title="Publishing">
            <Check
              checked={build.paused}
              onChange={(v) => set("paused", v)}
              label="Create ads paused"
              hint="They won’t spend until you switch them on in Ads Manager. New campaigns and ad sets are created active."
            />
            <Check
              checked={build.scheduled}
              onChange={(v) => set("scheduled", v)}
              label="Schedule the ad set start"
              hint="Applies to new ad sets."
            />
            {build.scheduled && (
              <input
                type="datetime-local"
                value={build.startAt}
                onChange={(e) => set("startAt", e.target.value)}
                className={`${inputCls} ml-6 w-60!`}
              />
            )}
          </Card>
        </div>

        <aside className="lg:sticky lg:top-20">
          <Summary
            plan={plan}
            currency={account.currency}
            build={build}
            running={run.running}
            onRun={launch}
            live={live}
            accountName={account.name}
            wait={
              uploading
                ? `Uploading to Meta: ${uploaded} of ${tracked.length} files done. You can create the ads once they’re all in.`
                : notSent
                  ? `Press Upload to Meta first. ${notSent} file${notSent === 1 ? " hasn’t" : "s haven’t"} been uploaded.`
                  : uploadErrors
                    ? `${uploadErrors} file${uploadErrors === 1 ? "" : "s"} didn’t upload. Retry or remove ${uploadErrors === 1 ? "it" : "them"} first.`
                    : undefined
            }
          >
            {null}
          </Summary>
        </aside>
      </div>
    </>
  );
}
