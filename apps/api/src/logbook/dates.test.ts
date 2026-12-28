import { expect, test } from 'bun:test';
import { addDays, startOfDay, utcDate } from './dates';

test('utcDate gives the UTC day, whatever the local one is', () => {
  expect(utcDate(new Date('2026-05-01T23:59:59Z'))).toBe('2026-05-01');
  expect(utcDate(new Date('2026-05-01T23:30:00-02:00'))).toBe('2026-05-02');
});

test('startOfDay is midnight UTC', () => {
  expect(startOfDay('2026-05-01').toISOString()).toBe(
    '2026-05-01T00:00:00.000Z',
  );
});

test('addDays crosses month and year ends', () => {
  expect(addDays('2026-12-05', 90)).toBe('2027-03-05');
  expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
});
