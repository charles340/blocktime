import { describe, expect, test } from 'bun:test';
import { ceilingFt, flightCategory } from './category';

describe('ceilingFt', () => {
  test('ignores few and scattered layers', () => {
    expect(
      ceilingFt([
        { cover: 'FEW', baseFt: 800 },
        { cover: 'SCT', baseFt: 1500 },
        { cover: 'BKN', baseFt: 4000 },
        { cover: 'OVC', baseFt: 9000 },
      ]),
    ).toBe(4000);
  });

  test('uses vertical visibility when the sky is obscured', () => {
    expect(ceilingFt([{ cover: 'OVX', baseFt: 100 }])).toBe(100);
  });

  test('is null with no broken or overcast layer', () => {
    expect(ceilingFt([])).toBeNull();
    expect(ceilingFt([{ cover: 'SCT', baseFt: 2500 }])).toBeNull();
  });
});

describe('flightCategory', () => {
  test.each([
    [null, 10, 'VFR'],
    [3100, 6, 'VFR'],
    [3000, 10, 'MVFR'],
    [1000, 10, 'MVFR'],
    [999, 10, 'IFR'],
    [500, 10, 'IFR'],
    [499, 10, 'LIFR'],
    [null, 5, 'MVFR'],
    [null, 3, 'MVFR'],
    [null, 2.99, 'IFR'],
    [null, 1, 'IFR'],
    [null, 0.75, 'LIFR'],
  ] as const)('ceiling %p ft, visibility %p SM is %s', (ceiling, vis, want) => {
    expect(flightCategory(ceiling, vis)).toBe(want);
  });

  test('takes the worse of ceiling and visibility', () => {
    expect(flightCategory(400, 10)).toBe('LIFR');
    expect(flightCategory(5000, 2)).toBe('IFR');
    expect(flightCategory(1200, 0.5)).toBe('LIFR');
  });
});
