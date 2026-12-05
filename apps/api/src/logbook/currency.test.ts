import { describe, expect, test } from 'bun:test';
import { addDays, passengerCurrency } from './currency';

const day = (date: string, landings = 1) => ({
  date,
  landingsDay: landings,
  landingsNight: 0,
});

const night = (date: string, landings = 1) => ({
  date,
  landingsDay: 0,
  landingsNight: landings,
});

describe('addDays', () => {
  test('crosses month and year ends', () => {
    expect(addDays('2026-12-05', 90)).toBe('2027-03-05');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });
});

describe('passengerCurrency', () => {
  test('is not current with an empty logbook', () => {
    expect(passengerCurrency([], '2026-06-30')).toEqual({
      landings: 0,
      nightLandings: 0,
      day: { current: false, validUntil: null },
      night: { current: false, validUntil: null },
    });
  });

  test('is not current with two landings', () => {
    const result = passengerCurrency([day('2026-06-01', 2)], '2026-06-30');
    expect(result.landings).toBe(2);
    expect(result.day.current).toBe(false);
  });

  test('runs 90 days from the third most recent landing', () => {
    const result = passengerCurrency(
      [
        day('2026-04-10'),
        day('2026-05-01'),
        day('2026-05-20'),
        day('2026-06-15'),
      ],
      '2026-06-30',
    );
    // The three latest landings are 15 June, 20 May and 1 May.
    expect(result.day).toEqual({ current: true, validUntil: '2026-07-30' });
  });

  test('counts several landings on one flight', () => {
    const result = passengerCurrency([day('2026-06-01', 5)], '2026-06-30');
    expect(result.day).toEqual({ current: true, validUntil: '2026-08-30' });
  });

  test('still counts a landing made exactly 90 days ago', () => {
    const entries = [day('2026-04-01', 3)];
    expect(passengerCurrency(entries, '2026-06-30').day.current).toBe(true);
    expect(passengerCurrency(entries, '2026-07-01').day.current).toBe(false);
  });

  test('ignores flights dated after today', () => {
    const result = passengerCurrency([day('2026-07-15', 3)], '2026-06-30');
    expect(result.landings).toBe(0);
  });

  test('needs a night landing for night passengers', () => {
    const result = passengerCurrency([day('2026-06-01', 3)], '2026-06-30');
    expect(result.day.current).toBe(true);
    expect(result.night).toEqual({ current: false, validUntil: null });
  });

  test('night landings count towards the three', () => {
    const result = passengerCurrency(
      [day('2026-06-01', 2), night('2026-06-10')],
      '2026-06-30',
    );
    expect(result.day).toEqual({ current: true, validUntil: '2026-08-30' });
    expect(result.night).toEqual({ current: true, validUntil: '2026-08-30' });
  });

  test('night currency ends with whichever requirement lapses first', () => {
    const result = passengerCurrency(
      [night('2026-04-20'), day('2026-06-01', 3)],
      '2026-06-30',
    );
    expect(result.day.validUntil).toBe('2026-08-30');
    expect(result.night.validUntil).toBe('2026-07-19');
  });
});
