import { graph, MetaError } from "./graph";
import {
  ENHANCEMENTS,
  type AssetRef,
  type DuplicateRequest,
  type LaunchAd,
  type LaunchRequest,
  type RunLine,
} from "./types";

// Currencies Meta counts in whole units; everything else is sent in cents.
const WHOLE_UNIT = ["CLP", "COP", "CRC", "HUF", "ISK", "IDR", "JPY", "KRW", "PYG", "TWD", "VND"];
const minor = (amount: number, currency: string) =>
  Math.round(amount * (WHOLE_UNIT.includes(currency.toUpperCase()) ? 1 : 100));

const ctaType = (label: string) => label.trim().toUpperCase().replace(/\s+/g, "_");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface VideoInfo {
  picture?: string;
  status?: { video_status?: string };
  thumbnails?: { data?: { uri: string; width?: number; is_preferred?: boolean }[] };
}

/**
 * A video cannot go into a creative until Meta has processed it and made a cover image.
 * `picture` is only 160 pixels wide, so the cover comes from the full-size thumbnails.
 */
async function videoThumbnail(videoId: string): Promise<string> {
  for (let i = 0; i < 60; i++) {
    const v = await graph<VideoInfo>(videoId, {
      params: { fields: "picture,status,thumbnails{uri,width,is_preferred}" },
    });
    const state = v.status?.video_status;
    if (state === "error") throw new Error(`Meta could not process video ${videoId}.`);
    if (state === "ready") {
      const full = v.thumbnails?.data ?? [];
      const best = full.find((t) => t.is_preferred) ?? [...full].sort((x, y) => (y.width ?? 0) - (x.width ?? 0))[0];
      // Thumbnails can lag a moment behind "ready"; wait a few rounds before settling for the small one.
      if (best?.uri) return best.uri;
      if (v.picture && i >= 4) return v.picture;
    }
    await sleep(3000);
  }
  throw new Error(`Video ${videoId} was still processing after 3 minutes.`);
}

// Labels shared by every text asset, so each placement rule can use all the variations.
const SHARED = {
  body: "body_default",
  title: "title_default",
  description: "description_default",
  link: "link_url_default",
};
const shared = (name: string) => ({ adlabels: [{ name }] });

const VERTICAL = {
  publisher_platforms: ["facebook", "instagram", "audience_network", "messenger"],
  facebook_positions: ["story", "facebook_reels"],
  instagram_positions: ["story", "reels", "ig_search", "profile_reels"],
  messenger_positions: ["story"],
  audience_network_positions: ["classic", "rewarded_video"],
};
const WIDE = { publisher_platforms: ["facebook"], facebook_positions: ["instream_video", "search"] };
const SQUARE = { publisher_platforms: ["facebook"], facebook_positions: ["right_hand_column", "marketplace"] };

/**
 * Which placements each ratio serves when one ad carries several. Meta allows one file per
 * group of placements, so a second file aimed at the same group is left out.
 */
function route(assets: AssetRef[]): { asset: AssetRef; spec: object }[] {
  const order = ["4x5", "1x1", "16x9", "1.91x1"];
  const fallback =
    order.map((r) => assets.find((a) => a.ratio === r)).find(Boolean) ??
    assets.find((a) => a.ratio !== "9x16") ??
    assets[assets.length - 1];
  const out: { asset: AssetRef; spec: object }[] = [];
  for (const a of assets) {
    if (a === fallback) continue;
    const spec = a.ratio === "9x16" ? VERTICAL : a.ratio === "16x9" || a.ratio === "1.91x1" ? WIDE : SQUARE;
    if (!out.some((o) => o.spec === spec)) out.push({ asset: a, spec });
  }
  // The rule with an empty spec catches every placement the others don't name.
  out.push({ asset: fallback, spec: {} });
  return out;
}

function placementRules(routes: { spec: object }[], labelKey: "image_label" | "video_label") {
  return routes.map((r, i) => ({
    priority: i + 1,
    customization_spec: r.spec,
    [labelKey]: { name: `asset_${i}` },
    body_label: { name: SHARED.body },
    title_label: { name: SHARED.title },
    description_label: { name: SHARED.description },
    link_url_label: { name: SHARED.link },
  }));
}

/** Ad-level settings the new ads inherit from the template ad. */
interface TemplateAd {
  urlTags?: string;
  multiAds?: { enroll_status?: string };
}

/** Same data whatever order Meta returns the keys in. */
const stable = (v: unknown): string =>
  v && typeof v === "object" && !Array.isArray(v)
    ? `{${Object.keys(v)
        .sort()
        .map((k) => `${k}:${stable((v as Record<string, unknown>)[k])}`)
        .join(",")}}`
    : JSON.stringify(v);

export async function buildCreative(req: LaunchRequest, ad: LaunchAd, from: TemplateAd) {
  const cta = ctaType(req.cta);
  const story: Record<string, unknown> = { page_id: req.pageId };
  if (req.igId) story.instagram_user_id = req.igId;

  const on = new Set(req.enhancements);
  const features = Object.fromEntries(
    ENHANCEMENTS[ad.kind].map((f) => [
      f.key,
      { enroll_status: on.has(`${ad.kind}:${f.key}`) ? "OPT_IN" : "OPT_OUT" },
    ]),
  );
  const base = {
    name: ad.name,
    degrees_of_freedom_spec: { creative_features_spec: features },
    // URL parameters and the multi-advertiser choice come from the template ad.
    url_tags: from.urlTags,
    contextual_multi_ads: from.multiAds?.enroll_status ? { enroll_status: from.multiAds.enroll_status } : undefined,
  };

  const thumbs = new Map<string, string>();
  if (ad.kind === "video") {
    for (const a of ad.assets) thumbs.set(a.videoId!, await videoThumbnail(a.videoId!));
  }

  if (ad.assets.length === 1) {
    // One file: an ordinary post. Several texts ride alongside it for Meta to rotate.
    const flex = ad.headlines.length > 1 || ad.primaryTexts.length > 1;
    const asset = ad.assets[0];
    const action = cta === "NO_BUTTON" ? undefined : { type: cta, value: { link: req.url } };
    if (ad.kind === "image") {
      story.link_data = {
        image_hash: asset.hash,
        link: req.url,
        message: flex ? undefined : ad.primaryTexts[0],
        name: flex ? undefined : ad.headlines[0],
        description: flex ? undefined : req.description,
        caption: req.displayUrl,
        call_to_action: action,
      };
    } else {
      story.video_data = {
        video_id: asset.videoId,
        image_url: thumbs.get(asset.videoId!),
        message: flex ? undefined : ad.primaryTexts[0],
        title: flex ? undefined : ad.headlines[0],
        link_description: flex ? undefined : req.description,
        call_to_action: action ?? { type: "LEARN_MORE", value: { link: req.url } },
      };
    }
    if (!flex) return { ...base, object_story_spec: story };
    const texts: Record<string, unknown> = {
      bodies: ad.primaryTexts.map((text) => ({ text })),
      titles: ad.headlines.map((text) => ({ text })),
      optimization_type: "DEGREES_OF_FREEDOM",
    };
    if (req.description) texts.descriptions = [{ text: req.description }];
    return { ...base, object_story_spec: story, asset_feed_spec: texts };
  }

  // Several ratios: one asset feed, with a rule saying which placements each ratio serves.
  const routes = route(ad.assets);
  const label = (i: number) => ({ adlabels: [{ name: `asset_${i}` }] });
  // With placement rules, every text variation carries one shared label that each rule points at.
  const tag = shared;
  const feed: Record<string, unknown> = {
    ad_formats: [ad.kind === "image" ? "SINGLE_IMAGE" : "SINGLE_VIDEO"],
    bodies: ad.primaryTexts.map((text) => ({ text, ...tag(SHARED.body) })),
    titles: ad.headlines.map((text) => ({ text, ...tag(SHARED.title) })),
    link_urls: [{ website_url: req.url, display_url: req.displayUrl || undefined, ...tag(SHARED.link) }],
    call_to_action_types: [cta],
    optimization_type: "PLACEMENT",
  };
  feed.descriptions = [{ text: req.description ?? "", ...tag(SHARED.description) }];
  if (ad.kind === "image") {
    feed.images = routes.map((r, i) => ({ hash: r.asset.hash, ...label(i) }));
    feed.asset_customization_rules = placementRules(routes, "image_label");
  } else {
    feed.videos = routes.map((r, i) => ({
      video_id: r.asset.videoId,
      thumbnail_url: thumbs.get(r.asset.videoId!),
      ...label(i),
    }));
    feed.asset_customization_rules = placementRules(routes, "video_label");
  }
  return { ...base, object_story_spec: story, asset_feed_spec: feed };
}

export async function* runLaunch(req: LaunchRequest): AsyncGenerator<RunLine> {
  const acct = req.accountId;
  const adStatus = req.paused ? "PAUSED" : "ACTIVE";
  const tpl = await graph<{
    adset_id: string;
    campaign_id: string;
    name: string;
    campaign?: { daily_budget?: string; lifetime_budget?: string };
    creative?: { url_tags?: string; contextual_multi_ads?: { enroll_status?: string } };
  }>(req.templateAdId, {
    params: {
      fields: "name,adset_id,campaign_id,campaign{daily_budget,lifetime_budget},creative{url_tags,contextual_multi_ads}",
    },
  });
  // A copied campaign keeps the template's kind of budget, so check before creating anything.
  const tplDaily = Number(tpl.campaign?.daily_budget) > 0;
  const tplLifetime = Number(tpl.campaign?.lifetime_budget) > 0;
  let budget = req.budget;
  if (budget && req.campaigns.some((c) => c.isNew)) {
    if (!tplDaily && !tplLifetime) budget = undefined;
    else if ((budget.type === "daily") !== tplDaily) {
      throw new Error(
        `The template campaign has a ${tplDaily ? "daily" : "lifetime"} budget and Meta won't let a copy switch. Set the budget to ${tplDaily ? "Daily" : "Lifetime"} and try again. Nothing was created.`,
      );
    }
  }
  const from: TemplateAd = { urlTags: tpl.creative?.url_tags, multiAds: tpl.creative?.contextual_multi_ads };
  yield "Connected to Meta";
  yield `Copying settings from ad "${tpl.name}"`;
  if (from.urlTags) yield `  URL parameters: ${from.urlTags}`;
  if (req.budget && !budget) {
    yield "  The template campaign sets budgets on its ad sets, so the campaign budget you entered is not applied";
  }
  let tplTargeting: Record<string, unknown> | undefined;

  const creatives = new Map<string, string>();
  let made = 0;
  let failed = 0;

  for (const c of req.campaigns) {
    let campaignId = tpl.campaign_id;
    if (c.isNew) {
      const copy = await graph<{ copied_campaign_id: string }>(`${tpl.campaign_id}/copies`, {
        method: "POST",
        params: {
          deep_copy: false,
          status_option: "ACTIVE",
          rename_options: { rename_strategy: "NO_RENAME" },
        },
      });
      campaignId = copy.copied_campaign_id;
      const update: Record<string, unknown> = { name: c.name };
      if (budget) {
        update[budget.type === "daily" ? "daily_budget" : "lifetime_budget"] = minor(budget.amount, req.currency);
      }
      await graph(campaignId, { method: "POST", params: update });
      yield { text: `Created campaign: ${c.name}`, item: { type: "campaign", id: campaignId, name: c.name, isNew: true } };
    } else {
      yield { text: `Using campaign: ${c.name}`, item: { type: "campaign", id: campaignId, name: c.name } };
    }

    for (const s of c.adSets) {
      let adSetId = tpl.adset_id;
      if (s.isNew) {
        const copy = await graph<{ copied_adset_id: string }>(`${tpl.adset_id}/copies`, {
          method: "POST",
          params: {
            campaign_id: campaignId,
            deep_copy: false,
            status_option: "ACTIVE",
            rename_options: { rename_strategy: "NO_RENAME" },
            start_time: req.startAt,
          },
        });
        adSetId = copy.copied_adset_id;
        // One edit only: Meta allows a single change to an ad set every 30 seconds.
        const update: Record<string, unknown> = { name: s.name };
        if (req.minSpend) update.daily_min_spend_target = minor(req.minSpend, req.currency);
        if (req.maxSpend) update.daily_spend_cap = minor(req.maxSpend, req.currency);
        // Meta's copy can drop parts of the audience settings, so put the template's back.
        tplTargeting ??= (await graph<{ targeting: Record<string, unknown> }>(tpl.adset_id, {
          params: { fields: "targeting" },
        })).targeting;
        const copied = await graph<{ targeting: Record<string, unknown> }>(adSetId, {
          params: { fields: "targeting" },
        });
        if (stable(copied.targeting) !== stable(tplTargeting)) update.targeting = tplTargeting;
        for (let attempt = 1; ; attempt++) {
          try {
            await graph(adSetId, { method: "POST", params: update });
            break;
          } catch (e) {
            const throttled = e instanceof MetaError && e.code === 613;
            if (!throttled || attempt >= 3) throw e;
            yield `  Meta asked for a pause between ad set changes, waiting 30 seconds`;
            await sleep(31000);
          }
        }
        yield {
          text: `  Created ad set: ${s.name}`,
          item: { type: "adset", id: adSetId, name: s.name, isNew: true, parent: campaignId },
        };
      } else {
        yield { text: `  Using ad set: ${s.name}`, item: { type: "adset", id: adSetId, name: s.name, parent: campaignId } };
      }

      for (const ad of s.ads) {
        // One ad failing must not stop the rest of the batch.
        try {
          let creativeId = creatives.get(ad.key);
          if (!creativeId) {
            if (ad.kind === "video") yield `    Waiting for Meta to process video: ${ad.name}`;
            const spec = await buildCreative(req, ad, from);
            const created = await graph<{ id: string }>(`${acct}/adcreatives`, { method: "POST", params: spec });
            creativeId = created.id;
            creatives.set(ad.key, creativeId);
          }
          const res = await graph<{ id: string }>(`${acct}/ads`, {
            method: "POST",
            params: { name: ad.name, adset_id: adSetId, creative: { creative_id: creativeId }, status: adStatus },
          });
          made += 1;
          yield {
            text: `    Created ad: ${ad.name}${req.paused ? " (paused)" : ""}`,
            item: { type: "ad", id: res.id, name: ad.name, isNew: true, parent: adSetId },
          };
        } catch (e) {
          failed += 1;
          const error = e instanceof Error ? e.message : "unknown error";
          yield {
            text: `Failed ad "${ad.name}": ${error}`,
            item: { type: "ad", name: ad.name, parent: adSetId, error },
          };
        }
      }
    }
  }
  yield `Done: ${made} ad${made === 1 ? "" : "s"} created${failed ? `, ${failed} failed` : ""}`;
}

export async function* runDuplicate(req: DuplicateRequest): AsyncGenerator<string> {
  const sources: { name: string; postId: string }[] = [];
  for (const id of req.adIds) {
    const ad = await graph<{ name: string; creative?: { effective_object_story_id?: string } }>(id, {
      params: { fields: "name,creative{effective_object_story_id}" },
    });
    const postId = ad.creative?.effective_object_story_id;
    if (!postId) {
      yield `Skipped "${ad.name}": it has no post ID to copy`;
      continue;
    }
    sources.push({ name: ad.name + req.suffix, postId });
  }
  req.postIds.forEach((postId) => sources.push({ name: `Post ${postId}${req.suffix}`, postId }));

  const creatives = new Map<string, string>();
  let made = 0;
  for (const adSetId of req.adSetIds) {
    const set = await graph<{ name: string }>(adSetId, { params: { fields: "name" } });
    yield `Ad set: ${set.name}`;
    for (const src of sources) {
      let creativeId = creatives.get(src.postId);
      if (!creativeId) {
        const created = await graph<{ id: string }>(`${req.accountId}/adcreatives`, {
          method: "POST",
          params: { name: src.name, object_story_id: src.postId },
        });
        creativeId = created.id;
        creatives.set(src.postId, creativeId);
      }
      await graph(`${req.accountId}/ads`, {
        method: "POST",
        params: {
          name: src.name,
          adset_id: adSetId,
          creative: { creative_id: creativeId },
          status: req.paused ? "PAUSED" : "ACTIVE",
        },
      });
      made += 1;
      yield `  Copied ${src.name}${req.paused ? " (paused)" : ""}`;
    }
  }
  yield `Done: ${made} cop${made === 1 ? "y" : "ies"} created`;
}
