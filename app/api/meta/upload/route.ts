import { graph, MetaError } from "@/lib/meta/graph";
import { kindOf } from "@/lib/media";

type Line = { progress: number } | { hash: string } | { videoId: string } | { error: string };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Retries a call that failed on the network, not one Meta answered with an error. */
async function retry<T>(call: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await call();
    } catch (e) {
      const network = e instanceof MetaError && e.status === 502;
      if (!network || attempt >= 4) throw e;
      await sleep(1500 * attempt);
    }
  }
}

interface Chunk {
  upload_session_id: string;
  video_id: string;
  start_offset: string;
  end_offset: string;
}

/** Sends a video in the pieces Meta asks for, so a large file never rides on one long request. */
async function uploadVideo(account: string, file: File, onProgress: (p: number) => void) {
  const path = `${account}/advideos`;
  const post = <T>(params: Record<string, unknown>, body?: FormData) =>
    retry(() => graph<T>(path, { method: "POST", host: "video", params, body }));

  let step = await post<Chunk>({ upload_phase: "start", file_size: file.size });
  const session = step.upload_session_id;
  const videoId = step.video_id;
  while (Number(step.start_offset) < Number(step.end_offset)) {
    const start = Number(step.start_offset);
    const piece = file.slice(start, Number(step.end_offset));
    step = {
      ...step,
      ...(await retry(() => {
        // A fresh form each try: a sent body cannot be sent twice.
        const body = new FormData();
        body.set("video_file_chunk", piece, "chunk");
        return graph<Pick<Chunk, "start_offset" | "end_offset">>(path, {
          method: "POST",
          host: "video",
          body,
          params: { upload_phase: "transfer", upload_session_id: session, start_offset: start },
        });
      })),
    };
    onProgress(Math.min(0.99, Number(step.start_offset) / file.size));
  }
  await post({ upload_phase: "finish", upload_session_id: session, title: file.name, name: file.name });
  return videoId;
}

async function uploadImage(account: string, file: File) {
  const bytes = Buffer.from(await file.arrayBuffer()).toString("base64");
  const res = await retry(() =>
    graph<{ images: Record<string, { hash: string }> }>(`${account}/adimages`, {
      method: "POST",
      params: { bytes, name: file.name },
    }),
  );
  const hash = Object.values(res.images ?? {})[0]?.hash;
  if (!hash) throw new Error("Meta did not return an image hash.");
  return hash;
}

/** Streams progress lines while the file goes to Meta, then the reference Meta gave it. */
export async function POST(request: Request) {
  const form = await request.formData();
  const account = String(form.get("account") ?? "");
  const file = form.get("file");
  if (!account || !(file instanceof File)) {
    return Response.json({ error: "account and file are required" }, { status: 400 });
  }
  const kind = kindOf(file.name);
  if (!kind) return Response.json({ error: `Unsupported file type: ${file.name}` }, { status: 400 });

  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (line: Line) => controller.enqueue(enc.encode(JSON.stringify(line) + "\n"));
      try {
        if (kind === "image") send({ hash: await uploadImage(account, file) });
        else send({ videoId: await uploadVideo(account, file, (progress) => send({ progress })) });
      } catch (e) {
        send({ error: e instanceof Error ? e.message : "Unknown error" });
      }
      controller.close();
    },
  });
  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" },
  });
}
