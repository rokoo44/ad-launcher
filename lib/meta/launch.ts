import { graph } from "./graph";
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

/** A video cannot go into a creative until Meta has processed it and made a thumbnail. */
async function videoThumbnail(videoId: string): Promise<string> {
  for (let i = 0; i < 60; i++) {
    const v = await graph<{ picture?: string; status?: { video_status?: string } }>(videoId, {
      params: { fields: "picture,status" },
    });
    const state = v.status?.video_status;
    if (state === "error") throw new Error(`Meta could not process video ${videoId}.`);
    if (state === "ready" && v.picture) return v.picture;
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

/** Which placements each ratio serves when one ad carries several. */
function placementRules(assets: AssetRef[], labelKey: "image_label" | "video_label") {
  const order = ["4x5", "1x1", "16x9", "1.91x1"];
  const fallback =
    order.map((r) => assets.find((a) => a.ratio === r)).find(Boolean) ??
    assets.find((a) => a.ratio !== "9x16") ??
    assets[assets.length - 1];
  const texts = {
    body_label: { name: SHARED.body },
    title_label: { name: SHARED.title },
    description_label: { name: SHARED.description },
    link_url_label: { name: SHARED.link },
  };
  const rules: object[] = [];
  const add = (spec: object, index: number) =>
    rules.push({
      priority: rules.length + 1,
      customization_spec: spec,
      [labelKey]: { name: `asset_${index}` },
      ...texts,
    });
  assets.forEach((a, i) => {
    if (a === fallback) return;
    if (a.ratio === "9x16") {
      add(
        {
          publisher_platforms: ["facebook", "instagram", "audience_network", "messenger"],
          facebook_positions: ["story", "facebook_reels"],
          instagram_positions: ["story", "reels", "ig_search", "profile_reels"],
          messenger_positions: ["story"],
          audience_network_positions: ["classic", "rewarded_video"],
        },
        i,
      );
    } else if (a.ratio === "16x9" || a.ratio === "1.91x1") {
      add({ publisher_platforms: ["facebook"], facebook_positions: ["instream_video", "search"] }, i);
    } else {
      add({ publisher_platforms: ["facebook"], facebook_positions: ["right_hand_column", "marketplace"] }, i);
    }
  });
  // The rule with an empty spec catches every placement the others don't name.
  add({}, assets.indexOf(fallback));
  return rules;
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

  const simple = ad.assets.length === 1 && ad.headlines.length <= 1 && ad.primaryTexts.length <= 1;
  if (simple) {
    const asset = ad.assets[0];
    const action = cta === "NO_BUTTON" ? undefined : { type: cta, value: { link: req.url } };
    if (ad.kind === "image") {
      story.link_data = {
        image_hash: asset.hash,
        link: req.url,
        message: ad.primaryTexts[0],
        name: ad.headlines[0],
        description: req.description,
        caption: req.displayUrl,
        call_to_action: action,
      };
    } else {
      story.video_data = {
        video_id: asset.videoId,
        image_url: thumbs.get(asset.videoId!),
        message: ad.primaryTexts[0],
        title: ad.headlines[0],
        link_description: req.description,
        call_to_action: action ?? { type: "LEARN_MORE", value: { link: req.url } },
      };
    }
    return { ...base, object_story_spec: story };
  }

  // Several ratios or several text options: one asset feed, Meta picks per placement.
  const multi = ad.assets.length > 1;
  const label = (i: number) => (multi ? { adlabels: [{ name: `asset_${i}` }] } : {});
  // With placement rules, every text variation carries one shared label that each rule points at.
  const tag = (name: string) => (multi ? shared(name) : {});
  const feed: Record<string, unknown> = {
    ad_formats: [ad.kind === "image" ? "SINGLE_IMAGE" : "SINGLE_VIDEO"],
    bodies: ad.primaryTexts.map((text) => ({ text, ...tag(SHARED.body) })),
    titles: ad.headlines.map((text) => ({ text, ...tag(SHARED.title) })),
    link_urls: [{ website_url: req.url, display_url: req.displayUrl || undefined, ...tag(SHARED.link) }],
    call_to_action_types: [cta],
    optimization_type: multi ? "PLACEMENT" : "DEGREES_OF_FREEDOM",
  };
  if (multi) feed.descriptions = [{ text: req.description ?? "", ...tag(SHARED.description) }];
  else if (req.description) feed.descriptions = [{ text: req.description }];
  if (ad.kind === "image") {
    feed.images = ad.assets.map((a, i) => ({ hash: a.hash, ...label(i) }));
    if (multi) feed.asset_customization_rules = placementRules(ad.assets, "image_label");
  } else {
    feed.videos = ad.assets.map((a, i) => ({
      video_id: a.videoId,
      thumbnail_url: thumbs.get(a.videoId!),
      ...label(i),
    }));
    if (multi) feed.asset_customization_rules = placementRules(ad.assets, "video_label");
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
    creative?: { url_tags?: string; contextual_multi_ads?: { enroll_status?: string } };
  }>(req.templateAdId, {
    params: { fields: "name,adset_id,campaign_id,creative{url_tags,contextual_multi_ads}" },
  });
  const from: TemplateAd = { urlTags: tpl.creative?.url_tags, multiAds: tpl.creative?.contextual_multi_ads };
  yield "Connected to Meta";
  yield `Copying settings from ad "${tpl.name}"`;
  if (from.urlTags) yield `  URL parameters: ${from.urlTags}`;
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
      if (req.budget) {
        update[req.budget.type === "daily" ? "daily_budget" : "lifetime_budget"] = minor(
          req.budget.amount,
          req.currency,
        );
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
        const update: Record<string, unknown> = { name: s.name };
        if (req.minSpend) update.daily_min_spend_target = minor(req.minSpend, req.currency);
        if (req.maxSpend) update.daily_spend_cap = minor(req.maxSpend, req.currency);
        await graph(adSetId, { method: "POST", params: update });
        // Meta's copy can drop parts of the audience settings, so put the template's back.
        try {
          tplTargeting ??= (await graph<{ targeting: Record<string, unknown> }>(tpl.adset_id, {
            params: { fields: "targeting" },
          })).targeting;
          const copied = await graph<{ targeting: Record<string, unknown> }>(adSetId, {
            params: { fields: "targeting" },
          });
          if (stable(copied.targeting) !== stable(tplTargeting)) {
            await graph(adSetId, { method: "POST", params: { targeting: tplTargeting } });
          }
        } catch (e) {
          yield `  Warning: could not match the template's audience settings exactly on "${s.name}": ${
            e instanceof Error ? e.message : "unknown error"
          }`;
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
