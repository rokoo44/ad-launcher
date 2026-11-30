"use client";

import { useEffect, useState } from "react";
import type { MetaStatus, RunItem } from "./meta/types";

interface Loaded<T> {
  url: string;
  data?: T;
  error?: string;
}

/** GET a local API route. Pass null to skip the request. */
export function useFetch<T>(url: string | null) {
  const [state, setState] = useState<Loaded<T> | null>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!url) return;
    let live = true;
    fetch(url)
      .then(async (r) => {
        const json = await r.json().catch(() => null);
        if (!r.ok) throw new Error(json?.error ?? `Request failed (${r.status})`);
        return json as T;
      })
      .then((data) => live && setState({ url, data }))
      .catch((e: Error) => live && setState({ url, error: e.message }));
    return () => {
      live = false;
    };
  }, [url, tick]);
  const current = url && state?.url === url ? state : null;
  return {
    data: current?.data,
    error: current?.error,
    loading: Boolean(url) && !current,
    /** Fetch again, keeping the current data on screen until the new data arrives. */
    reload: () => setTick((t) => t + 1),
  };
}

export const useMetaStatus = () => useFetch<MetaStatus>("/api/meta/status");

/** POSTs JSON and feeds each streamed log line to `onLine`. Resolves false if the run failed. */
export async function streamRun(
  url: string,
  body: unknown,
  onLine: (text: string, item?: RunItem) => void,
) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok || !res.body) {
    onLine(`Failed: request returned ${res.status}`);
    return false;
  }
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  let ok = true;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    const lines = buf.split("\n");
    buf = lines.pop() ?? "";
    for (const line of lines) {
      if (!line.trim()) continue;
      const msg = JSON.parse(line) as { text?: string; failed?: boolean; item?: RunItem };
      if (msg.text) onLine(msg.text, msg.item);
      if (msg.failed) ok = false;
    }
  }
  return ok;
}

/** Uploads one file to the ad account and returns Meta's reference to it. */
export async function uploadMedia(account: string, file: File) {
  const form = new FormData();
  form.set("account", account);
  form.set("file", file, file.name);
  const res = await fetch("/api/meta/upload", { method: "POST", body: form });
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new Error(json?.error ?? `Upload failed (${res.status})`);
  return json as { hash?: string; videoId?: string };
}
