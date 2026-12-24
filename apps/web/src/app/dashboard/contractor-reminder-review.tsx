import Link from 'next/link';
import type { ExecutionContext } from '@wyatt/kernel';
import { getWyatt } from '@/server/wyatt';
import * as styles from '../page.css';
import { status, workItem, workList, workPanel } from './dashboard.css';
import { confirmContractorReminder } from './contractor-reminder-action';

export async function ContractorReminderReview({ context, contractorPrincipalId }: {
  context: ExecutionContext;
  contractorPrincipalId?: string;
}) {
  const { onboarding } = getWyatt().modules;
  const candidates = await onboarding.listContractorReminderCandidates(context, {});
  const selected = contractorPrincipalId
    ? await onboarding.prepareContractorReminder(context, { contractorPrincipalId })
    : undefined;

  return <section className={workPanel} aria-labelledby="contractor-reminders-heading">
    <h2 className={styles.cardTitle} id="contractor-reminders-heading">Contractor reminders</h2>
    {!candidates.ok ? <p role="alert">Wyatt could not load contractor reminders.</p>
      : candidates.value.length === 0 ? <p>No outstanding contractor onboarding tasks need a reminder.</p>
      : <ul className={workList}>
        {candidates.value.map((candidate) => <li className={workItem} key={candidate.contractorPrincipalId}>
          <div>
            <strong>{candidate.contractorName}</strong>
            <p className={styles.cardMeta}>{candidate.outstandingTaskNames.length} outstanding onboarding tasks</p>
          </div>
          <Link className={styles.publicHomeLink}
            href={`/dashboard?${new URLSearchParams({ contractorReminder: candidate.contractorPrincipalId })}#contractor-reminder-preview`}>
            Review reminder
          </Link>
        </li>)}
      </ul>}
    {contractorPrincipalId && <section className={styles.workspaceCard} id="contractor-reminder-preview" aria-labelledby="contractor-reminder-preview-title">
      <h3 className={styles.cardTitle} id="contractor-reminder-preview-title">Reminder preview</h3>
      {selected?.ok ? <>
        <p><strong>Recipient:</strong> {selected.value.contractorName} · {selected.value.destinationEmail}</p>
        <label htmlFor="contractor-reminder-message">Reminder message</label>
        <textarea id="contractor-reminder-message" aria-label="Reminder message" readOnly value={selected.value.message} rows={3} />
        <h4>Outstanding assigned tasks in Wyatt</h4>
        <ul aria-label="Outstanding assigned tasks">
          {selected.value.outstandingTaskNames.map((taskName, index) => <li key={`${taskName}-${index}`}>{taskName}</li>)}
        </ul>
        <p className={styles.cardMeta}>Task details stay in Wyatt. Confirm queues only this generic message for delivery.</p>
        <form action={confirmContractorReminder}>
          <input type="hidden" name="contractorPrincipalId" value={selected.value.contractorPrincipalId} />
          <input type="hidden" name="confirmationId" value={selected.value.confirmationId} />
          <button type="submit">Send</button>{' '}
          <Link className={styles.publicHomeLink} href="/dashboard">Cancel</Link>
        </form>
      </> : <p role="alert">This contractor reminder is unavailable.</p>}
    </section>}
  </section>;
}
