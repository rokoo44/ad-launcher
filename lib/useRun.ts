"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export interface LogLine {
  time: string;
  text: string;
}

/** Plays a list of steps into a timestamped log. The real launch will feed the same log. */
export function useRun() {
  const [log, setLog] = useState<LogLine[]>([]);
  const [running, setRunning] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearInterval(timer.current);
  }, []);

  const start = useCallback((steps: string[], onDone?: () => void) => {
    if (timer.current) clearInterval(timer.current);
    setLog([]);
    setRunning(true);
    let i = 0;
    timer.current = setInterval(() => {
      const text = steps[i];
      const time = new Date().toLocaleTimeString("en-AU", { hour12: false });
      setLog((l) => [...l, { time, text }]);
      i += 1;
      if (i >= steps.length) {
        if (timer.current) clearInterval(timer.current);
        timer.current = null;
        setRunning(false);
        onDone?.();
      }
    }, 110);
  }, []);

  // Imperative form, for real runs whose lines arrive as they happen.
  const begin = useCallback(() => {
    if (timer.current) clearInterval(timer.current);
    setLog([]);
    setRunning(true);
  }, []);
  const push = useCallback((text: string) => {
    const time = new Date().toLocaleTimeString("en-AU", { hour12: false });
    setLog((l) => [...l, { time, text }]);
  }, []);
  const end = useCallback(() => setRunning(false), []);

  return { log, running, start, begin, push, end, clear: () => setLog([]) };
}
