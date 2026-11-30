import { getCreds, saveCreds } from "@/lib/meta/config";
import { exchangeToken, fail, graph, isLocal } from "@/lib/meta/graph";

const forbidden = () => Response.json({ error: "Only this computer can change the connection." }, { status: 403 });

/** Saves a token from the setup screen, upgrading it to a 60-day token when app details are given. */
export async function POST(request: Request) {
  if (!isLocal(request)) return forbidden();
  try {
    const body = (await request.json()) as { token?: string; appId?: string; appSecret?: string };
    const saved = getCreds();
    const appId = body.appId?.trim() || saved.appId;
    const appSecret = body.appSecret?.trim() || saved.appSecret;
    let token = body.token?.trim() || saved.token;
    if (!token) return Response.json({ error: "Paste your access token first." }, { status: 400 });
    if (Boolean(appId) !== Boolean(appSecret)) {
      return Response.json({ error: "Enter both the App ID and the App Secret, or neither." }, { status: 400 });
    }

    await graph("me", { token, params: { fields: "id" } });

    let expiresAt = 0;
    if (appId && appSecret) {
      const long = await exchangeToken(token, appId, appSecret);
      token = long.token;
      expiresAt = long.expiresAt;
    }
    await saveCreds({
      token,
      appId: appId ?? "",
      appSecret: appSecret ?? "",
      expiresAt: expiresAt ? String(expiresAt) : "",
    });
    return Response.json({ ok: true, longLived: Boolean(appId && appSecret) });
  } catch (e) {
    return fail(e);
  }
}

/** Forgets the saved token and app details. */
export async function DELETE(request: Request) {
  if (!isLocal(request)) return forbidden();
  await saveCreds({ token: "", appId: "", appSecret: "", expiresAt: "" });
  return Response.json({ ok: true });
}
