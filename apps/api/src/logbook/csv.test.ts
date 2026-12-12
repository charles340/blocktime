import { describe, expect, test } from 'bun:test';
import { csvCell, toCsv } from './csv';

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
