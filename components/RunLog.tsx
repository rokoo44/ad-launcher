"use client";

import { useEffect, useRef } from "react";
import type { LogLine } from "@/lib/useRun";

export default function RunLog({ log }: { log: LogLine[] }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [log]);
  if (!log.length) return null;
  return (
    <div
      ref={box}
      className="max-h-56 overflow-y-auto rounded-lg border border-line bg-sunken p-3 font-mono text-[11px] leading-5"
    >
      {log.map((l, i) => (
        <div key={i} className="flex gap-2 whitespace-pre-wrap">
          <span className="shrink-0 text-muted">{l.time}</span>
          <span className={
              l.text.startsWith("Done")
                ? "text-accent"
                : l.text.startsWith("Failed") || l.text.startsWith("Skipped")
                  ? "text-danger"
                  : ""
            }>{l.text}</span>
        </div>
      ))}
    </div>
  );
}
