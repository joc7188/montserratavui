import type { TrafficLight } from '../../src/lib/schema';
import { addHoursIso, fetchWithTimeout, sha256, type CollectorOutput } from './types';

const AERI_URL = 'https://aeridemontserrat.com/';

export function isAeriScheduledMaintenance(now = new Date()): boolean {
  // Official scheduled maintenance: Jan 11 – Feb 4, 2027 inclusive
  const start = new Date('2027-01-11T00:00:00+01:00');
  const end = new Date('2027-02-04T23:59:59+01:00');
  return now >= start && now <= end;
}

export function parseAeriHtml(html: string): TrafficLight {
  const match = html.match(/ESTAT DEL SERVEI[\s\S]{0,120}?<b[^>]*>([^<]+)<\/b>/i);
  if (!match) return 'UNCONFIRMED';
  const text = match[1].toLowerCase().trim();
  if (/en funcionament|obert|operatiu|open/i.test(text)) return 'OPEN';
  if (/tancat|aturat|fora de servei|closed|tancament/i.test(text)) return 'CLOSED';
  if (/vent|precauci|incid/i.test(text)) return 'CAUTION';
  return 'UNCONFIRMED';
}

export async function collectAeri(windGustKmh: number | null, now = new Date()): Promise<CollectorOutput> {
  const fetchedAt = now.toISOString();
  const alerts: CollectorOutput['alerts'] = [];

  if (isAeriScheduledMaintenance(now)) {
    return {
      snapshot: {
        source_key: 'aeri_montserrat',
        source_url: 'https://aeridemontserrat.com/horaris-i-tarifes/',
        fetched_at: fetchedAt,
        http_status: 200,
        content_hash: sha256('scheduled-maintenance-2027'),
        parse_ok: true,
      },
      alerts,
      item: {
        id: 'aeri-general',
        area: 'AERI',
        sub_key: 'general',
        state: 'CLOSED',
        source_name: 'Aeri de Montserrat',
        source_url: 'https://aeridemontserrat.com/horaris-i-tarifes/',
        verified_at: fetchedAt,
        expires_at: addHoursIso(now, 12),
        manual_override: false,
        title_ca: 'Aeri de Montserrat',
        title_es: 'Aeri de Montserrat',
        title_en: 'Aeri Cable Car',
        summary_ca: 'Tancat per parada anual de manteniment (11 gener – 4 febrer 2027). Alternativa: Cremallera.',
        summary_es: 'Cerrado por parada anual de mantenimiento (11 enero – 4 febrero 2027). Alternativa: Cremallera.',
        summary_en: 'Closed for scheduled annual maintenance (Jan 11 – Feb 4, 2027). Alternative: Rack Railway.',
        sub_indicators: [
          { label_ca: 'Manteniment anual', label_es: 'Mantenimiento anual', label_en: 'Annual maintenance', state: 'CLOSED' },
          { label_ca: 'Adaptat PMR: No', label_es: 'Adaptado PMR: No', label_en: 'Wheelchair: No', state: 'CAUTION' },
        ],
      },
    };
  }

  try {
    const res = await fetchWithTimeout(AERI_URL);
    if (!res.ok) throw new Error(`Aeri HTTP ${res.status}`);
    const html = await res.text();
    let state = parseAeriHtml(html);

    if (state === 'OPEN' && windGustKmh !== null && windGustKmh >= 55) {
      state = 'CAUTION';
      alerts.push({
        severity: 'warning',
        code: 'AERI_HIGH_WIND',
        message: `Ratxes de ${Math.round(windGustKmh)} km/h a Montserrat — revisar possible afectació a l'Aeri.`,
      });
    } else if (state === 'CLOSED') {
      alerts.push({ severity: 'warning', code: 'AERI_CLOSED', message: "Aeri de Montserrat indica servei tancat." });
    }

    const upcomingNoteCa = now < new Date('2027-01-11T00:00:00Z') ? ' Avís: parada programada 11/1–4/2/2027.' : '';
    const upcomingNoteEs = now < new Date('2027-01-11T00:00:00Z') ? ' Aviso: parada programada 11/1–4/2/2027.' : '';
    const upcomingNoteEn = now < new Date('2027-01-11T00:00:00Z') ? ' Notice: maintenance closure Jan 11–Feb 4, 2027.' : '';

    return {
      snapshot: {
        source_key: 'aeri_montserrat',
        source_url: 'https://aeridemontserrat.com/horaris-i-tarifes/',
        fetched_at: fetchedAt,
        http_status: 200,
        content_hash: sha256(state),
        parse_ok: state !== 'UNCONFIRMED',
      },
      alerts,
      item: {
        id: 'aeri-general',
        area: 'AERI',
        sub_key: 'general',
        state,
        source_name: 'Aeri de Montserrat',
        source_url: 'https://aeridemontserrat.com/horaris-i-tarifes/',
        verified_at: fetchedAt,
        expires_at: addHoursIso(now, 12),
        manual_override: false,
        title_ca: 'Aeri de Montserrat',
        title_es: 'Aeri de Montserrat',
        title_en: 'Aeri Cable Car',
        summary_ca:
          state === 'OPEN'
            ? `En funcionament segons el web oficial.${upcomingNoteCa}`
            : state === 'CAUTION'
              ? `Servei operatiu però amb ratxes fortes de vent (${Math.round(windGustKmh ?? 0)} km/h). Confirma abans de pujar.`
              : state === 'CLOSED'
                ? 'Fora de servei segons el web oficial. Alternativa: Cremallera de Montserrat.'
                : 'Sense confirmació oficial recent de l’Aeri. Consulta el web oficial.',
        summary_es:
          state === 'OPEN'
            ? `En funcionamiento según la web oficial.${upcomingNoteEs}`
            : state === 'CAUTION'
              ? `Servicio operativo pero con rachas fuertes de viento (${Math.round(windGustKmh ?? 0)} km/h). Confirma antes de subir.`
              : state === 'CLOSED'
                ? 'Fuera de servicio según la web oficial. Alternativa: Cremallera de Montserrat.'
                : 'Sin confirmación oficial reciente del Aeri. Consulta la web oficial.',
        summary_en:
          state === 'OPEN'
            ? `Operating normally per official website.${upcomingNoteEn}`
            : state === 'CAUTION'
              ? `Operating with strong wind gusts (${Math.round(windGustKmh ?? 0)} km/h). Confirm before boarding.`
              : state === 'CLOSED'
                ? 'Out of service per official website. Alternative: Montserrat Rack Railway.'
                : 'No recent official confirmation for Aeri. Check the official website.',
        sub_indicators: [
          { label_ca: 'Servei avui', label_es: 'Servicio hoy', label_en: 'Service today', state },
          { label_ca: 'Adaptat PMR: No', label_es: 'Adaptado PMR: No', label_en: 'Wheelchair: No', state: 'CAUTION' },
        ],
      },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    alerts.push({ severity: 'warning', code: 'SOURCE_DOWN', message: `Aeri collector failed: ${msg}` });
    return {
      snapshot: {
        source_key: 'aeri_montserrat',
        source_url: 'https://aeridemontserrat.com/horaris-i-tarifes/',
        fetched_at: fetchedAt,
        http_status: null,
        content_hash: null,
        parse_ok: false,
        error_message: msg,
      },
      alerts,
      item: {
        id: 'aeri-general',
        area: 'AERI',
        sub_key: 'general',
        state: 'UNCONFIRMED',
        source_name: 'Aeri de Montserrat',
        source_url: 'https://aeridemontserrat.com/horaris-i-tarifes/',
        verified_at: fetchedAt,
        expires_at: addHoursIso(now, 1),
        manual_override: false,
        title_ca: 'Aeri de Montserrat',
        title_es: 'Aeri de Montserrat',
        title_en: 'Aeri Cable Car',
        summary_ca: 'Sense confirmació oficial recent de l’Aeri. Consulta el web oficial.',
        summary_es: 'Sin confirmación oficial reciente del Aeri. Consulta la web oficial.',
        summary_en: 'No recent official confirmation for Aeri. Check the official website.',
      },
    };
  }
}
