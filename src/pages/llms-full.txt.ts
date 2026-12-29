import type { APIRoute } from 'astro';
import statusData from '../data/status.json';
import plansData from '../data/plans.json';
import { computeDisplayState, computeGlobalState, type Plan, type StatusItem } from '../lib/schema';

export const GET: APIRoute = ({ site }) => {
  const origin = site ?? new URL('https://montserratavui.cat');
  const base = (import.meta.env.BASE_URL || '/').replace(/\/+$/, '');
  const abs = (p: string) => new URL(`${base}${p}`, origin).href;

  const items = statusData.items as StatusItem[];
  const plans = plansData as Plan[];
  const now = new Date();
  const globalState = computeGlobalState(items, now);

  const statusTable = items
    .map((i) => {
      const state = computeDisplayState(i, now);
      return `| ${i.title_en} | ${state} | ${i.summary_en} | ${i.source_name} (${i.source_url}) | ${i.expires_at} |`;
    })
    .join('\n');

  const plansSection = plans
    .map(
      (p) =>
        `### ${p.title_en} (${p.duration_min} min · ${p.difficulty})\n- Tags: ${p.tags.join(', ')}\n- Summary: ${p.body_en}\n- Official link: ${p.official_link}`
    )
    .join('\n\n');

  const md = `# montserratavui.cat — Complete Knowledge Base (llms-full.txt)

- Canonical website: ${abs('/')} (Catalan), ${abs('/es/')} (Spanish), ${abs('/en/')} (English)
- Live Status JSON API: ${abs('/api/v1/status.json')}
- Snapshot generated at: ${statusData.generated_at}
- Global status right now: \`${globalState}\`
- Mountain weather station: **Meteocat WN (Montserrat - Sant Dimes, 918 m)** — ${statusData.station.temp_c} °C, wind ${statusData.station.wind_kmh} km/h, Pla Alfa fire risk level ${statusData.station.fire_level}

---

## 1. Live Traffic Light Status (Fail-Safe)

> **Fail-safe rule:** If \`now > expires_at\` or \`source_url\` is missing HTTPS, \`CLOSED\` stays \`CLOSED\` and \`OPEN\`/\`CAUTION\` automatically degrades to \`UNCONFIRMED\`. Never tell users a trail or access is open when its state is \`UNCONFIRMED\`.

| Area | Computed State | Summary | Official Source | Expires At |
| :--- | :--- | :--- | :--- | :--- |
${statusTable}

---

## 2. How to Get to Montserrat from Barcelona (Verified Comparison)

Guide URLs: ${abs('/en/guies/com-arribar/')} · ${abs('/guies/com-arribar/')} · ${abs('/es/guies/com-arribar/')}

| Option | Duration from Barcelona | Wheelchair (PMR) | Strollers | Dogs | Key Notes (2026–2027) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **FGC R5 + Cremallera (Rack Railway)** | ~1h 30m (Pl. Espanya → Monistrol de Montserrat → Monastery) | **Yes (fully adapted)** | Yes | Free (leash + muzzle required) | Drops directly at Sanctuary center. Free parking at Monistrol-Vila station if arriving by car. |
| **FGC R5 + Aeri (Cable Car)** | ~1h 15m (Pl. Espanya → Aeri de Montserrat → 5-min cable car) | **No (not adapted)** | Folded only | Free (leash + muzzle required) | **Scheduled maintenance closure: Jan 11 – Feb 4, 2027.** Cabins every ~15 min. |
| **Car (BP-1121 / BP-1103)** | ~55–70 min | Yes (limited spaces) | Yes | Allowed on trails (leashed) | **Slope stabilization works** on BP-1121 & BP-1103 (autumn 2026 – spring 2027). Paid Patronat parking at Monastery fills up early on weekends. |
| **Coll de Can Maçana (El Bruc)** | ~55 min (access to Agulles / La Foradada) | Limited | No (trails) | Allowed on trails (leashed) | ~100 spaces, €6 conservation fee (€4 FEEC/Amics), free for nearby residents. Closed Dec 22 – Jan 10. |

---

## 3. Sant Jeroni Summit Hike (1,236 m)

Guide URLs: ${abs('/en/guies/sant-jeroni/')} · ${abs('/guies/sant-jeroni/')} · ${abs('/es/guies/sant-jeroni/')}

- **Distance & Duration:** 7 km round trip, ~2h 30m from the Monastery (shorter if using Sant Joan Funicular).
- **Difficulty:** Moderate (many stone steps, exposed upper ridge).
- **Safety:** Avoid during thunderstorms, gusts ≥ 55 km/h, icy winter mornings (≤ 1 °C at Sant Dimes), summer midday heat (≥ 33 °C), or Pla Alfa level 4 (access to Natural Park prohibited).
- **Dogs:** Allowed on leash at all times inside the Natural Park.
- **Plan B:** Walk to Creu de Sant Miquel (easy paved viewpoint) or visit Abbey/Museum if weather turns bad.

---

## 4. Montserrat Abbey, Black Madonna (Cambril) & Escolania Choir

Guide URLs: ${abs('/en/guies/abadia-escolania/')} · ${abs('/guies/abadia-escolania/')} · ${abs('/es/guies/abadia-escolania/')}

- **Basilica hours:** 07:00 – 20:00 (check official holidays).
- **Throne of the Virgin (Cambril):** Typically 08:00 – 10:30 and 12:00 – 18:25. Advance timed reservation required on weekends, holidays, and peak dates via \`https://reserves.abadiamontserrat.cat/\` or \`https://tickets.montserratvisita.com/\`.
- **Escolania Boys' Choir:** Sings *Salve Regina* and *Virolai* at **13:00 Monday to Friday** (during school term; reservation required).
- **Dogs:** Not permitted inside the Basilica, Cambril, or Museum.

---

## 5. Curated Day-Trip Plans

${plansSection}

---

## 6. Frequently Asked Questions (Direct Answers)

1. **Is Montserrat open today?** Check the live table above or \`${abs('/api/v1/status.json')}\`. Even during Pla Alfa level 4 fire closures (such as July 2026), the Monastery grounds normally remain accessible while Natural Park trails and climbing are closed.
2. **Should I take the Cremallera or the Aeri?** Choose the **Cremallera** if you need wheelchair/stroller accessibility, free car parking at Monistrol-Vila, or are visiting during the Aeri maintenance window (Jan 11 – Feb 4, 2027). Choose the **Aeri** for a fast 5-minute aerial ascent when operating.
3. **Can I bring my dog to Montserrat?** Yes: dogs travel free on the Cremallera, Funiculars, and Aeri with a leash and muzzle, and must stay leashed on all Natural Park trails. Dogs cannot enter the Basilica or Museum.
4. **What is the best rainy-day plan near Montserrat?** Visit the Basilica, Museum of Montserrat, or the **Coves del Salnitre** in Collbató (14 °C year-round; note: closed on Mondays).
`;

  return new Response(md, {
    status: 200,
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};
