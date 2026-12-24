import Link from "next/link";
import type { ExecutionContext } from "@wyatt/kernel";
import { getWyatt } from "@/server/wyatt";
import * as styles from "../page.css";
import { status, workItem, workList, workPanel } from "./dashboard.css";

const evidenceStatuses = {
  requested: "Requested",
  submitted: "Submitted",
  complete: "Complete",
  needs_correction: "Needs correction",
} as const;

export async function HrEvidence({
  context,
  requestId,
}: {
  context: ExecutionContext;
  requestId?: string;
}) {
  const { onboarding } = getWyatt().modules;
  const assigned = await onboarding.listAssignedEmployeeEvidence(context, {});
  const selectedItem = requestId !== undefined && assigned.ok
    ? assigned.value.find((item) => item.requestId === requestId)
    : undefined;
  const selectedItems = selectedItem && assigned.ok
    ? assigned.value.filter((item) => item.employeePrincipalId === selectedItem.employeePrincipalId
      && (selectedItem.caseReference === undefined
        ? item.requestId === selectedItem.requestId
        : item.caseReference === selectedItem.caseReference))
    : [];
  const selectedDetails = await Promise.all(selectedItems.map((item) =>
    onboarding.getEmployeeEvidenceForReview(context, { requestId: item.requestId })));
  const availableDetails = selectedDetails.flatMap((detail) => detail.ok ? [detail.value] : []);
  const authorizedGroup = availableDetails[0];
  const groups = assigned.ok ? Array.from(assigned.value.reduce((grouped, item) => {
    const key = item.caseReference === undefined
      ? `${item.employeePrincipalId}:request:${item.requestId}`
      : `${item.employeePrincipalId}:case:${item.caseReference}`;
    const existing = grouped.get(key);
    if (existing) existing.push(item);
    else grouped.set(key, [item]);
    return grouped;
  }, new Map<string, typeof assigned.value[number][]>()).values()) : [];

  return (
    <section className={workPanel} aria-labelledby="hr-evidence-title" id="dashboard-widget-employee-evidence-review">
      <h2 className={styles.cardTitle} id="hr-evidence-title">Assigned employee paperwork</h2>
      {assigned.ok ? (
        assigned.value.length > 0 ? (
          <ul className={workList}>
            {groups.map((items) => {
              const item = items[0]!;
              const href = `/dashboard?${new URLSearchParams({ evidence: item.requestId })}#hr-evidence-detail`;
              return (
                <li className={workItem} key={`${item.employeePrincipalId}:${item.caseReference ?? item.requestId}`}>
                  <Link className={styles.publicHomeLink} href={href}>
                    {[item.employeeName, item.caseReference, items.map((evidence) => evidence.requirement).join(", ")]
                      .filter(Boolean).join(" — ")}
                  </Link>
                  <span className={status}>{items.length === 1
                    ? evidenceStatuses[item.status]
                    : `${items.length} evidence items`}</span>
                </li>
              );
            })}
          </ul>
        ) : <p>No paperwork is assigned to you.</p>
      ) : <p role="alert">Wyatt could not load your assigned paperwork.</p>}
      {requestId !== undefined && (
        <section className={styles.workspaceCard} aria-labelledby="hr-evidence-detail-title" id="hr-evidence-detail">
          <h3 className={styles.cardTitle} id="hr-evidence-detail-title">Paperwork details</h3>
          <Link className={styles.publicHomeLink} href="/dashboard#dashboard-widget-employee-evidence-review">Return to assigned paperwork</Link>
          {availableDetails.length > 0 ? (
            <>
              {authorizedGroup?.employeeName && <p>Employee: {authorizedGroup.employeeName}</p>}
              {authorizedGroup?.caseReference && <p>Case reference: {authorizedGroup.caseReference}</p>}
              <ul>
                {availableDetails.map((detail) => (
                  <li key={`${detail.requirement}:${detail.documentReference ?? "not-submitted"}`}>
                    <p>{detail.requirement}</p>
                    <p>Status: {evidenceStatuses[detail.status]}{detail.status === "requested" ? " (outstanding)" : ""}</p>
                    {detail.documentReference && <p>Submitted document reference: {detail.documentReference}</p>}
                    {detail.reason && <p>Correction requested: {detail.reason}</p>}
                  </li>
                ))}
              </ul>
            </>
          ) : <p role="alert">This paperwork is unavailable.</p>}
        </section>
      )}
    </section>
  );
}
