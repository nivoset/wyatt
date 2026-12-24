'use server';

import { redirect } from 'next/navigation';
import { headers } from 'next/headers';
import { getVerifiedWorkspaceDashboardContext } from '@/server/workspace-dashboard-context';
import { getWyatt } from '@/server/wyatt';

export async function confirmContractorReminder(formData: FormData): Promise<void> {
  const context = await getVerifiedWorkspaceDashboardContext(await headers());
  const contractorPrincipalId = formData.get('contractorPrincipalId');
  const confirmationId = formData.get('confirmationId');
  if (!context || typeof contractorPrincipalId !== 'string' || typeof confirmationId !== 'string') {
    redirect('/dashboard?reminder=unavailable');
  }
  const result = await getWyatt().modules.onboarding.confirmContractorReminder(context, {
    contractorPrincipalId,
    confirmationId,
  });
  redirect(result.ok ? '/dashboard?reminder=queued' : '/dashboard?reminder=unavailable');
}
