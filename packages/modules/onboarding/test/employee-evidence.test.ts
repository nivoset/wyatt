import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import type { ExecutionContext } from '@wyatt/kernel';
import {
  requestEmployeeEvidence,
  type EmployeeEvidenceRepository,
  type EmployeeEvidenceReview,
} from '../src/application/employee-evidence.ts';

const context: ExecutionContext = {
  organizationId: 'workspace-a' as ExecutionContext['organizationId'],
  principal: { id: 'reviewer-a' as ExecutionContext['principal']['id'], kind: 'user', permissions: ['onboarding.employee.evidence.review'] },
  now: new Date('2027-01-10T12:00:00Z'),
};

class CaptureRepository implements EmployeeEvidenceRepository {
  requestInput?: Parameters<EmployeeEvidenceRepository['request']>[1];
  async request(_context: ExecutionContext, input: Parameters<EmployeeEvidenceRepository['request']>[1]) {
    this.requestInput = input;
    return 'request-a';
  }
  async submit() { return false; }
  async read(): Promise<EmployeeEvidenceReview | undefined> { return undefined; }
  async listAssigned() { return []; }
  async review() { return false; }
}

test('case reference is optional, trimmed and preserved on employee evidence requests', async () => {
  const repository = new CaptureRepository();
  const result = await requestEmployeeEvidence(context, {
    employeePrincipalId: 'employee-a', requirement: 'Training certificate', caseReference: '  Case 42  ',
  }, repository);
  assert.deepEqual(result, { ok: true, value: 'request-a' });
  assert.deepEqual(repository.requestInput, {
    employeePrincipalId: 'employee-a', requirement: 'Training certificate', caseReference: 'Case 42',
  });
  const padded = ' '.repeat(20) + 'x'.repeat(80) + ' '.repeat(20);
  const paddedResult = await requestEmployeeEvidence(context, {
    employeePrincipalId: 'employee-a', requirement: 'Training certificate', caseReference: padded,
  }, repository);
  assert.deepEqual(paddedResult, { ok: true, value: 'request-a' });
  assert.equal(repository.requestInput?.caseReference, 'x'.repeat(80));
});

test('case reference must be non-empty and at most 80 normalized characters when supplied', async () => {
  const repository = new CaptureRepository();
  const exactLimit = await requestEmployeeEvidence(context, {
    employeePrincipalId: 'employee-a', requirement: 'Training certificate', caseReference: 'x'.repeat(80),
  }, repository);
  assert.deepEqual(exactLimit, { ok: true, value: 'request-a' });
  repository.requestInput = undefined;
  for (const caseReference of ['', '   ', 'x'.repeat(81), null]) {
    assert.deepEqual(await requestEmployeeEvidence(context, {
      employeePrincipalId: 'employee-a', requirement: 'Training certificate', caseReference,
    }, repository), { ok: false, error: { code: 'invalid_input' } });
  }
  assert.equal(repository.requestInput, undefined);
});
