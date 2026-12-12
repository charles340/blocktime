import type { QueryClient } from '@tanstack/react-query';

/**
 * Marks everything read from the logbook as stale after a change, because
 * one edit can alter several of those answers. Weather is left alone.
 */
export function invalidateLogbook(queryClient: QueryClient) {
  return queryClient.invalidateQueries({
    predicate: ({ queryKey }) => {
      const path = queryKey[1];
      return typeof path === 'string' && !path.startsWith('/api/weather');
    },
  });
}
