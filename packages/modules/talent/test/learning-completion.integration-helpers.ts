import { Pool, type PoolClient } from 'pg';

export function requiredDatabaseUrl(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is required to run the learning completion organization-isolation integration test`);
  return value;
}

export const ownerUrl = requiredDatabaseUrl('DATABASE_OWNER_URL');
export const appUrl = requiredDatabaseUrl('DATABASE_APP_URL');

export async function withPoolOrganization<T>(
  pool: Pool,
  organizationId: string,
  action: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query("SELECT set_config('app.organization_id', $1, true)", [organizationId]);
    const value = await action(client);
    await client.query('COMMIT');
    return value;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
