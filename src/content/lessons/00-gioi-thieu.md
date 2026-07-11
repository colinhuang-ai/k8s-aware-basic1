---
title: "Giới thiệu & Lộ trình học"
session: 0
duration: "Mở đầu"
order: 0
summary: "Vì sao khóa học đi theo thứ tự này, và bạn sẽ đạt được gì sau 8 giờ."
---

Ebook này bám sát **syllabus workshop 8 giờ / 5 session**. Điểm khác biệt: mỗi bài không chỉ trả lời *“làm thế nào”* mà tập trung vào ***“tại sao”***— vì hiểu lý do đằng sau một khái niệm mới là thứ giúp bạn tự xử lý được tình huống mới, thay vì học vẹt câu lệnh.

## Bạn sẽ đạt được gì

Sau khi đọc hết và làm hết lab, bạn có thể:

- Giải thích được **tại sao cần Kubernetes** thay vì chạy container thủ công.
- Tự dựng cluster local bằng Minikube, deploy một ứng dụng FE + BE thật.
- Viết YAML cho Pod / Deployment / Service và hiểu từng dòng để làm gì.
- Phân quyền truy cập bằng **RBAC** theo môi trường (dev / staging).
- Phân biệt **K8s tự quản vs managed (EKS, ECS, GKE)** và biết khi nào chọn cái nào.
- Dựng một pipeline **CI/CD** hoàn chỉnh: commit → GitHooks → Jenkins → build → test → deploy.

## Vì sao lộ trình đi theo thứ tự này

> Mỗi session là một lớp nền cho session sau. Bỏ qua nền tảng sẽ khiến các phần sau trở thành "phép thuật".

| Session | Chủ đề | Vì sao đặt ở đây |
|---|---|---|
| 1 | Foundations + Cloud landscape | Phải hiểu *vấn đề* orchestration giải quyết trước khi học *công cụ*. |
| 2 | Minikube, Pod, Deployment, YAML | Bắt tay làm ngay trên máy local để biến lý thuyết thành trực giác. |
| 3 | Networking, Multi-env, RBAC | Ứng dụng thật cần nhiều thành phần nói chuyện với nhau — và cần kiểm soát ai được làm gì. |
| 4 | AI Deployment + Managed K8s | Chuẩn hóa deployment ở mức production, rồi mở rộng lên cloud. |
| 5 | CI/CD: GitHooks → Jenkins | Khép vòng: tự động hóa để mỗi commit tự build – test – deploy. |

## Cách dùng ebook

- **Nội dung** (menu trên): đọc lý thuyết theo thứ tự.
- **Bài giải**: lời giải chi tiết cho từng lab — nên tự làm trước rồi mới xem.
- **Reference**: nơi bạn tự thêm link ebook, video, tài liệu.

## Chuẩn bị môi trường

Cài sẵn trước khi vào lab:

```bash
# Kiểm tra công cụ đã sẵn sàng
docker version
kubectl version --client
minikube version
git --version
```

Nếu cả bốn lệnh trên chạy được, bạn đã sẵn sàng cho Session 1.
