import { promises as fs } from "fs";
import path from "path";

// Credentials live in .env.local on this machine. A copy is kept in memory so a
// token saved from the setup screen works straight away, without a restart.

export interface Creds {
  token?: string;
  appId?: string;
  appSecret?: string;
  /** Unix seconds; 0 or undefined when unknown. */
  expiresAt?: number;
}

const KEYS = {
  token: "META_ACCESS_TOKEN",
  appId: "META_APP_ID",
  appSecret: "META_APP_SECRET",
  expiresAt: "META_TOKEN_EXPIRES_AT",
} as const;

const ENV_FILE = path.join(process.cwd(), ".env.local");
const store = globalThis as unknown as { __metaCreds?: Partial<Record<keyof Creds, string>> };

const env = (k: keyof Creds) => (store.__metaCreds?.[k] ?? process.env[KEYS[k]] ?? "").trim();

export function getCreds(): Creds {
  return {
    token: env("token") || undefined,
    appId: env("appId") || undefined,
    appSecret: env("appSecret") || undefined,
    expiresAt: Number(env("expiresAt")) || undefined,
  };
}

/** Writes the given values (empty string removes one) to memory and to .env.local. */
export async function saveCreds(next: Partial<Record<keyof Creds, string>>) {
  store.__metaCreds = { ...store.__metaCreds, ...next };
  let lines: string[] = [];
  try {
    lines = (await fs.readFile(ENV_FILE, "utf8")).split("\n");
  } catch {
    // no file yet
  }
  for (const [k, value] of Object.entries(next) as [keyof Creds, string][]) {
    const name = KEYS[k];
    lines = lines.filter((l) => !l.startsWith(`${name}=`));
    if (value) lines.push(`${name}=${value}`);
  }
  const body = lines.filter((l, i) => l.trim() || i < lines.length - 1).join("\n").trim() + "\n";
  await fs.writeFile(ENV_FILE, body, { mode: 0o600 });
}
