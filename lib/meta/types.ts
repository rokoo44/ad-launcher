// Shapes shared by the browser and the Meta route handlers.

export interface AssetRef {
  ratio: string | null;
  hash?: string;
  videoId?: string;
}

export interface LaunchAd {
  key: string;
  name: string;
  kind: "image" | "video";
  assets: AssetRef[];
  headlines: string[];
  primaryTexts: string[];
}

export interface LaunchRequest {
  accountId: string;
  currency: string;
  templateAdId: string;
  campaigns: {
    name: string;
    isNew: boolean;
    adSets: { name: string; isNew: boolean; ads: LaunchAd[] }[];
  }[];
  budget?: { type: "daily" | "lifetime"; amount: number };
  minSpend?: number;
  maxSpend?: number;
  pageId: string;
  igId?: string;
  description?: string;
  cta: string;
  url: string;
  displayUrl?: string;
  /** Enhancement keys the user switched on, e.g. `image:image_touchups`. */
  enhancements: string[];
  paused: boolean;
  startAt?: string;
}

export interface DuplicateRequest {
  accountId: string;
  adIds: string[];
  postIds: string[];
  adSetIds: string[];
  suffix: string;
  paused: boolean;
}

/** What the access token must be allowed to do. */
export const NEEDED_PERMISSIONS = [
  "ads_management",
  "ads_read",
  "pages_show_list",
  "pages_read_engagement",
  "business_management",
];

/** One thing a run created (or tried to), streamed back so the screen can list it. */
export interface RunItem {
  type: "campaign" | "adset" | "ad";
  id?: string;
  name: string;
  isNew?: boolean;
  /** Campaign ID for an ad set, ad set ID for an ad. */
  parent?: string;
  error?: string;
}

export type RunLine = string | { text: string; item?: RunItem };

export interface MetaStatus {
  connected: boolean;
  reason?: "missing" | "error";
  error?: string;
  name?: string;
  permissions?: string[];
  version: string;
  /** ISO time the token stops working, when known. */
  expiresAt?: string;
  /** True when the app ID and secret are saved, so the token renews itself. */
  autoRenew?: boolean;
  /** True on the owner's machine, where the setup preview is offered. */
  owner?: boolean;
}

/** Advantage+ creative features, by Ads Manager label. Keys are Meta's API names. */
export const ENHANCEMENTS: Record<"image" | "video", { key: string; label: string }[]> = {
  image: [
    { key: "image_templates", label: "Add overlays" },
    { key: "image_brightness_and_contrast", label: "Adjust brightness and contrast" },
    { key: "enhance_cta", label: "Enhance CTA" },
    { key: "image_uncrop", label: "Expand image" },
    { key: "pac_relaxation", label: "Flex media" },
    { key: "image_background_gen", label: "Generate backgrounds" },
    { key: "image_animation", label: "Image animation" },
    { key: "inline_comment", label: "Relevant comments" },
    { key: "reveal_details_over_time", label: "Reveal details over time" },
    { key: "text_optimizations", label: "Text improvements" },
    { key: "image_text_translation", label: "Translate image text" },
    { key: "text_translation", label: "Translate text" },
    { key: "image_touchups", label: "Visual touch-ups" },
  ],
  video: [
    { key: "creative_stickers", label: "Create sticker CTA" },
    { key: "enhance_cta", label: "Enhance CTA" },
    { key: "video_uncrop", label: "Expand video" },
    { key: "pac_relaxation", label: "Flex media" },
    { key: "inline_comment", label: "Relevant comments" },
    { key: "reveal_details_over_time", label: "Reveal details over time" },
    { key: "text_optimizations", label: "Text improvements" },
    { key: "text_translation", label: "Translate text" },
    { key: "translate_voiceover", label: "Translate voiceover" },
    { key: "video_filtering", label: "Video filtering" },
    { key: "video_auto_crop", label: "Visual touch-ups" },
  ],
};
