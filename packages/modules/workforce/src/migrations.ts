import { workforceMigrationBatch1 } from './workforce-migration-batch-0001-0028.js';
import { workforceMigrationBatch2 } from './workforce-migration-batch-0029-0056.js';
import { workforceMigrationBatch3 } from './workforce-migration-batch-0057-0084.js';

export const workforceMigrations = [
  ...workforceMigrationBatch1,
  ...workforceMigrationBatch2,
  ...workforceMigrationBatch3,
] as const;
