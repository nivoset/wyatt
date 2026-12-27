import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import type { ExecutionContext, OrganizationId, PrincipalId } from '@wyatt/kernel';
import type { EmployeeProfile } from '../src/index.js';
import {
  listPendingEmployeeProfileCorrectionRequests,
  decideEmployeeProfileCorrectionRequest,
  getOwnEmployeeProfileCorrectionRequest,
  submitEmployeeProfileCorrectionRequest,
  type EmployeeProfileCorrectionRequestRepository,
} from '../src/application/employee-profile-correction-request.js';
import { CORRECT_EMPLOYEE_PROFILE_PERMISSION } from '../src/application/employee-correction.js';
import type { EmployeeOwnProfileReader } from '../src/application/get-own-employee-profile.js';

const organizationId = '11111111-1111-4111-8111-111111111112' as OrganizationId;
const employeePrincipalId = 'wyatt-employee-728' as PrincipalId;
const now = new Date('2026-03-01T09:30:00.000Z');
const profile: EmployeeProfile = {
  id: '11111111-1111-4111-8111-111111111113',
  organizationId,
  personId: 'person-internal-104',
  role: 'People Operations Manager',
  managerId: 'manager-internal-209',
  workLocation: 'Toronto, Ontario',
  engagementCategory: 'employee',
  occupation: 'Human Resources Specialist',
  jobTitle: 'Workforce Operations Lead',
};
const context: ExecutionContext = {
  organizationId,
  principal: { id: employeePrincipalId, kind: 'user', permissions: [] },
  now,
};
test('a person without correction authority cannot review employee requests', async () => {
  let reviewAttempted = false;
  const result = await listPendingEmployeeProfileCorrectionRequests(context, 'profile-a', {
    async submitRequest() {
      throw new Error('The review query cannot create requests');
    },
    async listPendingRequests() {
      reviewAttempted = true;
      return [];
    },
  });

  assert.deepEqual(result, { ok: false, error: { code: 'forbidden' } });
  assert.equal(reviewAttempted, false);
});

test('an authorized record owner can review a pending employee correction request', async () => {
  const reviewerContext: ExecutionContext = {
    ...context,
    principal: {
      ...context.principal,
      permissions: [CORRECT_EMPLOYEE_PROFILE_PERMISSION],
    },
  };
  const result = await listPendingEmployeeProfileCorrectionRequests(reviewerContext, profile.id, {
    async submitRequest() {
      throw new Error('The review query cannot create requests');
    },
    async listPendingRequests(organizationId, profileId) {
      assert.equal(organizationId, context.organizationId);
      assert.equal(profileId, profile.id);
      return [{
        requestId: 'request-a',
        profileId,
        field: 'occupation',
        proposedValue: 'Human Resources Consultant',
        status: 'pending',
        submittedAt: now,
      }];
    },
  });

  assert.deepEqual(result, {
    ok: true,
    value: [{
      requestId: 'request-a',
      profileId: profile.id,
      field: 'occupation',
      proposedValue: 'Human Resources Consultant',
      status: 'pending',
      submittedAt: now,
    }],
  });
});

test('an authorized record owner can accept a correction request and provide the decision reason', async () => {
  const reviewerContext: ExecutionContext = {
    ...context,
    principal: {
      ...context.principal,
      permissions: [CORRECT_EMPLOYEE_PROFILE_PERMISSION],
    },
  };
  const expectedDecision = {
    requestId: 'request-a',
    profileId: profile.id,
    field: 'occupation' as const,
    proposedValue: 'Human Resources Consultant',
    outcome: 'corrected' as const,
    reasons: ['The supporting record confirms the value.'],
    decidedAt: now,
  };
  const result = await decideEmployeeProfileCorrectionRequest(reviewerContext, {
    requestId: expectedDecision.requestId,
    outcome: 'corrected',
    reason: expectedDecision.reasons[0]!,
  }, {
    async submitRequest() {
      throw new Error('A decision cannot submit requests');
    },
    async listPendingRequests() {
      throw new Error('A decision cannot list pending requests');
    },
    async decideRequest(organizationId, input, decidedByPrincipalId, decidedAt) {
      assert.equal(organizationId, context.organizationId);
      assert.deepEqual(input, {
        requestId: expectedDecision.requestId,
        outcome: 'corrected',
        reason: expectedDecision.reasons[0],
      });
      assert.equal(decidedByPrincipalId, context.principal.id);
      assert.equal(decidedAt, context.now);
      return expectedDecision;
    },
    async decideWorkflowRequest() {
      throw new Error('A record-owner decision cannot decide a workflow request');
    },
    async getOwnRequestOutcome() {
      throw new Error('A decision cannot read employee outcomes');
    },
  });

  assert.deepEqual(result, { ok: true, value: expectedDecision });
});

test('a person without correction authority cannot decide an employee request', async () => {
  let decisionAttempted = false;
  const result = await decideEmployeeProfileCorrectionRequest(context, {
    requestId: 'request-a',
    outcome: 'corrected',
    reason: 'The supporting record confirms the value.',
  }, {
    async submitRequest() {
      throw new Error('A decision cannot submit requests');
    },
    async listPendingRequests() {
      throw new Error('A decision cannot list pending requests');
    },
    async decideRequest() {
      decisionAttempted = true;
      throw new Error('An unauthorized decision reached persistence');
    },
    async decideWorkflowRequest() {
      throw new Error('An unauthorized decision reached workflow persistence');
    },
    async getOwnRequestOutcome() {
      throw new Error('A decision cannot read employee outcomes');
    },
  });

  assert.deepEqual(result, { ok: false, error: { code: 'forbidden' } });
  assert.equal(decisionAttempted, false);
});

test('an authorized record owner can decline a correction request and provide the decision reason', async () => {
  const reviewerContext: ExecutionContext = {
    ...context,
    principal: {
      ...context.principal,
      permissions: [CORRECT_EMPLOYEE_PROFILE_PERMISSION],
    },
  };
  const expectedDecision = {
    requestId: 'request-b',
    profileId: profile.id,
    field: 'occupation' as const,
    proposedValue: 'Human Resources Consultant',
    outcome: 'declined' as const,
    reasons: ['The supporting record does not confirm the value.'],
    decidedAt: now,
  };
  const result = await decideEmployeeProfileCorrectionRequest(reviewerContext, {
    requestId: expectedDecision.requestId,
    outcome: 'declined',
    reason: expectedDecision.reasons[0]!,
  }, {
    async submitRequest() {
      throw new Error('A decision cannot submit requests');
    },
    async listPendingRequests() {
      throw new Error('A decision cannot list pending requests');
    },
    async decideRequest(organizationId, input, decidedByPrincipalId, decidedAt) {
      assert.equal(organizationId, context.organizationId);
      assert.deepEqual(input, {
        requestId: expectedDecision.requestId,
        outcome: 'declined',
        reason: expectedDecision.reasons[0],
      });
      assert.equal(decidedByPrincipalId, context.principal.id);
      assert.equal(decidedAt, context.now);
      return expectedDecision;
    },
    async decideWorkflowRequest() {
      throw new Error('A record-owner decision cannot decide a workflow request');
    },
    async getOwnRequestOutcome() {
      throw new Error('A decision cannot read employee outcomes');
    },
  });

  assert.deepEqual(result, { ok: true, value: expectedDecision });
});
