import { isDateOnly } from '../domain/employee-profile-status.ts';
import type { ElectionTerms, EnrollmentOption, LifeEventRule } from './employee-enrollment-contracts.ts';

export const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function readText(value: unknown): string | undefined {
  if (typeof value !== 'string' || !value.trim() || value.length > 2000 || value.includes('\0')) return undefined;
  return value.trim();
}

export function readOptions(value: unknown): EnrollmentOption[] | undefined {
  if (!Array.isArray(value) || value.length < 1 || value.length > 50) return undefined;
  const options = new Map<string, EnrollmentOption>();
  for (const option of value) {
    if (!option || typeof option !== 'object') return undefined;
    const code = readText(option.code);
    const label = readText(option.label);
    const coverageDescription = readText(option.coverageDescription);
    const dependentEvidenceRequirement = readText(option.dependentEvidenceRequirement);
    if (!code || !label || !coverageDescription || options.has(code)
      || (option.dependentEvidenceRequirement !== undefined && !dependentEvidenceRequirement)) return undefined;
    options.set(code, {
      code, label, coverageDescription, ...(dependentEvidenceRequirement ? { dependentEvidenceRequirement } : {}),
    });
  }
  return [...options.values()];
}

export function readElectionTerms(input: unknown): ElectionTerms | undefined {
  if (!input || typeof input !== 'object') return undefined;
  const { effectiveOn, confirmationRequired, lateElectionPolicy } = input as Record<string, unknown>;
  if (typeof effectiveOn !== 'string' || !isDateOnly(effectiveOn) || effectiveOn.startsWith('0000')
    || typeof confirmationRequired !== 'boolean'
    || (lateElectionPolicy !== undefined && lateElectionPolicy !== 'closed' && lateElectionPolicy !== 'exception_review')) return undefined;
  return {
    effectiveOn, confirmationRequired,
    ...(lateElectionPolicy === undefined ? {} : { lateElectionPolicy }),
  };
}

export function readLifeEventRules(input: unknown): LifeEventRule[] | undefined {
  if (!Array.isArray(input) || input.length > 50) return undefined;
  const rules = new Map<string, LifeEventRule>();
  for (const rule of input) {
    if (!rule || typeof rule !== 'object') return undefined;
    const eventCode = readText(rule.eventCode);
    const { reportingWindowDays, evidenceRequirements } = rule as Record<string, unknown>;
    if (!eventCode || rules.has(eventCode) || typeof reportingWindowDays !== 'number'
      || !Number.isInteger(reportingWindowDays) || reportingWindowDays < 0 || reportingWindowDays > 3660
      || !Array.isArray(evidenceRequirements) || evidenceRequirements.length > 50) return undefined;
    const evidence = evidenceRequirements.map(readText);
    if (!evidence.every((item): item is string => item !== undefined)) return undefined;
    rules.set(eventCode, { eventCode, reportingWindowDays, evidenceRequirements: evidence });
  }
  return [...rules.values()];
}

