import type { MediaItem } from "./media";

// Demo data standing in for the Meta Marketing API until a token is connected.
// Every export here maps to one API read we will swap in later.

export interface Ad {
  id: string;
  name: string;
  status: "ACTIVE" | "PAUSED";
  postId: string;
}
export interface AdSet {
  id: string;
  name: string;
  status: "ACTIVE" | "PAUSED";
  ads: Ad[];
}
export interface Campaign {
  id: string;
  name: string;
  status: "ACTIVE" | "PAUSED";
  adSets: AdSet[];
}
export interface Account {
  id: string;
  name: string;
  currency: string;
}

export const ACCOUNTS: Account[] = [
  { id: "act_demo_1", name: "Demo Account One", currency: "AUD" },
  { id: "act_demo_2", name: "Demo Account Two", currency: "USD" },
];

const ad = (id: string, name: string, status: Ad["status"] = "ACTIVE"): Ad => ({
  id,
  name,
  status,
  postId: `1000${id.replace(/\D/g, "").padStart(6, "0")}_90${id.replace(/\D/g, "").padStart(8, "7")}`,
});

export const TREE: Record<string, Campaign[]> = {
  act_demo_1: [
    {
      id: "c101",
      name: "Prospecting - Leads",
      status: "ACTIVE",
      adSets: [
        {
          id: "s111",
          name: "AU Broad 25-54",
          status: "ACTIVE",
          ads: [
            ad("a1", "01_hook_cost_of_quoting"),
            ad("a2", "02_tried_it_myself"),
            ad("a3", "03_scrappy_quote"),
            ad("a4", "04_ute_demo"),
            ad("a5", "05_proof_before_after", "PAUSED"),
            ad("a6", "06_motion_first"),
          ],
        },
        {
          id: "s112",
          name: "AU Lookalike 1%",
          status: "PAUSED",
          ads: [ad("a7", "01_hook_cost_of_quoting"), ad("a8", "07_founder_story")],
        },
      ],
    },
    {
      id: "c102",
      name: "Retargeting - Site Visitors",
      status: "ACTIVE",
      adSets: [
        {
          id: "s121",
          name: "Visitors 30d",
          status: "ACTIVE",
          ads: [ad("a9", "rt_testimonial_static"), ad("a10", "rt_demo_walkthrough")],
        },
      ],
    },
    {
      id: "c103",
      name: "Creative Testing - Archive",
      status: "PAUSED",
      adSets: [
        {
          id: "s131",
          name: "Test batch 01",
          status: "PAUSED",
          ads: [ad("a11", "t01_static_a", "PAUSED"), ad("a12", "t01_static_b", "PAUSED")],
        },
      ],
    },
  ],
  act_demo_2: [
    {
      id: "c201",
      name: "US Launch - Sales",
      status: "ACTIVE",
      adSets: [
        {
          id: "s211",
          name: "US Broad",
          status: "ACTIVE",
          ads: [ad("a21", "ugc_unboxing_v1"), ad("a22", "ugc_unboxing_v2")],
        },
      ],
    },
  ],
};

export const PAGES = [
  { id: "pg_1", name: "Demo Business Page" },
  { id: "pg_2", name: "Demo Second Page" },
];

export const IG_ACCOUNTS = [
  { id: "ig_1", name: "@demo.business" },
  { id: "ig_2", name: "@demo.second" },
  { id: "", name: "Use the Facebook Page" },
];

export const CTAS = [
  "Learn More",
  "Shop Now",
  "Sign Up",
  "Book Now",
  "Get Quote",
  "Contact Us",
  "Download",
  "Apply Now",
  "Subscribe",
  "Get Offer",
  "No Button",
];

export const ENHANCEMENTS: Record<"Images" | "Videos" | "Carousel", string[]> = {
  Images: [
    "Add music",
    "Add overlays",
    "Adjust brightness and contrast",
    "Enhance CTA",
    "Flex media",
    "Image animation",
    "Relevant comments",
    "Reveal details over time",
    "Show spotlights",
    "Text improvements",
    "Translate text",
    "Visual touch-ups",
  ],
  Videos: [
    "Add music",
    "Add video effects",
    "Enhance CTA",
    "Flex media",
    "Relevant comments",
    "Reveal details over time",
    "Show spotlights",
    "Text improvements",
    "Translate text",
    "Visual touch-ups",
  ],
  Carousel: [
    "Add music",
    "Carousel to video",
    "Dynamic description",
    "Enhance CTA",
    "Optimize card order",
    "Relevant comments",
    "Show end card",
    "Visual touch-ups",
  ],
};

const lib = (n: number, name: string, kind: MediaItem["kind"], size: number, day: string): MediaItem => {
  const stem = name.slice(0, name.lastIndexOf("."));
  const m = stem.match(/_(1x1|4x5|9x16|16x9)$/);
  return {
    id: `lib_${n}`,
    name,
    kind,
    size,
    base: m ? stem.slice(0, m.index) : stem,
    ratio: m ? m[1] : null,
    source: "library",
    addedAt: day,
  };
};

export const MOCK_LIBRARY: MediaItem[] = [
  lib(1, "06_motion_first_4x5.mp4", "video", 18_400_000, "2026-11-14"),
  lib(2, "06_motion_first_9x16.mp4", "video", 21_900_000, "2026-11-14"),
  lib(3, "05_proof_before_after_4x5.mp4", "video", 14_200_000, "2026-11-14"),
  lib(4, "04_ute_demo_4x5.mp4", "video", 30_100_000, "2026-11-12"),
  lib(5, "04_ute_demo_9x16.mp4", "video", 33_700_000, "2026-11-12"),
  lib(6, "03_scrappy_quote_1x1.jpg", "image", 812_000, "2026-11-10"),
  lib(7, "03_scrappy_quote_9x16.jpg", "image", 1_040_000, "2026-11-10"),
  lib(8, "rt_testimonial_static.png", "image", 1_480_000, "2026-11-03"),
  lib(9, "02_tried_it_myself_4x5.mp4", "video", 16_800_000, "2026-10-29"),
  lib(10, "01_hook_cost_of_quoting_4x5.mp4", "video", 12_300_000, "2026-10-29"),
];

export interface ActivityEntry {
  id: string;
  at: string;
  kind: "launch" | "duplicate";
  account: string;
  summary: string;
  detail: string[];
  dryRun: boolean;
}

export const MOCK_ACTIVITY: ActivityEntry[] = [
  {
    id: "act_seed_2",
    at: "2026-11-14T20:31:00+11:00",
    kind: "launch",
    account: "Demo Account One",
    summary: "6 ads into 1 ad set",
    detail: ["Campaign: Prospecting - Leads", "Ad set: AU Broad 25-54", "11 files uploaded", "Created paused"],
    dryRun: true,
  },
  {
    id: "act_seed_1",
    at: "2026-11-10T09:12:00+11:00",
    kind: "duplicate",
    account: "Demo Account One",
    summary: "2 ads copied to 1 ad set",
    detail: ["From: AU Broad 25-54", "To: AU Lookalike 1%", "Post IDs kept"],
    dryRun: true,
  },
];
