---
title: "AI Deployment + Managed K8s (EKS/ECS)"
session: 4
duration: "90'"
order: 4
summary: "Deployment chuẩn production với probes, và mở rộng lên EKS/ECS/Cloud Build."
---

# Session 4 — AI Deployment + Managed K8s (EKS/ECS)

Ở các session trước, chúng ta đã chạy được Pod và biết cách phơi ứng dụng qua Service. Nhưng một Pod đơn lẻ chưa đủ để gọi là "production". Trong bài này, ta trả lời câu hỏi cốt lõi: **làm sao để ứng dụng luôn sống, tự phục hồi, không rớt traffic khi cập nhật, và chạy được trên hạ tầng cloud thật (EKS/ECS)?**

Trọng tâm không phải là "gõ lệnh gì", mà là **vì sao** Kubernetes thiết kế các cơ chế đó, và điều gì xảy ra nếu bạn cấu hình sai.

---

## 1. Deployment chuẩn production: vì sao cần nhiều replicas?

Một `Pod` trần (bare Pod) có một vấn đề chí mạng: nếu node chứa nó chết, hoặc bạn lỡ tay xóa nó, thì **không có ai đứng ra tạo lại**. Pod biến mất là biến mất luôn.

`Deployment` là một lớp quản lý cao hơn. Bạn khai báo "tôi muốn luôn có N bản sao (replica) của ứng dụng này", và Kubernetes qua `ReplicaSet` sẽ liên tục so sánh **trạng thái mong muốn (desired state)** với **trạng thái thực tế (actual state)**, rồi tự điều chỉnh cho khớp.

> Vì sao: Kubernetes vận hành theo mô hình *declarative* (khai báo) chứ không *imperative* (ra lệnh). Bạn mô tả kết quả mong muốn, control loop tự làm phần còn lại. Đây là lý do hệ thống có khả năng "tự chữa lành".

Việc chạy **nhiều replicas** (thường tối thiểu 3 cho production) mang lại ba lợi ích:

| Lợi ích | Giải thích |
|---------|-----------|
| **High Availability (HA)** | Một replica chết, các replica còn lại vẫn phục vụ. Người dùng không bị gián đoạn. |
| **Chịu tải (load)** | Traffic được Service chia đều ra nhiều Pod, mỗi Pod gánh một phần. |
| **Rolling update không downtime** | Khi deploy phiên bản mới, K8s thay từng Pod một, luôn giữ đủ Pod sống để phục vụ. |

Về **rolling update**: khi bạn đổi image trong Deployment, K8s không giết hết Pod cũ rồi mới tạo Pod mới (như vậy sẽ có khoảng chết). Thay vào đó nó tuân theo chiến lược `RollingUpdate` với hai tham số:

```yaml
strategy:
  type: RollingUpdate
  rollingUpdate:
    maxUnavailable: 1   # tối đa 1 Pod được phép "thiếu" trong lúc update
    maxSurge: 1         # cho phép tạo thêm 1 Pod vượt số replicas trong lúc update
```

> Vì sao: `maxUnavailable` và `maxSurge` là cách bạn đánh đổi giữa *tốc độ deploy* và *khả năng phục vụ*. Đặt `maxUnavailable: 0` cùng `maxSurge: 1` là an toàn nhất (luôn đủ Pod), nhưng deploy chậm hơn vì phải chờ Pod mới sẵn sàng trước khi gỡ Pod cũ. Chính ở đây, `readinessProbe` (mục sau) mới là thứ quyết định "Pod mới đã sẵn sàng chưa".

Với ba replicas, nếu chẳng may một Pod bị `delete`, Deployment lập tức tạo lại Pod thứ ba — đây chính là hành vi **self-healing** mà bài lab sẽ kiểm chứng.

---

## 2. livenessProbe vs readinessProbe — điểm khác biệt sống còn

Đây là phần bị hiểu sai nhiều nhất. Hai probe nghe na ná nhau nhưng **giải quyết hai vấn đề hoàn toàn khác nhau** và hậu quả khi nhầm lẫn rất khác nhau.

### livenessProbe — "Container này còn sống không?"

Kubernetes định kỳ kiểm tra liveness. Nếu probe **thất bại liên tục** vượt ngưỡng, K8s kết luận container đã "chết hoặc treo" và **khởi động lại (restart) chính container đó**.

Dùng cho các tình huống: deadlock, vòng lặp treo, memory leak khiến app không phản hồi nữa. Restart là cách "đá cho tỉnh".

### readinessProbe — "Container này đã sẵn sàng nhận traffic chưa?"

Nếu readiness thất bại, K8s **KHÔNG restart** container. Thay vào đó, nó **gỡ Pod khỏi danh sách endpoints của Service**, tức là ngừng gửi traffic tới Pod đó cho đến khi nó ready trở lại.

Dùng cho: app đang khởi động chưa nạp xong config/cache, hoặc tạm thời quá tải, hoặc đang mất kết nối tới database phía sau.

### Hậu quả khi cấu hình SAI — đây mới là bài học

| Sai lầm | Hậu quả |
|---------|---------|
| Dùng **liveness** cho việc lẽ ra là readiness (ví dụ: liveness fail khi DB tạm chậm) | K8s **restart liên tục** container. DB chậm không được chữa bằng restart → **CrashLoopBackOff**, làm tình hình tệ hơn. |
| `initialDelaySeconds` của liveness **quá ngắn** so với thời gian khởi động app | App chưa kịp boot đã bị coi là "chết" → restart vô hạn, không bao giờ chạy được. |
| Không có **readiness**, chỉ có liveness | Trong lúc rolling update, Pod mới nhận traffic ngay khi vừa start (dù chưa nạp xong) → user gặp lỗi 500. |
| readiness quá nhạy (failureThreshold = 1) | Một cú nghẽn nhẹ cũng khiến Pod bị gỡ khỏi Service → mất năng lực phục vụ không cần thiết. |

> Vì sao: Nguyên tắc vàng — **liveness quyết định SỐNG/CHẾT (restart), readiness quyết định NHẬN TRAFFIC hay không (endpoints)**. Nhầm hai cái này là nguyên nhân số một của các sự cố "app cứ restart mãi không lên" trong thực tế.

### startupProbe — nhắc ngắn

Với app khởi động **rất chậm** (JVM lớn, migration DB lúc boot...), việc dùng `initialDelaySeconds` lớn cho liveness là vụng về. `startupProbe` sinh ra để giải quyết: trong lúc startupProbe chưa pass, liveness và readiness **bị hoãn**. Khi startupProbe pass lần đầu, liveness mới bắt đầu hoạt động. Nhờ đó app chậm không bị liveness "giết oan" lúc khởi động, mà sau khi lên rồi vẫn được giám sát chặt.

---

## 3. resources: requests và limits — vì sao bắt buộc phải khai báo

Mỗi container nên khai báo tài nguyên:

```yaml
resources:
  requests:
    cpu: "100m"       # 0.1 core — mức TỐI THIỂU đảm bảo
    memory: "128Mi"
  limits:
    cpu: "500m"       # trần CPU
    memory: "256Mi"   # trần RAM — vượt là bị giết
```

- **requests** là lượng tài nguyên K8s **cam kết dành riêng** cho container. Scheduler dùng con số này để **quyết định đặt Pod vào node nào** (node phải còn đủ request chưa dùng).
- **limits** là **trần cứng**. CPU vượt limit thì bị *throttle* (bóp lại, chậm đi). RAM vượt limit thì container bị **OOMKilled** (Out Of Memory) — kernel giết tiến trình.

> Vì sao cần requests: Không khai request thì scheduler "mù" về nhu cầu thật, có thể nhồi quá nhiều Pod lên một node, gây tranh chấp và sập cả node. Request là cơ sở để scheduling công bằng và ổn định.

> Vì sao cần limits: Không có limit RAM thì một Pod rò rỉ bộ nhớ có thể ăn hết RAM của node, kéo theo các Pod hàng xóm chết chùm ("noisy neighbor"). Limit là tường lửa cô lập sự cố.

Lưu ý về OOMKill: nếu bạn thấy Pod restart với lý do `OOMKilled`, gần như chắc chắn `memory.limits` đặt quá thấp so với nhu cầu thực — cần đo lại và nâng lên, chứ không phải lỗi "ngẫu nhiên".

---

## 4. Dùng AI để sinh manifest — nhanh, nhưng phải review

AI (như Claude) rất giỏi việc sinh nhanh một Deployment/Service YAML từ mô tả bằng lời. Đây là cách viết prompt tốt:

```text
Viết một Kubernetes Deployment cho app Go tên "go-api":
- image: myrepo/go-api:1.0.0, cổng 8080
- 3 replicas
- livenessProbe httpGet /healthz, readinessProbe httpGet /ready
- resources: requests 100m/128Mi, limits 500m/256Mi
- kèm một Service kiểu ClusterIP cổng 80 -> 8080
Trả về YAML thuần, có comment giải thích từng probe.
```

Prompt tốt = **nêu rõ ràng buộc cụ thể** (tên, image, cổng, số replica, ngưỡng probe, tài nguyên). Prompt mơ hồ ("viết deployment cho tôi") sẽ nhận về giá trị mặc định chung chung, thường không hợp production.

> Vì sao phải review, không tin mù quáng: AI có thể (1) đặt `initialDelaySeconds` không phù hợp với app của bạn, (2) bịa tên image/registry, (3) quên `readinessProbe`, (4) dùng `latest` tag (chống chỉ định trong production vì không tái lập được), hoặc (5) đặt limits phi thực tế. Manifest là hạ tầng chạy thật — một dòng sai có thể gây CrashLoopBackOff hoặc lỗ hổng bảo mật. **Luôn đọc lại từng trường, đối chiếu với app thật, rồi mới `apply`.**

Checklist review nhanh: image tag cố định (không `latest`)? probe trỏ đúng endpoint có thật trong code? requests/limits hợp lý? số replica đúng? có Service khớp `selector` với `labels` của Pod không?

---

## 5. Managed Kubernetes: từ Minikube lên cloud thật

Minikube tuyệt vời để học, nhưng nó là cụm **một node chạy trên máy bạn** — không có HA thật, tắt máy là mất. Production cần managed platform.

### EKS (Amazon Elastic Kubernetes Service)

Với EKS, **AWS quản lý control plane** (API server, etcd, scheduler) — bạn không phải tự vá lỗi, sao lưu etcd, hay lo control plane sập. Bạn chỉ quản các worker node (hoặc dùng Fargate để khỏi quản luôn node).

Tạo cụm nhanh nhất bằng `eksctl`:

```bash
eksctl create cluster \
  --name go-demo \
  --region ap-southeast-1 \
  --nodes 3 \
  --node-type t3.small
```

Điểm mấu chốt: **manifest của bạn KHÔNG đổi**. Cùng file Deployment/Service chạy trên Minikube sẽ chạy y hệt trên EKS (chỉ khác Service `LoadBalancer` sẽ tạo ra một ELB thật của AWS thay vì phải `minikube tunnel`).

| | Minikube | EKS |
|---|---|---|
| Số node | 1 (máy bạn) | Nhiều, đa vùng khả dụng |
| Control plane | Bạn chịu | AWS quản, có SLA |
| LoadBalancer | Giả lập / tunnel | ELB thật |
| Mục đích | Học, dev | Production |

### ECS (Elastic Container Service) — orchestration KHÔNG dùng K8s

ECS là bộ điều phối container **riêng của AWS**, không phải Kubernetes. Hai khái niệm cốt lõi:

- **Task Definition**: bản mô tả "chạy container nào, image gì, CPU/RAM bao nhiêu, cổng nào" — vai trò hao hao Pod spec.
- **Service**: đảm bảo luôn có N task chạy và gắn với load balancer — vai trò hao hao Deployment + Service của K8s.

> Vì sao/khi nào chọn ECS thay EKS: Chọn ECS khi bạn đã "all-in AWS", muốn vận hành **đơn giản nhất có thể**, không cần hệ sinh thái add-on phong phú của K8s, và team không muốn học đường cong dốc của Kubernetes. Chọn EKS khi bạn cần chuẩn mở, đa cloud, hoặc đã có sẵn manifest/kỹ năng K8s. ECS đổi lấy sự đơn giản bằng việc **khóa vào AWS (vendor lock-in)**.

### Cloud Build / GKE — nối sang CI/CD

Đích cuối là **tự động hóa**: lập trình viên push code, phần còn lại tự chạy. Trên Google Cloud, luồng điển hình:

```text
git push  ->  Cloud Build (theo trigger từ commit)
          ->  build Docker image
          ->  push image lên Artifact Registry
          ->  kubectl apply / deploy lên GKE
```

Đây chính là cầu nối sang chủ đề **CI/CD** của session tiếp theo: image được build từ đúng commit, gắn tag bằng SHA của commit (tái lập được), và deploy tự động. Con người không còn `docker build` bằng tay nữa.

> Vì sao đây là bước trưởng thành: khi build/deploy tự động và tái lập được, bạn loại bỏ lỗi "chạy được trên máy tôi", và mỗi lần deploy đều có dấu vết truy được về commit. Đó là nền tảng của vận hành production đáng tin cậy.

---

## Tổng kết

- **Deployment + nhiều replicas** cho HA, chịu tải và rolling update không downtime.
- **liveness** quyết định restart (sống/chết); **readiness** quyết định nhận traffic hay không. Nhầm lẫn = CrashLoopBackOff hoặc rớt traffic.
- **requests/limits** giữ cho scheduling ổn định và cô lập sự cố; sai limit RAM = OOMKilled.
- Dùng **AI để sinh manifest** cho nhanh, nhưng **luôn review** trước khi apply.
- **EKS/ECS/GKE** đưa bạn từ Minikube lên hạ tầng thật; cùng manifest, control plane do cloud quản.

Trong bài lab, bạn sẽ tự tay xây một app Go với `/healthz` và `/ready`, đóng gói Docker, và deploy bằng Deployment 3 replicas có đủ probe — rồi kiểm chứng self-healing.
