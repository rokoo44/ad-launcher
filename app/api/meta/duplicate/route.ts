import { streamLines } from "@/lib/meta/graph";
import { runDuplicate } from "@/lib/meta/launch";
import type { DuplicateRequest } from "@/lib/meta/types";

export async function POST(request: Request) {
  const body = (await request.json()) as DuplicateRequest;
  return streamLines(runDuplicate(body));
}
