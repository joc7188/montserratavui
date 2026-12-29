import type { APIRoute } from 'astro';
import statusData from '../data/status.json';

const STATE_META: Record<string, { label: string; bg: string; badge: string; text: string }> = {
  OPEN: { label: 'OBERT · OPEN', bg: '#064e3b', badge: '#10b981', text: '#ecfdf5' },
  CAUTION: { label: 'PRECAUCIÓ · CAUTION', bg: '#78350f', badge: '#f59e0b', text: '#fffbeb' },
  CLOSED: { label: 'TANCAT · CLOSED', bg: '#7f1d1d', badge: '#ef4444', text: '#fef2f2' },
};

export const GET: APIRoute = async () => {
  const globalState = (statusData.global_state || 'CAUTION').toUpperCase();
  const meta = STATE_META[globalState] ?? STATE_META.CAUTION;
  const dateStr = (statusData.generated_at || new Date().toISOString()).slice(0, 10);

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0f172a"/>
      <stop offset="100%" stop-color="${meta.bg}"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#bg)"/>
  <text x="80" y="120" fill="#94a3b8" font-family="system-ui, -apple-system, sans-serif" font-size="28" font-weight="600">MONTSERRATAVUI.CAT · ${dateStr}</text>
  <text x="80" y="240" fill="#f8fafc" font-family="system-ui, -apple-system, sans-serif" font-size="68" font-weight="800">Puc pujar avui a Montserrat?</text>
  <rect x="80" y="300" width="520" height="84" rx="42" fill="${meta.badge}"/>
  <text x="340" y="354" text-anchor="middle" fill="#0f172a" font-family="system-ui, -apple-system, sans-serif" font-size="34" font-weight="800">${meta.label}</text>
  <text x="80" y="480" fill="${meta.text}" font-family="system-ui, -apple-system, sans-serif" font-size="30" opacity="0.9">Semàfor diari en temps real · FGC · Carreteres · Meteo · Pla Alfa</text>
  <text x="80" y="550" fill="#cbd5e1" font-family="system-ui, -apple-system, sans-serif" font-size="24">Informació oficial verificada · Sense confirmació = Sense confirmar</text>
</svg>`;

  return new Response(svg, {
    headers: {
      'Content-Type': 'image/svg+xml; charset=utf-8',
      'Cache-Control': 'public, max-age=300',
    },
  });
};
