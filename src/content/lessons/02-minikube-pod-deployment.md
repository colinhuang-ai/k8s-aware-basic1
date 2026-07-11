---
title: "Minikube, Pod, Deployment & YAML"
session: 2
duration: "90'"
order: 2
summary: "Dựng cluster local, deploy FE + BE, và hiểu từng dòng YAML."
---

## Mục tiêu buổi học

Sau buổi này bạn sẽ:

- Đọc và viết được file YAML của Kubernetes, hiểu **vai trò của từng khối** thay vì học vẹt.
- Dựng được một cluster Kubernetes chạy ngay trên máy mình bằng **minikube**.
- Deploy được một ứng dụng gồm **Frontend (React/Next)** và **Backend (Go)**.
- Hiểu **tại sao** hầu như không ai deploy Pod trần trong thực tế, mà luôn dùng **Deployment**.
- Biết debug bằng `kubectl logs`, `kubectl describe`, và sinh nhanh manifest với `--dry-run`.

Điều quan trọng nhất của buổi này không phải là nhớ lệnh, mà là hiểu **mô hình tư duy khai báo (declarative)** của Kubernetes. Khi đã nắm được nó, mọi loại tài nguyên khác (Service, Ingress, ConfigMap...) đều đọc theo cùng một khuôn.

---

## 1. Cấu trúc file YAML của Kubernetes

Mọi tài nguyên trong Kubernetes — dù là Pod, Deployment hay Service — đều được mô tả bằng một file YAML có **bốn khối gốc** giống nhau:

```yaml
apiVersion: apps/v1        # (1) Nhóm & phiên bản API
kind: Deployment           # (2) Loại tài nguyên
metadata:                  # (3) Thông tin định danh
  name: backend
  labels:
    app: backend
spec:                      # (4) Trạng thái MONG MUỐN
  replicas: 3
  # ...
```

| Khối | Vai trò | Vì sao cần |
| --- | --- | --- |
| `apiVersion` | Cho biết dùng nhóm API nào và phiên bản nào (`v1`, `apps/v1`, `networking.k8s.io/v1`...) | K8s phát triển theo thời gian; versioning giúp cùng một cluster hỗ trợ nhiều schema mà không phá vỡ manifest cũ. |
| `kind` | Loại đối tượng: `Pod`, `Deployment`, `Service`... | Bộ điều khiển (controller) tương ứng sẽ "nhặt" đúng loại này để xử lý. |
| `metadata` | Tên, namespace, **labels**, annotations | `name` để định danh; `labels` là "keo dán" để các tài nguyên tìm nhau (Service tìm Pod qua label). |
| `spec` | Mô tả **trạng thái mong muốn** | Đây là trái tim của mô hình declarative. |

> Vì sao K8s dùng YAML declarative? Bạn **không ra lệnh** "hãy tạo container này, rồi khởi động, rồi..." (imperative). Thay vào đó bạn **khai báo kết quả mong muốn**: "tôi muốn luôn có 3 bản sao của app này đang chạy". Kubernetes có một vòng lặp điều hòa (*reconciliation loop*) liên tục so sánh **trạng thái thực tế** với **trạng thái mong muốn** và tự động sửa sai. Một Pod chết? Nó tạo lại. Một node hỏng? Nó dời Pod sang node khác. Bạn mô tả *cái đích*, K8s lo *cách đi tới đó*.

Đây cũng là lý do YAML nên được lưu trong Git: file chính là **nguồn sự thật (source of truth)** cho hạ tầng của bạn (GitOps).

---

## 2. Pod là gì, và vì sao không nên tạo Pod trần

**Pod** là đơn vị triển khai nhỏ nhất trong Kubernetes. Một Pod bọc **một hoặc vài container** dùng chung network (cùng địa chỉ IP, cùng cổng) và có thể chia sẻ volume. 90% trường hợp một Pod = một container ứng dụng.

Một Pod trần đơn giản:

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: backend
  labels:
    app: backend
spec:
  containers:
    - name: backend
      image: golang:1.22
      ports:
        - containerPort: 8080
```

Trông thì gọn, nhưng **trong thực tế gần như không ai deploy Pod trần**. Lý do:

- **Không tự hồi sinh đúng nghĩa.** Nếu node chứa Pod bị hỏng, Pod đó biến mất vĩnh viễn — không có gì tạo lại nó ở node khác. (Container bên trong Pod restart được, nhưng bản thân Pod thì không được "di dời".)
- **Không scale.** Muốn 3 bản sao? Bạn phải copy file 3 lần với 3 cái tên khác nhau. Cực kỳ thủ công.
- **Không rollout / rollback.** Đổi image sang phiên bản mới nghĩa là xóa Pod cũ tạo Pod mới — có downtime, không có cơ chế triển khai từ từ, không quay lui được.

> Vì sao vẫn học Pod trần? Vì mọi thứ cấp cao hơn (Deployment, StatefulSet, DaemonSet) cuối cùng cũng **tạo ra Pod**. Hiểu Pod là hiểu viên gạch. Nhưng khi xây nhà thật, bạn dùng cần cẩu (Deployment) chứ không bê từng viên gạch bằng tay.

---

## 3. Deployment và ReplicaSet: cần cẩu của Kubernetes

**Deployment** là tài nguyên bạn sẽ dùng hằng ngày cho ứng dụng *stateless* (FE, BE API). Nó giải quyết đúng 3 vấn đề của Pod trần ở trên.

Cơ chế phân tầng:

```
Deployment  ──quản lý──▶  ReplicaSet  ──quản lý──▶  Pod, Pod, Pod...
```

- **ReplicaSet** có đúng một nhiệm vụ: đảm bảo **luôn có đủ số lượng Pod** như khai báo (`replicas: 3`). Một Pod chết → ReplicaSet tạo Pod mới ngay lập tức.
- **Deployment** đứng trên ReplicaSet để quản lý **việc thay đổi phiên bản**.

> Vì sao cần thêm một tầng Deployment mà không dùng ReplicaSet trực tiếp? Vì **rolling update**. Khi bạn đổi image (ví dụ `v1` → `v2`), Deployment sẽ tạo một **ReplicaSet mới** cho `v2` và **giảm dần** ReplicaSet cũ của `v1`: tăng 1 Pod v2 → chờ nó khỏe (Ready) → xóa 1 Pod v1 → lặp lại. Nhờ vậy ứng dụng **không bao giờ chết hẳn** trong lúc cập nhật. Và vì ReplicaSet cũ vẫn còn (chỉ bị scale về 0), bạn có thể **rollback** tức thì bằng cách quay lại nó.

Hai trường quan trọng nối Deployment với Pod là `selector.matchLabels` và `template.metadata.labels` — **chúng phải khớp nhau**, nếu không K8s không biết ReplicaSet phải quản Pod nào và sẽ báo lỗi.

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: backend
spec:
  replicas: 3
  selector:
    matchLabels:
      app: backend        # <-- phải khớp...
  template:
    metadata:
      labels:
        app: backend      # <-- ...với cái này
    spec:
      containers:
        - name: backend
          image: my-backend:1.0
          ports:
            - containerPort: 8080
```

---

## 4. minikube làm gì bên dưới?

Để chạy K8s thật trên máy cá nhân, cách dễ nhất là **minikube** — nó dựng một cluster K8s **một node** ngay trên máy bạn.

```bash
minikube start --driver=docker
```

Bên dưới, lệnh này làm mấy việc:

1. **Tạo một "node" ảo** — thường là một container Docker (hoặc một máy ảo) đóng vai trò vừa là *control plane* vừa là *worker node*.
2. **Cài các thành phần control plane** vào node đó: `kube-apiserver`, `etcd`, `scheduler`, `controller-manager`.
3. **Ghi cấu hình vào kubeconfig** (`~/.kube/config`) và đặt context hiện tại thành `minikube`, để `kubectl` biết phải nói chuyện với API server nào.

> Vì sao cần kubeconfig? `kubectl` chỉ là một *client HTTP*. Nó cần biết **địa chỉ API server** và **thông tin xác thực** để gọi tới. `minikube start` tự điền hết vào kubeconfig nên bạn dùng được `kubectl` ngay mà không cấu hình gì thêm.

Kiểm tra:

```bash
kubectl get nodes
```

```text
NAME       STATUS   ROLES           AGE   VERSION
minikube   Ready    control-plane   2m    v1.30.0
```

`STATUS = Ready` nghĩa là node đã sẵn sàng nhận Pod. Một node duy nhất tên `minikube` đóng cả hai vai — hoàn hảo để học, không dùng cho production.

---

## 5. Deploy Frontend (React/Next) và Backend (Go)

Ta sẽ deploy một hệ gồm 2 phần. Để tập trung vào K8s, phần demo dùng image công khai; phần thật dùng image bạn tự build.

### 5.1. Bắt đầu bằng Pod (để thấy vấn đề)

`pod-frontend.yaml` (dùng `nginx` làm FE demo):

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: frontend
  labels:
    app: frontend
spec:
  containers:
    - name: frontend
      image: nginx:1.27
      ports:
        - containerPort: 80
```

Apply và kiểm tra:

```bash
kubectl apply -f pod-frontend.yaml
kubectl get pods
kubectl describe pod frontend      # xem sự kiện: pull image, schedule, start
kubectl logs frontend              # xem log stdout của container
```

> Vì sao `describe` quan trọng khi debug? Phần **Events** ở cuối output kể lại "tiểu sử" của Pod: đã được scheduler gán vào node chưa, kéo image thành công không, container khởi động lỗi gì. 80% lỗi (`ImagePullBackOff`, `CrashLoopBackOff`) được chẩn đoán ngay tại đây trước khi cần đọc log.

### 5.2. Chuyển sang Deployment (cách làm thật)

`deployment-backend.yaml` (BE Go, ở đây dùng image bạn build; demo có thể thay bằng image bất kỳ):

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: backend
  labels:
    app: backend
spec:
  replicas: 2
  selector:
    matchLabels:
      app: backend
  template:
    metadata:
      labels:
        app: backend
    spec:
      containers:
        - name: backend
          image: my-backend:1.0      # image Go tự build
          ports:
            - containerPort: 8080
```

```bash
kubectl apply -f deployment-backend.yaml
kubectl get deploy,rs,pods          # thấy cả 3 tầng cùng lúc
```

### 5.3. Scale và rollout

```bash
# Scale lên 5 bản sao
kubectl scale deployment/backend --replicas=5

# Cập nhật image sang phiên bản mới (kích hoạt rolling update)
kubectl set image deployment/backend backend=my-backend:2.0

# Theo dõi tiến trình rollout
kubectl rollout status deployment/backend

# Lỡ bản mới lỗi? Quay lui ngay lập tức
kubectl rollout undo deployment/backend
```

> Vì sao `rollout undo` nhanh đến vậy? Vì ReplicaSet cũ **không bị xóa**, chỉ bị scale về 0. Rollback chỉ là scale nó trở lại và scale ReplicaSet mới về 0 — không cần build hay kéo image lại.

---

## 6. Mẹo: dùng AI và `--dry-run` để sinh nhanh manifest

Viết YAML bằng tay dễ sai thụt lề. Mẹo chuẩn của dân K8s là để `kubectl` **tự sinh khung** rồi mới sửa:

```bash
kubectl create deployment backend \
  --image=my-backend:1.0 \
  --replicas=2 \
  --dry-run=client -o yaml > deployment-backend.yaml
```

- `--dry-run=client`: **không thực sự tạo** gì trên cluster, chỉ dựng object trong bộ nhớ.
- `-o yaml`: in ra YAML.

> Vì sao cách này tốt hơn chép mẫu trên mạng? Vì YAML sinh ra luôn khớp với **phiên bản K8s bạn đang chạy** (đúng `apiVersion`, đúng schema). Sau đó bạn dán vào AI/editor và chỉ cần chỉnh những trường thật sự cần (probes, resources, env). Ít lỗi hơn, nhanh hơn, và bạn vẫn hiểu mình đang sửa gì.

Tương tự có thể tạo nhanh khung cho Service, ConfigMap... bằng `kubectl create ... --dry-run=client -o yaml`.

---

## Tổng kết

- YAML của K8s luôn gồm 4 khối: `apiVersion`, `kind`, `metadata`, `spec`. `spec` mô tả **trạng thái mong muốn**, K8s tự điều hòa để đạt được.
- Pod là viên gạch nhỏ nhất nhưng **không tự hồi sinh / scale / rollout** → thực tế dùng **Deployment**.
- Deployment quản ReplicaSet, ReplicaSet giữ đủ số Pod; nhờ hai tầng này mà có **rolling update** và **rollback** tức thì.
- `minikube start` dựng cluster 1 node và điền kubeconfig để `kubectl` dùng ngay.
- Debug bằng `kubectl describe` (xem Events) và `kubectl logs`.
- Sinh manifest nhanh bằng `--dry-run=client -o yaml` để tránh lỗi cú pháp.

Buổi tới ta sẽ cho FE và BE **nói chuyện với nhau** qua Service và mở ra ngoài — nhưng nền tảng "trạng thái mong muốn" của hôm nay là thứ bạn sẽ dùng mãi.
