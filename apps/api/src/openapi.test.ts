import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import committed from '../openapi.json';
import { createTestApp, type TestApp } from './testing';

let t: TestApp;

beforeAll(async () => {
  t = await createTestApp();
});

afterAll(() => t.close());

type Document = {
  paths: Record<string, unknown>;
  components: {
    schemas: Record<
      string,
      { type?: unknown; properties?: Record<string, unknown> }
    >;
  };
};

describe('OpenAPI document', () => {
  test('is served by the API', async () => {
    const res = await t.send('GET', '/api/openapi.json');
    expect(res.status).toBe(200);
    const doc = (await res.json()) as Document;
    expect(Object.keys(doc.paths)).toContain('/api/weather/{icao}');
  });

  test('matches the committed openapi.json', async () => {
    const res = await t.send('GET', '/api/openapi.json');
    // If this fails, run `bun run openapi` in apps/api and commit the result.
    expect(await res.json()).toEqual(committed);
  });

  test('keeps null at the point of use for named schemas', async () => {
    const res = await t.send('GET', '/api/openapi.json');
    const { schemas } = ((await res.json()) as Document).components;
    expect(schemas.Metar?.type).toBe('object');
    expect(schemas.WeatherReport?.properties?.metar).toEqual({
      anyOf: [{ $ref: '#/components/schemas/Metar' }, { type: 'null' }],
    });
  });
});
