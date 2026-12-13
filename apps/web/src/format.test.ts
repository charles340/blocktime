import { describe, expect, test } from 'bun:test';
import {
  fitToBlock,
  formatCeiling,
  formatDuration,
  formatPressure,
  formatUtcDate,
  formatUtcTime,
  formatVisibility,
  formatWind,
  parseDuration,
} from './format';

describe('formatDuration', () => {
  test('EASA shows hours and minutes', () => {
    expect(formatDuration(0, 'easa')).toBe('0:00');
    expect(formatDuration(5, 'easa')).toBe('0:05');
    expect(formatDuration(70, 'easa')).toBe('1:10');
    expect(formatDuration(6000, 'easa')).toBe('100:00');
  });

  test('FAA shows hours and tenths', () => {
    expect(formatDuration(0, 'faa')).toBe('0.0');
    expect(formatDuration(6, 'faa')).toBe('0.1');
    expect(formatDuration(70, 'faa')).toBe('1.2');
    expect(formatDuration(90, 'faa')).toBe('1.5');
    expect(formatDuration(6000, 'faa')).toBe('100.0');
  });

  test('FAA rounds half a tenth up', () => {
    expect(formatDuration(9, 'faa')).toBe('0.2');
    expect(formatDuration(57, 'faa')).toBe('1.0');
  });
});

describe('parseDuration', () => {
  test('reads hours and minutes', () => {
    expect(parseDuration('1:30')).toBe(90);
    expect(parseDuration('0:05')).toBe(5);
    expect(parseDuration(' 12:00 ')).toBe(720);
  });

  test('reads decimal hours with a point or a comma', () => {
    expect(parseDuration('1.5')).toBe(90);
    expect(parseDuration('1,5')).toBe(90);
    expect(parseDuration('0.1')).toBe(6);
    expect(parseDuration('1.25')).toBe(75);
  });

  test('takes a number on its own as hours', () => {
    expect(parseDuration('2')).toBe(120);
  });

  test('takes empty input as zero', () => {
    expect(parseDuration('')).toBe(0);
    expect(parseDuration('   ')).toBe(0);
  });

  test('rejects anything else', () => {
    expect(parseDuration('1:60')).toBeNull();
    expect(parseDuration('1:5')).toBeNull();
    expect(parseDuration('-1')).toBeNull();
    expect(parseDuration('1h30')).toBeNull();
    expect(parseDuration('abc')).toBeNull();
  });

  test('gives back what formatDuration printed', () => {
    expect(parseDuration(formatDuration(135, 'easa'))).toBe(135);
    expect(parseDuration(formatDuration(138, 'faa'))).toBe(138);
  });
});

describe('formatPressure', () => {
  test('uses hectopascals under EASA and inches of mercury under FAA', () => {
    expect(formatPressure(1013.25, 'easa')).toBe('1013 hPa');
    expect(formatPressure(1013.25, 'faa')).toBe('29.92 inHg');
    expect(formatPressure(998, 'faa')).toBe('29.47 inHg');
  });
});

describe('formatVisibility', () => {
  test('FAA keeps statute miles', () => {
    expect(formatVisibility({ sm: 10, orMore: true }, 'faa')).toBe('10+ SM');
    expect(formatVisibility({ sm: 3, orMore: false }, 'faa')).toBe('3 SM');
    expect(formatVisibility({ sm: 0.5, orMore: false }, 'faa')).toBe('0.5 SM');
  });

  test('EASA shows metres below 5 km and kilometres above', () => {
    expect(formatVisibility({ sm: 0.5, orMore: false }, 'easa')).toBe('800 m');
    expect(formatVisibility({ sm: 1.86, orMore: false }, 'easa')).toBe(
      '3000 m',
    );
    expect(formatVisibility({ sm: 5, orMore: false }, 'easa')).toBe('8 km');
  });

  test('EASA tops out at 10 km or more', () => {
    expect(formatVisibility({ sm: 6, orMore: true }, 'easa')).toBe(
      '10 km or more',
    );
    expect(formatVisibility({ sm: 10, orMore: true }, 'easa')).toBe(
      '10 km or more',
    );
  });
});

describe('UTC dates', () => {
  test('keep the UTC day and time whatever the offset in the input', () => {
    expect(formatUtcDate('2026-05-01T23:30:00.000Z')).toBe('2026-05-01');
    expect(formatUtcTime('2026-05-01T23:30:00.000Z')).toBe('23:30');
    expect(formatUtcDate('2026-05-02T00:30:00+02:00')).toBe('2026-05-01');
    expect(formatUtcTime('2026-05-02T00:30:00+02:00')).toBe('22:30');
  });
});

describe('formatWind', () => {
  const wind = {
    directionDeg: 270,
    variable: false,
    speedKt: 12,
    gustKt: null,
  };

  test('gives direction and speed', () => {
    expect(formatWind(wind)).toBe('270° 12 kt');
    expect(formatWind({ ...wind, directionDeg: 40 })).toBe('040° 12 kt');
  });

  test('adds gusts', () => {
    expect(formatWind({ ...wind, gustKt: 25 })).toBe('270° 12 kt, gusting 25');
  });

  test('says calm when there is no wind', () => {
    expect(formatWind({ ...wind, directionDeg: 0, speedKt: 0 })).toBe('Calm');
  });

  test('says variable for a VRB direction', () => {
    expect(
      formatWind({ ...wind, directionDeg: null, variable: true, speedKt: 3 }),
    ).toBe('Variable 3 kt');
  });

  test('says so when the wind is not reported', () => {
    expect(formatWind({ ...wind, speedKt: null })).toBe('Wind not reported');
  });
});

describe('formatCeiling', () => {
  test('names the height or says there is none', () => {
    expect(formatCeiling(3500)).toBe('Ceiling 3500 ft');
    expect(formatCeiling(null)).toBe('No ceiling');
  });
});

describe('fitToBlock', () => {
  test('cuts a time in tenths back to the block time it rounds above', () => {
    // A 70 minute flight shows as 1.2 hours, and 1.2 hours is 72 minutes.
    expect(fitToBlock(parseDuration('1.2')!, 70)).toBe(70);
  });

  test('leaves times within the block time alone', () => {
    expect(fitToBlock(30, 70)).toBe(30);
    expect(fitToBlock(70, 70)).toBe(70);
  });

  test('leaves a time well over the block time for the server to refuse', () => {
    expect(fitToBlock(90, 70)).toBe(90);
  });
});
