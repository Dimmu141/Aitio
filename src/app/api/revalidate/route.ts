import { revalidateTag } from "next/cache";
import { z } from "zod";
import { hasBearer } from "@/lib/ops/bearer";
import { isScrapeWorkflow } from "@/lib/ops/github-pass";

/**
 * Cache invalidation for processes outside Next.js: the moderation CLI (hide a review
 * now) and the scraper after a run. POST `{ "tags": [...], "immediate": true }` with
 * `Authorization: Bearer $REVALIDATE_SECRET`, or with the token GitHub signs for the
 * nightly scrape, which may only clear the catalogue.
 */
const body = z.object({
  tags: z.array(z.string().regex(/^(catalogue|production:[a-z0-9-]+)$/)).min(1).max(100),
  immediate: z.boolean().optional(),
});

export async function POST(request: Request): Promise<Response> {
  const authorization = request.headers.get("authorization");
  const secret = hasBearer(authorization, process.env.REVALIDATE_SECRET);
  if (!secret && !(await isScrapeWorkflow(authorization))) {
    return new Response("Unauthorized", { status: 401 });
  }
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Bad request" }, { status: 400 });
  if (!secret && parsed.data.tags.some((tag) => tag !== "catalogue")) return new Response("Forbidden", { status: 403 });
  // Moderation wants a hidden review gone on the next request; the scraper can serve stale.
  const profile = parsed.data.immediate ? { expire: 0 } : "max";
  for (const tag of parsed.data.tags) revalidateTag(tag, profile);
  return Response.json({ revalidated: parsed.data.tags });
}
