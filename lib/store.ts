"use client";

import { useCallback, useSyncExternalStore } from "react";

// Local persistence for the interface. Everything lives in this browser's
// localStorage for now; this is the seam where JSON files on disk plug in later.

const cache = new Map<string, unknown>();
const listeners = new Map<string, Set<() => void>>();

function read<T>(key: string, initial: T): T {
  if (!cache.has(key)) {
    let value = initial;
    try {
      const raw = window.localStorage.getItem(key);
      if (raw) value = JSON.parse(raw) as T;
    } catch {
      // unreadable storage: fall back to the initial value
    }
    cache.set(key, value);
  }
  return cache.get(key) as T;
}

function write<T>(key: string, value: T) {
  cache.set(key, value);
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // storage full or blocked: keep the in-memory value
  }
  listeners.get(key)?.forEach((l) => l());
}

/** `initial` must be a stable reference (a module-level constant). */
export function usePersisted<T>(key: string, initial: T) {
  const subscribe = useCallback(
    (l: () => void) => {
      if (!listeners.has(key)) listeners.set(key, new Set());
      listeners.get(key)!.add(l);
      return () => {
        listeners.get(key)?.delete(l);
      };
    },
    [key],
  );
  const value = useSyncExternalStore(
    subscribe,
    () => read(key, initial),
    () => initial,
  );
  const set = useCallback(
    (update: T | ((prev: T) => T)) => {
      const next =
        typeof update === "function"
          ? (update as (prev: T) => T)(read(key, initial))
          : update;
      write(key, next);
    },
    [key, initial],
  );
  return [value, set] as const;
}

const noop = () => () => {};
let dates: Record<string, string> | null = null;
const NO_DATES: Record<string, string> = {};

/** Today's name tokens, read on the client only so prerendering stays stable. */
export function useDateTokens(make: () => Record<string, string>) {
  return useSyncExternalStore(
    noop,
    () => (dates ??= make()),
    () => NO_DATES,
  );
}
