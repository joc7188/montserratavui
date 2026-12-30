import type { TrafficLight } from '../../src/lib/schema';
import { addHoursIso, fetchWithTimeout, sha256, type CollectorOutput } from './types';

const FGC_TIM_URL =
  'https://dadesobertes.fgc.cat/api/explore/v2.1/catalog/datasets/avisos-i-alertes-de-tim/records?limit=50';
const FGC_R5_URL =
  'https://dadesobertes.fgc.cat/api/explore/v2.1/catalog/datasets/posicionament-dels-trens/records?where=lin%3D%22R5%22&limit=20';

export interface FgcParsed {
  r5Running: number;
  r5Delayed: number;
  montserratAlerts: Array<{ name: string; level: string; ca: string; es: string; en: string }>;
}

export function parseFgcPayloads(timJson: unknown, r5Json: unknown): FgcParsed {
  const timResults = Array.isArray((timJson as { results?: unknown[] })?.results)
    ? ((timJson as { results: Record<string, unknown>[] }).results)
    : [];

  const montserratAlerts: FgcParsed['montserratAlerts'] = [];
  for (const row of timResults) {
    const name = String(row.name_bu ?? '');
    const active = Number(row.is_active ?? 0) === 1;
    if (!active) continue;
    if (!/montserrat|cremallera|sant joan|santa cova/i.test(name)) continue;

    let ca = '';
    let es = '';
    let en = '';
    try {
      const desc =
        typeof row.description_text === 'string'
          ? JSON.parse(row.description_text)
          : (row.description_text as Record<string, string>);
      ca = String(desc?.ca ?? '').replace(/\s+/g, ' ').trim().slice(0, 180);
      es = String(desc?.es ?? ca).replace(/\s+/g, ' ').trim().slice(0, 180);
      en = String(desc?.en ?? ca).replace(/\s+/g, ' ').trim().slice(0, 180);
    } catch {
      ca = String(row.description_text ?? '').slice(0, 180);
      es = ca;
      en = ca;
    }

    montserratAlerts.push({
      name,
      level: String(row.level2 ?? 'Mitjà'),
      ca,
      es,
      en,
    });
  }

  const r5Results = Array.isArray((r5Json as { results?: unknown[] })?.results)
    ? ((r5Json as { results: Record<string, unknown>[] }).results)
    : [];
  const r5Running = r5Results.length;
  const r5Delayed = r5Results.filter((r) => String(r.en_hora).toLowerCase() === 'false').length;

  return { r5Running, r5Delayed, montserratAlerts };
}

export async function collectFgc(now = new Date()): Promise<CollectorOutput> {
  const fetchedAt = now.toISOString();
  const alerts: CollectorOutput['alerts'] = [];

  try {
    const [timRes, r5Res] = await Promise.all([
      fetchWithTimeout(FGC_TIM_URL, 15000),
      fetchWithTimeout(FGC_R5_URL, 15000),
    ]);

    if (!timRes.ok || !r5Res.ok) {
      throw new Error(`FGC HTTP error: TIM=${timRes.status}, R5=${r5Res.status}`);
    }

    const [timText, r5Text] = await Promise.all([timRes.text(), r5Res.text()]);
    const parsed = parseFgcPayloads(JSON.parse(timText), JSON.parse(r5Text));

    let state: TrafficLight = 'OPEN';
    let r5Sub: TrafficLight = parsed.r5Delayed > 0 ? 'CAUTION' : 'OPEN';
    let cremalleraSub: TrafficLight = 'OPEN';

    if (parsed.montserratAlerts.length > 0) {
      const hasSevere = parsed.montserratAlerts.some((a) => /alt|tancat|aturat|closed/i.test(a.level + ' ' + a.ca));
      state = hasSevere ? 'CLOSED' : 'CAUTION';
      cremalleraSub = state;
      alerts.push({
        severity: hasSevere ? 'critical' : 'warning',
        code: 'FGC_MONTSERRAT_ALERT',
        message: `FGC TIM alert: ${parsed.montserratAlerts[0].name} — ${parsed.montserratAlerts[0].ca}`,
      });
    } else if (parsed.r5Delayed > 0) {
      state = 'CAUTION';
    }

    const r5NoteCa = parsed.r5Running > 0 ? `${parsed.r5Running} trens R5 en circulació` : 'Servei R5 sense incidències';
    const r5NoteEs = parsed.r5Running > 0 ? `${parsed.r5Running} trenes R5 en circulación` : 'Servicio R5 sin incidencias';
    const r5NoteEn = parsed.r5Running > 0 ? `${parsed.r5Running} R5 trains active` : 'R5 service normal';

    const firstAlert = parsed.montserratAlerts[0];

    return {
      snapshot: {
        source_key: 'fgc_opendata',
        source_url: 'https://dadesobertes.fgc.cat/',
        fetched_at: fetchedAt,
        http_status: 200,
        content_hash: sha256(timText + r5Text),
        parse_ok: true,
      },
      alerts,
      item: {
        id: 'cremallera-general',
        area: 'CREMALLERA',
        sub_key: 'general',
        state,
        source_name: 'FGC Dades Obertes',
        source_url: 'https://dadesobertes.fgc.cat/',
        verified_at: fetchedAt,
        expires_at: addHoursIso(now, 6),
        manual_override: false,
        title_ca: 'Tren R5 i Cremallera',
        title_es: 'Tren R5 y Cremallera',
        title_en: 'R5 Train & Rack Railway',
        summary_ca: firstAlert
          ? `${firstAlert.name}: ${firstAlert.ca}`
          : `Sense alertes actives al Cremallera de Montserrat. ${r5NoteCa}.`,
        summary_es: firstAlert
          ? `${firstAlert.name}: ${firstAlert.es}`
          : `Sin alertas activas en el Cremallera de Montserrat. ${r5NoteEs}.`,
        summary_en: firstAlert
          ? `${firstAlert.name}: ${firstAlert.en}`
          : `No active alerts on the Montserrat Rack Railway. ${r5NoteEn}.`,
        sub_indicators: [
          {
            label_ca: parsed.r5Delayed > 0 ? `FGC R5 (${parsed.r5Delayed} amb retard)` : `FGC R5 (${r5NoteCa})`,
            label_es: parsed.r5Delayed > 0 ? `FGC R5 (${parsed.r5Delayed} con retraso)` : `FGC R5 (${r5NoteEs})`,
            label_en: parsed.r5Delayed > 0 ? `FGC R5 (${parsed.r5Delayed} delayed)` : `FGC R5 (${r5NoteEn})`,
            state: r5Sub,
          },
          {
            label_ca: 'Cremallera i Funiculars',
            label_es: 'Cremallera y Funiculares',
            label_en: 'Rack Railway & Funiculars',
            state: cremalleraSub,
          },
        ],
      },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    alerts.push({ severity: 'warning', code: 'SOURCE_DOWN', message: `FGC collector failed: ${msg}` });
    return {
      snapshot: {
        source_key: 'fgc_opendata',
        source_url: 'https://dadesobertes.fgc.cat/',
        fetched_at: fetchedAt,
        http_status: null,
        content_hash: null,
        parse_ok: false,
        error_message: msg,
      },
      alerts,
      item: {
        id: 'cremallera-general',
        area: 'CREMALLERA',
        sub_key: 'general',
        state: 'UNCONFIRMED',
        source_name: 'FGC Dades Obertes',
        source_url: 'https://dadesobertes.fgc.cat/',
        verified_at: fetchedAt,
        expires_at: addHoursIso(now, 1),
        manual_override: false,
        title_ca: 'Tren R5 i Cremallera',
        title_es: 'Tren R5 y Cremallera',
        title_en: 'R5 Train & Rack Railway',
        summary_ca: 'Sense confirmació oficial recent d’FGC. Consulta la font oficial.',
        summary_es: 'Sin confirmación oficial reciente de FGC. Consulta la fuente oficial.',
        summary_en: 'No recent official FGC confirmation. Check the official source.',
      },
    };
  }
}
