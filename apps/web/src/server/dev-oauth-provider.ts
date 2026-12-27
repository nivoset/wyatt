import "server-only";
import {
  CONTRACTOR_TEST_ACCOUNT_EMAIL,
  CONTRACTOR_TEST_ACCOUNT_PERSONA_ID,
  LOCAL_DEVELOPMENT_TEST_ACCOUNT_EMAIL,
  LOCAL_DEVELOPMENT_TEST_ACCOUNT_PERSONA_ID,
  SMALL_BUSINESS_TEST_ACCOUNT_EMAIL,
  SMALL_BUSINESS_TEST_ACCOUNT_PERSONA_ID,
} from "./dev-oauth-test-account";

import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, readdir, rename, stat, unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

interface DevelopmentClient {
  readonly providerId: "development-github" | "development-discord";
  readonly label: "GitHub" | "Discord";
  readonly clientId: string;
  readonly clientSecret: string;
  readonly emailDomain: "wyatt.test" | "discord.test";
}
type DevelopmentEmailMode = "matching" | "different" | "unverified";

interface AuthorizationCode {
  readonly client: DevelopmentClient;
  readonly personaId: string;
  readonly emailMode: DevelopmentEmailMode;
  readonly redirectURI: string;
  readonly codeChallenge: string;
  readonly codeChallengeMethod: string;
  readonly expiresAt: number;
}

interface AccessToken {
  readonly client: DevelopmentClient;
  readonly personaId: string;
  readonly emailMode: DevelopmentEmailMode;
  readonly expiresAt: number;
}

const clients: readonly DevelopmentClient[] = [
  {
    providerId: "development-github",
    label: "GitHub",
    clientId: "wyatt-dev-github",
    clientSecret: "local-only-github-secret",
    emailDomain: "wyatt.test",
  },
  {
    providerId: "development-discord",
    label: "Discord",
    clientId: "wyatt-dev-discord",
    clientSecret: "local-only-discord-secret",
    emailDomain: "discord.test",
  },
];


const personaPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const stateIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function developmentOAuthAuthorize(request: Request): Promise<Response> {
  if (process.env.NODE_ENV === "production" || process.env.WYATT_AUTH_DEV_PROVIDER !== "true") return notFound();

  const url = new URL(request.url);
  const client = clients.find((candidate) => candidate.clientId === url.searchParams.get("client_id"));
  const redirectURI = url.searchParams.get("redirect_uri");
  const state = url.searchParams.get("state");
  const codeChallenge = url.searchParams.get("code_challenge");
  const codeChallengeMethod = url.searchParams.get("code_challenge_method");
  const personaId = readPersonaId(request.headers.get("cookie"));
  const emailMode = readDevelopmentEmailMode(request.headers.get("cookie"));
  if (
    !client ||
    !redirectURI ||
    !state ||
    !codeChallenge ||
    !codeChallengeMethod ||
    !personaId ||
    url.searchParams.get("response_type") !== "code" ||
    !isWyattCallback(redirectURI, client.providerId)
  ) return badRequest();

  const code = randomUUID();
  await storeState("authorization", code, {
    client,
    personaId,
    emailMode,
    redirectURI,
    codeChallenge,
    codeChallengeMethod,
    expiresAt: Date.now() + 5 * 60_000,
  });

  const callback = new URL(redirectURI);
  callback.searchParams.set("code", code);
  callback.searchParams.set("state", state);
  return Response.redirect(callback, 302);
}

export async function developmentOAuthToken(request: Request): Promise<Response> {
  if (process.env.NODE_ENV === "production" || process.env.WYATT_AUTH_DEV_PROVIDER !== "true") return notFound();

  const body = new URLSearchParams(await request.text());
  const code = body.get("code");
  const redirectURI = body.get("redirect_uri");
  const verifier = body.get("code_verifier");
  const client = readClientCredentials(request.headers.get("authorization"), body);
  const authorization = code ? await consumeState<AuthorizationCode>("authorization", code) : undefined;
  if (
    !authorization ||
    authorization.expiresAt <= Date.now() ||
    !client ||
    authorization.client.providerId !== client.providerId ||
    authorization.redirectURI !== redirectURI ||
    !verifier ||
    !matchesChallenge(verifier, authorization.codeChallenge, authorization.codeChallengeMethod)
  ) return badRequest();

  const token = randomUUID();
  await storeState("access", token, {
    client: authorization.client,
    personaId: authorization.personaId,
    emailMode: authorization.emailMode,
    expiresAt: Date.now() + 5 * 60_000,
  });
  return Response.json({ access_token: token, token_type: "Bearer", expires_in: 300 });
}

export async function developmentOAuthUserInfo(request: Request): Promise<Response> {
  if (process.env.NODE_ENV === "production" || process.env.WYATT_AUTH_DEV_PROVIDER !== "true") return notFound();

  const token = /^Bearer\s+(.+)$/i.exec(request.headers.get("authorization") ?? "")?.[1];
  const grant = token ? await consumeState<AccessToken>("access", token) : undefined;
  if (!grant || grant.expiresAt <= Date.now()) return new Response(null, { status: 401 });

  const localTestAccount = grant.personaId === LOCAL_DEVELOPMENT_TEST_ACCOUNT_PERSONA_ID;
  const smallBusinessTestAccount = grant.personaId === SMALL_BUSINESS_TEST_ACCOUNT_PERSONA_ID;
  const contractorTestAccount = grant.personaId === CONTRACTOR_TEST_ACCOUNT_PERSONA_ID;
  const isLocalTestAccount = localTestAccount || smallBusinessTestAccount || contractorTestAccount;
  const matchesExistingEmail = isLocalTestAccount || grant.emailMode === "matching" || grant.client.providerId === "development-github";
  const email = localTestAccount
    ? LOCAL_DEVELOPMENT_TEST_ACCOUNT_EMAIL
    : smallBusinessTestAccount
      ? SMALL_BUSINESS_TEST_ACCOUNT_EMAIL
      : contractorTestAccount
        ? CONTRACTOR_TEST_ACCOUNT_EMAIL
    : `${matchesExistingEmail ? "existing" : "external"}-${grant.personaId}@${matchesExistingEmail ? "wyatt.test" : grant.client.emailDomain}`;
  return Response.json({
    id: `${grant.client.providerId}:${grant.personaId}`,
    email,
    name: localTestAccount ? "Local Wyatt Test Account" : smallBusinessTestAccount ? "Small Business Administrator" : contractorTestAccount ? "Contractor Test Account" : matchesExistingEmail ? "Existing Wyatt account" : "Linked provider identity",
    email_verified: grant.emailMode !== "unverified",
  });
}

function stateDirectory(): string {
  const configured = process.env.WYATT_AUTH_DEV_STATE_DIR;
  if (configured) return configured;
  const origin = process.env.BETTER_AUTH_URL ?? "http://localhost:3000";
  const scope = createHash("sha256").update(`${process.cwd()}\n${origin}`).digest("hex").slice(0, 20);
  return join(tmpdir(), `wyatt-dev-oauth-${scope}`);
}

function statePath(kind: "authorization" | "access", id: string): string {
  if (!stateIdPattern.test(id)) throw new Error("Invalid development OAuth state ID");
  return join(stateDirectory(), `${kind}-${id}.json`);
}

async function storeState(kind: "authorization" | "access", id: string, value: AuthorizationCode | AccessToken): Promise<void> {
  const directory = stateDirectory();
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const metadata = await stat(directory);
  if (!metadata.isDirectory() || metadata.uid !== process.getuid?.() || (metadata.mode & 0o077) !== 0) {
    throw new Error("Development OAuth state directory must be a private directory owned by this process user");
  }
  await writeFile(statePath(kind, id), JSON.stringify(value), { encoding: "utf8", mode: 0o600, flag: "wx" });
  await removeExpiredStates(directory);
}

async function consumeState<T extends AuthorizationCode | AccessToken>(kind: "authorization" | "access", id: string): Promise<T | undefined> {
  const source = statePath(kind, id);
  const claimed = `${source}.${process.pid}.${randomUUID()}.claimed`;
  try {
    await rename(source, claimed);
  } catch (error) {
    if (isMissingFile(error)) return undefined;
    throw error;
  }
  try {
    return JSON.parse(await readFile(claimed, "utf8")) as T;
  } finally {
    await unlink(claimed).catch(() => undefined);
  }
}

async function removeExpiredStates(directory: string): Promise<void> {
  const now = Date.now();
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (!entry.isFile() || !/^(authorization|access)-[0-9a-f-]+\.json$/.test(entry.name)) continue;
    const path = join(directory, entry.name);
    try {
      if (now - (await stat(path)).mtimeMs > 10 * 60_000) await unlink(path);
    } catch (error) {
      if (!isMissingFile(error)) throw error;
    }
  }
}

function isMissingFile(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "ENOENT";
}

function readPersonaId(cookieHeader: string | null): string | undefined {
  const value = cookieHeader?.split(";").map((cookie) => cookie.trim()).find((cookie) => cookie.startsWith("wyatt-dev-persona="))?.slice("wyatt-dev-persona=".length);
  if (!value) return undefined;
  const personaId = decodeURIComponent(value);
  return personaPattern.test(personaId) ? personaId : undefined;
}

function readDevelopmentEmailMode(cookieHeader: string | null): DevelopmentEmailMode {
  const value = cookieHeader?.split(";")
    .map((cookie) => cookie.trim())
    .find((cookie) => cookie.startsWith("wyatt-dev-email-mode="))
    ?.slice("wyatt-dev-email-mode=".length);
  if (value === "matching" || value === "unverified") return value;
  return "different";
}

function readClientCredentials(authorization: string | null, body: URLSearchParams): DevelopmentClient | undefined {
  let clientId = body.get("client_id");
  let clientSecret = body.get("client_secret");
  if (authorization?.startsWith("Basic ")) {
    const credentials = Buffer.from(authorization.slice("Basic ".length), "base64").toString("utf8");
    const separator = credentials.indexOf(":");
    if (separator < 0) return undefined;
    clientId = credentials.slice(0, separator);
    clientSecret = credentials.slice(separator + 1);
  }
  return clients.find((candidate) => candidate.clientId === clientId && candidate.clientSecret === clientSecret);
}

function matchesChallenge(verifier: string, challenge: string, method: string): boolean {
  if (method === "plain") return verifier === challenge;
  if (method !== "S256") return false;
  return createHash("sha256").update(verifier).digest("base64url") === challenge;
}

function isWyattCallback(redirectURI: string, providerId: DevelopmentClient["providerId"]): boolean {
  try {
    const callback = new URL(redirectURI);
    const baseURL = new URL(process.env.BETTER_AUTH_URL ?? "http://localhost:3000");
    return callback.origin === baseURL.origin && callback.pathname === `/api/auth/callback/${providerId}`;
  } catch {
    return false;
  }
}

function badRequest(): Response {
  return Response.json({ error: "invalid_request" }, { status: 400 });
}

function notFound(): Response {
  return Response.json({ error: "not_found" }, { status: 404 });
}
