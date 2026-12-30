import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { StatusItemSchema, computeGlobalState } from '../../src/lib/schema';
import { collectFgc } from './fgc';
import { collectPlaAlfa } from './pla-alfa';
import { collectWeather } from './weather';
import { collectRoads } from './roads';
import { collectAeri } from './aeri';
import { collectPatronat } from './patronat';
import { notifyTelegram, type VigilanteAlert } from './vigilante';

async function main() {
  const now = new Date();
  console.log(`[Collect] Starting live collection at ${now.toISOString()}`);

  // 1. Pla Alfa first (impacts weather, trails, and climbing)
  const plaAlfa = await collectPlaAlfa(now);

  // 2. Weather (impacts Aeri wind warning and Patronat rain warning)
  const weather = await collectWeather(plaAlfa.level, now);

  // 3. Remaining collectors in parallel
  const [fgc, roads, aeri, patronat] = await Promise.all([
    collectFgc(now),
    collectRoads(now),
    collectAeri(weather.telemetry?.gustKmh ?? null, now),
    collectPatronat(plaAlfa.level, weather.telemetry?.precip24hMm ?? 0, now),
  ]);

  const items = [
    patronat.trails.item,
    patronat.climbing.item,
    roads.item,
    fgc.item,
    aeri.item,
    weather.item,
  ];

  // Validate every item strictly against Zod schema before writing
  for (const item of items) {
    StatusItemSchema.parse(item);
  }

  const output = {
    generated_at: now.toISOString(),
    global_state: computeGlobalState(items),
    station: {
      code: 'WN',
      name: 'Montserrat - Sant Dimes (918 m)',
      temp_c: weather.telemetry?.tempC ?? 0,
      wind_kmh: weather.telemetry?.windKmh ?? 0,
      fire_level: plaAlfa.level ?? 0,
    },
    items,
  };

  const outPath = resolve(process.cwd(), 'src/data/status.json');
  writeFileSync(outPath, JSON.stringify(output, null, 2) + '\n', 'utf-8');
  console.log(`[Collect] Updated ${outPath} with ${items.length} validated items.`);

  const allAlerts: VigilanteAlert[] = [
    ...plaAlfa.alerts,
    ...weather.alerts,
    ...fgc.alerts,
    ...roads.alerts,
    ...aeri.alerts,
    ...patronat.trails.alerts,
    ...patronat.climbing.alerts,
  ];

  for (const s of [
    plaAlfa.snapshot,
    weather.snapshot,
    fgc.snapshot,
    roads.snapshot,
    aeri.snapshot,
    patronat.trails.snapshot,
    patronat.climbing.snapshot,
  ]) {
    console.log(
      `  • ${s.source_key}: ok=${s.parse_ok} status=${s.http_status ?? 'err'} hash=${s.content_hash?.slice(0, 8) ?? 'none'}`
    );
  }

  await notifyTelegram(allAlerts);
}

main().catch((err) => {
  console.error('[Collect] Fatal error:', err);
  process.exit(1);
});
