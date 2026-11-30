"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Button, Pill, inputCls } from "@/components/ui";
import { useFetch, useMetaStatus } from "@/lib/api";
import { NEEDED_PERMISSIONS } from "@/lib/meta/types";
import type { Account } from "@/lib/mock";
import { useSession } from "@/lib/session";
import { usePersisted } from "@/lib/store";

const RAIL = ["Create your Meta app", "Switch it to Live", "Copy two codes", "Get your access token"];
const DONE = RAIL.length + 1;

/* ---------- small pieces ---------- */

/** Cycles through the sub-steps so the picture and the list move together. Click a row to hold it. */
function usePhase(count: number) {
  const [phase, setPhase] = useState(0);
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (held) return;
    const id = setInterval(() => setPhase((p) => (p + 1) % count), 2800);
    return () => clearInterval(id);
  }, [count, held]);
  return {
    phase,
    pick: (i: number) => {
      setHeld(true);
      setPhase(i);
    },
  };
}

function Todos({ items, phase, pick }: { items: ReactNode[]; phase: number; pick: (i: number) => void }) {
  return (
    <ol className="space-y-1.5">
      {items.map((item, i) => (
        <li
          key={i}
          onMouseEnter={() => pick(i)}
          style={{ animationDelay: `${80 + i * 70}ms` }}
          className={`flex animate-rise cursor-default gap-3 rounded-lg px-3 py-2.5 text-[15px] leading-snug transition-colors motion-reduce:animate-none ${
            phase === i ? "bg-accent-soft" : ""
          }`}
        >
          <span
            className={`mt-px grid h-6 w-6 shrink-0 place-items-center rounded-full font-mono text-xs transition-colors ${
              phase === i ? "bg-accent text-accent-ink" : "bg-sunken text-muted"
            }`}
          >
            {i + 1}
          </span>
          <span className="min-w-0 flex-1">{item}</span>
        </li>
      ))}
    </ol>
  );
}

/** A pulsing outline around the thing to click. */
function Hot({ on, children, className = "" }: { on: boolean; children: ReactNode; className?: string }) {
  return (
    <span className={`relative inline-flex ${className}`}>
      {children}
      {on && (
        <>
          <span className="pointer-events-none absolute -inset-1 rounded-lg ring-2 ring-accent" />
          <span className="pointer-events-none absolute -inset-1 animate-ping rounded-lg bg-accent/25 motion-reduce:hidden" />
        </>
      )}
    </span>
  );
}

function Screen({ url, children }: { url: string; children: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-xl border border-line bg-surface shadow-sm">
      <div className="flex items-center gap-1.5 border-b border-line bg-sunken px-3 py-2">
        {[0, 1, 2].map((i) => (
          <span key={i} className="h-2 w-2 rounded-full bg-line" />
        ))}
        <span className="ml-2 truncate rounded bg-surface px-2 py-0.5 font-mono text-[10px] text-muted">{url}</span>
      </div>
      <div className="min-h-56 p-4 text-xs">{children}</div>
    </div>
  );
}

const Line = ({ w }: { w: string }) => <div className={`h-2 rounded bg-sunken ${w}`} />;
const Fake = ({ children, primary }: { children: ReactNode; primary?: boolean }) => (
  <span
    className={`rounded-md border px-2.5 py-1 font-medium ${
      primary ? "border-transparent bg-accent text-accent-ink" : "border-line bg-surface"
    }`}
  >
    {children}
  </span>
);
const Box = ({ children }: { children: ReactNode }) => (
  <span className="block w-full rounded-md border border-line bg-surface px-2.5 py-1.5 font-mono text-[11px] text-muted">
    {children}
  </span>
);

const Ext = ({ href, children }: { href: string; children: ReactNode }) => (
  <a
    href={href}
    target="_blank"
    rel="noreferrer"
    className="inline-flex h-9 items-center gap-1.5 rounded-md border border-line bg-surface px-3.5 text-sm font-medium hover:bg-sunken"
  >
    {children} <span aria-hidden>↗</span>
  </a>
);

function CopyChip({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const el = document.createElement("textarea");
      el.value = text;
      document.body.appendChild(el);
      el.select();
      document.execCommand("copy");
      el.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };
  return (
    <button
      type="button"
      onClick={copy}
      className={`rounded-md border px-2 py-1 font-mono text-[12px] transition-colors ${
        copied ? "border-accent bg-accent-soft text-accent" : "border-line bg-surface hover:bg-sunken"
      }`}
    >
      {copied ? "copied ✓" : text}
    </button>
  );
}

function Layout({
  title,
  why,
  picture,
  children,
  footer,
}: {
  title: string;
  why: string;
  picture: ReactNode;
  children: ReactNode;
  footer: ReactNode;
}) {
  return (
    <div className="grid animate-rise items-start gap-8 motion-reduce:animate-none lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="space-y-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          <p className="mt-1.5 text-[15px] text-muted">{why}</p>
        </div>
        {children}
        <div className="flex flex-wrap items-center gap-3 pt-2">{footer}</div>
      </div>
      <div className="hidden lg:block">{picture}</div>
    </div>
  );
}

/* ---------- the steps ---------- */

interface StepProps {
  next: () => void;
  back: () => void;
}

function CreateApp({ next, back }: StepProps) {
  const { phase, pick } = usePhase(4);
  return (
    <Layout
      title="Create your Meta app"
      why="This is a free key that lets Ad Launcher create ads for you. It belongs to you, and nobody else can use it."
      picture={
        <Screen url="developers.facebook.com/apps">
          {phase < 2 ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold">Apps</span>
                <Hot on={phase === 1}>
                  <Fake primary>Create App</Fake>
                </Hot>
              </div>
              <Line w="w-3/4" />
              <Line w="w-1/2" />
              <Line w="w-2/3" />
            </div>
          ) : phase === 2 ? (
            <div className="space-y-2">
              <span className="text-sm font-semibold">Use cases</span>
              <Box>Measure ad performance</Box>
              <Hot on className="w-full">
                <Box>☑ Create &amp; manage ads with Marketing API</Box>
              </Hot>
              <Box>Capture leads</Box>
            </div>
          ) : (
            <div className="space-y-3">
              <span className="text-sm font-semibold">Business</span>
              <Hot on className="w-full">
                <Box>Your business portfolio ▾</Box>
              </Hot>
              <Line w="w-1/2" />
              <div className="flex justify-end pt-2">
                <Fake primary>Create app</Fake>
              </div>
            </div>
          )}
        </Screen>
      }
      footer={
        <>
          <Button variant="ghost" onClick={back}>
            Back
          </Button>
          <Button variant="primary" size="lg" onClick={next}>
            My app is created
          </Button>
        </>
      }
    >
      <Todos
        phase={phase}
        pick={pick}
        items={[
          <>
            Open Meta for Developers and log in with your normal Facebook login.
            <span className="mt-2 block">
              <Ext href="https://www.facebook.com/login.php?next=https%3A%2F%2Fdevelopers.facebook.com%2Fapps%2F">Open Meta for Developers</Ext>
            </span>
            <span className="mt-1.5 block text-xs text-muted">
              It asks you to log in first if that browser isn’t logged in to Facebook.
            </span>
          </>,
          <>
            Click <b>Create App</b> and give it any name, like “Ad Launcher”.
          </>,
          <>
            When it asks for a use case, tick <b>Create &amp; manage ads with Marketing API</b>.
          </>,
          <>
            Pick the business portfolio you run ads from, then click through to <b>Create app</b>.
          </>,
        ]}
      />
    </Layout>
  );
}

function GoLive({ next, back }: StepProps) {
  const { phase, pick } = usePhase(3);
  const side = ["Dashboard", "Use cases", "Publish", "App settings"];
  return (
    <Layout
      title="Switch your app to Live"
      why="Meta only lets a published app create ads. Publishing takes a minute and nobody reviews it."
      picture={
        <Screen url="developers.facebook.com/apps/your-app">
          <div className="grid grid-cols-[96px_1fr] gap-4">
            <div className="space-y-2">
              {side.map((s) => (
                <Hot
                  key={s}
                  on={(s === "App settings" && phase === 0) || (s === "Publish" && phase === 2)}
                  className="w-full"
                >
                  <span className="block w-full rounded px-1.5 py-1">{s}</span>
                </Hot>
              ))}
            </div>
            <div className="space-y-2">
              <span className="text-sm font-semibold">{phase === 2 ? "Publish" : "Basic"}</span>
              {phase === 2 ? (
                <div className="animate-pop motion-reduce:animate-none">
                  <Pill tone="accent">Published</Pill>
                </div>
              ) : (
                <>
                  <span className="block text-muted">Privacy Policy URL</span>
                  <Hot on={phase === 1} className="w-full">
                    <Box>https://yoursite.com/privacy</Box>
                  </Hot>
                  <div className="flex justify-end pt-1">
                    <Fake primary>Save changes</Fake>
                  </div>
                </>
              )}
            </div>
          </div>
        </Screen>
      }
      footer={
        <>
          <Button variant="ghost" onClick={back}>
            Back
          </Button>
          <Button variant="primary" size="lg" onClick={next}>
            It says Published
          </Button>
        </>
      }
    >
      <Todos
        phase={phase}
        pick={pick}
        items={[
          <>
            Inside your new app, open <b>App settings → Basic</b> in the left menu.
          </>,
          <>
            Paste a link into <b>Privacy Policy URL</b> and click <b>Save changes</b>. Use the privacy page from
            your own website.
          </>,
          <>
            Click <b>Publish</b> in the left menu and confirm. You’re done when it shows <b>Published</b>.
          </>,
        ]}
      />
      <p className="rounded-lg bg-sunken px-3 py-2.5 text-sm text-muted">
        No privacy page on your site? Any public page with privacy wording works, such as a public Google Doc.
        Meta only checks that the link opens.
      </p>
    </Layout>
  );
}

function Codes({
  next,
  back,
  appId,
  setAppId,
  appSecret,
  setAppSecret,
  preview,
}: StepProps & {
  appId: string;
  setAppId: (v: string) => void;
  appSecret: string;
  setAppSecret: (v: string) => void;
  preview: boolean;
}) {
  const { phase, pick } = usePhase(3);
  const idOk = /^\d{8,}$/.test(appId);
  const secretOk = appSecret.length >= 20;
  return (
    <Layout
      title="Copy two codes from your app"
      why="With these, your access lasts about 60 days and renews itself, so you only do this setup once."
      picture={
        <Screen url="App settings → Basic">
          <div className="space-y-3">
            <span className="block text-muted">App ID</span>
            <Hot on={phase === 1} className="w-full">
              <Box>1710 9254 9407 ····</Box>
            </Hot>
            <span className="block text-muted">App secret</span>
            <div className="flex items-center gap-2">
              <Box>{phase === 2 ? "9f2c ···· ···· a41b" : "••••••••••••••••"}</Box>
              <Hot on={phase === 2}>
                <Fake>Show</Fake>
              </Hot>
            </div>
          </div>
        </Screen>
      }
      footer={
        <>
          <Button variant="ghost" onClick={back}>
            Back
          </Button>
          <Button variant="primary" size="lg" disabled={!preview && (!idOk || !secretOk)} onClick={next}>
            Continue
          </Button>
        </>
      }
    >
      <Todos
        phase={phase}
        pick={pick}
        items={[
          <>
            Stay on <b>App settings → Basic</b>, the same page as the last step.
          </>,
          <>
            Copy the <b>App ID</b> at the top and paste it below.
          </>,
          <>
            Click <b>Show</b> next to <b>App secret</b>, copy it, and paste it below.
          </>,
        ]}
      />
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-muted">App ID {idOk && "✓"}</span>
          <input
            autoComplete="off"
            inputMode="numeric"
            value={appId}
            onChange={(e) => setAppId(e.target.value.replace(/\D/g, ""))}
            placeholder="Numbers only"
            className={`${inputCls} h-11 font-mono`}
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-muted">App secret {secretOk && "✓"}</span>
          <input
            type="password"
            autoComplete="off"
            value={appSecret}
            onChange={(e) => setAppSecret(e.target.value.trim())}
            placeholder="Letters and numbers"
            className={`${inputCls} h-11 font-mono`}
          />
        </label>
      </div>
      <p className="text-xs text-muted">
        Both are saved in a file on this computer and sent only to Meta. Treat the secret like a password.
      </p>
    </Layout>
  );
}

/** Turns Meta's wording into something a person can act on. */
function explain(error: string) {
  const e = error.toLowerCase();
  if (e.includes("validating application") || e.includes("app secret") || e.includes("client secret")) {
    return "The App ID or App secret doesn’t match this token. Go back one step and paste both again, and make sure your new app is the one chosen under Meta App.";
  }
  if (e.includes("access token") || e.includes("oauth") || e.includes("malformed")) {
    return "Meta didn’t recognise that token. Copy the whole thing again, from the first character to the last, and paste it in.";
  }
  if (e.includes("expired")) return "That token has expired. Click Generate Access Token again and paste the new one.";
  if (e.includes("reach meta")) return "Couldn’t reach Meta. Check your internet connection and try again.";
  return error;
}

function Token({
  back,
  appId,
  appSecret,
  onConnected,
  preview,
}: {
  back: () => void;
  appId: string;
  appSecret: string;
  onConnected: () => void;
  preview: boolean;
}) {
  const { phase, pick } = usePhase(5);
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const connect = async () => {
    setBusy(true);
    setError("");
    if (preview) {
      // Preview only plays the wait; it never sends or saves anything.
      await new Promise((r) => setTimeout(r, 1200));
      onConnected();
      return;
    }
    try {
      const res = await fetch("/api/meta/token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, appId, appSecret }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error ?? `Could not connect (${res.status})`);
      onConnected();
    } catch (e) {
      setError(explain(e instanceof Error ? e.message : "Could not connect"));
      setBusy(false);
    }
  };
  return (
    <Layout
      title="Get your access token"
      why="The token is what proves to Meta that it’s you. This is the last step."
      picture={
        <Screen url="developers.facebook.com/tools/explorer">
          <div className="space-y-2.5">
            <span className="block text-muted">Access Token</span>
            <Hot on={phase === 4} className="w-full">
              <Box>{phase >= 4 ? "EAAYTx8k2···············" : " "}</Box>
            </Hot>
            <span className="block text-muted">Meta App</span>
            <Hot on={phase === 1} className="w-full">
              <Box>Ad Launcher ▾</Box>
            </Hot>
            <span className="block text-muted">Permissions</span>
            <Hot on={phase === 2} className="w-full">
              <span className="flex w-full flex-wrap gap-1">
                {NEEDED_PERMISSIONS.slice(0, phase >= 2 ? 5 : 1).map((p) => (
                  <span key={p} className="rounded bg-sunken px-1.5 py-0.5 font-mono text-[10px]">
                    {p}
                  </span>
                ))}
              </span>
            </Hot>
            <div className="pt-1">
              <Hot on={phase === 3}>
                <Fake primary>Generate Access Token</Fake>
              </Hot>
            </div>
          </div>
        </Screen>
      }
      footer={
        <>
          <Button variant="ghost" onClick={back} disabled={busy}>
            Back
          </Button>
          <Button variant="primary" size="lg" disabled={(!preview && token.length < 40) || busy} onClick={connect}>
            {busy ? "Checking with Meta…" : "Connect"}
          </Button>
        </>
      }
    >
      <Todos
        phase={phase}
        pick={pick}
        items={[
          <>
            Open the Graph API Explorer.
            <span className="mt-2 block">
              <Ext href="https://developers.facebook.com/tools/explorer/">Open Graph API Explorer</Ext>
            </span>
          </>,
          <>
            On the right, under <b>Meta App</b>, choose the app you just made.
          </>,
          <>
            Under <b>Permissions</b>, add these five. Click one to copy it, paste it into the search box, and pick
            it from the list.
            <span className="mt-2 flex flex-wrap gap-1.5">
              {NEEDED_PERMISSIONS.map((p) => (
                <CopyChip key={p} text={p} />
              ))}
            </span>
          </>,
          <>
            Click <b>Generate Access Token</b> and approve the pop-up. If nothing opens, allow pop-ups for the
            site and click again.
          </>,
          <>
            Copy the long code from the <b>Access Token</b> box at the top and paste it below.
          </>,
        ]}
      />
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-muted">Access token</span>
        <input
          type="password"
          autoComplete="off"
          value={token}
          onChange={(e) => setToken(e.target.value.trim())}
          placeholder="Starts with EAA…"
          className={`${inputCls} h-11 font-mono`}
        />
      </label>
      {error && (
        <p className="animate-rise rounded-lg bg-warn-soft px-3 py-2.5 text-sm text-warn motion-reduce:animate-none">
          {error}
        </p>
      )}
    </Layout>
  );
}

function Finished({ redo, preview }: { redo: () => void; preview: boolean }) {
  const status = useMetaStatus();
  const s = status.data;
  const accounts = useFetch<Account[]>(s?.connected ? "/api/meta/accounts" : null);
  const missing = s?.permissions?.length ? NEEDED_PERMISSIONS.filter((p) => !s.permissions!.includes(p)) : [];
  const first = s?.name?.split(" ")[0];
  return (
    <div className="mx-auto max-w-2xl space-y-6 text-center">
      <div className="mx-auto grid h-20 w-20 animate-pop place-items-center rounded-full bg-accent text-accent-ink motion-reduce:animate-none">
        <svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 12.5l4.5 4.5L19 7.5" strokeDasharray="30" className="animate-draw motion-reduce:animate-none" />
        </svg>
      </div>
      <div className="animate-rise motion-reduce:animate-none" style={{ animationDelay: "200ms" }}>
        <h1 className="text-2xl font-semibold tracking-tight">You’re connected{first ? `, ${first}` : ""}.</h1>
        <p className="mt-1.5 text-[15px] text-muted">
          {accounts.data
            ? `Ad Launcher can see ${accounts.data.length} ad account${accounts.data.length === 1 ? "" : "s"}.`
            : "Loading your ad accounts…"}
        </p>
      </div>

      {Boolean(accounts.data?.length) && (
        <ul
          className="mx-auto max-h-48 max-w-md animate-rise divide-y divide-line overflow-y-auto rounded-lg border border-line bg-surface text-left motion-reduce:animate-none"
          style={{ animationDelay: "350ms" }}
        >
          {accounts.data!.map((a) => (
            <li key={a.id} className="flex items-center gap-3 px-3 py-2 text-sm">
              <span className="text-accent">✓</span>
              <span className="flex-1 truncate">{a.name}</span>
              <Pill>{a.currency}</Pill>
            </li>
          ))}
        </ul>
      )}
      {accounts.data?.length === 0 && (
        <p className="rounded-lg bg-warn-soft px-3 py-2.5 text-sm text-warn">
          This Facebook login can’t see any ad accounts yet. Ask whoever owns the ad account to add you in Meta
          Business Settings, then reopen Ad Launcher.
        </p>
      )}
      {missing.length > 0 && (
        <div className="rounded-lg bg-warn-soft px-3 py-2.5 text-left text-sm text-warn">
          <p>
            The token is missing {missing.length === 1 ? "one permission" : `${missing.length} permissions`}:{" "}
            <span className="font-mono">{missing.join(", ")}</span>. Some things won’t work until it’s added.
          </p>
          <Button size="sm" className="mt-2" onClick={redo}>
            Make a new token
          </Button>
        </div>
      )}

      <div
        className="grid animate-rise gap-3 text-left motion-reduce:animate-none sm:grid-cols-3"
        style={{ animationDelay: "500ms" }}
      >
        {[
          ["1", "Drop in your creatives", "Images and videos go into the first box on the Uploader."],
          ["2", "Pick a template ad", "Targeting and tracking are copied from an ad you already run."],
          ["3", "Press Create", "New ads are made paused, so nothing spends until you switch them on."],
        ].map(([n, title, body]) => (
          <div key={n} className="rounded-lg border border-line bg-surface p-3">
            <span className="grid h-6 w-6 place-items-center rounded-full bg-sunken font-mono text-xs text-muted">
              {n}
            </span>
            <div className="mt-2 text-sm font-medium">{title}</div>
            <div className="mt-0.5 text-xs text-muted">{body}</div>
          </div>
        ))}
      </div>

      {/* A full reload, so every screen picks up the new connection. */}
      { }
      <Button variant="primary" size="lg" onClick={() => window.location.assign(preview ? "/connection" : "/")}>
        {preview ? "Close the preview" : "Start uploading ads"}
      </Button>
    </div>
  );
}

/* ---------- the page ---------- */

export default function Wizard({ preview = false }: { preview?: boolean }) {
  const status = useMetaStatus();
  const [stored, setStored] = usePersisted<number>("welcome.step", 0);
  const [shown, setShown] = useState(0);
  // A preview keeps its place in memory only, so it never disturbs a real setup.
  const saved = preview ? shown : stored;
  const setStep = preview ? setShown : setStored;
  const [appId, setAppId] = useSession("welcome.appId", "");
  const [appSecret, setAppSecret] = useSession("welcome.appSecret", "");
  const [redo, setRedo] = useState(false);
  const [justConnected, setJustConnected] = useState(false);

  const connected = preview ? justConnected : Boolean(status.data?.connected) || justConnected;
  const step = connected && !redo ? DONE : Math.min(saved, RAIL.length);
  const go = (n: number) => setStep(Math.max(0, Math.min(RAIL.length, n)));
  const nav: StepProps = { next: () => go(step + 1), back: () => go(step - 1) };
  // A lost secret can't be recovered, so send people back to where it is entered.
  const tokenStep = step === 4 && !preview && (!appId || !appSecret) ? 3 : step;

  const skip = () => {
    try {
      window.sessionStorage.setItem("welcome.skip", "1");
    } catch {
      // private mode: the app will simply ask again
    }
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/");
  };

  return (
    <div className="mx-auto max-w-5xl pt-2">
      {preview && (
        <p className="mb-6 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-warn-soft px-4 py-2.5 text-sm text-warn">
          Preview. Nothing you type here is sent or saved, and your connection is untouched.
          <button type="button" onClick={() => {
              setShown(0);
              setJustConnected(false);
            }} className="font-medium underline underline-offset-2">
            Start again
          </button>
          <a href="/connection" className="font-medium underline underline-offset-2">
            Exit
          </a>
        </p>
      )}
      <header className="mb-8 flex items-center gap-3">
        <span className="grid h-8 w-8 place-items-center rounded-md bg-accent text-accent-ink">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 19V5M5 12l7-7 7 7" />
          </svg>
        </span>
        <span className="font-semibold tracking-tight">Ad Launcher</span>
        {step > 0 && step < DONE && (
          <span className="ml-auto font-mono text-xs text-muted">
            Step {tokenStep} of {RAIL.length}
          </span>
        )}
      </header>

      {step > 0 && step < DONE && (
        <div className="mb-8">
          <div className="h-1.5 overflow-hidden rounded-full bg-sunken">
            <div
              className="h-full rounded-full bg-accent transition-[width] duration-500 ease-out"
              style={{ width: `${((tokenStep - 0.5) / RAIL.length) * 100}%` }}
            />
          </div>
          <ol className="mt-3 hidden grid-cols-4 gap-2 text-xs sm:grid">
            {RAIL.map((label, i) => (
              <li
                key={label}
                className={`flex items-center gap-1.5 ${
                  i + 1 === tokenStep ? "font-medium text-ink" : i + 1 < tokenStep ? "text-accent" : "text-muted"
                }`}
              >
                <span>{i + 1 < tokenStep ? "✓" : `${i + 1}.`}</span>
                {label}
              </li>
            ))}
          </ol>
        </div>
      )}

      {step === 0 && (
        <div className="mx-auto max-w-xl animate-rise space-y-6 pt-6 text-center motion-reduce:animate-none">
          <h1 className="text-3xl font-semibold tracking-tight">Let’s connect your ad accounts</h1>
          <p className="text-[15px] leading-relaxed text-muted">
            Ad Launcher uploads your Meta ads in bulk, straight from this computer. Before it can do that, it
            needs a key from your own Facebook account. You’ll get that key in four short steps on Meta’s
            website, and this screen shows you where to click on each one.
          </p>
          <ul className="mx-auto max-w-md space-y-2 text-left text-sm">
            {[
              ["About 10 minutes", "You do it once. After that the app just opens."],
              ["Free", "Meta doesn’t charge for any of it, and there’s nothing to install."],
              ["Private", "Your key stays in a file on this computer. It goes to Meta and nowhere else."],
            ].map(([head, body], i) => (
              <li
                key={head}
                style={{ animationDelay: `${150 + i * 90}ms` }}
                className="flex animate-rise gap-3 rounded-lg border border-line bg-surface px-3 py-2.5 motion-reduce:animate-none"
              >
                <span className="text-accent">✓</span>
                <span>
                  <b className="font-medium">{head}.</b> <span className="text-muted">{body}</span>
                </span>
              </li>
            ))}
          </ul>
          <p className="text-sm text-muted">
            Have your Facebook login handy. It needs access to the ad accounts you want to upload to.
          </p>
          <div className="flex flex-col items-center gap-3">
            <Button variant="primary" size="lg" className="px-8" onClick={() => go(1)}>
              Start the setup
            </Button>
            {!preview && (
              <button type="button" onClick={skip} className="text-xs text-muted underline-offset-2 hover:underline">
                Look around with demo data first
              </button>
            )}
          </div>
        </div>
      )}

      {tokenStep === 1 && <CreateApp key="1" {...nav} />}
      {tokenStep === 2 && <GoLive key="2" {...nav} />}
      {tokenStep === 3 && (
        <Codes
          key="3"
          {...nav}
          appId={appId}
          setAppId={setAppId}
          appSecret={appSecret}
          setAppSecret={setAppSecret}
          preview={preview}
        />
      )}
      {tokenStep === 4 && (
        <Token
          key="4"
          back={nav.back}
          appId={appId}
          appSecret={appSecret}
          preview={preview}
          onConnected={() => {
            setStep(0);
            setAppId("");
            setAppSecret("");
            setRedo(false);
            setJustConnected(true);
            status.reload();
          }}
        />
      )}
      {step === DONE && (
        <Finished
          preview={preview}
          redo={() => {
            setRedo(true);
            setJustConnected(false);
            setStep(3);
          }}
        />
      )}
    </div>
  );
}
