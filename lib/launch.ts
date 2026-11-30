import type { MediaGroup, MediaItem } from "./media";
import type { Ad, AdSet, Campaign } from "./mock";

export interface TemplateRef {
  campaignId?: string;
  adSetId?: string;
  adId?: string;
}

export interface Build {
  accountId: string;
  template: TemplateRef;
  campaignMode: "existing" | "new" | "multiple";
  campaignName: string;
  campaignCount: number;
  budgetLevel: "campaign" | "adset";
  budgetType: "daily" | "lifetime";
  budget: string;
  adSetMode: "existing" | "new" | "perUpload" | "autoDivide";
  adSetName: string;
  adsPerAdSet: number;
  minSpend: string;
  maxSpend: string;
  useNamePattern: boolean;
  namePattern: string;
  pageId: string;
  igId: string;
  textMode: "common" | "perAdSet" | "perAd";
  textStyle: "flexible" | "separate";
  headlines: string[];
  primaryTexts: string[];
  descriptions: string[];
  overrides: Record<string, { headline: string; primary: string }>;
  cta: string;
  url: string;
  displayUrl: string;
  enhancements: string[];
  aiGenerated: boolean;
  paused: boolean;
  scheduled: boolean;
  startAt: string;
}

export const DEFAULT_BUILD: Build = {
  accountId: "act_demo_1",
  template: {},
  campaignMode: "existing",
  campaignName: "New campaign {date}",
  campaignCount: 2,
  budgetLevel: "campaign",
  budgetType: "daily",
  budget: "",
  adSetMode: "existing",
  adSetName: "New ad set {short_date}",
  adsPerAdSet: 5,
  minSpend: "",
  maxSpend: "",
  useNamePattern: false,
  namePattern: "{index}_{file}",
  pageId: "pg_1",
  igId: "ig_1",
  textMode: "common",
  textStyle: "flexible",
  headlines: [""],
  primaryTexts: [""],
  descriptions: [""],
  overrides: {},
  cta: "Learn More",
  url: "",
  displayUrl: "",
  enhancements: [],
  aiGenerated: false,
  paused: true,
  scheduled: false,
  startAt: "",
};

export interface Preset {
  id: string;
  name: string;
  build: Build;
}

export interface ResolvedTemplate {
  campaign?: Campaign;
  adSet?: AdSet;
  ad?: Ad;
}

export function resolveTemplate(tree: Campaign[], ref: TemplateRef): ResolvedTemplate {
  const campaign = tree.find((c) => c.id === ref.campaignId);
  const adSet = campaign?.adSets.find((s) => s.id === ref.adSetId);
  const ad = adSet?.ads.find((a) => a.id === ref.adId);
  return { campaign, adSet, ad };
}

export interface PlannedAd {
  key: string;
  name: string;
  base: string;
  variants: MediaItem[];
  headlines: string[];
  primaryTexts: string[];
}
export interface PlannedAdSet {
  name: string;
  isNew: boolean;
  ads: PlannedAd[];
}
export interface PlannedCampaign {
  name: string;
  isNew: boolean;
  adSets: PlannedAdSet[];
}
export interface Plan {
  campaigns: PlannedCampaign[];
  campaignCount: number;
  adSetCount: number;
  adCount: number;
  fileCount: number;
  issues: string[];
}

const pad = (n: number) => String(n).padStart(2, "0");

export function fill(pattern: string, ctx: Record<string, string>) {
  return pattern.replace(/\{(\w+)\}/g, (whole, key: string) => ctx[key] ?? whole);
}

export function dateTokens(now = new Date()) {
  return {
    date: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`,
    short_date: `${pad(now.getDate())}-${pad(now.getMonth() + 1)}`,
  };
}

const clean = (list: string[]) => list.map((s) => s.trim()).filter(Boolean);

export function planLaunch(
  build: Build,
  groups: MediaGroup[],
  tpl: ResolvedTemplate,
  dates: Record<string, string>,
): Plan {
  const headlines = clean(build.headlines);
  const primaries = clean(build.primaryTexts);
  const splitTexts =
    build.textMode === "common" &&
    build.textStyle === "separate" &&
    headlines.length * primaries.length > 1;

  // 1. One ad per media group, or one per text combination when texts are split.
  const ads: PlannedAd[] = [];
  groups.forEach((g, gi) => {
    const nameFor = (suffix: string) => {
      const raw = build.useNamePattern
        ? fill(build.namePattern, {
            ...dates,
            file: g.base,
            index: pad(gi + 1),
            type: g.kind,
            ratios: g.variants.map((v) => v.ratio ?? "auto").join("+"),
          })
        : g.base;
      return raw + suffix;
    };
    if (splitTexts) {
      const hs = headlines.length ? headlines : [""];
      const ps = primaries.length ? primaries : [""];
      hs.forEach((h, hi) =>
        ps.forEach((p, pi) =>
          ads.push({
            key: `${g.kind}:${g.base}:${hi}:${pi}`,
            name: nameFor(`_h${hi + 1}p${pi + 1}`),
            base: g.base,
            variants: g.variants,
            headlines: h ? [h] : [],
            primaryTexts: p ? [p] : [],
          }),
        ),
      );
      return;
    }
    const ov = build.textMode === "perAd" ? build.overrides[g.base] : undefined;
    ads.push({
      key: `${g.kind}:${g.base}`,
      name: nameFor(""),
      base: g.base,
      variants: g.variants,
      headlines: ov?.headline.trim() ? [ov.headline.trim()] : headlines,
      primaryTexts: ov?.primary.trim() ? [ov.primary.trim()] : primaries,
    });
  });

  // 2. Distribute ads into ad sets.
  const setName = (extra: Record<string, string> = {}) =>
    fill(build.adSetName || "New ad set", { ...dates, ...extra });
  let adSets: PlannedAdSet[] = [];
  if (build.adSetMode === "existing") {
    adSets = [{ name: tpl.adSet?.name ?? "Template ad set", isNew: false, ads }];
  } else if (build.adSetMode === "new") {
    adSets = [{ name: setName(), isNew: true, ads }];
  } else if (build.adSetMode === "perUpload") {
    const byBase = new Map<string, PlannedAd[]>();
    ads.forEach((a) => byBase.set(a.base, [...(byBase.get(a.base) ?? []), a]));
    adSets = [...byBase.entries()].map(([base, list]) => ({
      name: `${setName()} - ${base}`,
      isNew: true,
      ads: list,
    }));
  } else {
    const size = Math.max(1, build.adsPerAdSet || 1);
    for (let i = 0; i < ads.length; i += size) {
      adSets.push({
        name: `${setName()} ${pad(i / size + 1)}`,
        isNew: true,
        ads: ads.slice(i, i + size),
      });
    }
  }
  if (build.textMode === "perAdSet") {
    adSets = adSets.map((s, i) => {
      const ov = build.overrides[`set:${i}`];
      if (!ov) return s;
      return {
        ...s,
        ads: s.ads.map((a) => ({
          ...a,
          headlines: ov.headline.trim() ? [ov.headline.trim()] : a.headlines,
          primaryTexts: ov.primary.trim() ? [ov.primary.trim()] : a.primaryTexts,
        })),
      };
    });
  }
  if (!ads.length) adSets = adSets.slice(0, 1).map((s) => ({ ...s, ads: [] }));

  // 3. Wrap in campaigns.
  let campaigns: PlannedCampaign[];
  const campName = fill(build.campaignName || "New campaign", dates);
  if (build.campaignMode === "existing") {
    campaigns = [{ name: tpl.campaign?.name ?? "Template campaign", isNew: false, adSets }];
  } else if (build.campaignMode === "new") {
    campaigns = [{ name: campName, isNew: true, adSets }];
  } else {
    const n = Math.min(20, Math.max(2, build.campaignCount || 2));
    campaigns = Array.from({ length: n }, (_, i) => ({
      name: `${campName} ${pad(i + 1)}`,
      isNew: true,
      adSets,
    }));
  }
  // A new campaign cannot reuse the template's ad set, so it gets a fresh copy.
  if (build.campaignMode !== "existing" && build.adSetMode === "existing") {
    campaigns = campaigns.map((c) => ({
      ...c,
      adSets: c.adSets.map((s) => ({ ...s, isNew: true })),
    }));
  }

  // 4. What still blocks a launch.
  const issues: string[] = [];
  if (!groups.length) issues.push("Add at least one image or video.");
  if (!tpl.ad) issues.push("Pick a template ad to copy settings from.");
  if (!build.url.trim()) issues.push("Add the website URL.");
  else if (!/^https?:\/\/\S+\.\S+/.test(build.url.trim()))
    issues.push("The website URL needs to start with http:// or https://.");
  if (!primaries.length && build.textMode === "common") issues.push("Write at least one primary text.");
  if (build.campaignMode !== "existing" && build.budgetLevel === "campaign" && !Number(build.budget))
    issues.push("Set a budget for the new campaign.");
  if (build.scheduled && !build.startAt) issues.push("Choose the scheduled start time.");

  const adSetCount = campaigns.reduce((n, c) => n + c.adSets.length, 0);
  const adCount = campaigns.reduce((n, c) => n + c.adSets.reduce((m, s) => m + s.ads.length, 0), 0);
  return {
    campaigns,
    campaignCount: campaigns.length,
    adSetCount,
    adCount,
    fileCount: groups.reduce((n, g) => n + g.variants.length, 0),
    issues,
  };
}

/** The steps a launch performs, in order. Drives the dry-run log today. */
export function launchSteps(plan: Plan, media: MediaItem[], build: Build): string[] {
  const lines: string[] = ["Dry run started (Meta not connected, nothing is sent)"];
  lines.push(`Uploading ${media.length} file${media.length === 1 ? "" : "s"}`);
  media.forEach((m, i) => lines.push(`  ${m.name} (${i + 1}/${media.length})`));
  for (const c of plan.campaigns) {
    lines.push(`${c.isNew ? "Create campaign" : "Use campaign"}: ${c.name}`);
    for (const s of c.adSets) {
      lines.push(`  ${s.isNew ? "Create ad set" : "Use ad set"}: ${s.name}`);
      for (const a of s.ads) {
        const ratios = a.variants.map((v) => v.ratio ?? "auto").join(", ");
        lines.push(`    Create ad: ${a.name} [${ratios}]${build.paused ? " (paused)" : ""}`);
      }
    }
  }
  lines.push(
    `Done: ${plan.adCount} ad${plan.adCount === 1 ? "" : "s"} in ${plan.adSetCount} ad set${
      plan.adSetCount === 1 ? "" : "s"
    }`,
  );
  return lines;
}
