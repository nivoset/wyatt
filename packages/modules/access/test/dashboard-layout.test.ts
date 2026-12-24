import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import type { ExecutionContext, OrganizationId, PrincipalId } from '@wyatt/kernel';
import { createDashboardLayoutOperations, type DashboardLayoutRepository } from '../src/application/dashboard-layout.ts';

const organizationA = '11111111-1111-4111-8111-111111111111' as OrganizationId;
const organizationB = '22222222-2222-4222-8222-222222222222' as OrganizationId;
const alice = 'alice' as PrincipalId;
const bob = 'bob' as PrincipalId;

function context(organizationId: OrganizationId, principalId: PrincipalId, permissions: readonly string[]): ExecutionContext {
  return {
    organizationId,
    principal: { id: principalId, kind: 'user', permissions, verifiedContactEmail: `${principalId}@example.test` },
    now: new Date('2026-12-22T00:00:00Z'),
  };
}

class MemoryLayouts implements DashboardLayoutRepository {
  readonly defaults = new Map<OrganizationId, readonly string[]>();
  readonly personal = new Map<string, readonly string[]>();
  private key(organizationId: OrganizationId, principalId: PrincipalId) { return `${organizationId}:${principalId}`; }
  async getWorkspaceDefault(organizationId: OrganizationId) { return this.defaults.get(organizationId); }
  async getPersonal(organizationId: OrganizationId, principalId: PrincipalId) { return this.personal.get(this.key(organizationId, principalId)); }
  async savePersonal(organizationId: OrganizationId, principalId: PrincipalId, widgetIds: readonly string[]) {
    this.personal.set(this.key(organizationId, principalId), [...widgetIds]);
  }
  async saveWorkspaceDefault(ctx: ExecutionContext, widgetIds: readonly string[]) {
    const previous = this.defaults.get(ctx.organizationId);
    this.defaults.set(ctx.organizationId, [...widgetIds]);
    if (previous && JSON.stringify(previous) === JSON.stringify(widgetIds)) return;
    for (const [key, current] of this.personal) {
      if (key.startsWith(`${ctx.organizationId}:`) && current.length === 0) this.personal.delete(key);
    }
  }
}

test('workspace defaults are filtered by server-granted permission', async () => {
  const repository = new MemoryLayouts();
  repository.defaults.set(organizationA, ['my-time-off', 'equipment-review-queue']);
  const operations = createDashboardLayoutOperations(repository, async (ctx) => ctx.principal.id === 'admin');
  const result = await operations.getMyLayout(context(organizationA, alice, ['timekeeping.time_away.read.own']), {});
  assert.deepEqual(result, { ok: true, value: { widgetIds: ['my-time-off'], personalized: false, configured: true } });
});

test('personal layouts persist per authenticated user and workspace without changing shared defaults', async () => {
  const repository = new MemoryLayouts();
  repository.defaults.set(organizationA, ['my-work-profile']);
  repository.defaults.set(organizationB, ['my-work-profile']);
  const operations = createDashboardLayoutOperations(repository);
  const save = await operations.saveMyLayout(context(organizationA, alice, ['timekeeping.time_away.read.own']), { widgetIds: ['my-time-off'] });
  assert.deepEqual(save, { ok: true, value: true });
  assert.deepEqual(await operations.getMyLayout(context(organizationA, alice, ['timekeeping.time_away.read.own']), {}), {
    ok: true, value: { widgetIds: ['my-time-off'], personalized: true, configured: true },
  });
  assert.deepEqual(await operations.getMyLayout(context(organizationA, bob, []), {}), {
    ok: true, value: { widgetIds: ['my-work-profile'], personalized: false, configured: true },
  });
  assert.deepEqual(await operations.getMyLayout(context(organizationB, alice, []), {}), {
    ok: true, value: { widgetIds: ['my-work-profile'], personalized: false, configured: true },
  });
  assert.deepEqual(repository.defaults.get(organizationA), ['my-work-profile']);
});

test('saving a layout rechecks permissions and never persists an unauthorized widget', async () => {
  const repository = new MemoryLayouts();
  const operations = createDashboardLayoutOperations(repository);
  assert.deepEqual(await operations.saveMyLayout(context(organizationA, alice, []), { widgetIds: ['equipment-review-queue'] }), {
    ok: false, error: { code: 'forbidden' },
  });
  assert.equal(repository.personal.size, 0);
});

test('an empty personal layout resumes inheritance when an administrator changes the shared default', async () => {
  const repository = new MemoryLayouts();
  repository.defaults.set(organizationA, ['my-work-profile']);
  const operations = createDashboardLayoutOperations(repository, async (ctx) => ctx.principal.id === 'admin');
  const member = context(organizationA, alice, ['timekeeping.time_away.read.own']);
  assert.deepEqual(await operations.saveMyLayout(member, { widgetIds: [] }), { ok: true, value: true });
  assert.deepEqual(await operations.getMyLayout(member, {}), {
    ok: true, value: { widgetIds: [], personalized: true, configured: true },
  });
  assert.deepEqual(await operations.setWorkspaceDefault(context(organizationA, 'admin' as PrincipalId, []), { widgetIds: ['my-work-profile'] }), {
    ok: true, value: true,
  });
  assert.deepEqual(await operations.getMyLayout(member, {}), {
    ok: true, value: { widgetIds: [], personalized: true, configured: true },
  });
  assert.deepEqual(await operations.setWorkspaceDefault(context(organizationA, 'admin' as PrincipalId, []), { widgetIds: ['my-work-profile', 'my-time-off'] }), {
    ok: true, value: true,
  });
  assert.deepEqual(await operations.getMyLayout(member, {}), {
    ok: true, value: { widgetIds: ['my-work-profile', 'my-time-off'], personalized: false, configured: true },
  });
});
