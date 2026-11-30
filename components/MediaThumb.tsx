"use client";

import type { MediaItem } from "@/lib/media";

export default function MediaThumb({ item, className = "" }: { item: MediaItem; className?: string }) {
  const box = `overflow-hidden rounded-md bg-sunken ${className}`;
  if (item.thumb) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={item.thumb} alt="" className={`${box} object-cover`} />;
  }
  if (item.url && item.kind === "image") {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={item.url} alt="" className={`${box} object-cover`} />;
  }
  if (item.url && item.kind === "video") {
    return <video src={item.url} muted preload="metadata" className={`${box} object-cover`} />;
  }
  return (
    <div className={`${box} grid place-items-center text-muted`}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        {item.kind === "video" ? (
          <path d="M8 5v14l11-7z" />
        ) : (
          <>
            <rect x="3" y="4" width="18" height="16" rx="2" />
            <path d="M3 16l5-5 4 4 3-3 6 6" />
          </>
        )}
      </svg>
    </div>
  );
}
