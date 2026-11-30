import { fail, graphAll } from "@/lib/meta/graph";

export async function GET() {
  try {
    const rows = await graphAll<{
      id: string;
      name: string;
      instagram_business_account?: { id: string; username: string };
    }>("me/accounts", { fields: "id,name,instagram_business_account{id,username}" });
    const pages = rows.map((p) => ({ id: p.id, name: p.name }));
    const igAccounts = rows
      .filter((p) => p.instagram_business_account)
      .map((p) => ({
        id: p.instagram_business_account!.id,
        name: `@${p.instagram_business_account!.username}`,
      }));
    return Response.json({ pages, igAccounts: [...igAccounts, { id: "", name: "Use the Facebook Page" }] });
  } catch (e) {
    return fail(e);
  }
}
