import { defineConfig, devices } from "@playwright/test";
import { cucumberReporter, defineBddProject } from "playwright-bdd";
import path from "node:path";

const configuredBaseURL = process.env.BASE_URL;
const webURLHint = process.env.WYATT_WEB_URL;
const webPort = (configuredBaseURL ? new URL(configuredBaseURL).port : "")
  || (webURLHint ? new URL(webURLHint).port : "")
  || "3100";
const PORT = Number(process.env.PORT ?? webPort);
const baseURL = configuredBaseURL ?? `http://localhost:${PORT}`;
const checkpointFeature = process.env.WYATT_BDD_CHECKPOINT_FEATURE;
const checkpointProject = process.env.WYATT_BDD_CHECKPOINT_PROJECT;
const appFeatures = checkpointFeature ?? "e2e/features/{*.feature,pages/*.feature}";
const authFeatures = checkpointFeature ?? [appFeatures, "e2e/features/dashboards/*.feature"];
const serviceFeatures = checkpointFeature ?? "e2e/features/*/**/*.feature";
const checkpointFeaturesFor = (project: string, normalFeatures: string | string[]) =>
  checkpointFeature && checkpointProject ? (checkpointProject === project ? checkpointFeature : []) : normalFeatures;
const checkpointOutputDir = process.env.WYATT_BDD_CHECKPOINT_OUTPUT;
const CI = !!process.env.CI;
const artifactOutputDir = process.env.WYATT_PLAYWRIGHT_OUTPUT_DIR;

// UI features use browser steps; domain scenarios are in-process service specs.
const steps = ["e2e/support/**/*.ts", "e2e/steps/ui/**/*.ts"];

const requestedProjects = process.argv.flatMap((argument, index) => {
  if (argument.startsWith("--project=")) return [argument.slice("--project=".length)];
  return argument === "--project" ? [process.argv[index + 1]] : [];
});
const unified = process.env.WYATT_UNIFIED_E2E === "true";
const authURL = process.env.WYATT_E2E_AUTH_URL;
const localAuthBaseURL = authURL ?? process.env.BETTER_AUTH_URL ?? process.env.WYATT_WEB_URL;
const localAuthDomain = !!process.env.WYATT_ORGANIZATION_BASE_DOMAIN && !!localAuthBaseURL
  && new URL(localAuthBaseURL).hostname === `auth.${process.env.WYATT_ORGANIZATION_BASE_DOMAIN}`;
const localHostResolverRules = process.env.WYATT_ORGANIZATION_BASE_DOMAIN
  ? `MAP *.${process.env.WYATT_ORGANIZATION_BASE_DOMAIN} 127.0.0.1, MAP ${process.env.WYATT_ORGANIZATION_BASE_DOMAIN} 127.0.0.1`
  : undefined;
const needsAuthServer = unified && !!authURL && process.env.WYATT_E2E_START_AUTH_SERVER !== "false"
  && (requestedProjects.length === 0 || requestedProjects.includes("auth-integration"));
const needsUiServer = requestedProjects.length === 0 || requestedProjects.includes("ui");

export default defineConfig({
  fullyParallel: true,
  forbidOnly: true,
  retries: CI ? 2 : 0,
  workers: CI ? 2 : undefined,
  ...(artifactOutputDir && { outputDir: artifactOutputDir }),
  reporter: [
    ["list"],
    ["html", { open: "never" }],
    cucumberReporter("html", { outputFile: "cucumber-report/index.html" }),
  ],
  use: {
    baseURL,
    trace: CI || unified ? "retain-on-failure" : "on-first-retry",
    video: process.env.WYATT_E2E_VIDEO ?? (CI || unified ? "on" : "off"),
    screenshot: "only-on-failure",
  },
  projects: [
    {
      ...defineBddProject({
        name: "ui",
        features: checkpointFeaturesFor("ui", appFeatures),
        ...(checkpointOutputDir ? { outputDir: path.join(checkpointOutputDir, "ui") } : {}),
        steps,
        ...(checkpointFeature ? { missingSteps: "fail-on-gen" as const } : {}),
        tags: "not @superseded and (not @auth-integration-deferred or @auth-ui-only)",
      }),
      use: {
        ...devices["Desktop Chrome"],
        ...((localAuthDomain || process.env.WYATT_E2E_CHROMIUM_EXECUTABLE) ? {
          launchOptions: {
            ...(process.env.WYATT_E2E_CHROMIUM_EXECUTABLE ? { executablePath: process.env.WYATT_E2E_CHROMIUM_EXECUTABLE } : {}),
            ...(localAuthDomain ? { args: [
              "--no-proxy-server",
              ...(localHostResolverRules ? [`--host-resolver-rules=${localHostResolverRules}`] : []),
            ] } : {}),
          },
        } : {}),
      },
    },
    {
      ...defineBddProject({
        name: "auth-integration",
        features: checkpointFeaturesFor("auth-integration", authFeatures),
        ...(checkpointOutputDir ? { outputDir: path.join(checkpointOutputDir, "auth-integration") } : {}),
        steps,
        missingSteps: "fail-on-gen",
        tags: "@auth-integration and not @superseded",
      }),
      use: {
        ...devices["Desktop Chrome"],
        ...(unified && authURL ? { baseURL: authURL } : {}),
        ...(localAuthDomain ? {
          launchOptions: { args: [
            "--no-proxy-server",
            ...(localHostResolverRules ? [`--host-resolver-rules=${localHostResolverRules}`] : []),
          ] },
        } : {}),
      },
    },
    // Service scenarios run without a browser. Defined placeholders fail and drafts with missing definitions skip.
    {
      ...defineBddProject({
        name: "service",
        features: checkpointFeaturesFor("service", serviceFeatures),
        ...(checkpointOutputDir ? { outputDir: path.join(checkpointOutputDir, "service") } : {}),
        // Nested page drafts also need the UI placeholders for pending-step selection.
        steps: ["e2e/support/**/*.ts", "e2e/steps/service/**/*.ts", "e2e/steps/ui/pages.needs-implementation.steps.ts"],
        missingSteps: checkpointFeature ? "fail-on-gen" : "skip-scenario",
        tags: "not @ui and not @superseded and not @auth-integration",
      }),
      // Service fixtures share the database work queue and run their own worker.
      workers: 1,
      use: {},
    },
  ],
  webServer: [
    ...(needsUiServer && (!process.env.BASE_URL || process.env.PLAYWRIGHT_START_WEB_SERVER === "true") ? [{
      command: "pnpm --filter @wyatt/web dev --hostname 127.0.0.1",
      url: new URL("/login", baseURL).toString(),
      reuseExistingServer: false,
      timeout: 180_000,
      env: {
        PORT: String(PORT),
        WYATT_NEXT_DIST_DIR: ".next-auth-test",
        WYATT_E2E_TEST_ACCOUNTS: "true",
        WYATT_AUTH_E2E_MOCKS: "true",
        WYATT_AUTH_DEV_PROVIDER: "true",
        WYATT_ORGANIZATION_BASE_DOMAIN: process.env.WYATT_ORGANIZATION_BASE_DOMAIN ?? "localtest.me",
        BETTER_AUTH_URL: process.env.BETTER_AUTH_URL ?? `http://auth.localtest.me:${PORT}`,
        BETTER_AUTH_SECRET: "wyatt-ui-test-only-unused-auth-secret",
        DATABASE_AUTH_URL: process.env.DATABASE_AUTH_URL ?? "postgres://unused:unused@127.0.0.1:1/unused",
      },
    }] : []),
    ...(needsAuthServer && authURL ? [{
      command: "pnpm --filter @wyatt/web dev --hostname 127.0.0.1",
      url: `http://127.0.0.1:${new URL(authURL).port}`,
      reuseExistingServer: false,
      timeout: 180_000,
      env: {
        PORT: new URL(authURL).port,
        WYATT_NEXT_DIST_DIR: ".next-auth-integration-bdd",
        WYATT_E2E_TEST_ACCOUNTS: "true",
        WYATT_AUTH_E2E_MOCKS: "false",
      },
    }] : []),
  ],
});
