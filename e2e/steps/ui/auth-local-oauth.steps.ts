import type { Page } from "@playwright/test";
import { expect } from "@playwright/test";
import { Given, When, Then } from "../../support/fixtures";

const localOAuthResponseStatuses = new WeakMap<Page, number[]>();

When("I submit forged requests to the local OAuth endpoints", async ({ page, baseURL }) => {
  const origin = new URL(baseURL ?? "http://localhost:3000").origin;
  const authorizeURL = new URL("/api/dev-oauth/authorize", origin);
  authorizeURL.search = new URLSearchParams({
    client_id: "wyatt-dev-github",
    redirect_uri: `${origin}/api/auth/callback/development-github`,
    response_type: "code",
    state: "forged-state",
    code_challenge: "forged-challenge",
    code_challenge_method: "plain",
  }).toString();
  const authorizeResponse = await page.request.get(authorizeURL.toString(), {
    headers: { cookie: "wyatt-dev-persona=11111111-1111-4111-8111-111111111111" },
  });
  const tokenResponse = await page.request.post(new URL("/api/dev-oauth/token", origin).toString(), {
    form: {
      grant_type: "authorization_code",
      code: "forged-code",
      redirect_uri: `${origin}/api/auth/callback/development-github`,
      code_verifier: "forged-challenge",
      client_id: "wyatt-dev-github",
      client_secret: "local-only-github-secret",
    },
  });
  const userinfoResponse = await page.request.get(new URL("/api/dev-oauth/userinfo", origin).toString(), {
    headers: { authorization: "Bearer forged-token" },
  });
  localOAuthResponseStatuses.set(page, [
    authorizeResponse.status(),
    tokenResponse.status(),
    userinfoResponse.status(),
  ]);
});

Then("each local OAuth endpoint responds with not found", async ({ page }) => {
  expect(localOAuthResponseStatuses.get(page)).toEqual([404, 404, 404]);
});

Given("I am signed out using local development authentication", async ({ page }) => {
  await page.context().clearCookies();
});
Given("a sign-in provider is not configured for this Wyatt deployment", async () => {
  expect(process.env.WYATT_AUTH_DEV_PROVIDER).toBe("true");
});
