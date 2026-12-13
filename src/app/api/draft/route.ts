import { unstable_cache } from "next/cache";
import { allDeliveries, quote } from "@/fixtures.ts";
import { QUEUE_RULE, recommend } from "@/logic/rules.ts";
import { writeNote } from "./gemini.ts";

export const maxDuration = 30;

/**
 * One note per order version per hour. The endpoint is public and the key may be on a
 * free tier, so this caps what any visitor can spend. Errors are not cached.
 * The cache outlives a deployment, so the deployment id keeps notes from an older prompt out.
 */
const cachedNote = unstable_cache(writeNote, ["follow-up-note", process.env.VERCEL_DEPLOYMENT_ID ?? "local"], { revalidate: 3600 });

/**
 * Takes only an order number and version. The fields come from our own data, so the
 * endpoint cannot be used to send arbitrary prompts to the provider.
 */
export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const { poId, version } = (body ?? {}) as { poId?: unknown; version?: unknown };
  const order = allDeliveries.find((d) => d.poId === poId && d.version === version);
  if (!order) return Response.json({ error: "Unknown purchase order version" }, { status: 404 });

  const { eligible, reason } = recommend(QUEUE_RULE, order, quote);
  if (eligible) return Response.json({ error: "This order does not need review" }, { status: 409 });

  try {
    return Response.json({ note: await cachedNote(order, quote, reason) });
  } catch (error) {
    console.error("Draft follow-up failed:", error instanceof Error ? error.message : error);
    return Response.json({ error: "Draft unavailable" }, { status: 503 });
  }
}
