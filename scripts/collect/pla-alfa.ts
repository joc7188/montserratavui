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

const PLA_ALFA_ARCGIS_URL =
  "https://services7.arcgis.com/ZCqVt1fRXwwK6GF4/arcgis/rest/services/Pla_Alfa_Municipal_Avui_FL_alternatiu_VW/FeatureServer/0/query?where=CODIMUNI%20IN%20(%27080692%27,%27080253%27,%27081271%27)&outFields=NOMMUNI,PERIL_M,CODIMUNI&returnGeometry=false&f=json";

export async function collectPlaAlfa(now = new Date()): Promise<PlaAlfaResult> {
  const fetchedAt = now.toISOString();
  const alerts: PlaAlfaResult['alerts'] = [];

  try {
    const res = await fetchWithTimeout(PLA_ALFA_ARCGIS_URL);
    if (!res.ok) {
      throw new Error(`Pla Alfa ArcGIS HTTP ${res.status}`);
    }

    const raw = await res.text();
    const data = JSON.parse(raw) as {
      features?: Array<{ attributes?: { NOMMUNI?: string; PERIL_M?: number; CODIMUNI?: string } }>;
      error?: { message?: string };
    };

    if (data.error) {
      throw new Error(`Pla Alfa ArcGIS error: ${data.error.message ?? 'unknown'}`);
    }

    const features = data.features ?? [];
    if (features.length === 0) {
      throw new Error('Pla Alfa ArcGIS returned 0 Montserrat municipalities');
    }

    let maxLevel = 0;
    const affectedMunis: string[] = [];

    for (const f of features) {
      const lvl = f.attributes?.PERIL_M;
      const name = f.attributes?.NOMMUNI;
      if (typeof lvl === 'number') {
        if (lvl > maxLevel) maxLevel = lvl;
        if (lvl >= 3 && name) affectedMunis.push(name);
      }
    }

    if (maxLevel >= 4) {
      alerts.push({
        severity: 'critical',
        code: 'FIRE_LEVEL_4',
        message: `Pla Alfa NIVELL ${maxLevel} actiu a Montserrat (${affectedMunis.join(', ')})! Accés al Parc Natural restringit.`,
      });
    } else if (maxLevel === 3) {
      alerts.push({
        severity: 'warning',
        code: 'FIRE_LEVEL_3',
        message: `Pla Alfa NIVELL 3 actiu a Montserrat (${affectedMunis.join(', ')}).`,
      });
    }

    return {
      level: maxLevel,
      affectedMunis,
      alerts,
      snapshot: {
        source_key: 'pla_alfa',
        source_url: 'https://interior.gencat.cat/plaalfa',
        fetched_at: fetchedAt,
        http_status: res.status,
        content_hash: sha256(raw),
        parse_ok: true,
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
