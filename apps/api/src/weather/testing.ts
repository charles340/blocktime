import { metarFixtures, tafFixtures } from './fixtures';
import type { Fetcher } from './upstream';

/**
 * Stands in for aviationweather.gov: answers from the fixtures, 204 for any
 * other station, and records the URLs it was asked for.
 */
export function fakeUpstream() {
  const calls: string[] = [];
  let failing = false;

  const fetcher: Fetcher = async (url) => {
    calls.push(url);
    if (failing) return new Response('upstream is down', { status: 503 });

    const { pathname, searchParams } = new URL(url);
    const id = searchParams.get('ids') ?? '';
    const source: Record<string, unknown> = pathname.endsWith('/metar')
      ? metarFixtures
      : tafFixtures;
    const report = source[id];
    return report === undefined
      ? new Response(null, { status: 204 })
      : Response.json([report]);
  };

  return {
    fetcher,
    calls,
    fail(value: boolean) {
      failing = value;
    },
  };
}
