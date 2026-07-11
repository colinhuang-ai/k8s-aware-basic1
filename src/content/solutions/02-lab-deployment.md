---
title: "Bài giải — Lab Session 2: Pod & Deployment"
session: 2
order: 1
summary: "Lời giải chi tiết: minikube start, chạy FE/BE bằng Pod, chuyển sang Deployment."
---

## Chuẩn bị

Đảm bảo đã cài `docker`, `minikube` và `kubectl`. Kiểm tra nhanh:

```bash
docker version
minikube version
kubectl version --client
```

Nếu cả ba lệnh chạy được, bắt đầu lab.

---

## Lab 2.1 — Khởi động cluster và kiểm tra node

**Bước 1.** Khởi động minikube với driver Docker:

```bash
minikube start --driver=docker
```

**Bước 2.** Kiểm tra node:

```bash
kubectl get nodes
```

Kết quả mong đợi:

```text
NAME       STATUS   ROLES           AGE   VERSION
minikube   Ready    control-plane   1m    v1.30.0
```

**Giải thích output:**

| Cột | Ý nghĩa |
| --- | --- |
| `NAME` | Tên node (mặc định trùng tên cluster: `minikube`). |
| `STATUS` | `Ready` = node đã sẵn sàng nhận Pod. Nếu là `NotReady`, chờ thêm hoặc xem `minikube status`. |
| `ROLES` | `control-plane` — vì minikube gộp control plane và worker vào **một** node. |
| `VERSION` | Phiên bản Kubernetes đang chạy. |

> Vì sao chỉ có 1 node? minikube là môi trường học/dev. Một node đóng cả hai vai trò để nhẹ máy. Production sẽ có nhiều worker node tách biệt.

---

## Lab 2.2 — Chạy FE và BE bằng Pod trần

**Bước 1.** Tạo `pod-backend.yaml` (Backend Go):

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
      command: ["sh", "-c", "echo BE up; sleep 3600"]
      ports:
        - containerPort: 8080
```

> Vì sao có `command`? Image `golang` gốc không tự chạy server nào cả — nếu không cho lệnh, container sẽ thoát ngay và Pod rơi vào `CrashLoopBackOff`. Ở đây ta cho nó "sống" để quan sát. App Go thật sẽ dùng image bạn tự build với binary làm entrypoint.

**Bước 2.** Tạo `pod-frontend.yaml` (Frontend demo bằng nginx):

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

**Bước 3.** Apply cả hai:

```bash
kubectl apply -f pod-backend.yaml
kubectl apply -f pod-frontend.yaml
kubectl get pods
```

Kết quả:

```text
NAME       READY   STATUS    RESTARTS   AGE
backend    1/1     Running   0          20s
frontend   1/1     Running   0          18s
```

**Bước 4.** Kiểm tra logs và describe:

```bash
kubectl logs backend                 # thấy dòng "BE up"
kubectl describe pod frontend        # xem phần Events ở cuối
```

> Vì sao xem `describe`? Nếu Pod không `Running`, phần **Events** cho biết chính xác nghẽn ở đâu: kéo image lỗi (`ImagePullBackOff`), chưa gán được node, hay container crash. Đây luôn là bước debug đầu tiên.

**Nhận xét vấn đề:** Thử xóa một Pod và xem điều gì xảy ra:

```bash
kubectl delete pod frontend
kubectl get pods
```

`frontend` biến mất và **không có gì tạo lại**. Đây chính là lý do ta cần Deployment ở lab tiếp theo.

---

## Lab 2.3 — Chuyển Pod thành Deployment, scale và rollout

**Bước 1.** Dọn Pod trần cũ:

```bash
kubectl delete pod backend --ignore-not-found
```

**Bước 2.** Tạo `deployment-backend.yaml` đầy đủ:

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: backend
  labels:
    app: backend
spec:
  replicas: 1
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
          image: golang:1.22
          command: ["sh", "-c", "echo BE up; sleep 3600"]
          ports:
            - containerPort: 8080
```

> Vì sao `selector.matchLabels` phải khớp `template.metadata.labels`? Đó là sợi dây để ReplicaSet nhận biết Pod nào thuộc quyền quản của mình. Nếu hai chỗ này lệch nhau, `kubectl apply` sẽ báo lỗi `selector does not match template labels`.

**Bước 3.** Apply và xem cả 3 tầng:

```bash
kubectl apply -f deployment-backend.yaml
kubectl get deploy,rs,pods
```

```text
NAME                      READY   UP-TO-DATE   AVAILABLE   AGE
deployment.apps/backend   1/1     1            1           10s

NAME                                 DESIRED   CURRENT   READY   AGE
replicaset.apps/backend-6f8c...      1         1         1       10s

NAME                            READY   STATUS    RESTARTS   AGE
pod/backend-6f8c...-abcde       1/1     Running   0          10s
```

> Vì sao thấy cả ReplicaSet dù ta chỉ tạo Deployment? Vì Deployment **tự sinh** ReplicaSet để quản Pod. Bạn không viết ReplicaSet bằng tay bao giờ.

**Bước 4.** Kiểm chứng khả năng tự hồi sinh — xóa Pod:

```bash
kubectl delete pod -l app=backend
kubectl get pods
```

Lần này một Pod mới **được tạo lại ngay** — vì ReplicaSet luôn giữ đủ `replicas`. Đây là điểm khác biệt cốt lõi so với Pod trần.

**Bước 5.** Scale lên 3 bản sao:

```bash
kubectl scale deployment/backend --replicas=3
kubectl get pods -l app=backend
```

Bây giờ có 3 Pod cùng chạy.

> Vì sao scale dễ vậy? Ta chỉ đổi *trạng thái mong muốn* (`replicas=3`); ReplicaSet tự tạo thêm cho đủ. Với Pod trần bạn phải viết tay 3 file khác tên.

**Bước 6.** Rolling update — đổi image sang phiên bản mới:

```bash
kubectl set image deployment/backend backend=golang:1.23
kubectl rollout status deployment/backend
```

`rollout status` sẽ chờ đến khi tất cả Pod mới `Ready`. Trong lúc đó Deployment tăng dần Pod mới và giảm dần Pod cũ nên dịch vụ không đứt.

**Bước 7.** Xem lịch sử và rollback:

```bash
kubectl rollout history deployment/backend
kubectl rollout undo deployment/backend
kubectl rollout status deployment/backend
```

> Vì sao rollback tức thì? ReplicaSet của phiên bản cũ chỉ bị scale về 0 chứ không bị xóa. `rollout undo` chỉ việc scale nó trở lại — không cần build hay kéo image lại từ đầu.

---

## Kết quả đạt được

1. Dựng được cluster 1 node bằng `minikube start` và đọc hiểu `kubectl get nodes`.
2. Chạy FE/BE bằng Pod trần, dùng `logs` và `describe` để debug, và thấy rõ Pod **không tự hồi sinh**.
3. Chuyển sang Deployment: có tự hồi sinh, scale dễ dàng, rolling update và rollback an toàn.

**Dọn dẹp** khi học xong:

```bash
kubectl delete -f deployment-backend.yaml
kubectl delete pod frontend --ignore-not-found
minikube stop
```
