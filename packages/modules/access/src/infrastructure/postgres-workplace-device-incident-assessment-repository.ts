import { sql } from 'drizzle-orm';
import type { DatabaseTransaction } from '@wyatt/db';
import type { ExecutionContext } from '@wyatt/kernel';
import type { AssessWorkplaceDeviceIncidentInput, WorkplaceDeviceIncident, WorkplaceDeviceIncidentStatus } from '../application/workplace-device-incident.ts';
import { PostgresJoinerAccessRepository } from './postgres-joiner-access-repository.ts';

export class PostgresWorkplaceDeviceIncidentAssessmentRepository {
  constructor(protected readonly transaction: DatabaseTransaction) {}

  async assess(context: ExecutionContext, input: AssessWorkplaceDeviceIncidentInput) {
    const incident = await this.transaction.execute<{ reporter: string }>(sql`
      SELECT reporting_principal_id AS reporter FROM access.workplace_device_incidents
      WHERE organization_id = ${context.organizationId}::uuid AND id = ${input.incidentId}::uuid
        AND reported_at <= ${context.now} AND assessed_at IS NULL
      FOR UPDATE
    `);
    const row = incident.rows[0];
    if (!row) return false;
    const access = new PostgresJoinerAccessRepository(this.transaction);
    const activeEntitlements = new Set(await access.listEntitlements(context, row.reporter));
    if (input.responseEntitlements.some(entitlement => !activeEntitlements.has(entitlement))) return false;
    const result = await this.transaction.execute(sql`
      UPDATE access.workplace_device_incidents SET assessed_at = ${context.now}, assessed_by = ${context.principal.id},
        response_entitlements = ARRAY(SELECT jsonb_array_elements_text(${JSON.stringify(input.responseEntitlements)}::jsonb)),
        exposed_information_categories = CASE WHEN ${input.exposedInformationCategories !== undefined}
          THEN ARRAY(SELECT jsonb_array_elements_text(${JSON.stringify(input.exposedInformationCategories ?? [])}::jsonb)) END
      WHERE organization_id = ${context.organizationId}::uuid AND id = ${input.incidentId}::uuid
      RETURNING id
    `);
    return result.rows.length > 0;
  }

  async findOwn(context: ExecutionContext, id: string) {
    const result = await this.transaction.execute<Omit<WorkplaceDeviceIncidentStatus, 'supportOwnerPrincipalId'> & { supportOwnerPrincipalId: string | null }>(sql`
      SELECT incident.id AS "incidentId", incident.asset_reference AS "assetReference",
        CASE WHEN incident.assessed_at <= ${context.now} THEN 'assessed' ELSE 'reported' END AS status,
        device.support_owner_principal_id AS "supportOwnerPrincipalId"
      FROM access.workplace_device_incidents incident
      JOIN access.workplace_devices device USING (organization_id, asset_reference)
      WHERE incident.organization_id = ${context.organizationId}::uuid AND incident.id = ${id}::uuid
        AND incident.reporting_principal_id = ${context.principal.id} AND incident.reported_at <= ${context.now}
    `);
    const row = result.rows[0];
    if (!row) return undefined;
    const { supportOwnerPrincipalId, ...status } = row;
    return supportOwnerPrincipalId ? { ...status, supportOwnerPrincipalId } : status;
  }

  async findForResponse(context: ExecutionContext, id: string) {
    const result = await this.transaction.execute<Omit<WorkplaceDeviceIncident, 'exposedInformationCategories'> & { exposedInformationCategories: string[] | null }>(sql`
      SELECT id AS "incidentId", asset_reference AS "assetReference",
        CASE WHEN assessed_at <= ${context.now} THEN 'assessed' ELSE 'reported' END AS status,
        CASE WHEN assessed_at <= ${context.now} THEN response_entitlements END AS "responseEntitlements",
        CASE WHEN assessed_at <= ${context.now} THEN exposed_information_categories END AS "exposedInformationCategories"
      FROM access.workplace_device_incidents
      WHERE organization_id = ${context.organizationId}::uuid AND id = ${id}::uuid AND reported_at <= ${context.now}
    `);
    const row = result.rows[0];
    if (!row) return undefined;
    const { exposedInformationCategories, ...incident } = row;
    return exposedInformationCategories ? { ...incident, exposedInformationCategories } : incident;
  }
}
