# Kubernetes & CI/CD — Ebook

Ebook chi tiết theo syllabus workshop 8 giờ / 5 session, xây bằng [Astro](https://astro.build), deploy lên Cloudflare.

Bài học viết bằng Markdown (`src/content/`), thiên về **“tại sao”**. Menu: **Nội dung · Bài giải · Reference**.

## Bắt đầu nhanh

```bash
npm install
npm run dev      # http://localhost:4321
```

## Build & Deploy Cloudflare

```bash
npm run build    # -> dist/
npx wrangler pages deploy dist --project-name k8s-cicd-ebook
```

Hoặc nối GitHub với Cloudflare Pages (build command `npm run build`, output `dist`).

## Sửa nội dung

- Bài học: `src/content/lessons/*.md`
- Bài giải: `src/content/solutions/*.md`
- Link tham khảo: `src/pages/reference.md`

Chi tiết cách vận hành & thêm bài: xem [`skill.md`](./skill.md).
