import type { ApiError } from './client';

function isApiError(value: unknown): value is ApiError {
  return (
    typeof value === 'object' &&
    value !== null &&
    'error' in value &&
    typeof value.error === 'string'
  );
}

/** A sentence for the user from whatever a failed request left behind. */
export function errorMessage(error: unknown) {
  if (isApiError(error)) return error.error;
  return 'The server could not be reached. Try again in a moment.';
}

/** Validation messages from a 400 answer, by field name. */
export function fieldErrors(error: unknown): Record<string, string> {
  if (!isApiError(error) || !error.issues) return {};
  return Object.fromEntries(
    error.issues.map((issue) => [issue.path, issue.message]),
  );
}
