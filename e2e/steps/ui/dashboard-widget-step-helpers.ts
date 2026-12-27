export function configuredWebBaseURL(): string {
  return process.env.BASE_URL ?? process.env.WYATT_WEB_URL ?? 'http://localhost:3100';
}

export function widgetId(name: string): string {
  const id = new Map([
    ["My work profile", "my-work-profile"],
    ["My time off", "my-time-off"],
    ["Equipment approval queue", "equipment-review-queue"],
  ]).get(name);
  if (!id) throw new Error(`Unsupported dashboard widget: ${name}`);
  return id;
}

export function widgetPermission(name: string): string | undefined {
  const permissions = new Map<string, string | undefined>([
    ["My work profile", undefined],
    ["My time off", "timekeeping.time_away.read.own"],
    ["Equipment approval queue", "procurement.request.read_assigned"],
  ]);
  if (!permissions.has(name)) throw new Error(`Unsupported dashboard widget: ${name}`);
  return permissions.get(name);
}
