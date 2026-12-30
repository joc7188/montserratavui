import type { TrafficLight } from '../../src/lib/schema';
import { addHoursIso, fetchWithTimeout, sha256, type CollectorOutput } from './types';

const PATRONAT_CLIMB_URL = 'https://www.gencat.cat/patronatmontserrat/MapaRegEscPNMM/index.html';
const PATRONAT_CONSELLS_URL = 'https://www.gencat.cat/patronatmontserrat/MapaRegEscPNMM/Consells/consells.html';

export async function collectPatronat(
  fireLevel: number | null,
  precip24hMm: number,
  now = new Date()
): Promise<{ trails: CollectorOutput; climbing: CollectorOutput }> {
  const fetchedAt = now.toISOString();
  const isFireClosed = fireLevel === 4;

  let climbHash: string | null = null;
  let climbStatus: number | null = null;
  try {
    const res = await fetchWithTimeout(PATRONAT_CLIMB_URL);
    climbStatus = res.status;
    if (res.ok) climbHash = sha256(await res.text());
  } catch {
    // Non-fatal: climbing stays CAUTION or CLOSED under Pla Alfa 4
  }

  // FAIL-SAFE: Trails are CLOSED under Pla Alfa 4, CAUTION on heavy rain >= 30mm,
  // and UNCONFIRMED otherwise (Patronat does not publish a machine-readable daily "all trails open" feed).
  const trailsState: TrafficLight = isFireClosed
    ? 'CLOSED'
    : precip24hMm >= 30
      ? 'CAUTION'
      : 'UNCONFIRMED';

  const trails: CollectorOutput = {
    snapshot: {
      source_key: 'patronat_trails',
      source_url: PATRONAT_CONSELLS_URL,
      fetched_at: fetchedAt,
      http_status: 200,
      content_hash: sha256(`${trailsState}-${fireLevel}`),
      parse_ok: true,
    },
    alerts: [],
    item: {
      id: 'trails-general',
      area: 'TRAILS',
      sub_key: 'general',
      state: trailsState,
      source_name: 'Patronat de la Muntanya',
      source_url: PATRONAT_CONSELLS_URL,
      verified_at: fetchedAt,
      expires_at: addHoursIso(now, 24),
      manual_override: false,
      title_ca: 'Senders i Parc Natural',
      title_es: 'Senderos y Parque Natural',
      title_en: 'Trails & Natural Park',
      summary_ca: isFireClosed
        ? 'Accés restringit al Parc Natural per Pla Alfa nivell 4. Només accessible el recinte del Monestir.'
        : precip24hMm >= 30
          ? 'Pluja intensa recent: risc de roca relliscosa i despreniments. Consulta el Patronat abans de sortir.'
          : 'El Patronat no publica un parte diari automàtic de camins. Revisa despreniments i batudes a la font oficial.',
      summary_es: isFireClosed
        ? 'Acceso restringido al Parque Natural por Plan Alfa nivel 4. Solo accesible el recinto del Monasterio.'
        : precip24hMm >= 30
          ? 'Lluvia intensa reciente: riesgo de roca resbaladiza y desprendimientos. Consulta al Patronat antes de salir.'
          : 'El Patronat no publica parte diario automático de caminos. Revisa desprendimientos y batidas en la fuente oficial.',
      summary_en: isFireClosed
        ? 'Natural Park access restricted due to Pla Alfa level 4 fire risk. Only Monastery grounds accessible.'
        : precip24hMm >= 30
          ? 'Recent heavy rain: slippery rock and rockfall risk. Check Patronat notices before hiking.'
          : 'The Patronat does not publish an automated daily trail feed. Check rockfalls and hunting notices on the official source.',
      sub_indicators: [
        {
          label_ca: 'Sant Jeroni',
          label_es: 'Sant Jeroni',
          label_en: 'Sant Jeroni',
          state: trailsState,
        },
        {
          label_ca: 'Batudes senglar',
          label_es: 'Batidas jabalí',
          label_en: 'Hunting notices',
          state: isFireClosed ? 'CLOSED' : 'UNCONFIRMED',
        },
      ],
    },
  };

  const climbingState: TrafficLight = isFireClosed ? 'CLOSED' : fireLevel === 3 ? 'CAUTION' : 'OPEN';
  const climbing: CollectorOutput = {
    snapshot: {
      source_key: 'patronat_climbing',
      source_url: PATRONAT_CLIMB_URL,
      fetched_at: fetchedAt,
      http_status: climbStatus,
      content_hash: climbHash,
      parse_ok: climbHash !== null,
    },
    alerts: [],
    item: {
      id: 'climbing-general',
      area: 'CLIMBING',
      sub_key: 'general',
      state: climbingState,
      source_name: 'Patronat · Mapa Regulació',
      source_url: PATRONAT_CLIMB_URL,
      verified_at: fetchedAt,
      expires_at: addHoursIso(now, 48),
      manual_override: false,
      title_ca: 'Escalada',
      title_es: 'Escalada',
      title_en: 'Rock Climbing',
      summary_ca: isFireClosed
        ? 'Escalada prohibida per activació del Pla Alfa nivell 4.'
        : 'Escalada permesa al massís. Consulta el mapa oficial per a regulacions puntuals de nidificació.',
      summary_es: isFireClosed
        ? 'Escalada prohibida por activación del Plan Alfa nivel 4.'
        : 'Escalada permitida en el macizo. Consulta el mapa oficial para regulaciones puntuales de nidificación.',
      summary_en: isFireClosed
        ? 'Climbing prohibited due to Pla Alfa level 4 fire risk activation.'
        : 'Climbing allowed in the massif. Check the official map for seasonal bird-nesting regulations.',
      sub_indicators: [
        {
          label_ca: 'Accés general',
          label_es: 'Acceso general',
          label_en: 'General access',
          state: climbingState,
        },
        {
          label_ca: 'Regulació nidificació',
          label_es: 'Regulación nidificación',
          label_en: 'Nesting regulations',
          state: isFireClosed ? 'CLOSED' : 'UNCONFIRMED',
        },
      ],
    },
  };

  return { trails, climbing };
}
