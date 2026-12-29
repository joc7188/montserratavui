import { createHash } from 'node:crypto';
import type { StatusItem } from '../../src/lib/schema';

export interface SourceSnapshot {
  source_key: string;
  source_url: string;
  fetched_at: string;
  http_status: number | null;
  content_hash: string | null;
  parse_ok: boolean;
  error_message?: string;
}

export interface CollectorOutput {
  item: StatusItem;
  snapshot: SourceSnapshot;
  alerts: Array<{ severity: 'info' | 'warning' | 'critical'; code: string; message: string }>;
}

export const USER_AGENT = 'montserratavui.cat/1.0 (+https://montserratavui.cat/fonts/)';

export function sha256(input: string | Buffer): string {
  return createHash('sha256').update(input).digest('hex');
}

export function addHoursIso(base: Date, hours: number): string {
  return new Date(base.getTime() + hours * 3600 * 1000).toISOString();
}

export function getMadridDateParts(now = new Date()): {
  year: number;
  month: number;
  day: number;
  hour: number;
} {
  const fmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Madrid',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hour12: false,
  });
  const parts = Object.fromEntries(fmt.formatToParts(now).map((p) => [p.type, p.value]));
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour) % 24,
  };
}

export async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs = 10000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...init,
      signal: controller.signal,
      headers: {
        'User-Agent': USER_AGENT,
        ...(init.headers || {}),
      },
    });
  } finally {
    clearTimeout(timer);
  }
}
