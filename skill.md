# skill.md — Ebook K8s & CI/CD (Astro + Cloudflare)

File này mô tả cấu trúc và "cách làm" của ebook để **bạn (hoặc AI)** dễ chỉnh sửa và thêm nội dung sau này. Coi đây như "hướng dẫn vận hành" của dự án.

---

## 1. Ebook này là gì

- Trang tĩnh (SSG) xây bằng **Astro**, deploy lên **Cloudflare Pages/Workers**.
- Bài học viết bằng **Markdown** trong `src/content/` → không cần biết code vẫn sửa được.
- Menu trên đầu có 3 mục: **Nội dung** (bài học), **Bài giải** (lời giải lab), **Reference** (link ebook/video bạn tự thêm).

## 2. Cấu trúc thư mục

```
ebook/
├── astro.config.mjs          # cấu hình Astro (đổi `site` thành domain thật)
├── package.json              # scripts: dev / build / preview / deploy
├── wrangler.jsonc            # cấu hình deploy Cloudflare Workers (tùy chọn)
├── src/
│   ├── content.config.ts     # ĐỊNH NGHĨA schema frontmatter (lessons, solutions)
│   ├── content/
│   │   ├── lessons/          # 📝 BÀI HỌC — sửa ở đây
│   │   │   ├── 00-gioi-thieu.md
│   │   │   ├── 01-foundations.md
│   │   │   ├── 02-minikube-pod-deployment.md
│   │   │   ├── 03-networking-rbac.md
│   │   │   ├── 04-ai-deployment-managed.md
│   │   │   └── 05-cicd-jenkins.md
│   │   └── solutions/        # 📝 BÀI GIẢI — sửa ở đây
│   │       ├── 02-lab-deployment.md
│   │       ├── 03-lab-networking-rbac.md
│   │       ├── 04-lab-go-deployment.md
│   │       └── 05-lab-jenkins-pipeline.md
│   ├── pages/
│   │   ├── index.astro           # trang chủ
│   │   ├── reference.md          # 📝 TRANG REFERENCE — thêm link ở đây
│   │   ├── noi-dung/             # tự render từ collection "lessons"
│   │   └── bai-giai/             # tự render từ collection "solutions"
│   ├── layouts/                  # khung trang (ít khi phải sửa)
│   ├── components/Header.astro   # menu trên cùng
│   └── styles/global.css         # toàn bộ CSS / màu sắc
└── skill.md                      # file này
```

## 3. Công việc thường gặp — làm thế nào

### 3.1. Thêm một bài học mới (mục "Nội dung")
1. Tạo file mới trong `src/content/lessons/`, ví dụ `06-helm.md`.
2. Dán frontmatter (bắt buộc đúng các trường sau):
   ```markdown
   ---
   title: "Helm — Package Manager cho K8s"
   session: 6
   duration: "60'"      # tùy chọn
   order: 6             # QUYẾT ĐỊNH THỨ TỰ hiển thị (số nhỏ lên trước)
   summary: "Vì sao cần Helm và cách đóng gói ứng dụng."
   ---
   ```
3. Viết nội dung bằng Markdown bên dưới. Xong. Trang tự xuất hiện ở menu **Nội dung**, sidebar, và prev/next.

### 3.2. Thêm một bài giải mới (mục "Bài giải")
Giống trên, nhưng tạo file trong `src/content/solutions/` với frontmatter:
```markdown
---
title: "Bài giải — Lab ..."
session: 6        # tùy chọn
order: 5          # thứ tự
summary: "..."
---
```

### 3.3. Thêm link vào Reference
Mở `src/pages/reference.md` → sửa bảng Markdown, dán link vào. Không đụng file nào khác.

### 3.4. Sửa nội dung bài đang có
Mở đúng file `.md` trong `lessons/` hoặc `solutions/`, sửa text. Ảnh dùng cú pháp:
```markdown
![Mô tả ảnh](https://url-anh-tren-mang.svg)
```
> Nguyên tắc: **không tự sinh ảnh**, dùng URL ảnh có sẵn trên mạng (logo chính thức, sơ đồ tài liệu chính thức, Wikimedia Commons). Ảnh chỉ cần URL công khai là hiện được.

### 3.5. Đổi menu / màu sắc / tên
- Menu: `src/components/Header.astro` (mảng `links`).
- Màu, font, khoảng cách: `src/styles/global.css` (các biến `--navy`, `--teal`... ở đầu file).
- Tên brand: `Header.astro` (`brand-mark`, `brand-text`).

## 4. Chạy & deploy

```bash
npm install        # cài lần đầu
npm run dev        # xem thử ở http://localhost:4321
npm run build      # build ra thư mục dist/
npm run preview    # xem thử bản build
```

**Deploy Cloudflare — 2 cách:**

- **Cách A (khuyên dùng, tự động):** đẩy repo lên GitHub → vào Cloudflare Dashboard → *Workers & Pages* → *Create* → *Pages* → *Connect to Git*. Cấu hình build:
  - Build command: `npm run build`
  - Output directory: `dist`
  - Mỗi lần `git push` sẽ tự build & deploy.
- **Cách B (thủ công qua CLI):**
  ```bash
  npm run build
  npx wrangler pages deploy dist --project-name k8s-cicd-ebook
  ```

## 5. Quy ước để AI/bạn thêm "skill" (bài) sau này

Khi muốn nhờ AI viết thêm bài, đưa cho AI đúng thông tin sau:
1. **Đường dẫn file** cần tạo (trong `lessons/` hay `solutions/`).
2. **Frontmatter** theo mẫu ở mục 3.1 / 3.2 (đặc biệt là `order` để đúng thứ tự).
3. Yêu cầu **thiên về WHY**, viết tiếng Việt, dùng heading/bảng/code block/blockquote `> Vì sao:`.
4. Ảnh: chỉ dùng URL công khai có sẵn, **không sinh ảnh**.
5. Không sửa file cấu hình/layout trừ khi thực sự cần.

## 6. Schema (đừng phá)

`src/content.config.ts` định nghĩa các trường frontmatter hợp lệ. Nếu thêm trường mới (vd `tags`), phải khai báo ở đây, nếu không build sẽ báo lỗi. Đây là "hợp đồng" giữa Markdown và code.

---

_Bản ebook theo syllabus "Introduction to Kubernetes & CI/CD — Workshop 8 giờ / 5 session"._
