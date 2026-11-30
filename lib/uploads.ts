"use client";

import { useEffect, useSyncExternalStore } from "react";
import { uploadMedia } from "./api";
import type { MediaItem } from "./media";

type Ref = { hash?: string; videoId?: string };
export interface UploadState {
  status: "ready" | "queued" | "uploading" | "done" | "error";
  error?: string;
  /** 0 to 1 while a video is on its way. */
  progress?: number;
}

const PARALLEL = 3;
const EMPTY: Record<string, UploadState> = {};

// Kept outside React so uploads carry on, and stay visible, while other tabs are open.
let map: Record<string, UploadState> = EMPTY;
const subs = new Set<() => void>();
const jobs = new Map<string, Promise<Ref>>();
const failed = new Set<string>();
const approved = new Set<string>();
let active = 0;
let latest: { account: string; items: MediaItem[]; enabled: boolean } = { account: "", items: [], enabled: false };

const subscribe = (fn: () => void) => {
  subs.add(fn);
  return () => {
    subs.delete(fn);
  };
};
function setMap(change: (m: Record<string, UploadState>) => Record<string, UploadState>) {
  map = change(map);
  subs.forEach((fn) => fn());
}

function run(key: string, acct: string, file: File) {
  active += 1;
  setMap((s) => ({ ...s, [key]: { status: "uploading" } }));
  const job = uploadMedia(acct, file, (progress) =>
    setMap((s) => ({ ...s, [key]: { status: "uploading", progress } })),
  )
    .then((ref) => {
      setMap((s) => ({ ...s, [key]: { status: "done" } }));
      return ref;
    })
    .catch((e: Error) => {
      jobs.delete(key);
      failed.add(key);
      setMap((s) => ({ ...s, [key]: { status: "error", error: e.message } }));
      throw e;
    })
    .finally(() => {
      active -= 1;
      pump();
    });
  job.catch(() => {});
  jobs.set(key, job);
  return job;
}

function pump() {
  if (!latest.enabled || !latest.account) return;
  for (const m of latest.items) {
    if (active >= PARALLEL) break;
    const key = `${latest.account}|${m.id}`;
    if (m.ref || !m.file || !approved.has(key)) continue;
    if (jobs.has(key) || failed.has(key)) continue;
    run(key, latest.account, m.file).catch(() => {});
  }
}

/**
 * Sends dropped files to the ad account a few at a time, but only once the user
 * has asked for it with `start`, so a file added by mistake never reaches Meta.
 */
export function useUploads(account: string, items: MediaItem[], enabled: boolean) {
  const state = useSyncExternalStore(
    subscribe,
    () => map,
    () => EMPTY,
  );

  useEffect(() => {
    latest = { account, items, enabled };
    const id = setTimeout(pump, 0);
    return () => clearTimeout(id);
  }, [account, items, enabled]);

  const stateOf = (m: MediaItem): UploadState | undefined => {
    if (m.ref) return { status: "done" };
    if (!enabled || !m.file || !account) return undefined;
    return state[`${account}|${m.id}`] ?? { status: "ready" };
  };

  /** Resolves with Meta's reference to the file, uploading it now if that hasn't happened yet. */
  const ensure = (m: MediaItem): Promise<Ref> => {
    if (m.ref) return Promise.resolve(m.ref);
    if (!m.file) return Promise.reject(new Error(`${m.name} has no file attached. Remove it and add it again.`));
    const key = `${account}|${m.id}`;
    return jobs.get(key) ?? run(key, account, m.file);
  };

  /** Starts uploading every file that is waiting. */
  const start = () => {
    const queued: Record<string, UploadState> = {};
    for (const m of items) {
      const key = `${account}|${m.id}`;
      if (m.ref || !m.file || approved.has(key)) continue;
      approved.add(key);
      queued[key] = { status: "queued" };
    }
    setMap((s) => ({ ...queued, ...s }));
    pump();
  };

  const retry = (m: MediaItem) => {
    failed.delete(`${account}|${m.id}`);
    pump();
  };

  return { stateOf, ensure, retry, start };
}
