"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import MediaThumb from "@/components/MediaThumb";
import { Button, PageHeader, Pill, Segmented, inputCls } from "@/components/ui";
import { formatBytes, type MediaItem } from "@/lib/media";
import { useFetch, useMetaStatus } from "@/lib/api";
import { DEFAULT_BUILD, type Build } from "@/lib/launch";
import { MOCK_LIBRARY, type Account } from "@/lib/mock";
import { usePersisted } from "@/lib/store";

const NO_MEDIA: MediaItem[] = [];

export default function MediaPage() {
  const router = useRouter();
  const [demoLibrary, setLibrary] = usePersisted<MediaItem[]>("library.v1", MOCK_LIBRARY);
  const [build] = usePersisted<Build>("build.v1", DEFAULT_BUILD);
  const status = useMetaStatus();
  const live = Boolean(status.data?.connected);
  const demo = !status.loading && !live;
  const accountsQ = useFetch<Account[]>(live ? "/api/meta/accounts" : null);
  const account = accountsQ.data?.find((a) => a.id === build.accountId) ?? accountsQ.data?.[0];
  const libraryQ = useFetch<MediaItem[]>(live && account ? `/api/meta/library?account=${account.id}` : null);
  const library = demo ? demoLibrary : (libraryQ.data ?? NO_MEDIA);
  const loadError = accountsQ.error ?? libraryQ.error;
  const [, setQueue] = usePersisted<MediaItem[]>("queue.v1", NO_MEDIA);
  const [q, setQ] = useState("");
  const [type, setType] = useState<"all" | "video" | "image">("all");
  const [sort, setSort] = useState<"new" | "old" | "name">("new");
  const [picked, setPicked] = useState<string[]>([]);

  const shown = library
    .filter((m) => (type === "all" || m.kind === type) && m.name.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) =>
      sort === "name"
        ? a.name.localeCompare(b.name)
        : sort === "new"
          ? (b.addedAt ?? "").localeCompare(a.addedAt ?? "")
          : (a.addedAt ?? "").localeCompare(b.addedAt ?? ""),
    );
  const allShown = shown.length > 0 && shown.every((m) => picked.includes(m.id));

  const useInUploader = () => {
    const items = library.filter((m) => picked.includes(m.id));
    setQueue((cur) => [...cur, ...items.filter((i) => !cur.some((c) => c.id === i.id))]);
    router.push("/");
  };

  return (
    <>
      <PageHeader
        title="Media"
        subtitle={`Creatives already uploaded to ${live && account ? account.name : "the ad account"}. Reuse them without uploading again.`}
        right={
          <div className="flex items-center gap-2">
            {demo && (
              <Button
                variant="danger"
                disabled={!picked.length}
                onClick={() => {
                  setLibrary((l) => l.filter((m) => !picked.includes(m.id)));
                  setPicked([]);
                }}
              >
                Remove
              </Button>
            )}
            <Button variant="primary" disabled={!picked.length} onClick={useInUploader}>
              Use {picked.length || ""} in Uploader
            </Button>
          </div>
        }
      />
      {loadError && (
        <p className="mb-4 rounded-lg bg-warn-soft px-4 py-3 text-sm text-warn">
          Meta returned an error while loading the library: {loadError}
        </p>
      )}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search by name"
          className={`${inputCls} max-w-sm!`}
        />
        <Segmented
          value={type}
          onChange={setType}
          options={[
            { value: "all", label: "All" },
            { value: "video", label: "Videos" },
            { value: "image", label: "Images" },
          ]}
        />
        <Segmented
          value={sort}
          onChange={setSort}
          options={[
            { value: "new", label: "Newest" },
            { value: "old", label: "Oldest" },
            { value: "name", label: "Name" },
          ]}
        />
        <span className="ml-auto text-xs text-muted">{shown.length} items</span>
      </div>

      <div className="overflow-hidden rounded-xl border border-line bg-surface">
        <div className="flex items-center gap-3 border-b border-line px-4 py-2 text-xs font-medium uppercase tracking-wider text-muted">
          <input
            type="checkbox"
            aria-label="Select all"
            className="h-4 w-4"
            checked={allShown}
            onChange={() => setPicked(allShown ? [] : shown.map((m) => m.id))}
          />
          <span className="w-10" />
          <span className="flex-1">Name</span>
          <span className="hidden w-20 sm:block">Ratio</span>
          <span className="hidden w-20 text-right sm:block">Size</span>
          <span className="w-24 text-right">Added</span>
        </div>
        <ul className="divide-y divide-line">
          {shown.map((m) => (
            <li key={m.id}>
              <label className="flex cursor-pointer items-center gap-3 px-4 py-2.5 hover:bg-sunken">
                <input
                  type="checkbox"
                  className="h-4 w-4"
                  checked={picked.includes(m.id)}
                  onChange={() =>
                    setPicked((p) => (p.includes(m.id) ? p.filter((x) => x !== m.id) : [...p, m.id]))
                  }
                />
                <MediaThumb item={m} className="h-10 w-10 shrink-0" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-mono text-sm">{m.name}</span>
                  <Pill>{m.kind}</Pill>
                </span>
                <span className="hidden w-20 sm:block">
                  <Pill tone={m.ratio ? "accent" : "neutral"}>{m.ratio ?? "auto"}</Pill>
                </span>
                <span className="hidden w-20 text-right text-xs text-muted sm:block">{m.size ? formatBytes(m.size) : "–"}</span>
                <span className="w-24 text-right text-xs text-muted">{m.addedAt}</span>
              </label>
            </li>
          ))}
          {shown.length === 0 && (
            <li className="px-4 py-10 text-center text-sm text-muted">
              {!demo && (status.loading || accountsQ.loading || libraryQ.loading) ? "Loading…" : "Nothing here."}
            </li>
          )}
        </ul>
      </div>
    </>
  );
}
