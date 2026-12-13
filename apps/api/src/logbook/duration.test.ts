import { describe, expect, test } from 'bun:test';
import { formatDuration, parseDuration } from './duration';

describe('parseDuration', () => {
  test('reads hours and minutes', () => {
    expect(parseDuration('1:30')).toBe(90);
    expect(parseDuration('0:05')).toBe(5);
    expect(parseDuration('12:00')).toBe(720);
  });

  test('reads decimal hours', () => {
    expect(parseDuration('1.5')).toBe(90);
    expect(parseDuration('0.1')).toBe(6);
    expect(parseDuration('2')).toBe(120);
  });

  test('an empty cell is no time', () => {
    expect(parseDuration('')).toBe(0);
    expect(parseDuration('  ')).toBe(0);
  });

  test('refuses anything else', () => {
    for (const text of ['1:5', '1:60', '-1', '1,5', 'abc', '1h30']) {
      expect(parseDuration(text)).toBeUndefined();
    }
  });

  test('reads what formatDuration writes', () => {
    for (const minutes of [0, 5, 59, 60, 61, 754]) {
      expect(parseDuration(formatDuration(minutes, 'easa'))).toBe(minutes);
      // Tenths of an hour are six minutes apart.
      const faa = parseDuration(formatDuration(minutes, 'faa'))!;
      expect(Math.abs(faa - minutes)).toBeLessThanOrEqual(3);
    }
  });
});
