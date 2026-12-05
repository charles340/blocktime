import { describe, expect, test } from 'bun:test';
import { blockMinutes } from './block-time';

describe('blockMinutes', () => {
  test('counts minutes across midnight', () => {
    const off = new Date('2026-03-14T23:20:00Z');
    const on = new Date('2026-03-15T00:35:00Z');
    expect(blockMinutes(off, on)).toBe(75);
  });

  test('is negative when on-block is earlier', () => {
    const off = new Date('2026-03-14T10:00:00Z');
    const on = new Date('2026-03-14T09:30:00Z');
    expect(blockMinutes(off, on)).toBe(-30);
  });
});
