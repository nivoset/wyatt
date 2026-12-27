"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { getVerifiedWorkspaceDashboardContext } from "@/server/workspace-dashboard-context";
import { getWyatt } from "@/server/wyatt";

export type DashboardLayoutSaveState = "idle" | "saved" | "unavailable" | "failed";

export async function saveDashboardLayout(
  _previousState: DashboardLayoutSaveState,
  formData: FormData,
): Promise<DashboardLayoutSaveState> {
  const context = await getVerifiedWorkspaceDashboardContext(await headers());
  if (!context) return "failed";
  const widgetIds = formData.getAll("widgetId").filter((value): value is string => typeof value === "string");
  const result = await getWyatt().modules.access.saveMyDashboardLayout(context, { widgetIds });
  revalidatePath("/dashboard");
  if (!result.ok) return result.error.code === "forbidden" ? "unavailable" : "failed";
  return "saved";
}
