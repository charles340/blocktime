import { describe, expect, test } from 'bun:test';
import { addDays, currencyGroup, passengerCurrency } from './currency';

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

describe('currencyGroup', () => {
  test('EASA keeps each class rating apart', () => {
    expect(currencyGroup('easa', 'sep')).toBe('sep');
    expect(currencyGroup('easa', 'set')).toBe('set');
  });

  test('FAA groups by category and class', () => {
    expect(currencyGroup('faa', 'sep')).toBe('asel');
    expect(currencyGroup('faa', 'set')).toBe('asel');
    expect(currencyGroup('faa', 'mep')).toBe('amel');
    expect(currencyGroup('faa', 'tmg')).toBe('glider');
  });
});

describe('passengerCurrency under either ruleset', () => {
  test.each(['easa', 'faa'] as const)(
    '%s: is not current with an empty logbook',
    (ruleset) => {
      expect(passengerCurrency([], '2026-06-30', ruleset)).toEqual({
        landings: 0,
        nightLandings: 0,
        day: { current: false, validUntil: null },
        night: { current: false, validUntil: null },
      });
    },
  );

  test.each(['easa', 'faa'] as const)(
    '%s: is not current with two landings',
    (ruleset) => {
      const result = passengerCurrency(
        [day('2026-06-01', 2)],
        '2026-06-30',
        ruleset,
      );
      expect(result.landings).toBe(2);
      expect(result.day.current).toBe(false);
    },
  );

  test.each(['easa', 'faa'] as const)(
    '%s: runs 90 days from the third most recent landing',
    (ruleset) => {
      const result = passengerCurrency(
        [
          day('2026-04-10'),
          day('2026-05-01'),
          day('2026-05-20'),
          day('2026-06-15'),
        ],
        '2026-06-30',
        ruleset,
      );
      // The three latest landings are 15 June, 20 May and 1 May.
      expect(result.day).toEqual({ current: true, validUntil: '2026-07-30' });
    },
  );

  test('counts several landings on one flight', () => {
    const result = passengerCurrency(
      [day('2026-06-01', 5)],
      '2026-06-30',
      'easa',
    );
    expect(result.day).toEqual({ current: true, validUntil: '2026-08-30' });
  });

  test('still counts a landing made exactly 90 days ago', () => {
    const entries = [day('2026-04-01', 3)];
    expect(passengerCurrency(entries, '2026-06-30', 'faa').day.current).toBe(
      true,
    );
    expect(passengerCurrency(entries, '2026-07-01', 'faa').day.current).toBe(
      false,
    );
  });

  test('ignores flights dated after today', () => {
    const result = passengerCurrency(
      [day('2026-07-15', 3)],
      '2026-06-30',
      'easa',
    );
    expect(result.landings).toBe(0);
  });

  test('night landings count towards the three', () => {
    const entries = [day('2026-06-01', 2), night('2026-06-10')];
    for (const ruleset of ['easa', 'faa'] as const) {
      const result = passengerCurrency(entries, '2026-06-30', ruleset);
      expect(result.day).toEqual({ current: true, validUntil: '2026-08-30' });
    }
  });
});

describe('night passengers under EASA rules', () => {
  test('need one night landing', () => {
    const none = passengerCurrency(
      [day('2026-06-01', 3)],
      '2026-06-30',
      'easa',
    );
    expect(none.night).toEqual({ current: false, validUntil: null });

    const one = passengerCurrency(
      [day('2026-06-01', 2), night('2026-06-10')],
      '2026-06-30',
      'easa',
    );
    expect(one.night).toEqual({ current: true, validUntil: '2026-08-30' });
  });

  test('currency ends with whichever requirement lapses first', () => {
    const result = passengerCurrency(
      [night('2026-04-20'), day('2026-06-01', 3)],
      '2026-06-30',
      'easa',
    );
    expect(result.day.validUntil).toBe('2026-08-30');
    expect(result.night.validUntil).toBe('2026-07-19');
  });
});

describe('night passengers under FAA rules', () => {
  test('need three night landings', () => {
    const two = passengerCurrency(
      [day('2026-06-01', 3), night('2026-06-10', 2)],
      '2026-06-30',
      'faa',
    );
    expect(two.day.current).toBe(true);
    expect(two.night).toEqual({ current: false, validUntil: null });

    const three = passengerCurrency(
      [day('2026-06-01', 3), night('2026-06-10', 3)],
      '2026-06-30',
      'faa',
    );
    expect(three.night).toEqual({ current: true, validUntil: '2026-09-08' });
  });

  test('currency runs from the third most recent night landing', () => {
    const result = passengerCurrency(
      [night('2026-04-15'), night('2026-05-10'), night('2026-06-20', 2)],
      '2026-06-30',
      'faa',
    );
    // The three latest night landings are two on 20 June and one on 10 May.
    expect(result.night).toEqual({ current: true, validUntil: '2026-08-08' });
    // By day, the same three landings are what counts.
    expect(result.day.validUntil).toBe('2026-08-08');
  });
});
