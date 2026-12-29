import type { APIRoute } from 'astro';
import statusData from '../data/status.json';

const SLUGS = [
  { slug: '', priority: '1.0', changefreq: 'daily' },
  { slug: 'guies/com-arribar', priority: '0.9', changefreq: 'weekly' },
  { slug: 'guies/sant-jeroni', priority: '0.9', changefreq: 'weekly' },
  { slug: 'guies/abadia-escolania', priority: '0.9', changefreq: 'weekly' },
  { slug: 'fonts', priority: '0.7', changefreq: 'weekly' },
  { slug: 'historic', priority: '0.7', changefreq: 'weekly' },
  { slug: 'avis-legal', priority: '0.3', changefreq: 'monthly' },
] as const;

const LANGS = [
  { code: 'ca', prefix: '' },
  { code: 'es', prefix: '/es' },
  { code: 'en', prefix: '/en' },
] as const;

function buildUrl(site: URL, base: string, prefix: string, slug: string): string {
  const cleanBase = base.replace(/\/+$/, '');
  const cleanSlug = slug.replace(/^\/+|\/+$/g, '');
  const path = cleanSlug ? `${cleanBase}${prefix}/${cleanSlug}/` : `${cleanBase}${prefix}/`;
  return new URL(path, site).href;
}

export const GET: APIRoute = ({ site }) => {
  const origin = site ?? new URL('https://montserratavui.cat');
  const base = import.meta.env.BASE_URL || '/';
  const lastmod = statusData.generated_at;

  const entries: string[] = [];

  for (const item of SLUGS) {
    const alternates = LANGS.map((l) => ({
      code: l.code,
      href: buildUrl(origin, base, l.prefix, item.slug),
    }));
    const xDefault = alternates.find((a) => a.code === 'en')!.href;

    for (const alt of alternates) {
      const linksXml = [
        ...alternates.map(
          (a) => `    <xhtml:link rel="alternate" hreflang="${a.code}" href="${a.href}" />`
        ),
        `    <xhtml:link rel="alternate" hreflang="x-default" href="${xDefault}" />`,
      ].join('\n');

      entries.push(`  <url>
    <loc>${alt.href}</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>${item.changefreq}</changefreq>
    <priority>${item.priority}</priority>
${linksXml}
  </url>`);
    }
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:xhtml="http://www.w3.org/1999/xhtml">
${entries.join('\n')}
</urlset>
`;

  return new Response(xml, {
    status: 200,
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
};
