import { fail, graph } from "@/lib/meta/graph";
import { kindOf } from "@/lib/media";

export async function POST(request: Request) {
  try {
    const form = await request.formData();
    const account = String(form.get("account") ?? "");
    const file = form.get("file");
    if (!account || !(file instanceof File)) {
      return Response.json({ error: "account and file are required" }, { status: 400 });
    }
    const kind = kindOf(file.name);
    if (!kind) return Response.json({ error: `Unsupported file type: ${file.name}` }, { status: 400 });

    if (kind === "image") {
      const bytes = Buffer.from(await file.arrayBuffer()).toString("base64");
      const res = await graph<{ images: Record<string, { hash: string }> }>(`${account}/adimages`, {
        method: "POST",
        params: { bytes, name: file.name },
      });
      const hash = Object.values(res.images ?? {})[0]?.hash;
      if (!hash) throw new Error("Meta did not return an image hash.");
      return Response.json({ hash });
    }

    const body = new FormData();
    body.set("source", file, file.name);
    const res = await graph<{ id: string }>(`${account}/advideos`, {
      method: "POST",
      host: "video",
      body,
      params: { name: file.name, title: file.name },
    });
    return Response.json({ videoId: res.id });
  } catch (e) {
    return fail(e);
  }
}
