# Syllabus: Introduction to Kubernetes & CI/CD

**Thời lượng:** 8 giờ (1 ngày) · **Hình thức:** Lý thuyết + Lab thực hành · **Cấp độ:** Beginner → Intermediate

## Mục tiêu học tập
Kết thúc buổi học, học viên có thể:
- Giải thích kiến trúc K8s và vai trò từng thành phần (Node, Pod, Service, Deployment, RBAC...).
- Tự cài Minikube, deploy ứng dụng FE + BE có sẵn, cấu hình network giao tiếp giữa 2 tầng.
- Viết YAML manifest cho Pod / Deployment / Service và phân quyền bằng RBAC.
- Phân biệt K8s tự quản vs. managed service (EKS, ECS, GKE) và biết khi nào chọn cái nào.
- Dựng pipeline CI/CD cơ bản: GitHooks → Jenkins → build/test/deploy.
- Dùng AI (Claude/Copilot) để sinh manifest, script shell và tăng tốc thao tác.

## Yêu cầu chuẩn bị (gửi trước buổi học)
- Laptop RAM ≥ 8GB, đã cài **Docker Desktop**, **kubectl**, **Minikube**, **Git**.
- Tài khoản GitHub cá nhân.
- Clone sẵn repo mẫu (FE: React/Next; BE: Go service) do giảng viên cung cấp.
- (Tùy chọn) Tài khoản AWS/GCP free-tier cho phần demo cloud.

---

## Cấu trúc 5 session (7.5h học + 0.5h nghỉ)

| # | Session | Thời lượng | Trọng tâm |
|---|---------|-----------|-----------|
| 1 | Container & K8s Foundations + Cloud Landscape | 90' | Lý thuyết + demo |
| 2 | Minikube, Pod, Deployment & YAML | 90' | Lab |
| 3 | Networking (FE↔BE), Multi-env & RBAC | 90' | Lab |
| 4 | AI-Assisted Deployment + Managed K8s (EKS/ECS) | 90' | Lab + demo |
| 5 | CI/CD: GitHooks → Jenkins → Deploy | 90' | Lab |

*Nghỉ giải lao 2×15' giữa các session.*

---

## Session 1 — Container & K8s Foundations + Cloud Landscape (90')

**Lý thuyết (55')**
- Vì sao cần orchestration: từ Docker container → vấn đề scale, self-healing, rollout.
- Kiến trúc K8s: **Control Plane** (API Server, etcd, Scheduler, Controller Manager) vs **Worker Node** (kubelet, kube-proxy, container runtime).
- Các đối tượng cốt lõi: **Cluster → Node → Pod → Deployment/ReplicaSet → Service**.
- Khái niệm khai báo (declarative) và vòng đời reconcile (desired vs actual state).
- **Cloud landscape:**
  - **EKS** (AWS managed K8s) — control plane do AWS quản lý.
  - **ECS** (AWS, không phải K8s) — orchestration riêng của AWS, so sánh khi nào dùng ECS vs EKS.
  - **GKE** & **Google Cloud Build** — CI/CD serverless, build container image thẳng lên Artifact Registry.
  - Bảng so sánh: tự quản (Minikube/kubeadm) vs managed (EKS/GKE) — chi phí, vận hành, độ khó.

**Demo dẫn dắt (25')**
- `kubectl get nodes/pods` trên một cluster có sẵn để học viên "nhìn thấy" các khái niệm.

**Lab 1 – Warm-up (10')**
- Kiểm tra môi trường: `docker version`, `kubectl version`, `minikube version`.

---

## Session 2 — Minikube, Pod, Deployment & YAML (90')

**Lý thuyết ngắn (20')**
- Cấu trúc file YAML: `apiVersion`, `kind`, `metadata`, `spec`.
- Pod vs Deployment: tại sao gần như luôn dùng Deployment.

**Lab 2.1 – Dựng cluster local (20')**
- `minikube start` → tạo Node ảo, kết nối vào Cluster.
- `kubectl get nodes` xác nhận Node join cluster.

**Lab 2.2 – Chạy ứng dụng FE & BE bằng Pod (25')**
- Viết `pod-backend.yaml` (image Go BE) và `pod-frontend.yaml`.
- `kubectl apply -f` → `kubectl logs` / `kubectl describe` để debug.

**Lab 2.3 – Chuyển sang Deployment bằng YAML (25')**
- Convert Pod → Deployment, scale replicas, `kubectl rollout`.
- 💡 **AI tip:** dùng Claude/Copilot sinh nhanh manifest YAML từ mô tả bằng lời.

---

## Session 3 — Networking (FE↔BE), Multi-env & RBAC (90')

**Lab 3.1 – Service & network FE↔BE (30')**
- Tạo **Service** (ClusterIP) cho BE, FE gọi BE qua DNS nội bộ (`backend-svc:8080`).
- Expose FE ra ngoài bằng `NodePort` / `minikube service`.

**Lab 3.2 – Giả lập môi trường Dev & Staging (25')**
- Dùng **Namespace** `dev` và `staging` để tách môi trường.
- Deploy cùng app vào 2 namespace, so sánh cấu hình.

**Lý thuyết + Lab 3.3 – RBAC (35')**
- Khái niệm: **Role / ClusterRole**, **RoleBinding / ClusterRoleBinding**, ServiceAccount.
- Lab: tạo user `dev-user` chỉ có quyền `get/list` trong namespace `dev`, **không** được deploy lên `staging`.
- Kiểm chứng bằng `kubectl auth can-i`.

---

## Session 4 — AI-Assisted Deployment + Managed K8s (90')

**Lab 4.1 – AI Deployment cho ứng dụng Go (40')** ⭐ *(yêu cầu trọng tâm)*
- Prompt AI sinh Deployment manifest cho app Go với:
  - `replicas: 3`
  - `livenessProbe` (HTTP GET `/healthz`) — tự restart khi treo.
  - `readinessProbe` (HTTP GET `/ready`) — chỉ nhận traffic khi sẵn sàng.
  - `resources` requests/limits.
- Apply, dùng `kubectl get pods -w` quan sát 3 replica, test self-healing bằng cách `kubectl delete pod`.
- Thảo luận: khác biệt liveness vs readiness, hậu quả khi cấu hình sai.

**Managed K8s – demo/thảo luận (50')**
- **EKS:** tạo cluster (demo `eksctl` hoặc console), so sánh với Minikube.
- **ECS:** task definition & service — orchestration không dùng K8s.
- **Cloud Build / GKE:** build image từ commit → push registry → deploy, giới thiệu mạch nối sang CI/CD ở Session 5.

---

## Session 5 — CI/CD: GitHooks → Jenkins → Deploy (90')

**Lý thuyết (15')**
- GitHooks là gì (`pre-commit`, `post-commit`, `post-receive`), vai trò trigger.
- Luồng CI/CD: commit → hook/webhook → Jenkins → build → unit test → deploy.

**Lab 5.1 – Dựng Jenkins bằng Docker (20')**
- `docker run jenkins/jenkins:lts`, unlock, cài plugin cơ bản.

**Lab 5.2 – Kết nối Git ↔ Jenkins (20')**
- Cấu hình webhook/GitHook để commit lên Git trigger job Jenkins.

**Lab 5.3 – Pipeline bằng Jenkinsfile (25')**
- Viết `Jenkinsfile` (declarative) với stage **Build → Unit Test → Deploy**.
- Deploy image lên cluster K8s (`kubectl apply`).

**Lab 5.4 – AI script (10')**
- 💡 Dùng AI viết **shell script** tự động trigger build khi có commit; review & giải thích script AI sinh ra (không tin tưởng mù quáng).

---

## Đánh giá & Tổng kết (lồng vào cuối Session 5)
- Checklist thực hành: mỗi học viên deploy thành công app FE+BE có Service, 3 replicas + probes, và 1 pipeline chạy được.
- Q&A + tài nguyên học tiếp: kubernetes.io/docs, Helm, GitOps (ArgoCD), production hardening.

---

## Ghi chú về thời lượng
8 giờ là **rất chặt** để cover cả K8s lẫn CI/CD Jenkins. Có 2 hướng nếu thấy quá tải:

1. **Giữ nguyên** — coi Session 4 (managed cloud) và Session 5 (Jenkins) là "giới thiệu + demo" thay vì lab sâu.
2. **Tách 2 ngày** — Ngày 1 thuần K8s (Session 1–4), Ngày 2 chuyên CI/CD.
