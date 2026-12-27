import { randomUUID } from 'node:crypto';
import { expect } from '@playwright/test';
import type { ExecutionContext } from '@wyatt/kernel';
import type { ProjectsScenario } from '../../support/projects-scenario';
import { Given, When, Then } from '../../support/fixtures';

const incompleteAcceptance = new WeakMap<ProjectsScenario, {
  projects: Awaited<ReturnType<ProjectsScenario['prepareAccounts']>>['projects'];
  planId: string;
  customer: ExecutionContext;
  lead: ExecutionContext;
  decisionTime: Date;
}>();
const unmetCriterion = 'The delivered guide does not include the required escalation contacts';
const onboardingUnmetCriterion = 'The onboarding checklist does not include the required escalation contacts';

function incompleteAcceptanceFor(scenario: ProjectsScenario) {
  const state = incompleteAcceptance.get(scenario);
  if (!state) throw new Error('Expected a delivered project result with an unmet criterion');
  return state;
}

Given('a consumer identifies a qualifying billing error on a U.S. credit-card statement', async ({}) => {
  // Step: Given a consumer identifies a qualifying billing error on a U.S. credit-card statement
  // From: e2e/features/product-sales-customer-delivery/billing.feature:23:5
  throw new Error("Needs implementation");
});


When('the consumer sends a written notice to the issuer\'s billing-inquiry address within the applicable {int}-day period', async ({}, arg: number) => {
  // Step: When the consumer sends a written notice to the issuer's billing-inquiry address within the applicable 60-day period
  // From: e2e/features/product-sales-customer-delivery/billing.feature:24:5
  throw new Error("Needs implementation");
});


Then('the issuer follows the applicable acknowledgment, plus investigation duties', async ({}) => {
  // Step: Then the issuer follows the applicable acknowledgment, plus investigation duties
  // From: e2e/features/product-sales-customer-delivery/billing.feature:25:5
  throw new Error("Needs implementation");
});


Then('the consumer can identify undisputed amounts that remain payable', async ({}) => {
  // Step: And the consumer can identify undisputed amounts that remain payable
  // From: e2e/features/product-sales-customer-delivery/billing.feature:26:5
  throw new Error("Needs implementation");
});
