export type Lang = 'ca' | 'es' | 'en';

export const LANGUAGES: Record<Lang, { label: string; name: string; prefix: string }> = {
  ca: { label: 'CA', name: 'Català', prefix: '' },
  es: { label: 'ES', name: 'Castellano', prefix: '/es' },
  en: { label: 'EN', name: 'English', prefix: '/en' },
};

export function getLocalizedPath(lang: Lang, slug: string = ''): string {
  const base = (import.meta.env.BASE_URL || '/').replace(/\/+$/, '');
  const cleanSlug = slug.replace(/^\/+|\/+$/g, '');
  const prefix = LANGUAGES[lang].prefix;
  if (!cleanSlug) {
    return `${base}${prefix}/`;
  }
  return `${base}${prefix}/${cleanSlug}/`;
}

export const UI = {
  ca: {
    siteName: 'montserratavui.cat',
    tagline: 'Estat de la muntanya, accessos i plans',
    metaDesc: 'Semàfor diari de Montserrat: senders, escalada, carreteres BP-1121/BP-1103, Cremallera, Aeri, temps i Pla Alfa amb fonts oficials.',
    toggleTheme: 'Canviar tema clar/fosc',
    langBanner: 'Prefereixes veure-ho en un altre idioma?',
    globalStatusTitle: 'ESTAT GLOBAL AVUI',
    updatedLabel: 'Act.',
    stationLabel: 'Estació WN 918 m',
    shareBtn: 'Compartir resum del dia',
    shareCopied: 'Resum copiat al porta-retalls!',
    trafficLightTitle: 'SEMÀFOR DIARI',
    sourceLabel: 'Font',
    expiresLabel: 'Caduca',
    expiredBadge: 'Caducat → Sense confirmar',
    states: {
      OPEN: 'OBERT',
      CAUTION: 'PRECAUCIÓ',
      CLOSED: 'TANCAT',
      UNCONFIRMED: 'SENSE CONFIRMAR',
    },
    plansTitle: 'EL PLA D\'AVUI',
    plansSubtitle: 'Filtrat segons l\'estat real de la muntanya avui',
    filters: {
      all: 'Tots',
      kids: 'Amb nens',
      stroller: 'Cotxet',
      dog: 'Amb gos',
      rain: 'Si plou',
      half_day: '½ dia',
      free: 'Gratis',
    },
    noPlansMatch: 'Cap pla encaixa amb aquests filtres i les restriccions d\'avui.',
    minutes: 'min',
    difficulty: { easy: 'Fàcil', moderate: 'Mitjana', hard: 'Exigent' },
    nav: {
      home: 'Inici',
      sources: 'Fonts',
      history: 'Històric',
      legal: 'Avís legal',
    },
    disclaimer: 'Informació orientativa basada en fonts oficials. Prevalen sempre les indicacions d\'Agents Rurals, Bombers, Patronat i Trànsit.',
  },
  es: {
    siteName: 'montserratavui.cat',
    tagline: 'Estado real, accesos y planes',
    metaDesc: 'Semáforo diario de Montserrat: senderos, escalada, carreteras BP-1121/BP-1103, Cremallera, Aeri, tiempo y Plan Alfa con fuentes oficiales.',
    toggleTheme: 'Cambiar tema claro/oscuro',
    langBanner: '¿Prefieres verlo en otro idioma?',
    globalStatusTitle: 'ESTADO GLOBAL HOY',
    updatedLabel: 'Act.',
    stationLabel: 'Estación WN 918 m',
    shareBtn: 'Compartir resumen del día',
    shareCopied: '¡Resumen copiado al portapapeles!',
    trafficLightTitle: 'SEMÁFORO DIARIO',
    sourceLabel: 'Fuente',
    expiresLabel: 'Caduca',
    expiredBadge: 'Caducado → Sin confirmar',
    states: {
      OPEN: 'ABIERTO',
      CAUTION: 'PRECAUCIÓN',
      CLOSED: 'CERRADO',
      UNCONFIRMED: 'SIN CONFIRMAR',
    },
    plansTitle: 'EL PLAN DE HOY',
    plansSubtitle: 'Filtrado según el estado real de la montaña hoy',
    filters: {
      all: 'Todos',
      kids: 'Con niños',
      stroller: 'Carrito',
      dog: 'Con perro',
      rain: 'Si llueve',
      half_day: '½ día',
      free: 'Gratis',
    },
    noPlansMatch: 'Ningún plan encaja con estos filtros y las restricciones de hoy.',
    minutes: 'min',
    difficulty: { easy: 'Fácil', moderate: 'Media', hard: 'Exigente' },
    nav: {
      home: 'Inicio',
      sources: 'Fuentes',
      history: 'Histórico',
      legal: 'Aviso legal',
    },
    disclaimer: 'Información orientativa basada en fuentes oficiales. Prevalecen siempre las indicaciones de Agents Rurals, Bombers, Patronat y Trànsit.',
  },
  en: {
    siteName: 'montserratavui.cat',
    tagline: 'Live mountain status, access & day-trip plans',
    metaDesc: 'Daily Montserrat status: trails, climbing, BP-1121/BP-1103 roads, Rack Railway, Cable Car, weather & fire risk from official sources.',
    toggleTheme: 'Toggle light/dark theme',
    langBanner: 'Prefer another language?',
    globalStatusTitle: 'TODAY\'S STATUS',
    updatedLabel: 'Updated',
    stationLabel: 'Station WN 918 m',
    shareBtn: 'Share today\'s summary',
    shareCopied: 'Summary copied to clipboard!',
    trafficLightTitle: 'DAILY TRAFFIC LIGHT',
    sourceLabel: 'Source',
    expiresLabel: 'Expires',
    expiredBadge: 'Expired → Unconfirmed',
    states: {
      OPEN: 'OPEN',
      CAUTION: 'CAUTION',
      CLOSED: 'CLOSED',
      UNCONFIRMED: 'UNCONFIRMED',
    },
    plansTitle: 'TODAY\'S PLAN',
    plansSubtitle: 'Filtered by today\'s live mountain conditions',
    filters: {
      all: 'All',
      kids: 'Kids',
      stroller: 'Stroller',
      dog: 'Dog',
      rain: 'Rainy day',
      half_day: 'Half day',
      free: 'Free',
    },
    noPlansMatch: 'No plans match these filters under today\'s conditions.',
    minutes: 'min',
    difficulty: { easy: 'Easy', moderate: 'Moderate', hard: 'Challenging' },
    nav: {
      home: 'Home',
      sources: 'Sources',
      history: 'Incident log',
      legal: 'Legal notice',
    },
    disclaimer: 'Informational guide based on official sources. Always follow instructions from Agents Rurals, Bombers, Patronat, and Trànsit.',
  },
} as const;
