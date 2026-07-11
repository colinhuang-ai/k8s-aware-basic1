import { defineConfig } from 'astro/config';

// Static site (SSG) — builds to ./dist, deploy straight to Cloudflare Pages/Workers.
// Đổi `site` thành domain thật của bạn khi deploy (dùng cho canonical URL, sitemap...).
export default defineConfig({
  site: 'https://k8s-cicd-ebook.pages.dev',
  markdown: {
    shikiConfig: {
      theme: 'github-dark',
      wrap: true,
    },
  },
});
