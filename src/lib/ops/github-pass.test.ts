import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, UnsecuredJWT } from "jose";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { GITHUB_PASS_AUDIENCE, isScrapeWorkflow } from "./github-pass";

const ISSUER = "https://token.actions.githubusercontent.com";
type Keys = Parameters<typeof isScrapeWorkflow>[1];
type PrivateKey = Awaited<ReturnType<typeof generateKeyPair>>["privateKey"];

const CLAIMS = {
  repository: "Dimmu141/Aitio",
  repository_id: "1424226891",
  repository_owner_id: "258986807",
  ref: "refs/heads/main",
  workflow_ref: "Dimmu141/Aitio/.github/workflows/scrape.yml@refs/heads/main",
  event_name: "schedule",
};

let keys: Keys;
let github: PrivateKey;
let forger: PrivateKey;

beforeAll(async () => {
  const real = await generateKeyPair("RS256");
  github = real.privateKey;
  forger = (await generateKeyPair("RS256")).privateKey;
  keys = createLocalJWKSet({ keys: [{ ...(await exportJWK(real.publicKey)), kid: "github", alg: "RS256" }] });
});

interface Options {
  claims?: Record<string, unknown>;
  key?: PrivateKey;
  issuer?: string;
  audience?: string;
  expires?: string;
}

async function pass({ claims = {}, key = github, issuer = ISSUER, audience = GITHUB_PASS_AUDIENCE, expires = "5m" }: Options = {}) {
  const token = await new SignJWT({ ...CLAIMS, ...claims })
    .setProtectedHeader({ alg: "RS256", kid: "github" })
    .setIssuer(issuer)
    .setAudience(audience)
    .setIssuedAt()
    .setExpirationTime(expires)
    .sign(key);
  return `Bearer ${token}`;
}

describe("isScrapeWorkflow", () => {
  it.each(["schedule", "workflow_dispatch"])("accepts the scrape workflow on main, started by %s", async (event_name) => {
    expect(await isScrapeWorkflow(await pass({ claims: { event_name } }), keys)).toBe(true);
  });

  it.each<[string, Options]>([
    ["signed by someone else", { get key() { return forger; } }],
    ["expired", { expires: "-1m" }],
    ["from another issuer", { issuer: "https://example.com" }],
    ["made for another service", { audience: "https://github.com/Dimmu141" }],
    ["from another repository", { claims: { repository_id: "1" } }],
    ["from a repository that took over the name", { claims: { repository_id: "2", repository_owner_id: "3" } }],
    ["from another branch", { claims: { ref: "refs/heads/feature" } }],
    ["from the workflow as changed on a branch", { claims: { workflow_ref: "Dimmu141/Aitio/.github/workflows/scrape.yml@refs/heads/feature" } }],
    ["from another workflow", { claims: { workflow_ref: "Dimmu141/Aitio/.github/workflows/other.yml@refs/heads/main" } }],
    ["from a pull request", { claims: { event_name: "pull_request" } }],
    ["without a repository", { claims: { repository_id: undefined } }],
  ])("refuses a pass %s", async (_name, options) => {
    expect(await isScrapeWorkflow(await pass(options), keys)).toBe(false);
  });

  it("refuses an unsigned pass, a tampered one, and things that aren't one", async () => {
    const unsigned = new UnsecuredJWT(CLAIMS).setIssuer(ISSUER).setAudience(GITHUB_PASS_AUDIENCE).setIssuedAt().setExpirationTime("5m").encode();
    const [head, , signature] = (await pass({ claims: { ref: "refs/heads/feature" } })).split(".");
    const forged = Buffer.from(JSON.stringify({ ...CLAIMS, iss: ISSUER, aud: GITHUB_PASS_AUDIENCE, exp: 4102444800, iat: 1 })).toString("base64url");
    for (const header of [`Bearer ${unsigned}`, `${head}.${forged}.${signature}`, null, "", "Bearer ", "Bearer a.b.c", "Basic a.b.c"]) {
      expect(await isScrapeWorkflow(header, keys)).toBe(false);
    }
  });

  it("refuses, and says so in the log, when GitHub's keys can't be read", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await isScrapeWorkflow(await pass(), () => Promise.reject(new TypeError("fetch failed")))).toBe(false);
    expect(log).toHaveBeenCalledOnce();
    log.mockRestore();
  });
});
