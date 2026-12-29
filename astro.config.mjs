// @ts-check
import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';

const isGitHubPages = process.env.GITHUB_PAGES === 'true';

export default defineConfig({
  site: isGitHubPages ? 'https://joc7188.github.io' : 'https://montserratavui.cat',
  base: isGitHubPages ? '/montserratavui' : '/',
  vite: {
    plugins: [tailwindcss()],
  },
});
