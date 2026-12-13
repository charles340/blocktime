import { describe, expect, test } from 'bun:test';
import { csvCell, parseCsv, plainCell, toCsv } from './csv';

describe('csvCell', () => {
  test('leaves plain text and numbers alone', () => {
    expect(csvCell('LDZA')).toBe('LDZA');
    expect(csvCell(3)).toBe('3');
    expect(csvCell('')).toBe('');
  });

  test('quotes text with a comma, a quote or a line break', () => {
    expect(csvCell('ILS 11, hold')).toBe('"ILS 11, hold"');
    expect(csvCell('the "long" way')).toBe('"the ""long"" way"');
    expect(csvCell('two\nlines')).toBe('"two\nlines"');
  });

  test('stops a spreadsheet reading text as a formula', () => {
    expect(csvCell('=SUM(A1:A9)')).toBe("'=SUM(A1:A9)");
    expect(csvCell('+1')).toBe("'+1");
    expect(csvCell('-go around')).toBe("'-go around");
    expect(csvCell('@home')).toBe("'@home");
    expect(csvCell('=1,2')).toBe('"\'=1,2"');
  });
});

describe('toCsv', () => {
  test('ends every row with CRLF', () => {
    expect(
      toCsv([
        ['a', 'b'],
        ['1', 2],
      ]),
    ).toBe('a,b\r\n1,2\r\n');
  });
});

describe('parseCsv', () => {
  test('reads back what toCsv writes', () => {
    const rows = [
      ['Date', 'Remarks'],
      ['2026-05-01', 'Crosswind, "gusty"\non two lines'],
      ['2026-05-02', ''],
    ];
    expect(parseCsv(toCsv(rows))).toEqual(rows);
  });

  test('takes LF line endings, a byte order mark and no final line break', () => {
    expect(parseCsv('﻿a,b\n1,2')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
  });

  test('leaves out blank lines', () => {
    expect(parseCsv('a,b\r\n\r\n1,2\r\n\r\n')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
  });

  test('keeps empty fields', () => {
    expect(parseCsv(',x,\n')).toEqual([['', 'x', '']]);
  });
});

describe('plainCell', () => {
  test('undoes the formula guard of csvCell', () => {
    for (const text of ['=1+1', '-ve', '+1', '@home']) {
      expect(plainCell(parseCsv(toCsv([[text]]))[0]![0]!)).toBe(text);
    }
  });

  test('keeps an apostrophe that was typed', () => {
    expect(plainCell("'s Hertogenbosch")).toBe("'s Hertogenbosch");
  });
});
