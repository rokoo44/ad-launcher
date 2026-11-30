import { fail, graphAll } from "@/lib/meta/graph";

export async function GET() {
  try {
    const rows = await graphAll<{ id: string; name: string; currency: string }>("me/adaccounts", {
      fields: "id,name,currency,account_status",
    });
    return Response.json(rows.map((a) => ({ id: a.id, name: a.name, currency: a.currency })));
  } catch (e) {
    return fail(e);
  }
}
