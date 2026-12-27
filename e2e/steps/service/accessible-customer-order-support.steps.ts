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

Given('a customer uses a keyboard with a screen reader to submit a support request', async ({}) => {
  // Step: Given a customer uses a keyboard with a screen reader to submit a support request
  // From: e2e/features/product-sales-customer-delivery/customer-support.feature:23:5
  throw new Error("Needs implementation");
});


Given('a required field is incomplete', async ({}) => {
  // Step: And a required field is incomplete
  // From: e2e/features/product-sales-customer-delivery/customer-support.feature:24:5
  throw new Error("Needs implementation");
});


When('the customer attempts to submit the request', async ({}) => {
  // Step: When the customer attempts to submit the request
  // From: e2e/features/product-sales-customer-delivery/customer-support.feature:25:5
  throw new Error("Needs implementation");
});


Then('the form identifies the incomplete field in text, then associates the error with that field', async ({}) => {
  // Step: Then the form identifies the incomplete field in text, then associates the error with that field
  // From: e2e/features/product-sales-customer-delivery/customer-support.feature:26:5
  throw new Error("Needs implementation");
});


Then('focus or a status message makes the error available to assistive technology', async ({}) => {
  // Step: And focus or a status message makes the error available to assistive technology
  // From: e2e/features/product-sales-customer-delivery/customer-support.feature:27:5
  throw new Error("Needs implementation");
});


Given('a customer needs to ask about an order using assistive technology', async ({}) => {
  // Step: Given a customer needs to ask about an order using assistive technology
  // From: e2e/features/product-sales-customer-delivery/customer.feature:22:5
  throw new Error("Needs implementation");
});


When('the customer completes the request form by keyboard', async ({}) => {
  // Step: When the customer completes the request form by keyboard
  // From: e2e/features/product-sales-customer-delivery/customer.feature:23:5
  throw new Error("Needs implementation");
});


Then('the field labels, plus instructions, identify the information requested', async ({}) => {
  // Step: Then the field labels, plus instructions, identify the information requested
  // From: e2e/features/product-sales-customer-delivery/customer.feature:24:5
  throw new Error("Needs implementation");
});


Then('any error identifies the field, then explains how to correct it', async ({}) => {
  // Step: And any error identifies the field, then explains how to correct it
  // From: e2e/features/product-sales-customer-delivery/customer.feature:25:5
  throw new Error("Needs implementation");
});


Then('the customer can perceive the submission confirmation', async ({}) => {
  // Step: And the customer can perceive the submission confirmation
  // From: e2e/features/product-sales-customer-delivery/customer.feature:26:5
  throw new Error("Needs implementation");
});
