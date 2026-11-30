"use client";

import { useState } from "react";
import { Button, Card, Field, PageHeader, Pill, inputCls } from "@/components/ui";
import { useFetch, useMetaStatus } from "@/lib/api";
import type { Account } from "@/lib/mock";

const NEEDED = ["ads_management", "ads_read", "pages_show_list", "pages_read_engagement", "business_management"];

const day = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "long", year: "numeric" });

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-sunken font-mono text-xs text-muted">
        {n}
      </span>
      <div className="min-w-0 flex-1 space-y-1.5 text-sm">
        <div className="font-medium">{title}</div>
        <div className="space-y-1.5 text-muted">{children}</div>
      </div>
    </li>
  );
}

const Ext = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <a href={href} target="_blank" rel="noreferrer" className="font-medium text-accent underline-offset-2 hover:underline">
    {children}
  </a>
);

const Code = ({ children }: { children: React.ReactNode }) => (
  <code className="rounded bg-sunken px-1 py-0.5 font-mono text-[12px] text-ink">{children}</code>
);

export default function ConnectionPage() {
  const status = useMetaStatus();
  const s = status.data;
  const accounts = useFetch<Account[]>(s?.connected ? "/api/meta/accounts" : null);
  const [token, setToken] = useState("");
  const [appId, setAppId] = useState("");
  const [appSecret, setAppSecret] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  const connected = Boolean(s?.connected);
  const canSubmit = connected ? Boolean(token || (appId && appSecret)) : Boolean(token);

  const save = async () => {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/meta/token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, appId, appSecret }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error ?? `Could not save (${res.status})`);
      setToken("");
      setAppId("");
      setAppSecret("");
      setSaved(true);
      setBusy(false);
      status.reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save");
      setBusy(false);
    }
  };

  const disconnect = async () => {
    setBusy(true);
    await fetch("/api/meta/token", { method: "DELETE" });
    window.location.reload();
  };

  return (
    <>
      <PageHeader
        title="Connection"
        subtitle="Connect your own Meta ad accounts. Everything stays on this computer."
      />
      <div className="max-w-3xl space-y-6">
        <Card
          title="Status"
          right={
            <Pill tone={connected ? "accent" : "warn"}>
              {status.loading ? "checking" : connected ? "connected" : "not connected"}
            </Pill>
          }
        >
          {saved && connected && (
            <p className="rounded-lg bg-accent-soft px-3 py-2 text-sm font-medium text-accent">
              ✓ Saved.{" "}
              {s?.expiresAt
                ? `Your token is now valid until ${day.format(new Date(s.expiresAt))}.`
                : "Your token is connected."}
            </p>
          )}
          {s && !connected && s.reason === "missing" && (
            <p className="text-sm">
              Not connected yet, so every screen is showing demo data.{" "}
              <a href="/welcome" className="font-medium text-accent underline-offset-2 hover:underline">
                Open the guided setup
              </a>
              , or follow the steps below.
            </p>
          )}
          {s && !connected && s.reason === "error" && (
            <p className="text-sm text-danger">
              Meta rejected the saved token: {s.error}. Generate a new one (step 3 below) and paste it in.
            </p>
          )}
          {status.error && <p className="text-sm text-danger">{status.error}</p>}

          {connected && s && (
            <>
              <p className="text-sm">
                Connected{s.name ? ` as ${s.name}` : ""}, using Marketing API {s.version}.
              </p>
              <p className="text-sm">
                {s.expiresAt
                  ? `Token valid until ${day.format(new Date(s.expiresAt))}. ${
                      s.autoRenew ? "It renews itself whenever you open the app in its last 20 days." : ""
                    }`
                  : "This is a short-lived token and will stop working within a couple of hours. Add your App ID and App Secret below to turn it into a 60-day token that renews itself."}
              </p>
              <div>
                <h3 className="mb-2 text-xs font-medium uppercase tracking-wider text-muted">Permissions</h3>
                {s.permissions?.length ? (
                  <div className="flex flex-wrap gap-1.5">
                    {NEEDED.map((p) => (
                      <Pill key={p} tone={s.permissions!.includes(p) ? "accent" : "warn"}>
                        {p} {s.permissions!.includes(p) ? "✓" : "missing"}
                      </Pill>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-muted">This token type doesn’t list its permissions.</p>
                )}
              </div>
              <div>
                <h3 className="mb-2 text-xs font-medium uppercase tracking-wider text-muted">
                  Ad accounts{accounts.data ? ` (${accounts.data.length})` : ""}
                </h3>
                {accounts.error && <p className="text-sm text-danger">{accounts.error}</p>}
                {accounts.loading && <p className="text-sm text-muted">Loading…</p>}
                {accounts.data?.length === 0 && (
                  <p className="text-sm text-muted">This token can’t see any ad accounts.</p>
                )}
                {Boolean(accounts.data?.length) && (
                  <ul className="max-h-64 divide-y divide-line overflow-y-auto rounded-lg border border-line">
                    {accounts.data!.map((a) => (
                      <li key={a.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                        <span className="flex-1 truncate">{a.name}</span>
                        <span className="hidden font-mono text-xs text-muted sm:block">{a.id}</span>
                        <Pill>{a.currency}</Pill>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <Button variant="danger" disabled={busy} onClick={disconnect}>
                  Disconnect
                </Button>
                {s.owner && (
                  <a
                    href="/welcome/preview"
                    className="inline-flex h-9 items-center rounded-md border border-line bg-surface px-3.5 text-sm font-medium hover:bg-sunken"
                  >
                    Preview the setup screens
                  </a>
                )}
              </div>
            </>
          )}
        </Card>

        <Card
          title={connected ? "Update the connection" : "Set up in about five minutes"}
          hint="You create your own free Meta app, so the access belongs to you and nobody else."
        >
          <ol className="space-y-5">
            <Step n={1} title="Create a Meta app">
              <p>
                Open <Ext href="https://www.facebook.com/login.php?next=https%3A%2F%2Fdevelopers.facebook.com%2Fapps%2F">developers.facebook.com/apps</Ext> and click{" "}
                <b>Create App</b>. Give it any name.
              </p>
              <p>
                For the use case, tick <b>Create &amp; manage ads with Marketing API</b>. Pick any business portfolio
                you own, then finish. Leave the app unpublished.
              </p>
            </Step>
            <Step n={2} title="Copy the App ID and App Secret">
              <p>
                In the new app, open <b>App settings → Basic</b>. Copy the <b>App ID</b>, then click <b>Show</b> next
                to <b>App secret</b> and copy that too.
              </p>
            </Step>
            <Step n={3} title="Generate an access token">
              <p>
                Open <Ext href="https://developers.facebook.com/tools/explorer/">Tools → Graph API Explorer</Ext> and
                choose your new app under <b>Meta App</b>.
              </p>
              <p>Under Permissions, add these five one at a time:</p>
              <p className="flex flex-wrap gap-1.5">
                {NEEDED.map((p) => (
                  <Code key={p}>{p}</Code>
                ))}
              </p>
              <p>
                Click <b>Generate Access Token</b>, approve the pop-up, and copy the token. If no pop-up opens, allow
                pop-ups for the site and click again.
              </p>
            </Step>
            <Step n={4} title="Paste them here">
              <div className="space-y-3 pt-1 text-ink">
                <Field
                  label={connected ? "Access token · saved ✓" : "Access token"}
                  hint={connected ? "Leave blank to keep the token that is already saved." : undefined}
                >
                  <input
                    type="password"
                    autoComplete="off"
                    value={token}
                    onChange={(e) => setToken(e.target.value)}
                    placeholder={connected ? "•••••••• saved" : "Starts with EAA…"}
                    className={`${inputCls} font-mono`}
                  />
                </Field>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label={s?.autoRenew ? "App ID · saved ✓" : "App ID"}>
                    <input
                      autoComplete="off"
                      placeholder={s?.autoRenew ? "•••••••• saved" : ""}
                      value={appId}
                      onChange={(e) => setAppId(e.target.value.trim())}
                      className={`${inputCls} font-mono`}
                    />
                  </Field>
                  <Field label={s?.autoRenew ? "App Secret · saved ✓" : "App Secret"}>
                    <input
                      type="password"
                      autoComplete="off"
                      placeholder={s?.autoRenew ? "•••••••• saved" : ""}
                      value={appSecret}
                      onChange={(e) => setAppSecret(e.target.value.trim())}
                      className={`${inputCls} font-mono`}
                    />
                  </Field>
                </div>
                <p className="text-xs text-muted">
                  With the App ID and App Secret, the token is swapped for one that lasts about 60 days and renews
                  itself. Without them it stops working within a couple of hours.
                </p>
                {error && <p className="rounded-lg bg-warn-soft px-3 py-2 text-sm text-warn">{error}</p>}
                <Button variant="primary" disabled={!canSubmit || busy} onClick={save}>
                  {busy ? "Checking with Meta…" : connected ? "Save" : "Connect"}
                </Button>
                {saved && !busy && <span className="ml-3 text-sm font-medium text-accent">✓ Saved</span>}
              </div>
            </Step>
          </ol>
        </Card>

        <Card title="Where your details go">
          <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted">
            <li>
              The token, App ID and App Secret are saved in a file named <Code>.env.local</Code> inside this app’s
              folder on your computer.
            </li>
            <li>The app only answers on this computer. It talks to Meta directly and to nothing else.</li>
            <li>
              If you pass this app on to someone, don’t include your <Code>.env.local</Code> file.
            </li>
          </ul>
        </Card>
      </div>
    </>
  );
}
