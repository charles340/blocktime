import { describe, expect, test } from 'bun:test';
import {
  alongRoute,
  isNightLanding,
  nightMinutes,
  solarDate,
  sunAltitude,
  sunTimes,
  type Position,
} from './night';

const BOSTON: Position = { lat: 42.3601, lon: -71.0589 };
const LONDON: Position = { lat: 51.5074, lon: -0.1278 };
const ZAGREB: Position = { lat: 45.7373, lon: 16.0635 };
const SPLIT: Position = { lat: 43.5383, lon: 16.2982 };

/** UTC minute of the day when the sun crosses `altitude`, going down or up. */
function crossing(
  day: string,
  where: Position,
  altitude: number,
  direction: 'down' | 'up',
) {
  const start = new Date(`${day}T00:00:00Z`).getTime();
  for (let minute = 0; minute < 24 * 60; minute++) {
    const before = sunAltitude(new Date(start + minute * 60_000), where);
    const after = sunAltitude(new Date(start + (minute + 1) * 60_000), where);
    if (
      direction === 'down'
        ? before >= altitude && after < altitude
        : before < altitude && after >= altitude
    ) {
      return minute;
    }
  }
  throw new Error('no crossing');
}

const at = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h! * 60 + m!;
};

describe('sunAltitude', () => {
  // Published times, rounded to the minute, in UTC.
  test('London sunrise and sunset at the December solstice', () => {
    const rise = crossing('2026-12-21', LONDON, -0.833, 'up');
    const set = crossing('2026-12-21', LONDON, -0.833, 'down');
    expect(Math.abs(rise - at('08:04'))).toBeLessThanOrEqual(2);
    expect(Math.abs(set - at('15:54'))).toBeLessThanOrEqual(2);
  });

  test('Boston sunset and end of civil twilight in June', () => {
    // 20:25 and 20:59 EDT on 21 June, after midnight UTC.
    const set = crossing('2026-06-22', BOSTON, -0.833, 'down');
    const dusk = crossing('2026-06-22', BOSTON, -6, 'down');
    expect(Math.abs(set - at('00:25'))).toBeLessThanOrEqual(2);
    expect(Math.abs(dusk - at('00:59'))).toBeLessThanOrEqual(2);
  });

  test('the sun is overhead at the equator at noon on an equinox', () => {
    // The March 2026 equinox is at 14:46 UTC. At 43.5 W the sun crosses the
    // meridian at about 15:02 UTC, as the equation of time is -7.5 minutes.
    const altitude = sunAltitude(new Date('2026-03-20T15:02:00Z'), {
      lat: 0,
      lon: -43.5,
    });
    expect(altitude).toBeGreaterThan(89.5);
  });
});

describe('alongRoute', () => {
  test('starts and ends at the airports', () => {
    const start = alongRoute(ZAGREB, SPLIT, 0);
    const end = alongRoute(ZAGREB, SPLIT, 1);
    expect(start.lat).toBeCloseTo(ZAGREB.lat, 6);
    expect(start.lon).toBeCloseTo(ZAGREB.lon, 6);
    expect(end.lat).toBeCloseTo(SPLIT.lat, 6);
    expect(end.lon).toBeCloseTo(SPLIT.lon, 6);
  });

  test('goes over the pole between two points on opposite meridians', () => {
    const middle = alongRoute({ lat: 60, lon: 0 }, { lat: 60, lon: 180 }, 0.5);
    expect(middle.lat).toBeCloseTo(90, 6);
  });

  test('a flight that returns to the same place stays there', () => {
    expect(alongRoute(ZAGREB, ZAGREB, 0.4)).toEqual(ZAGREB);
  });
});

describe('nightMinutes', () => {
  test('a midday flight has none', () => {
    expect(
      nightMinutes({
        from: ZAGREB,
        to: SPLIT,
        offBlock: new Date('2026-06-21T10:00:00Z'),
        onBlock: new Date('2026-06-21T11:00:00Z'),
      }),
    ).toBe(0);
  });

  test('a flight in the middle of the night is all night', () => {
    expect(
      nightMinutes({
        from: ZAGREB,
        to: SPLIT,
        offBlock: new Date('2026-12-21T23:00:00Z'),
        onBlock: new Date('2026-12-22T00:10:00Z'),
      }),
    ).toBe(70);
  });

  test('a local flight across dusk counts from the end of civil twilight', () => {
    // Civil twilight at Boston ends about 00:59 UTC on 22 June.
    const night = nightMinutes({
      from: BOSTON,
      to: BOSTON,
      offBlock: new Date('2026-06-22T00:30:00Z'),
      onBlock: new Date('2026-06-22T01:30:00Z'),
    });
    expect(Math.abs(night - 31)).toBeLessThanOrEqual(2);
  });
});

describe('isNightLanding', () => {
  // Boston, 22 June UTC: sunset 00:25, end of civil twilight 00:59.
  const landing = (time: string) => new Date(`2026-06-22T${time}:00Z`);

  test('before the end of civil twilight it is a day landing', () => {
    expect(isNightLanding('easa', landing('00:40'), BOSTON)).toBe(false);
    expect(isNightLanding('faa', landing('00:40'), BOSTON)).toBe(false);
  });

  test('between civil dusk and an hour after sunset it counts only for EASA', () => {
    expect(isNightLanding('easa', landing('01:15'), BOSTON)).toBe(true);
    expect(isNightLanding('faa', landing('01:15'), BOSTON)).toBe(false);
  });

  test('more than an hour after sunset it counts for both', () => {
    expect(isNightLanding('easa', landing('01:40'), BOSTON)).toBe(true);
    expect(isNightLanding('faa', landing('01:40'), BOSTON)).toBe(true);
  });

  test('in the last hour before sunrise it is not a FAA night landing', () => {
    // Sunrise in Boston on 22 June is about 09:07 UTC.
    expect(isNightLanding('faa', landing('08:30'), BOSTON)).toBe(false);
    expect(isNightLanding('faa', landing('07:30'), BOSTON)).toBe(true);
  });
});

describe('sunTimes', () => {
  const time = (date: Date | null) => date?.toISOString().slice(0, 16);

  test('London at the December solstice', () => {
    const sun = sunTimes('2026-12-21', LONDON);
    // Published: sunrise 08:04, sunset 15:54 UTC.
    expect(
      Math.abs(sun.sunrise!.getTime() - Date.parse('2026-12-21T08:04Z')),
    ).toBeLessThanOrEqual(2 * 60_000);
    expect(
      Math.abs(sun.sunset!.getTime() - Date.parse('2026-12-21T15:54Z')),
    ).toBeLessThanOrEqual(2 * 60_000);
    expect(sun.civilDawn! < sun.sunrise!).toBe(true);
    expect(sun.civilDusk! > sun.sunset!).toBe(true);
  });

  test('keeps the evening of a place west of Greenwich on its own date', () => {
    // 21 June in Boston: sunset and dusk come after midnight UTC.
    const sun = sunTimes('2026-06-21', BOSTON);
    expect(time(sun.sunset)?.slice(0, 10)).toBe('2026-06-22');
    expect(
      Math.abs(sun.sunset!.getTime() - Date.parse('2026-06-22T00:25Z')),
    ).toBeLessThanOrEqual(2 * 60_000);
    expect(
      Math.abs(sun.civilDusk!.getTime() - Date.parse('2026-06-22T00:59Z')),
    ).toBeLessThanOrEqual(2 * 60_000);
    expect(time(sun.sunrise)?.slice(0, 10)).toBe('2026-06-21');
  });

  test('gives null for what the sun does not do near the poles', () => {
    const tromso = { lat: 69.65, lon: 18.96 };
    // Polar night: no sunrise, but the sun comes within 6 degrees at noon.
    const winter = sunTimes('2026-12-21', tromso);
    expect(winter.sunrise).toBeNull();
    expect(winter.sunset).toBeNull();
    expect(winter.civilDawn).not.toBeNull();
    // Midnight sun: it does not set at all.
    const summer = sunTimes('2026-06-21', tromso);
    expect(summer).toEqual({
      civilDawn: null,
      sunrise: null,
      sunset: null,
      civilDusk: null,
    });
  });

  test('times are whole minutes', () => {
    const sun = sunTimes('2026-12-12', ZAGREB);
    for (const value of Object.values(sun)) {
      expect(value!.getTime() % 60_000).toBe(0);
    }
  });
});

describe('solarDate', () => {
  test('is the UTC date shifted by longitude', () => {
    const at = new Date('2026-06-22T02:00:00Z');
    expect(solarDate(at, BOSTON)).toBe('2026-06-21');
    expect(solarDate(at, ZAGREB)).toBe('2026-06-22');
  });
});
