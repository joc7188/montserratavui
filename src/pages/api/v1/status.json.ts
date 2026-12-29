import type { APIRoute } from 'astro';
import statusData from '../../../data/status.json';
import {
  computeDisplayState,
  computeGlobalState,
  isItemExpired,
  type StatusItem,
} from '../../../lib/schema';

export const GET: APIRoute = () => {
  const now = new Date();
  const items = statusData.items as StatusItem[];

  const payload = {
    schema_version: '1.0',
    generated_at: statusData.generated_at,
    evaluated_at: now.toISOString(),
    global_state: computeGlobalState(items, now),
    station: statusData.station,
    ttl_policy: {
      fail_safe: true,
      description:
        'Every status item has an explicit expires_at timestamp. If now > expires_at or source_url is not HTTPS, CLOSED remains CLOSED while any other state degrades automatically to UNCONFIRMED.',
    },
    items: items.map((item) => ({
      id: item.id,
      area: item.area,
      sub_key: item.sub_key,
      raw_state: item.state,
      computed_state: computeDisplayState(item, now),
      expired: isItemExpired(item, now),
      source_name: item.source_name,
      source_url: item.source_url,
      verified_at: item.verified_at,
      expires_at: item.expires_at,
      title: {
        ca: item.title_ca,
        es: item.title_es,
        en: item.title_en,
      },
      summary: {
        ca: item.summary_ca,
        es: item.summary_es,
        en: item.summary_en,
      },
      sub_indicators: item.sub_indicators ?? [],
    })),
    attribution: {
      service: 'montserratavui.cat',
      url: 'https://montserratavui.cat',
      disclaimer:
        'Informational guide based on official sources (Patronat de la Muntanya de Montserrat, Agents Rurals, FGC, Servei Català de Trànsit, Meteocat, Aeri de Montserrat, Abadia de Montserrat). Field instructions always prevail.',
    },
  };

  return new Response(JSON.stringify(payload, null, 2), {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'public, max-age=300',
    },
  });
};
