import type { TrafficLight } from '../../src/lib/schema';
import { addHoursIso, fetchWithTimeout, getMadridDateParts, sha256, type CollectorOutput } from './types';

const DGT_DATEX2_URL = 'https://nap.dgt.es/datex2/v3/dgt/SituationPublication/datex2_v37.xml';

export interface RoadIncident {
  road: string;
  severity: string;
  summary: string;
}

export function isCanMacanaClosed(now = new Date()): boolean {
  const { month, day } = getMadridDateParts(now);
  // Official winter closure: Dec 22 – Jan 10
  return (month === 12 && day >= 22) || (month === 1 && day <= 10);
}

export function parseDatex2Montserrat(xml: string): RoadIncident[] {
  const incidents: RoadIncident[] = [];
  const situations = xml.split(/<sit:situation[\s>]/i).slice(1);

  for (const block of situations) {
    const roadMatch = block.match(/<loc:roadNumber>([^<]+)<\/loc:roadNumber>/i);
    if (!roadMatch) continue;
    const road = roadMatch[1].trim().toUpperCase();
    if (!['BP-1121', 'BP-1103', 'C-55', 'A-2'].includes(road)) continue;

    // For C-55 and A-2, filter to Montserrat corridor (Barcelona province / local towns)
    if (road === 'C-55' || road === 'A-2') {
      if (!/monistrol|abrera|olesa|esparreguera|collbat|bruc|castellbell|montserrat/i.test(block)) {
        continue;
      }
    }

    const sevMatch = block.match(/<sit:overallSeverity>([^<]+)<\/sit:overallSeverity>/i);
    const typeMatch =
      block.match(/<sit:roadOrCarriagewayOrLaneManagementType>([^<]+)<\/sit:roadOrCarriagewayOrLaneManagementType>/i) ||
      block.match(/<sit:constructionWorkType>([^<]+)<\/sit:constructionWorkType>/i) ||
      block.match(/<sit:obstructionType>([^<]+)<\/sit:obstructionType>/i);

    incidents.push({
      road,
      severity: (sevMatch?.[1] ?? 'medium').toLowerCase(),
      summary: typeMatch?.[1] ?? 'incident',
    });
  }

  return incidents;
}

export async function collectRoads(now = new Date()): Promise<CollectorOutput> {
  const fetchedAt = now.toISOString();
  const alerts: CollectorOutput['alerts'] = [];
  const canMacanaClosed = isCanMacanaClosed(now);

  try {
    const res = await fetchWithTimeout(DGT_DATEX2_URL, {}, 15000);
    if (!res.ok) throw new Error(`DGT DATEX2 HTTP ${res.status}`);
    const xml = await res.text();
    const incidents = parseDatex2Montserrat(xml);

    const hasClosure = incidents.some(
      (i) => i.severity === 'highest' || /roadclosed|closed/i.test(i.summary)
    );
    const accessRoadsIncident = incidents.filter((i) => i.road === 'BP-1121' || i.road === 'BP-1103');

    // Note: slope stabilization works on BP-1121 & BP-1103 announced autumn 2026 – spring 2027
    const inSlopeWorksWindow = now < new Date('2027-05-01T00:00:00Z');

    let state: TrafficLight = 'OPEN';
    let roadsSub: TrafficLight = 'OPEN';

    if (hasClosure) {
      state = 'CLOSED';
      roadsSub = 'CLOSED';
      alerts.push({
        severity: 'critical',
        code: 'ROAD_CLOSED',
        message: `Tall de carretera detectat a l'entorn de Montserrat: ${incidents.map((i) => i.road).join(', ')}`,
      });
    } else if (incidents.length > 0 || inSlopeWorksWindow) {
      state = 'CAUTION';
      roadsSub = 'CAUTION';
    }

    const incList = [...new Set(incidents.map((i) => i.road))].join(', ');
    const summaryCa = hasClosure
      ? `Tall o incidència greu detectada (${incList}). Recomanat pujar en FGC R5 + Cremallera.`
      : accessRoadsIncident.length > 0
        ? `Incidències actives a ${incList}. Pàrquing Monistrol-Vila gratuït.`
        : inSlopeWorksWindow
          ? `Obres de consolidació de talussos a BP-1121/BP-1103${incList ? ` i avisos a ${incList}` : ''}. Pàrquing Monistrol-Vila gratuït.`
          : 'Accessos BP-1121 i BP-1103 sense incidències destacades al feed viari.';

    const summaryEs = hasClosure
      ? `Corte o incidencia grave detectada (${incList}). Recomendado subir en FGC R5 + Cremallera.`
      : accessRoadsIncident.length > 0
        ? `Incidencias activas en ${incList}. Parking Monistrol-Vila gratuito.`
        : inSlopeWorksWindow
          ? `Obras de consolidación de taludes en BP-1121/BP-1103${incList ? ` y avisos en ${incList}` : ''}. Parking Monistrol-Vila gratuito.`
          : 'Accesos BP-1121 y BP-1103 sin incidencias destacadas en el feed viario.';

    const summaryEn = hasClosure
      ? `Road closure or major incident detected (${incList}). Take FGC R5 + Rack Railway instead.`
      : accessRoadsIncident.length > 0
        ? `Active incidents on ${incList}. Free parking at Monistrol-Vila.`
        : inSlopeWorksWindow
          ? `Slope stabilization works on BP-1121/BP-1103${incList ? ` and notices on ${incList}` : ''}. Free parking at Monistrol-Vila.`
          : 'No major incidents reported on BP-1121 or BP-1103 access roads.';

    return {
      snapshot: {
        source_key: 'dgt_datex2_sct',
        source_url: 'https://transit.gencat.cat/',
        fetched_at: fetchedAt,
        http_status: 200,
        content_hash: sha256(JSON.stringify(incidents)),
        parse_ok: true,
      },
      alerts,
      item: {
        id: 'roads-general',
        area: 'ROADS',
        sub_key: 'BP-1121',
        state,
        source_name: 'Trànsit / DGT DATEX II',
        source_url: 'https://transit.gencat.cat/',
        verified_at: fetchedAt,
        expires_at: addHoursIso(now, 3),
        manual_override: false,
        title_ca: 'Carreteres i Pàrquings',
        title_es: 'Carreteras y Parkings',
        title_en: 'Roads & Parking',
        summary_ca: summaryCa,
        summary_es: summaryEs,
        summary_en: summaryEn,
        sub_indicators: [
          {
            label_ca: 'BP-1121 / BP-1103',
            label_es: 'BP-1121 / BP-1103',
            label_en: 'BP-1121 / BP-1103',
            state: roadsSub,
          },
          {
            label_ca: canMacanaClosed ? 'Can Maçana (tancat 22/12–10/1)' : 'Can Maçana (100 places · 6 €)',
            label_es: canMacanaClosed ? 'Can Maçana (cerrado 22/12–10/1)' : 'Can Maçana (100 plazas · 6 €)',
            label_en: canMacanaClosed ? 'Can Maçana (closed 22/12–10/1)' : 'Can Maçana (100 spots · €6)',
            state: canMacanaClosed ? 'CLOSED' : 'OPEN',
          },
        ],
      },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    alerts.push({ severity: 'warning', code: 'SOURCE_DOWN', message: `Roads collector failed: ${msg}` });
    return {
      snapshot: {
        source_key: 'dgt_datex2_sct',
        source_url: 'https://transit.gencat.cat/',
        fetched_at: fetchedAt,
        http_status: null,
        content_hash: null,
        parse_ok: false,
        error_message: msg,
      },
      alerts,
      item: {
        id: 'roads-general',
        area: 'ROADS',
        sub_key: 'BP-1121',
        state: 'UNCONFIRMED',
        source_name: 'Servei Català de Trànsit',
        source_url: 'https://transit.gencat.cat/',
        verified_at: fetchedAt,
        expires_at: addHoursIso(now, 1),
        manual_override: false,
        title_ca: 'Carreteres i Pàrquings',
        title_es: 'Carreteras y Parkings',
        title_en: 'Roads & Parking',
        summary_ca: 'Sense confirmació recent del trànsit. Consulta el mapa oficial de Trànsit.',
        summary_es: 'Sin confirmación reciente del tráfico. Consulta el mapa oficial de Trànsit.',
        summary_en: 'No recent road traffic confirmation. Check the official Trànsit map.',
      },
    };
  }
}
