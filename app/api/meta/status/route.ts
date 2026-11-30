import { getCreds } from "@/lib/meta/config";
import { apiVersion, graph, renewIfDue } from "@/lib/meta/graph";
import type { MetaStatus } from "@/lib/meta/types";

export async function GET() {
  const version = apiVersion();
  if (!getCreds().token) {
    return Response.json({ connected: false, reason: "missing", version } satisfies MetaStatus);
  }
  await renewIfDue();
  const creds = getCreds();
  const autoRenew = Boolean(creds.appId && creds.appSecret);
  const expiresAt = creds.expiresAt ? new Date(creds.expiresAt * 1000).toISOString() : undefined;
  try {
    const me = await graph<{ name?: string }>("me", { params: { fields: "id,name" } });
    let permissions: string[] = [];
    try {
      const p = await graph<{ data: { permission: string; status: string }[] }>("me/permissions");
      permissions = p.data.filter((x) => x.status === "granted").map((x) => x.permission);
    } catch {
      // some token types cannot list their own permissions
    }
    return Response.json({
      connected: true,
      name: me.name,
      permissions,
      version,
      expiresAt,
      autoRenew,
      owner: process.env.AD_LAUNCHER_OWNER === "1",
    } satisfies MetaStatus);
  } catch (e) {
    return Response.json({
      connected: false,
      reason: "error",
      error: e instanceof Error ? e.message : "Unknown error",
      version,
    } satisfies MetaStatus);
  }
}
