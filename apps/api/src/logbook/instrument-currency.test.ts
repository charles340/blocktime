import { describe, expect, test } from 'bun:test';
import { instrumentCurrency } from './instrument-currency';

const flight = (date: string, approaches: number, holds = 0) => ({
  date,
  approaches,
  holds,
});

describe('FAA instrument currency', () => {
  const march = [flight('2026-03-10', 4, 1), flight('2026-03-24', 2)];

  test('runs to the end of the sixth month after it was met', () => {
    expect(instrumentCurrency(march, '2026-06-15')).toEqual({
      since: '2025-12-01',
      approaches: 6,
      holds: 1,
      current: true,
      validUntil: '2026-09-30',
      regainBy: '2027-03-31',
    });
    expect(instrumentCurrency(march, '2026-09-30').current).toBe(true);
  });

  test('lapses the month after, and can be regained for six months', () => {
    const october = instrumentCurrency(march, '2026-10-01');
    expect(october).toMatchObject({
      since: '2026-04-01',
      approaches: 0,
      holds: 0,
      current: false,
      validUntil: '2026-09-30',
      regainBy: '2027-03-31',
    });
  });

  test('counts experience flown earlier this month', () => {
    const result = instrumentCurrency(march, '2026-03-24');
    expect(result.current).toBe(true);
    expect(result.validUntil).toBe('2026-09-30');
  });

  test('counts from the latest month that still makes six', () => {
    // Three in January, three and a hold in March. Walking back from March
    // the sixth approach is in January, so currency ends six months after.
    const spread = [flight('2026-01-15', 3), flight('2026-03-20', 3, 1)];
    expect(instrumentCurrency(spread, '2026-04-01').validUntil).toBe(
      '2026-07-31',
    );
    // Three more in May make six with those from March.
    const more = [...spread, flight('2026-05-05', 3)];
    expect(instrumentCurrency(more, '2026-05-06').validUntil).toBe(
      '2026-09-30',
    );
  });

  test('needs a hold as well as six approaches', () => {
    const result = instrumentCurrency([flight('2026-03-10', 8)], '2026-04-01');
    expect(result).toMatchObject({
      approaches: 8,
      holds: 0,
      current: false,
      validUntil: null,
      regainBy: null,
    });
  });

  test('ignores flights dated after today', () => {
    const result = instrumentCurrency(march, '2026-03-20');
    expect(result.approaches).toBe(4);
    expect(result.current).toBe(false);
  });

  test('crosses a year end', () => {
    const december = [flight('2025-12-31', 6, 2)];
    expect(instrumentCurrency(december, '2026-01-02')).toMatchObject({
      since: '2025-07-01',
      current: true,
      validUntil: '2026-06-30',
      regainBy: '2026-12-31',
    });
  });
});
