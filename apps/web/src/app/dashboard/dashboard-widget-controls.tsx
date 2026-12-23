"use client";

import { useActionState } from "react";
import * as dashboard from "./dashboard.css";
import { saveDashboardLayout, type DashboardLayoutSaveState } from "./layout-action";
import * as styles from "../page.css";

export interface DashboardWidgetChoice {
  readonly id: string;
  readonly name: string;
}

export function DashboardWidgetControls({
  current,
  available,
}: {
  readonly current: readonly DashboardWidgetChoice[];
  readonly available: readonly DashboardWidgetChoice[];
}) {
  const [state, action, pending] = useActionState<DashboardLayoutSaveState, FormData>(saveDashboardLayout, "idle");
  return (
    <section className={dashboard.workPanel} aria-labelledby="dashboard-widgets-title">
      <h2 className={styles.cardTitle} id="dashboard-widgets-title">Dashboard widgets</h2>
      <p>Choose which of your authorized widgets appear on this dashboard.</p>
      {state !== "idle" && (
        <p role="status" aria-live="polite">
          {state === "saved" ? "Dashboard updated." : state === "unavailable" ? "This widget is no longer available. Your dashboard was not changed." : "Your dashboard could not be updated. Try again."}
        </p>
      )}
      <h3>On your dashboard</h3>
      {current.length ? (
        <ul aria-label="Widgets on your dashboard">
          {current.map((widget) => (
            <li key={widget.id}>
              <span>{widget.name}</span>
              <WidgetForm action={action} pending={pending} current={current.filter(({ id }) => id !== widget.id)} label={`Remove ${widget.name}`} />
            </li>
          ))}
        </ul>
      ) : <p>Your dashboard has no widgets.</p>}
      <h3>Available widgets</h3>
      {available.length || current.length ? (
        <ul aria-label="Available widgets">
          {current.map((widget) => (
            <li key={`current-${widget.id}`}>
              <span>{widget.name}</span>
              <span>On your dashboard</span>
              <a href={`#dashboard-widget-${widget.id}`} aria-label={`Open ${widget.name}`}>Open</a>
            </li>
          ))}
          {available.map((widget) => (
            <li key={widget.id}>
              <span>{widget.name}</span>
              <WidgetForm action={action} pending={pending} current={current} add={widget} label={`Add ${widget.name}`} />
            </li>
          ))}
        </ul>
      ) : <p>No additional widgets are available to you.</p>}
    </section>
  );
}

function WidgetForm({
  action,
  pending,
  current,
  add,
  label,
}: {
  readonly action: (formData: FormData) => void;
  readonly pending: boolean;
  readonly current: readonly DashboardWidgetChoice[];
  readonly add?: DashboardWidgetChoice;
  readonly label: string;
}) {
  return (
    <form action={action}>
      {current.map(({ id }) => <input key={id} type="hidden" name="widgetId" value={id} />)}
      {add && <input type="hidden" name="widgetId" value={add.id} />}
      <button type="submit" aria-label={label} disabled={pending}>{label}</button>
    </form>
  );
}
