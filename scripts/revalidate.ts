import { GITHUB_PASS_AUDIENCE } from "../src/lib/ops/github-pass";

/** In GitHub Actions with `id-token: write`: a signed token that says which workflow this is. */
async function githubPass(): Promise<string | null> {
  const { ACTIONS_ID_TOKEN_REQUEST_URL: url, ACTIONS_ID_TOKEN_REQUEST_TOKEN: token } = process.env;
  if (!url || !token) return null;
  try {
    const request = new URL(url);
    request.searchParams.set("audience", GITHUB_PASS_AUDIENCE);
    const response = await fetch(request, { headers: { Authorization: `Bearer ${token}` } });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return ((await response.json()) as { value?: string }).value ?? null;
  } catch (error) {
    console.error("GitHub gave no pass:", error instanceof Error ? error.message : error);
    return null;
  }
}

/**
 * Clear cached pages on the live site from a process outside Next.js, through
 * /api/revalidate. In the nightly workflow GitHub's own token is enough; elsewhere, and as
 * the fallback there, REVALIDATE_SECRET. Needs SITE_URL. Returns null with nothing to show.
 */
export async function revalidateRemote(tags: string[]): Promise<boolean | null> {
  const site = process.env.SITE_URL;
  if (!site) return null;
  const credentials = [await githubPass(), process.env.REVALIDATE_SECRET].filter((value): value is string => Boolean(value));
  if (credentials.length === 0) return null;
  for (const credential of credentials) {
    const response = await fetch(new URL("/api/revalidate", site), {
      method: "POST",
      headers: { Authorization: `Bearer ${credential}`, "Content-Type": "application/json" },
      body: JSON.stringify({ tags, immediate: true }),
    });
    if (response.ok) return true;
    console.error(`Cache clear failed: HTTP ${response.status}`);
    if (response.status !== 401) return false;
  }
  return false;
}
