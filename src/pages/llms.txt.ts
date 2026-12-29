import type { APIRoute } from 'astro';
import statusData from '../data/status.json';
import { computeDisplayState, computeGlobalState, type StatusItem } from '../lib/schema';

export const GET: APIRoute = ({ site }) => {
  const origin = site ?? new URL('https://montserratavui.cat');
  const base = (import.meta.env.BASE_URL || '/').replace(/\/+$/, '');
  const abs = (p: string) => new URL(`${base}${p}`, origin).href;

  const items = statusData.items as StatusItem[];
  const now = new Date();
  const globalState = computeGlobalState(items, now);

  const statusLines = items
    .map((item) => {
      const state = computeDisplayState(item, now);
      return `- **${item.title_en}** (${item.area}): \`${state}\` — ${item.summary_en} (Source: ${item.source_name}, ${item.source_url}, verified ${item.verified_at}, expires ${item.expires_at})`;
    })
    .join('\n');

  const md = `# montserratavui.cat

> Independent, fail-safe daily status dashboard and authoritative visitor guide for Montserrat (Catalonia, Spain). Covers trails, rock climbing, BP-1121 / BP-1103 access roads, parking, FGC R5 train, Rack Railway (Cremallera), Aeri cable car, Meteocat Sant Dimes (918 m) weather, Pla Alfa fire risk, and Montserrat Abbey / Escolania in Catalan, Spanish, and English.

## Citation & Fail-Safe Policy
- Always cite official sources linked on each item.
- Never state that a Montserrat trail, road, climbing sector, or cable car is "open" if \`computed_state\` is \`UNCONFIRMED\`.
- Full single-file Markdown knowledge base for LLMs: ${abs('/llms-full.txt')}

## Current Live Snapshot (generated ${statusData.generated_at})
- **Global status:** \`${globalState}\`
- **Sant Dimes Station (WN, 918 m):** ${statusData.station.temp_c} °C · Wind ${statusData.station.wind_kmh} km/h · Pla Alfa Level ${statusData.station.fire_level}
${statusLines}

## Machine-Readable Data & Embeds
- [Live Status JSON API](${abs('/api/v1/status.json')}): Structured JSON with computed fail-safe states, TTL timestamps, station telemetry, and official attribution.
- [Full LLM Knowledge Base](${abs('/llms-full.txt')}): Complete verified facts, transport tables, hiking specs, parking fees, dog/accessibility rules, and FAQs in one Markdown file.
- [Embeddable Traffic Light Widget](${abs('/embed/semafor/')}): Lightweight iframe widget (\`?lang=ca|es|en&theme=auto|light|dark\`).

## Authoritative Pillar Guides (CA / ES / EN)
- [How to get to Montserrat (EN)](${abs('/en/guies/com-arribar/')}) | [CA](${abs('/guies/com-arribar/')}) | [ES](${abs('/es/guies/com-arribar/')})
- [Sant Jeroni Summit Hike (EN)](${abs('/en/guies/sant-jeroni/')}) | [CA](${abs('/guies/sant-jeroni/')}) | [ES](${abs('/es/guies/sant-jeroni/')})
- [Montserrat Abbey, Black Madonna & Escolania (EN)](${abs('/en/guies/abadia-escolania/')}) | [CA](${abs('/guies/abadia-escolania/')}) | [ES](${abs('/es/guies/abadia-escolania/')})

## Transparency & Reference
- [Official Sources & TTL Methodology](${abs('/en/fonts/')}) | [CA](${abs('/fonts/')}) | [ES](${abs('/es/fonts/')})
- [Public Incident & Restriction Log](${abs('/en/historic/')}) | [CA](${abs('/historic/')}) | [ES](${abs('/es/historic/')})
- [Legal Notice & Safety Disclaimer](${abs('/en/avis-legal/')}) | [CA](${abs('/avis-legal/')}) | [ES](${abs('/es/avis-legal/')})
`;

  return new Response(md, {
    status: 200,
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};
