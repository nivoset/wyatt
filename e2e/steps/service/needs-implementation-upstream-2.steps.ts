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

Then('Wyatt does not require a procurement identifier unless a contracting or billing feature needs it', async ({}) => {
  // Step: And Wyatt does not require a procurement identifier unless a contracting or billing feature needs it
  // From: e2e/features/organizations/organization-creation.feature:39:5
  throw new Error("Needs implementation");
});


Then('it asks me to describe the organization type', async ({}) => {
  // Step: And it asks me to describe the organization type
  // From: e2e/features/organizations/organization-creation.feature:48:5
  throw new Error("Needs implementation");
});


Then('Wyatt explains that additional legal or billing details may be needed for specific services', async ({}) => {
  // Step: And Wyatt explains that additional legal or billing details may be needed for specific services
  // From: e2e/features/organizations/organization-creation.feature:49:5
  throw new Error("Needs implementation");
});


Given('my organization is setting up a service such as payroll or tax reporting', async ({}) => {
  // Step: Given my organization is setting up a service such as payroll or tax reporting
  // From: e2e/features/organizations/organization-creation.feature:56:5
  throw new Error("Needs implementation");
});


When('that service requires additional legal or tax details for the organization\'s jurisdiction', async ({}) => {
  // Step: When that service requires additional legal or tax details for the organization's jurisdiction
  // From: e2e/features/organizations/organization-creation.feature:57:5
  throw new Error("Needs implementation");
});


Then('Wyatt explains why each additional field is needed', async ({}) => {
  // Step: Then Wyatt explains why each additional field is needed
  // From: e2e/features/organizations/organization-creation.feature:58:5
  throw new Error("Needs implementation");
});


Then('Wyatt collects only the fields required for that service and jurisdiction', async ({}) => {
  // Step: And Wyatt collects only the fields required for that service and jurisdiction
  // From: e2e/features/organizations/organization-creation.feature:59:5
  throw new Error("Needs implementation");
});


Then('Wyatt restricts access to sensitive tax and identity information', async ({}) => {
  // Step: And Wyatt restricts access to sensitive tax and identity information
  // From: e2e/features/organizations/organization-creation.feature:60:5
  throw new Error("Needs implementation");
});


Then('Wyatt does not infer worker classification from the organization type or a user\'s selection alone', async ({}) => {
  // Step: And Wyatt does not infer worker classification from the organization type or a user's selection alone
  // From: e2e/features/organizations/organization-creation.feature:61:5
  throw new Error("Needs implementation");
});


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
