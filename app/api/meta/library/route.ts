import type { NextRequest } from "next/server";
import { fail, graphAll } from "@/lib/meta/graph";
import { parseName, type MediaItem } from "@/lib/media";

const ratioOf = (w?: number, h?: number) => {
  if (!w || !h) return null;
  const r = w / h;
  const known: [string, number][] = [
    ["1x1", 1],
    ["4x5", 0.8],
    ["9x16", 0.5625],
    ["16x9", 1.7778],
    ["1.91x1", 1.91],
  ];
  return known.find(([, v]) => Math.abs(v - r) < 0.03)?.[0] ?? null;
};

export async function GET(request: NextRequest) {
  const account = request.nextUrl.searchParams.get("account");
  if (!account)
    return Response.json({ error: "account is required" }, { status: 400 });
  try {
    const [images, videos] = await Promise.all([
      graphAll(
        `${account}/adimages`,
        { fields: "hash,name,url_128,width,height,created_time" },
        400,
      ),
      graphAll(
        `${account}/advideos`,
        { fields: "id,title,picture,created_time" },
        400,
      ),
    ]);
    const items: MediaItem[] = [
      ...images.map((i) => {
        const name = i.name || i.hash;
        const parsed = parseName(name);
        return {
          id: `img_${i.hash}`,
          name,
          kind: "image" as const,
          size: 0,
          base: parsed.base,
          ratio: parsed.ratio ?? ratioOf(i.width, i.height),
          source: "library" as const,
          addedAt: (i.created_time ?? "").slice(0, 10),
          thumb: i.url_128,
          ref: { hash: i.hash },
        };
      }),
      // The same file uploaded twice shows once: keep the newest copy of each named video.
      ...[...videos]
        .sort((a, b) =>
          String(b.created_time ?? "").localeCompare(
            String(a.created_time ?? ""),
          ),
        )
        .filter(
          (v, i, all) =>
            !v.title || all.findIndex((x) => x.title === v.title) === i,
        )
        .map((v) => {
          const name = v.title || `video_${v.id}`;
          const parsed = parseName(name);
          return {
            id: `vid_${v.id}`,
            name,
            kind: "video" as const,
            size: 0,
            base: parsed.base,
            ratio: parsed.ratio,
            source: "library" as const,
            addedAt: (v.created_time ?? "").slice(0, 10),
            thumb: v.picture,
            ref: { videoId: v.id },
          };
        }),
    ];
    return Response.json(items);
  } catch (e) {
    return fail(e);
  }
}
