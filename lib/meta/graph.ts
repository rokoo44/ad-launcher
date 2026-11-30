// Server-only: the access token never leaves this process. Import from route handlers only.
import { getCreds, saveCreds } from "./config";
import type { RunLine } from "./types";

const VERSION = process.env.META_API_VERSION?.trim() || "v27.0";
const HOSTS = {
  graph: "https://graph.facebook.com",
  video: "https://graph-video.facebook.com",
};

export const apiVersion = () => VERSION;
export const getToken = () => getCreds().token ?? null;

export class MetaError extends Error {
  code?: number;
  subcode?: number;
  status: number;
  constructor(message: string, status = 500, code?: number, subcode?: number) {
    super(message);
    this.status = status;
    this.code = code;
    this.subcode = subcode;
  }
}

interface GraphOptions {
  method?: "GET" | "POST";
  params?: Record<string, unknown>;
  body?: FormData;
  host?: keyof typeof HOSTS;
  /** Use this token instead of the saved one (for checking a token before saving it). */
  token?: string;
  /** Send no Authorization header (for calls that carry app credentials as parameters). */
  anonymous?: boolean;
}

const encode = (v: unknown) => (typeof v === "string" ? v : JSON.stringify(v));

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function graph<T = any>(path: string, opts: GraphOptions = {}): Promise<T> {
  const token = opts.token ?? getToken();
  if (!token && !opts.anonymous) {
    throw new MetaError("Meta isn't connected yet. Open the Connection tab to set it up.", 401);
  }
  const method = opts.method ?? "GET";
  const url = new URL(`${HOSTS[opts.host ?? "graph"]}/${VERSION}/${path.replace(/^\//, "")}`);
  const init: RequestInit = {
    method,
    headers: opts.anonymous ? {} : { Authorization: `Bearer ${token}` },
    cache: "no-store",
  };
  const params = Object.entries(opts.params ?? {}).filter(([, v]) => v !== undefined && v !== null && v !== "");
  if (method === "GET") {
    params.forEach(([k, v]) => url.searchParams.set(k, encode(v)));
  } else {
    const body = opts.body ?? new FormData();
    params.forEach(([k, v]) => body.set(k, encode(v)));
    init.body = body;
  }

  let res: Response;
  try {
    res = await fetch(url, init);
  } catch (e) {
    // Say what actually went wrong: a dropped connection and a timeout need different fixes.
    const cause = (e as { cause?: { code?: string; message?: string } })?.cause;
    const detail = cause?.code ?? cause?.message;
    throw new MetaError(`The connection to Meta dropped${detail ? ` (${detail})` : ""}. Try again.`, 502);
  }
  const json = await res.json().catch(() => null);
  if (!res.ok || json?.error) {
    const e = json?.error ?? {};
    const text = [e.error_user_title, e.error_user_msg || e.message].filter(Boolean).join(": ");
    throw new MetaError(text || `Meta returned HTTP ${res.status}`, res.status, e.code, e.error_subcode);
  }
  return json as T;
}

/** Follows cursor paging until the edge is exhausted or `max` rows are read. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function graphAll<T = any>(
  path: string,
  params: Record<string, unknown> = {},
  max = 2000,
): Promise<T[]> {
  const rows: T[] = [];
  let after: string | undefined;
  do {
    const page = await graph<{ data: T[]; paging?: { cursors?: { after?: string }; next?: string } }>(path, {
      params: { limit: 200, ...params, after },
    });
    rows.push(...(page.data ?? []));
    after = page.paging?.next ? page.paging.cursors?.after : undefined;
  } while (after && rows.length < max);
  return rows;
}

export function fail(e: unknown) {
  const err = e instanceof MetaError ? e : new MetaError(e instanceof Error ? e.message : "Unknown error");
  return Response.json({ error: err.message, code: err.code }, { status: err.status >= 400 ? err.status : 500 });
}

/** Streams the lines an async generator yields as newline-delimited JSON. */
export function streamLines(lines: AsyncGenerator<RunLine>) {
  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (o: object) => controller.enqueue(enc.encode(JSON.stringify(o) + "\n"));
      try {
        for await (const line of lines) send(typeof line === "string" ? { text: line } : line);
        send({ done: true });
      } catch (e) {
        send({ text: `Failed: ${e instanceof Error ? e.message : "unknown error"}`, error: true });
        send({ done: true, failed: true });
      }
      controller.close();
    },
  });
  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" },
  });
}

/** Swaps a valid user token for one that lasts about 60 days. Needs the app's ID and secret. */
export async function exchangeToken(token: string, appId: string, appSecret: string) {
  const res = await graph<{ access_token: string; expires_in?: number }>("oauth/access_token", {
    anonymous: true,
    params: {
      grant_type: "fb_exchange_token",
      client_id: appId,
      client_secret: appSecret,
      fb_exchange_token: token,
    },
  });
  const expiresAt = res.expires_in ? Math.floor(Date.now() / 1000) + res.expires_in : 0;
  return { token: res.access_token, expiresAt };
}

/** Renews the saved token when it is inside its last 20 days. Safe to call often. */
export async function renewIfDue() {
  const c = getCreds();
  if (!c.token || !c.appId || !c.appSecret || !c.expiresAt) return false;
  const daysLeft = (c.expiresAt - Date.now() / 1000) / 86400;
  if (daysLeft > 20 || daysLeft <= 0) return false;
  try {
    const next = await exchangeToken(c.token, c.appId, c.appSecret);
    await saveCreds({ token: next.token, expiresAt: String(next.expiresAt || "") });
    return true;
  } catch {
    return false;
  }
}

/** Only this machine may change the saved credentials. */
export function isLocal(request: Request) {
  const host = (request.headers.get("host") ?? "").split(":")[0];
  return host === "localhost" || host === "127.0.0.1" || host === "[::1]";
}
