# Service E2E failure inventory

## Fresh baseline

Date: 2026-12-11. Branch: `origin/dev` at the start of this run.

Commands:

```sh
pnpm exec bddgen
pnpm exec playwright test --project=service --reporter=json
```

The service project ran 374 scenarios: 321 passed, 18 failed, and 35 were skipped. All 18 failures stop at an explicit `Needs implementation` step in `e2e/steps/service/needs-implementation.steps.ts`. The 35 skips follow the configured `missingSteps: "skip-scenario"` behavior and are not runtime passes.

The full `pnpm test:e2e` command was not established as green in this executor. Its web server failed to build the UI because the SWC native binding could not load from the executor's cache path. Those startup failures are separate from the service scenario counts above.

## Failed scenarios and disposition

| Feature | Failed scenario | Current status and next action |
| --- | --- | --- |
| `organizations/organization-creation.feature` | Set up a for-profit business workspace (`ORG-001`) | Draft; needs human validation. Do not implement until product direction resolves DEC-0010. |
| `organizations/organization-creation.feature` | Set up a nonprofit organization workspace (`ORG-002`) | Draft; needs human validation. |
| `organizations/organization-creation.feature` | Set up a public-sector organization workspace (`ORG-003`) | Draft; needs human validation. |
| `organizations/organization-creation.feature` | Set up another type of organization workspace (`ORG-004`) | Draft; needs human validation. |
| `organizations/organization-creation.feature` | Collect legal or tax details only when an enabled service requires them (`ORG-005`) | Draft; needs human validation. |
| `product-sales-customer-delivery/billing.feature` | Notify a U.S. credit-card issuer about a qualifying billing error | Describes issuer duties, not a current Wyatt merchant workflow. Scope decision required. |
| `product-sales-customer-delivery/customer-support.feature` | Correct an inaccessible support form error | No accepted lifecycle tag; confirm whether this service behavior is in product scope. |
| `product-sales-customer-delivery/customer.feature` | Submit a customer request through an accessible channel | No accepted lifecycle tag; confirm the customer support flow and UI boundary. |
| `product-sales-customer-delivery/customer.feature` | Cancel a U.S. merchandise order after shipment delay notice | Consumer-law workflow needs a defined Wyatt commerce scope and policy. |
| `product-sales-customer-delivery/sales.feature` | Offer a choice when a U.S. merchandise shipment will be delayed | Consumer-law workflow needs a defined Wyatt commerce scope and policy. |
| `recruiting/candidate.feature` | Submit a complete application | Generic workflow proposal without an accepted lifecycle tag. |
| `recruiting/candidate.feature` | Correct an application before its stated deadline | Jurisdiction-specific proposal without an accepted lifecycle tag. |
| `recruiting/candidate.feature` | Answer a job-function question without a pre-offer medical inquiry | Regulatory proposal without an accepted lifecycle tag. |
| `recruiting/candidate.feature` | Review a report before an adverse hiring decision | FCRA proposal without an accepted lifecycle tag. |
| `recruiting/candidate.feature` | Receive an unsuccessful outcome | Generic workflow proposal without an accepted lifecycle tag. |
| `recruiting/hiring-manager.feature` | Receive only recruitment information needed for the hiring handoff | No accepted lifecycle tag; access boundary and information scope need product approval. |
| `recruiting/recruiter.feature` | Pause a report-based rejection for pre-adverse notice (`RECRUITING-006`) | Accepted, but blocked on the notice, response, timing, and review decisions listed in `rejection-and-adverse-action-notes.md`. |
| `recruiting/recruiter.feature` | Close unsuccessful applications with a recorded decision (`RECRUITING-008`) | Accepted, but blocked on decision authority, reason/evidence, notice status, outstanding obligations, privacy, and retention decisions in the same notes. |

The service baseline is therefore accurate for the current specs: accepted, implementation-ready scenarios pass; unresolved scenarios remain visible as failures. A follow-up implementation run should select a scenario only after its behavior and policy inputs are accepted. The accepted recruiting scenarios need those inputs before adding domain state or rules.

## Evidence

Machine-readable Playwright output was captured as `/tmp/wyatt-service-current-report.json` during this run. It is executor-local evidence and is not checked in; the counts and scenario dispositions above are the durable inventory.
