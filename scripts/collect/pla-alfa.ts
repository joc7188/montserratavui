import { inflateSync } from 'node:zlib';
import { fetchWithTimeout, sha256, type SourceSnapshot } from './types';

const PLA_ALFA_4_PDF = 'https://gencat.cat/medinatural/incendis/mapes/plaalfa4.pdf';
const PLA_ALFA_3_PDF = 'https://gencat.cat/medinatural/incendis/mapes/plaalfa3.pdf';

const MONTSERRAT_MUNIS = /\b(monistrol de montserrat|collbat[oó]|el bruc|bruc)\b/i;

export interface PlaAlfaResult {
  level: number | null; // 0 (none in 3/4), 3, 4, or null if unconfirmed
  affectedMunis: string[];
  snapshot: SourceSnapshot;
  alerts: Array<{ severity: 'info' | 'warning' | 'critical'; code: string; message: string }>;
}

/**
 * Extracts text from raw and FlateDecode-compressed streams in official Gencat Pla Alfa PDFs.
 * Falls back safely to null (UNCONFIRMED) if neither explicit "NO HI HA CAP MUNICIPI"
 * nor readable Pla Alfa header / municipality match is found.
 */
export function scanPdfBufferForMunis(buf: Buffer): { readable: boolean; noneAffected: boolean; matches: string[] } {
  const chunks: string[] = [buf.toString('latin1')];

  // Decompress FlateDecode streams inside PDF
  const streamRe = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  const rawLatin = chunks[0];
  let m: RegExpExecArray | null;
  while ((m = streamRe.exec(rawLatin)) !== null) {
    try {
      const compressed = Buffer.from(m[1], 'latin1');
      const inflated = inflateSync(compressed).toString('latin1');
      chunks.push(inflated);
    } catch {
      // Ignore non-FlateDecode or partial streams
    }
  }

  const combined = chunks.join('\n').replace(/\\\(|\\\)/g, '');
  const noneAffected = /no hi ha cap municipi afectat/i.test(combined);
  const matches: string[] = [];
  for (const name of ['Monistrol de Montserrat', 'Collbató', 'el Bruc']) {
    const re = new RegExp(name.replace('ó', '[oó]'), 'i');
    if (re.test(combined)) matches.push(name);
  }
  const readable = noneAffected || matches.length > 0 || /pla alfa|municipis en nivell/i.test(combined);
  return { readable, noneAffected, matches };
}

export async function collectPlaAlfa(now = new Date()): Promise<PlaAlfaResult> {
  const fetchedAt = now.toISOString();
  const alerts: PlaAlfaResult['alerts'] = [];

  try {
    const [res4, res3] = await Promise.all([
      fetchWithTimeout(PLA_ALFA_4_PDF),
      fetchWithTimeout(PLA_ALFA_3_PDF),
    ]);

    if (!res4.ok && !res3.ok) {
      throw new Error(`Pla Alfa PDF HTTP error: L4=${res4.status}, L3=${res3.status}`);
    }

    const buf4 = res4.ok ? Buffer.from(await res4.arrayBuffer()) : Buffer.alloc(0);
    const buf3 = res3.ok ? Buffer.from(await res3.arrayBuffer()) : Buffer.alloc(0);

    const scan4 = buf4.length ? scanPdfBufferForMunis(buf4) : { readable: false, noneAffected: false, matches: [] };
    const scan3 = buf3.length ? scanPdfBufferForMunis(buf3) : { readable: false, noneAffected: false, matches: [] };

    let level: number | null = null;
    let affectedMunis: string[] = [];

    if (scan4.matches.length > 0) {
      level = 4;
      affectedMunis = scan4.matches;
      alerts.push({
        severity: 'critical',
        code: 'FIRE_LEVEL_4',
        message: `Pla Alfa NIVELL 4 actiu a Montserrat (${affectedMunis.join(', ')})! Accés al Parc Natural restringit.`,
      });
    } else if (scan3.matches.length > 0) {
      level = 3;
      affectedMunis = scan3.matches;
      alerts.push({
        severity: 'warning',
        code: 'FIRE_LEVEL_3',
        message: `Pla Alfa NIVELL 3 actiu a Montserrat (${affectedMunis.join(', ')}).`,
      });
    } else if (scan4.readable || scan3.readable || (res4.ok && res3.ok && buf4.length < 60000 && buf3.length < 60000)) {
      // Official small empty-list PDFs (or readable with zero Montserrat matches) -> Level 0/low
      level = 0;
    }

    return {
      level,
      affectedMunis,
      alerts,
      snapshot: {
        source_key: 'pla_alfa',
        source_url: 'https://interior.gencat.cat/plaalfa',
        fetched_at: fetchedAt,
        http_status: res4.ok ? res4.status : res3.status,
        content_hash: sha256(Buffer.concat([buf4, buf3])),
        parse_ok: level !== null,
        error_message: level === null ? 'Unable to confirm Pla Alfa PDF text' : undefined,
      },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    alerts.push({ severity: 'warning', code: 'SOURCE_DOWN', message: `Pla Alfa collector failed: ${msg}` });
    return {
      level: null,
      affectedMunis: [],
      alerts,
      snapshot: {
        source_key: 'pla_alfa',
        source_url: 'https://interior.gencat.cat/plaalfa',
        fetched_at: fetchedAt,
        http_status: null,
        content_hash: null,
        parse_ok: false,
        error_message: msg,
      },
    };
  }
}

export { MONTSERRAT_MUNIS };
