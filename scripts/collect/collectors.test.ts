import { describe, it, expect } from 'vitest';
import { parseFgcPayloads } from './fgc';
import { evaluateWeatherThresholds } from './weather';
import { scanPdfBufferForMunis } from './pla-alfa';
import { parseDatex2Montserrat, isCanMacanaClosed } from './roads';
import { parseAeriHtml, isAeriScheduledMaintenance } from './aeri';

describe('FGC collector parser', () => {
  it('filters only active Montserrat TIM alerts and counts R5 delays', () => {
    const tim = {
      results: [
        { name_bu: 'Vallter', is_active: 1, level2: 'Baix', description_text: '{"ca":"Obert"}' },
        {
          name_bu: 'Cremallera de Montserrat',
          is_active: 1,
          level2: 'Alt',
          description_text: '{"ca":"Servei aturat per incidència","es":"Servicio detenido","en":"Service stopped"}',
        },
      ],
    };
    const r5 = {
      results: [
        { lin: 'R5', en_hora: 'True' },
        { lin: 'R5', en_hora: 'False' },
      ],
    };
    const parsed = parseFgcPayloads(tim, r5);
    expect(parsed.r5Running).toBe(2);
    expect(parsed.r5Delayed).toBe(1);
    expect(parsed.montserratAlerts).toHaveLength(1);
    expect(parsed.montserratAlerts[0].en).toContain('Service stopped');
  });
});

describe('Weather thresholds & Pla Alfa', () => {
  const baseWeather = {
    tempC: 12,
    windKmh: 10,
    gustKmh: 20,
    precip24hMm: 0,
    thunderstorm: false,
    provider: 'meteocat' as const,
    sourceName: 'Meteocat WN',
    sourceUrl: 'https://www.meteo.cat/observacions/xema/dades?codi=WN',
  };

  it('returns OPEN under calm conditions and Pla Alfa 0', () => {
    const res = evaluateWeatherThresholds(baseWeather, 0);
    expect(res.state).toBe('OPEN');
  });

  it('returns CAUTION on strong wind gusts >= 55 km/h', () => {
    const res = evaluateWeatherThresholds({ ...baseWeather, gustKmh: 62 }, 0);
    expect(res.state).toBe('CAUTION');
    expect(res.warningsEn[0]).toContain('62 km/h');
  });

  it('returns CLOSED when Pla Alfa is level 4', () => {
    const res = evaluateWeatherThresholds(baseWeather, 4);
    expect(res.state).toBe('CLOSED');
    expect(res.fireSub).toBe('CLOSED');
  });

  it('detects Montserrat municipalities in Pla Alfa PDF buffer', () => {
    const hit = scanPdfBufferForMunis(Buffer.from('Municipis en Nivell 4: Monistrol de Montserrat, el Bruc'));
    expect(hit.matches).toContain('Monistrol de Montserrat');
    expect(hit.matches).toContain('el Bruc');

    const empty = scanPdfBufferForMunis(Buffer.from('ACTUALMENT NO HI HA CAP MUNICIPI AFECTAT PEL PLA ALFA NIVELL 4.'));
    expect(empty.noneAffected).toBe(true);
    expect(empty.matches).toHaveLength(0);
  });
});

describe('Roads DATEX II & Can Maçana calendar', () => {
  it('extracts BP-1121 closure and ignores distant A-2 incidents', () => {
    const xml = `
      <sit:situation>
        <sit:overallSeverity>highest</sit:overallSeverity>
        <loc:roadNumber>BP-1121</loc:roadNumber>
        <sit:roadOrCarriagewayOrLaneManagementType>roadClosed</sit:roadOrCarriagewayOrLaneManagementType>
      </sit:situation>
      <sit:situation>
        <sit:overallSeverity>medium</sit:overallSeverity>
        <loc:roadNumber>A-2</loc:roadNumber>
        <loc:municipality>Zaragoza</loc:municipality>
      </sit:situation>
    `;
    const list = parseDatex2Montserrat(xml);
    expect(list).toHaveLength(1);
    expect(list[0].road).toBe('BP-1121');
    expect(list[0].severity).toBe('highest');
  });

  it('flags Can Maçana closed between Dec 22 and Jan 10', () => {
    expect(isCanMacanaClosed(new Date('2026-12-29T12:00:00Z'))).toBe(true);
    expect(isCanMacanaClosed(new Date('2027-01-15T12:00:00Z'))).toBe(false);
  });
});

describe('Aeri parser & maintenance schedule', () => {
  it('parses official Aeri HTML status cleanly', () => {
    expect(parseAeriHtml('<p>ESTAT DEL SERVEI<br><b>en funcionament</b></p>')).toBe('OPEN');
    expect(parseAeriHtml('<p>ESTAT DEL SERVEI<br><b>fora de servei</b></p>')).toBe('CLOSED');
    expect(parseAeriHtml('<p>Empty page</p>')).toBe('UNCONFIRMED');
  });

  it('detects scheduled Jan 11 – Feb 4, 2027 maintenance window', () => {
    expect(isAeriScheduledMaintenance(new Date('2027-01-20T12:00:00Z'))).toBe(true);
    expect(isAeriScheduledMaintenance(new Date('2026-12-29T12:00:00Z'))).toBe(false);
  });
});
