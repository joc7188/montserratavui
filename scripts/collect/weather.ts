import type { TrafficLight } from '../../src/lib/schema';
import { addHoursIso, fetchWithTimeout, getMadridDateParts, sha256, type CollectorOutput } from './types';

export interface WeatherTelemetry {
  tempC: number;
  windKmh: number;
  gustKmh: number;
  precip24hMm: number;
  thunderstorm: boolean;
  provider: 'meteocat' | 'open-meteo';
  sourceName: string;
  sourceUrl: string;
}

export function evaluateWeatherThresholds(w: WeatherTelemetry, fireLevel: number | null): {
  state: TrafficLight;
  weatherSub: TrafficLight;
  fireSub: TrafficLight;
  warningsCa: string[];
  warningsEs: string[];
  warningsEn: string[];
} {
  const warningsCa: string[] = [];
  const warningsEs: string[] = [];
  const warningsEn: string[] = [];
  let weatherSub: TrafficLight = 'OPEN';

  if (w.gustKmh >= 55) {
    weatherSub = 'CAUTION';
    warningsCa.push(`Ratxes fortes (${Math.round(w.gustKmh)} km/h)`);
    warningsEs.push(`Rachas fuertes (${Math.round(w.gustKmh)} km/h)`);
    warningsEn.push(`Strong gusts (${Math.round(w.gustKmh)} km/h)`);
  }
  if (w.precip24hMm >= 30) {
    weatherSub = 'CAUTION';
    warningsCa.push(`Pluja acumulada (${w.precip24hMm.toFixed(0)} mm/24 h)`);
    warningsEs.push(`Lluvia acumulada (${w.precip24hMm.toFixed(0)} mm/24 h)`);
    warningsEn.push(`Heavy rain (${w.precip24hMm.toFixed(0)} mm/24h)`);
  }
  if (w.thunderstorm) {
    weatherSub = 'CAUTION';
    warningsCa.push('Risc de tempesta elèctrica');
    warningsEs.push('Riesgo de tormenta eléctrica');
    warningsEn.push('Thunderstorm risk');
  }
  if (w.tempC <= 1) {
    weatherSub = 'CAUTION';
    warningsCa.push('Possible glaç a zones ombrívoles');
    warningsEs.push('Posible hielo en zonas sombrías');
    warningsEn.push('Possible ice on shaded paths');
  }
  if (w.tempC >= 33) {
    weatherSub = 'CAUTION';
    warningsCa.push('Calor intensa — evitar hores centrals');
    warningsEs.push('Calor intenso — evitar horas centrales');
    warningsEn.push('Extreme heat — avoid midday');
  }

  let fireSub: TrafficLight = 'UNCONFIRMED';
  if (fireLevel === 4) fireSub = 'CLOSED';
  else if (fireLevel === 3) fireSub = 'CAUTION';
  else if (fireLevel !== null && fireLevel >= 0) fireSub = 'OPEN';

  let state: TrafficLight = 'OPEN';
  if (fireSub === 'CLOSED') state = 'CLOSED';
  else if (weatherSub === 'CAUTION' || fireSub === 'CAUTION') state = 'CAUTION';
  else if (fireSub === 'UNCONFIRMED') state = 'CAUTION';

  return { state, weatherSub, fireSub, warningsCa, warningsEs, warningsEn };
}

async function fetchMeteocatWN(apiKey: string, now: Date): Promise<{ telemetry: WeatherTelemetry; raw: string }> {
  const { year, month, day } = getMadridDateParts(now);
  const mm = String(month).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  const url = `https://api.meteo.cat/xema/v1/estacions/mesurades/WN/${year}/${mm}/${dd}`;
  const res = await fetchWithTimeout(url, { headers: { 'x-api-key': apiKey } });
  if (!res.ok) throw new Error(`Meteocat XEMA HTTP ${res.status}`);
  const raw = await res.text();
  const data = JSON.parse(raw) as Array<{
    variables?: Array<{ codi: number; lectures?: Array<{ valor: number; estat: string }> }>;
  }>;

  const vars = data?.[0]?.variables ?? [];
  const latestValid = (code: number): number | null => {
    const v = vars.find((x) => x.codi === code);
    const valid = (v?.lectures ?? []).filter((l) => l.estat !== 'N' && typeof l.valor === 'number');
    return valid.length ? valid[valid.length - 1].valor : null;
  };
  const sumValid = (code: number): number => {
    const v = vars.find((x) => x.codi === code);
    return (v?.lectures ?? [])
      .filter((l) => l.estat !== 'N' && typeof l.valor === 'number')
      .reduce((acc, l) => acc + l.valor, 0);
  };

  // XEMA codes: 32=Temp(°C), 30=Wind(m/s), 50=Gust(m/s), 35=Precip(mm)
  const tempC = latestValid(32);
  if (tempC === null) throw new Error('Meteocat WN missing valid temperature');
  const windMs = latestValid(30) ?? 0;
  const gustMs = latestValid(50) ?? windMs;
  const precip24hMm = sumValid(35);

  return {
    raw,
    telemetry: {
      tempC: Math.round(tempC * 10) / 10,
      windKmh: Math.round(windMs * 3.6),
      gustKmh: Math.round(gustMs * 3.6),
      precip24hMm: Math.round(precip24hMm * 10) / 10,
      thunderstorm: false,
      provider: 'meteocat',
      sourceName: 'Meteocat · Estació WN',
      sourceUrl: 'https://www.meteo.cat/observacions/xema/dades?codi=WN',
    },
  };
}

async function fetchOpenMeteoFallback(): Promise<{ telemetry: WeatherTelemetry; raw: string }> {
  const url =
    'https://api.open-meteo.com/v1/forecast?latitude=41.5933&longitude=1.8375&elevation=918&current=temperature_2m,wind_speed_10m,wind_gusts_10m,precipitation,weather_code&daily=precipitation_sum&forecast_days=1&timezone=Europe/Madrid';
  const res = await fetchWithTimeout(url);
  if (!res.ok) throw new Error(`Open-Meteo HTTP ${res.status}`);
  const raw = await res.text();
  const data = JSON.parse(raw) as {
    current: {
      temperature_2m: number;
      wind_speed_10m: number;
      wind_gusts_10m: number;
      weather_code: number;
    };
    daily?: { precipitation_sum?: number[] };
  };
  const code = data.current.weather_code;
  return {
    raw,
    telemetry: {
      tempC: Math.round(data.current.temperature_2m * 10) / 10,
      windKmh: Math.round(data.current.wind_speed_10m),
      gustKmh: Math.round(data.current.wind_gusts_10m),
      precip24hMm: Math.round((data.daily?.precipitation_sum?.[0] ?? 0) * 10) / 10,
      thunderstorm: code === 95 || code === 96 || code === 99,
      provider: 'open-meteo',
      sourceName: 'Meteocat WN / Open-Meteo 918 m',
      sourceUrl: 'https://www.meteo.cat/observacions/xema/dades?codi=WN',
    },
  };
}

export async function collectWeather(
  fireLevel: number | null,
  now = new Date()
): Promise<CollectorOutput & { telemetry: WeatherTelemetry | null }> {
  const fetchedAt = now.toISOString();
  const alerts: CollectorOutput['alerts'] = [];

  try {
    const apiKey = (process.env.METEOCAT_API_KEY || '').trim();
    let result: { telemetry: WeatherTelemetry; raw: string };
    if (apiKey) {
      try {
        result = await fetchMeteocatWN(apiKey, now);
      } catch (err) {
        alerts.push({
          severity: 'info',
          code: 'METEOCAT_FALLBACK',
          message: `Meteocat failed (${err instanceof Error ? err.message : String(err)}); using Open-Meteo 918 m fallback`,
        });
        result = await fetchOpenMeteoFallback();
      }
    } else {
      result = await fetchOpenMeteoFallback();
    }

    const w = result.telemetry;
    const ev = evaluateWeatherThresholds(w, fireLevel);
    const fireTextCa = fireLevel !== null ? `Pla Alfa nivell ${fireLevel}` : 'Pla Alfa sense confirmar';
    const fireTextEs = fireLevel !== null ? `Plan Alfa nivel ${fireLevel}` : 'Plan Alfa sin confirmar';
    const fireTextEn = fireLevel !== null ? `Pla Alfa level ${fireLevel}` : 'Pla Alfa unconfirmed';

    const warnCa = ev.warningsCa.length ? ` ${ev.warningsCa.join('. ')}.` : '';
    const warnEs = ev.warningsEs.length ? ` ${ev.warningsEs.join('. ')}.` : '';
    const warnEn = ev.warningsEn.length ? ` ${ev.warningsEn.join('. ')}.` : '';

    return {
      telemetry: w,
      snapshot: {
        source_key: w.provider === 'meteocat' ? 'meteocat_wn' : 'open_meteo_918m',
        source_url: w.sourceUrl,
        fetched_at: fetchedAt,
        http_status: 200,
        content_hash: sha256(result.raw),
        parse_ok: true,
      },
      alerts,
      item: {
        id: 'weather-general',
        area: 'WEATHER',
        sub_key: 'WN',
        state: ev.state,
        source_name: `${w.sourceName} · Pla Alfa`,
        source_url: w.sourceUrl,
        verified_at: fetchedAt,
        expires_at: addHoursIso(now, 6),
        manual_override: false,
        title_ca: 'Temps i Pla Alfa',
        title_es: 'Tiempo y Plan Alfa',
        title_en: 'Weather & Fire Risk',
        summary_ca: `${w.tempC} °C a 918 m, vent ${w.windKmh} km/h (ratxes ${w.gustKmh} km/h). ${fireTextCa}.${warnCa}`,
        summary_es: `${w.tempC} °C a 918 m, viento ${w.windKmh} km/h (rachas ${w.gustKmh} km/h). ${fireTextEs}.${warnEs}`,
        summary_en: `${w.tempC} °C at 918 m, wind ${w.windKmh} km/h (gusts ${w.gustKmh} km/h). ${fireTextEn}.${warnEn}`,
        sub_indicators: [
          {
            label_ca: `${w.tempC} °C · Vent ${w.windKmh} km/h`,
            label_es: `${w.tempC} °C · Viento ${w.windKmh} km/h`,
            label_en: `${w.tempC} °C · Wind ${w.windKmh} km/h`,
            state: ev.weatherSub,
          },
          {
            label_ca: fireTextCa,
            label_es: fireTextEs,
            label_en: fireTextEn,
            state: ev.fireSub,
          },
        ],
      },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    alerts.push({ severity: 'warning', code: 'SOURCE_DOWN', message: `Weather collector failed: ${msg}` });
    return {
      telemetry: null,
      snapshot: {
        source_key: 'meteocat_wn',
        source_url: 'https://www.meteo.cat/observacions/xema/dades?codi=WN',
        fetched_at: fetchedAt,
        http_status: null,
        content_hash: null,
        parse_ok: false,
        error_message: msg,
      },
      alerts,
      item: {
        id: 'weather-general',
        area: 'WEATHER',
        sub_key: 'WN',
        state: 'UNCONFIRMED',
        source_name: 'Meteocat · Pla Alfa',
        source_url: 'https://www.meteo.cat/observacions/xema/dades?codi=WN',
        verified_at: fetchedAt,
        expires_at: addHoursIso(now, 1),
        manual_override: false,
        title_ca: 'Temps i Pla Alfa',
        title_es: 'Tiempo y Plan Alfa',
        title_en: 'Weather & Fire Risk',
        summary_ca: 'Sense confirmació meteorològica recent. Consulta Meteocat i Agents Rurals.',
        summary_es: 'Sin confirmación meteorológica reciente. Consulta Meteocat y Agents Rurals.',
        summary_en: 'No recent weather confirmation. Check Meteocat and Agents Rurals.',
      },
    };
  }
}
