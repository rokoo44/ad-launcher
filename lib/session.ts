"use client";

import { useCallback, useSyncExternalStore } from "react";

// Values that live for as long as the app window is open, so they survive moving between tabs.
const values = new Map<string, unknown>();
const subs = new Set<() => void>();
const subscribe = (fn: () => void) => {
  subs.add(fn);
  return () => {
    subs.delete(fn);
  };
};

/** Like useState, but the value is kept when the page is left and come back to. */
export function useSession<T>(key: string, initial: T) {
  const value = useSyncExternalStore(
    subscribe,
    () => (values.has(key) ? (values.get(key) as T) : initial),
    () => initial,
  );
  const set = useCallback(
    (next: T | ((prev: T) => T)) => {
      const prev = values.has(key) ? (values.get(key) as T) : initial;
      values.set(key, typeof next === "function" ? (next as (p: T) => T)(prev) : next);
      subs.forEach((fn) => fn());
    },
    [key, initial],
  );
  return [value, set] as const;
}
