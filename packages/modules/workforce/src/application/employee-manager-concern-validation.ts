export const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function readText(value: unknown, maxLength: number): string | undefined {
  if (typeof value !== 'string' || value.length > maxLength || value.includes('\0')) return undefined;
  return value.trim() || undefined;
}

export function readConcernId(input: unknown): string | undefined {
  const id = input && typeof input === 'object' && 'concernId' in input ? input.concernId : undefined;
  return typeof id === 'string' && UUID.test(id) ? id : undefined;
}

