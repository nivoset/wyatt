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

Given('a consumer has a U.S. merchandise order that cannot ship by the applicable deadline', async ({}) => {
  // Step: Given a consumer has a U.S. merchandise order that cannot ship by the applicable deadline
  // From: e2e/features/product-sales-customer-delivery/customer.feature:31:5
  throw new Error("Needs implementation");
});


When('the consumer cancels instead of consenting to the revised shipment date', async ({}) => {
  // Step: When the consumer cancels instead of consenting to the revised shipment date
  // From: e2e/features/product-sales-customer-delivery/customer.feature:32:5
  throw new Error("Needs implementation");
});


Then('the seller records the cancellation; the consumer receives a prompt refund under the applicable rule', async ({}) => {
  // Step: Then the seller records the cancellation; the consumer receives a prompt refund under the applicable rule
  // From: e2e/features/product-sales-customer-delivery/customer.feature:33:5
  throw new Error("Needs implementation");
});


Given('a U.S. seller accepted a consumer merchandise order with an applicable shipment deadline', async ({}) => {
  // Step: Given a U.S. seller accepted a consumer merchandise order with an applicable shipment deadline
  // From: e2e/features/product-sales-customer-delivery/sales.feature:31:5
  throw new Error("Needs implementation");
});


Given('the seller cannot ship by that deadline', async ({}) => {
  // Step: And the seller cannot ship by that deadline
  // From: e2e/features/product-sales-customer-delivery/sales.feature:32:5
  throw new Error("Needs implementation");
});


When('the seller notifies the consumer of the delay', async ({}) => {
  // Step: When the seller notifies the consumer of the delay
  // From: e2e/features/product-sales-customer-delivery/sales.feature:33:5
  throw new Error("Needs implementation");
});


Then('the notice states a revised shipment date, giving the consumer a way to consent to the delay or cancel', async ({}) => {
  // Step: Then the notice states a revised shipment date, giving the consumer a way to consent to the delay or cancel
  // From: e2e/features/product-sales-customer-delivery/sales.feature:34:5
  throw new Error("Needs implementation");
});
Then('a cancellation results in a prompt refund under the applicable rule', async ({}) => {
  // Step: And a cancellation results in a prompt refund under the applicable rule
  // From: e2e/features/product-sales-customer-delivery/sales.feature:35:5
  throw new Error("Needs implementation");
});





const projectTaskAssignments = new WeakMap<ProjectsScenario, Awaited<ReturnType<ProjectsScenario['prepareAccounts']>> & {
  planId: string;
  unrelatedPlanId: string;
  taskId: string;
  memberPrincipalId: ExecutionContext['principal']['id'];
  ownerRole: string;
  startDate: string;
  endDate: string;
}>();

const projectTaskOwnerRole = 'support specialist';
const projectTaskStartDate = '2026-03-02';
const projectTaskEndDate = '2026-03-03';

function projectTaskAssignmentFor(scenario: ProjectsScenario) {
  const state = projectTaskAssignments.get(scenario);
  if (!state) throw new Error('Expected an approved project plan and task assignment');
  return state;
}
