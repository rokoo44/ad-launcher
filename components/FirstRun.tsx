"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { useMetaStatus } from "@/lib/api";

/** Sends someone who has never connected Meta to the guided setup. */
export default function FirstRun() {
  const path = usePathname();
  const router = useRouter();
  const status = useMetaStatus();
  const fresh = status.data?.connected === false && status.data.reason === "missing";

  useEffect(() => {
    if (!fresh || path.startsWith("/welcome")) return;
    let skipped = false;
    try {
      skipped = window.sessionStorage.getItem("welcome.skip") === "1";
    } catch {
      // storage blocked: treat as not skipped
    }
    if (!skipped) router.replace("/welcome");
  }, [fresh, path, router]);

  return null;
}
