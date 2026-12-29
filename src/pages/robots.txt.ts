import type { APIRoute } from 'astro';

export const GET: APIRoute = ({ site }) => {
  const origin = site ?? new URL('https://montserratavui.cat');
  const base = (import.meta.env.BASE_URL || '/').replace(/\/+$/, '');
  const sitemapUrl = new URL(`${base}/sitemap.xml`, origin).href;
  const llmsUrl = new URL(`${base}/llms.txt`, origin).href;
  const llmsFullUrl = new URL(`${base}/llms-full.txt`, origin).href;

  const body = `# montserratavui.cat — Search & AI crawler policy
# Official machine-readable guides:
# - ${llmsUrl}
# - ${llmsFullUrl}

User-agent: *
Allow: /

# Explicitly welcome major AI search & citation crawlers
User-agent: GPTBot
Allow: /

User-agent: OAI-SearchBot
Allow: /

User-agent: ChatGPT-User
Allow: /

User-agent: ClaudeBot
Allow: /

User-agent: Claude-Web
Allow: /

User-agent: PerplexityBot
Allow: /

User-agent: Google-Extended
Allow: /

User-agent: Applebot-Extended
Allow: /

Sitemap: ${sitemapUrl}
`;

  return new Response(body, {
    status: 200,
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};
