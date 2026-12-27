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

Given('I have a Wyatt account with a verified contact email address', async ({}) => {
  // Step: Given I have a Wyatt account with a verified contact email address
  // From: e2e/features/organizations/organization-creation.feature:7:5
  throw new Error("Needs implementation");
});


Given('I do not yet belong to a Wyatt organization', async ({}) => {
  // Step: And I do not yet belong to a Wyatt organization
  // From: e2e/features/organizations/organization-creation.feature:8:5
  throw new Error("Needs implementation");
});


Given('I have chosen to create an organization', async ({}) => {
  // Step: And I have chosen to create an organization
  // From: e2e/features/organizations/organization-creation.feature:9:5
  throw new Error("Needs implementation");
});


When('I select {string} as the organization type', async ({}, arg: string) => {
  // Step: When I select "For-profit business" as the organization type
  // From: e2e/features/organizations/organization-creation.feature:13:5
  throw new Error("Needs implementation");
});


Then('the form asks for the organization name and primary operating jurisdiction', async ({}) => {
  // Step: Then the form asks for the organization name and primary operating jurisdiction
  // From: e2e/features/organizations/organization-creation.feature:14:5
  throw new Error("Needs implementation");
});


Then('Wyatt explains that the workspace is distinct from a registered legal entity', async ({}) => {
  // Step: And Wyatt explains that the workspace is distinct from a registered legal entity
  // From: e2e/features/organizations/organization-creation.feature:15:5
  throw new Error("Needs implementation");
});


Then('the form lets me optionally identify the business structure as sole proprietorship, partnership, LLC, corporation, cooperative, or other', async ({}) => {
  // Step: And the form lets me optionally identify the business structure as sole proprietorship, partnership, LLC, corporation, cooperative, or other
  // From: e2e/features/organizations/organization-creation.feature:16:5
  throw new Error("Needs implementation");
});


Then('Wyatt explains that this selection does not register or verify the legal business', async ({}) => {
  // Step: And Wyatt explains that this selection does not register or verify the legal business
  // From: e2e/features/organizations/organization-creation.feature:17:5
  throw new Error("Needs implementation");
});


Then('Wyatt does not require an EIN or formation documents just to create a workspace', async ({}) => {
  // Step: And Wyatt does not require an EIN or formation documents just to create a workspace
  // From: e2e/features/organizations/organization-creation.feature:18:5
  throw new Error("Needs implementation");
});


When('I submit the required workspace details', async ({}) => {
  // Step: When I submit the required workspace details
  // From: e2e/features/organizations/organization-creation.feature:19:5
  throw new Error("Needs implementation");
});


Then('Wyatt creates the organization workspace', async ({}) => {
  // Step: Then Wyatt creates the organization workspace
  // From: e2e/features/organizations/organization-creation.feature:20:5
  throw new Error("Needs implementation");
});


Then('I become its initial administrator', async ({}) => {
  // Step: And I become its initial administrator
  // From: e2e/features/organizations/organization-creation.feature:21:5
  throw new Error("Needs implementation");
});


Then('the form lets me optionally identify its organizational form and tax-exemption status', async ({}) => {
  // Step: And the form lets me optionally identify its organizational form and tax-exemption status
  // From: e2e/features/organizations/organization-creation.feature:27:5
  throw new Error("Needs implementation");
});


Then('Wyatt explains that nonprofit organization and federal tax-exempt status are separate', async ({}) => {
  // Step: And Wyatt explains that nonprofit organization and federal tax-exempt status are separate
  // From: e2e/features/organizations/organization-creation.feature:28:5
  throw new Error("Needs implementation");
});


Then('Wyatt does not require an IRS determination letter just to create a workspace', async ({}) => {
  // Step: And Wyatt does not require an IRS determination letter just to create a workspace
  // From: e2e/features/organizations/organization-creation.feature:29:5
  throw new Error("Needs implementation");
});


Then('it lets me optionally provide an agency or department name', async ({}) => {
  // Step: And it lets me optionally provide an agency or department name
  // From: e2e/features/organizations/organization-creation.feature:38:5
  throw new Error("Needs implementation");
});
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
