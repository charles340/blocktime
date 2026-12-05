import { describe, expect, test } from 'bun:test';
import { metarFixtures, tafFixtures } from './fixtures';
import { parseVisibility, toMetar, toStation, toTaf } from './report';
import { UpstreamMetar, UpstreamTaf } from './upstream';

const metar = (id: keyof typeof metarFixtures) =>
  toMetar(UpstreamMetar.parse(metarFixtures[id]));

describe('parseVisibility', () => {
  test('reads numbers and lower bounds', () => {
    expect(parseVisibility(2.5)).toEqual({ sm: 2.5, orMore: false });
    expect(parseVisibility('10+')).toEqual({ sm: 10, orMore: true });
  });

  test('is null when the group is absent', () => {
    expect(parseVisibility('')).toBeNull();
    expect(parseVisibility(undefined)).toBeNull();
  });
});

describe('toMetar', () => {
  test('decodes a gusty VFR observation', () => {
    expect(metar('KBOS')).toEqual({
      raw: 'METAR KBOS 051854Z 28010G17KT 10SM FEW035 17/11 A2980 RMK AO2 SLP092 T01670106 $',
      observedAt: '2026-12-05T18:54:00.000Z',
      wind: { directionDeg: 280, variable: false, speedKt: 10, gustKt: 17 },
      visibility: { sm: 10, orMore: true },
      weather: null,
      clouds: [{ cover: 'FEW', baseFt: 3500 }],
      ceilingFt: null,
      flightCategory: 'VFR',
      temperatureC: 16.7,
      dewpointC: 10.6,
      altimeterHpa: 1009.2,
    });
  });

  test('handles CAVOK, which has no cloud layers', () => {
    const report = metar('LDSP');
    expect(report.clouds).toEqual([]);
    expect(report.flightCategory).toBe('VFR');
  });

  test('takes the ceiling from vertical visibility in fog', () => {
    const report = metar('LEMD');
    expect(report.weather).toBe('FG');
    expect(report.ceilingFt).toBe(100);
    expect(report.flightCategory).toBe('LIFR');
  });

  test('marks variable wind', () => {
    expect(metar('EGLL').wind).toEqual({
      directionDeg: null,
      variable: true,
      speedKt: 1,
      gustKt: null,
    });
  });

  test('agrees with the category the source reports', () => {
    for (const [id, fixture] of Object.entries(metarFixtures)) {
      const report = metar(id as keyof typeof metarFixtures);
      expect(report.flightCategory).toBe(
        fixture.fltCat as typeof report.flightCategory,
      );
    }
  });
});

describe('toTaf', () => {
  const taf = toTaf(UpstreamTaf.parse(tafFixtures.LDZA));

  test('keeps the raw text and validity', () => {
    expect(taf.raw).toStartWith('TAF LDZA 051725Z 0518/0618');
    expect(taf.issuedAt).toBe('2026-12-05T17:25:00.000Z');
    expect(taf.validFrom).toBe('2026-12-05T18:00:00.000Z');
    expect(taf.validTo).toBe('2026-12-06T18:00:00.000Z');
  });

  test('decodes each period', () => {
    expect(
      taf.periods.map((p) => [
        p.change,
        p.probability,
        p.ceilingFt,
        p.flightCategory,
      ]),
    ).toEqual([
      [null, null, 1200, 'MVFR'],
      ['TEMPO', 40, 1800, 'MVFR'],
      ['BECMG', null, 2000, 'MVFR'],
    ]);
  });

  test('a period with only clouds has no visibility of its own', () => {
    expect(taf.periods[1]?.visibility).toBeNull();
    expect(taf.periods[1]?.wind.speedKt).toBeNull();
  });
});

describe('toStation', () => {
  test('falls back to nulls when nothing is known', () => {
    expect(toStation('ZZZZ', null)).toEqual({
      icao: 'ZZZZ',
      name: null,
      latitude: null,
      longitude: null,
      elevationM: null,
    });
  });
});
