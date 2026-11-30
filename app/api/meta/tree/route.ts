import type { NextRequest } from "next/server";
import { fail, graphAll } from "@/lib/meta/graph";
import type { Campaign } from "@/lib/mock";

const status = (s: string) => (s === "ACTIVE" ? "ACTIVE" : "PAUSED") as "ACTIVE" | "PAUSED";

export async function GET(request: NextRequest) {
  const account = request.nextUrl.searchParams.get("account");
  if (!account) return Response.json({ error: "account is required" }, { status: 400 });
  try {
    const [campaigns, adSets, ads] = await Promise.all([
      graphAll(`${account}/campaigns`, { fields: "id,name,effective_status" }),
      graphAll(`${account}/adsets`, { fields: "id,name,effective_status,campaign_id" }),
      graphAll(`${account}/ads`, {
        fields: "id,name,effective_status,adset_id,creative{effective_object_story_id}",
      }),
    ]);
    const tree: Campaign[] = campaigns.map((c) => ({
      id: c.id,
      name: c.name,
      status: status(c.effective_status),
      adSets: adSets
        .filter((s) => s.campaign_id === c.id)
        .map((s) => ({
          id: s.id,
          name: s.name,
          status: status(s.effective_status),
          ads: ads
            .filter((a) => a.adset_id === s.id)
            .map((a) => ({
              id: a.id,
              name: a.name,
              status: status(a.effective_status),
              postId: a.creative?.effective_object_story_id ?? "",
            })),
        })),
    }));
    return Response.json(tree);
  } catch (e) {
    return fail(e);
  }
}
