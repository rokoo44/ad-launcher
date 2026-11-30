import { streamLines } from "@/lib/meta/graph";
import { runLaunch } from "@/lib/meta/launch";
import type { LaunchRequest } from "@/lib/meta/types";

export async function POST(request: Request) {
  const body = (await request.json()) as LaunchRequest;
  return streamLines(runLaunch(body));
}
