import { z } from 'zod';

export const TrafficLightSchema = z.enum(['OPEN', 'CAUTION', 'CLOSED', 'UNCONFIRMED']);
export type TrafficLight = z.infer<typeof TrafficLightSchema>;

export const DomainAreaSchema = z.enum([
  'TRAILS',
  'CLIMBING',
  'ROADS',
  'PARKINGS',
  'FGC_R5',
  'CREMALLERA',
  'FUNICULARS',
  'AERI',
  'WEATHER',
  'FIRE_RISK',
  'MONASTERY',
]);
export type DomainArea = z.infer<typeof DomainAreaSchema>;

export const StatusItemSchema = z.object({
  id: z.string(),
  area: DomainAreaSchema,
  sub_key: z.string().default('general'),
  state: TrafficLightSchema,
  source_name: z.string(),
  source_url: z.string().url(),
  verified_at: z.string().datetime(),
  expires_at: z.string().datetime(),
  manual_override: z.boolean().optional().default(false),
  override_expires_at: z.string().datetime().nullable().optional(),
  title_ca: z.string(),
  title_es: z.string(),
  title_en: z.string(),
  summary_ca: z.string(),
  summary_es: z.string(),
  summary_en: z.string(),
  sub_indicators: z
    .array(
      z.object({
        label_ca: z.string(),
        label_es: z.string(),
        label_en: z.string(),
        state: TrafficLightSchema,
      })
    )
    .optional(),
});

export type StatusItem = z.infer<typeof StatusItemSchema>;

export const PlanSchema = z.object({
  slug: z.string(),
  tags: z.array(z.enum(['kids', 'stroller', 'dog', 'rain', 'half_day', 'free'])),
  required_areas: z.array(DomainAreaSchema),
  closed_weekdays: z.array(z.number().min(0).max(6)).optional().default([]),
  max_fire_level: z.number().min(0).max(4).optional().default(4),
  duration_min: z.number().positive(),
  difficulty: z.enum(['easy', 'moderate', 'hard']),
  title_ca: z.string(),
  title_es: z.string(),
  title_en: z.string(),
  body_ca: z.string(),
  body_es: z.string(),
  body_en: z.string(),
  official_link: z.string().url(),
});

export type Plan = z.infer<typeof PlanSchema>;

export function normalizeText(s: string): string {
  return s.toLowerCase().replace(/\s+/g, ' ').trim();
}

export function verifyQuoteExists(quote: string, rawExcerpt: string): boolean {
  if (!quote || quote.length < 12) return false;
  return normalizeText(rawExcerpt).includes(normalizeText(quote));
}

export function isItemExpired(
  item: Pick<StatusItem, 'expires_at' | 'manual_override' | 'override_expires_at'>,
  now = new Date()
): boolean {
  if (item.manual_override && item.override_expires_at) {
    if (now.getTime() > new Date(item.override_expires_at).getTime()) {
      return true;
    }
  }
  return now.getTime() > new Date(item.expires_at).getTime();
}

export function computeDisplayState(
  item: Pick<StatusItem, 'state' | 'source_url' | 'expires_at' | 'manual_override' | 'override_expires_at'>,
  now = new Date()
): TrafficLight {
  if (!item.source_url?.startsWith('https://')) return 'UNCONFIRMED';
  if (isItemExpired(item, now)) {
    return item.state === 'CLOSED' ? 'CLOSED' : 'UNCONFIRMED';
  }
  return item.state;
}

export function computeGlobalState(items: StatusItem[], now = new Date()): TrafficLight {
  const states = items.map((item) => computeDisplayState(item, now));
  if (states.includes('CLOSED')) return 'CLOSED';
  if (states.includes('CAUTION')) return 'CAUTION';
  if (states.includes('UNCONFIRMED')) return 'UNCONFIRMED';
  return 'OPEN';
}

export function filterPlansForToday(
  plans: Plan[],
  statusItems: StatusItem[],
  fireLevel = 0,
  now = new Date()
): Plan[] {
  const weekday = now.getDay(); // 0 = Sun, 1 = Mon...
  const stateMap = new Map<DomainArea, TrafficLight>();
  for (const item of statusItems) {
    stateMap.set(item.area, computeDisplayState(item, now));
  }

  return plans.filter((plan) => {
    if (plan.closed_weekdays.includes(weekday)) return false;
    if (fireLevel > plan.max_fire_level) return false;
    for (const area of plan.required_areas) {
      if (stateMap.get(area) === 'CLOSED') return false;
    }
    return true;
  });
}
