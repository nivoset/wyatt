import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { workspaceIdFromHost } from "@wyatt/organization/contracts";
import { TrackingCatalog } from "./tracking-catalog";

export default async function TrackingPage() {
  const host = (await headers()).get("host") ?? "";
  const baseDomain = process.env.WYATT_ORGANIZATION_BASE_DOMAIN;

  if (baseDomain && workspaceIdFromHost(host, baseDomain)) redirect("/dashboard");
  if (process.env.NODE_ENV === "production") notFound();

  return <TrackingCatalog />;
}
