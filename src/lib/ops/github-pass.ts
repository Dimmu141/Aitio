import { createRemoteJWKSet, errors, jwtVerify, type JWTVerifyGetKey } from "jose";

/**
 * The nightly scrape proves who it is with the signed token GitHub gives each workflow run
 * (OpenID Connect), so clearing the page cache needs no secret shared by GitHub and Vercel.
 * https://docs.github.com/actions/concepts/security/openid-connect
 */
const ISSUER = "https://token.actions.githubusercontent.com";
/** Asked for by scripts/revalidate.ts: a token made for another service is no good here. */
export const GITHUB_PASS_AUDIENCE = "aitio-revalidate";
/** Numbers, not names: a deleted or renamed repository's name can be taken by someone else. */
const REPOSITORY_ID = "1424226891";
const OWNER_ID = "258986807";
/** The one workflow file, as it is on main: a branch or pull request can't change what runs. */
const WORKFLOW = "/.github/workflows/scrape.yml@refs/heads/main";
const EVENTS = ["schedule", "workflow_dispatch"];

/** GitHub's public keys, fetched on first use and kept while the function instance lives. */
const githubKeys = createRemoteJWKSet(new URL(`${ISSUER}/.well-known/jwks`));

/** Whether this Authorization header carries a valid token from the scrape workflow on main. */
export async function isScrapeWorkflow(header: string | null, keys: JWTVerifyGetKey = githubKeys): Promise<boolean> {
  const token = header?.match(/^Bearer ([\w-]+\.[\w-]+\.[\w-]+)$/)?.[1];
  if (!token) return false;
  try {
    const { payload } = await jwtVerify(token, keys, {
      issuer: ISSUER,
      audience: GITHUB_PASS_AUDIENCE,
      algorithms: ["RS256"],
      requiredClaims: ["exp", "iat"],
    });
    return (
      payload.repository_id === REPOSITORY_ID &&
      payload.repository_owner_id === OWNER_ID &&
      payload.ref === "refs/heads/main" &&
      typeof payload.workflow_ref === "string" &&
      payload.workflow_ref.endsWith(WORKFLOW) &&
      typeof payload.event_name === "string" &&
      EVENTS.includes(payload.event_name)
    );
  } catch (error) {
    // A bad token is the sender's problem; GitHub's keys being unreachable is worth a log line.
    if (!(error instanceof errors.JOSEError) || error instanceof errors.JWKSTimeout) console.error("GitHub keys unavailable", error);
    return false;
  }
}
