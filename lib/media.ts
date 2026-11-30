export type MediaKind = "image" | "video";

export interface MediaItem {
  id: string;
  name: string;
  kind: MediaKind;
  size: number;
  /** Object URL for files dropped in this session; absent for library items. */
  url?: string;
  base: string;
  ratio: string | null;
  source: "local" | "library";
  addedAt?: string;
  /** The dropped file itself, kept in memory until it is uploaded. */
  file?: File;
  /** Remote thumbnail for items already in the ad account. */
  thumb?: string;
  /** What Meta knows this asset as once it is uploaded. */
  ref?: { hash?: string; videoId?: string };
}

export interface MediaGroup {
  base: string;
  kind: MediaKind;
  variants: MediaItem[];
}

export const ACCEPTED = ["jpg", "jpeg", "png", "webp", "gif", "mp4", "mov", "m4v"];
const VIDEO = ["mp4", "mov", "m4v"];
const RATIO = /[_\-\s.](1x1|4x5|9x16|16x9|1\.91x1)$/i;

export function extOf(name: string) {
  const i = name.lastIndexOf(".");
  return i === -1 ? "" : name.slice(i + 1).toLowerCase();
}

export function kindOf(name: string): MediaKind | null {
  const ext = extOf(name);
  if (!ACCEPTED.includes(ext)) return null;
  return VIDEO.includes(ext) ? "video" : "image";
}

/** `sale_4x5.jpg` -> base `sale`, ratio `4x5`. Files with no suffix stand alone. */
export function parseName(name: string): { base: string; ratio: string | null } {
  const i = name.lastIndexOf(".");
  const stem = (i === -1 ? name : name.slice(0, i)).replace(/×/g, "x");
  const m = stem.match(RATIO);
  if (!m) return { base: stem, ratio: null };
  return { base: stem.slice(0, m.index), ratio: m[1].toLowerCase() };
}

export function toMediaItem(file: File): MediaItem | null {
  const kind = kindOf(file.name);
  if (!kind) return null;
  const { base, ratio } = parseName(file.name);
  return {
    id: `${file.name}-${file.size}-${file.lastModified}`,
    name: file.name,
    kind,
    size: file.size,
    url: URL.createObjectURL(file),
    base,
    ratio,
    source: "local",
    file,
  };
}

/** Files that share a base name become one ad with a creative per ratio. */
export function groupMedia(items: MediaItem[]): MediaGroup[] {
  const map = new Map<string, MediaGroup>();
  for (const item of items) {
    const key = `${item.kind}:${item.base}`;
    const g = map.get(key);
    // One file per ratio: a second copy of the same ratio adds nothing to the ad.
    if (g) {
      if (!g.variants.some((v) => v.ratio === item.ratio)) g.variants.push(item);
    }
    else map.set(key, { base: item.base, kind: item.kind, variants: [item] });
  }
  return [...map.values()];
}

export function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(0)} KB`;
  if (n < 1024 ** 3) return `${(n / 1024 ** 2).toFixed(1)} MB`;
  return `${(n / 1024 ** 3).toFixed(2)} GB`;
}
