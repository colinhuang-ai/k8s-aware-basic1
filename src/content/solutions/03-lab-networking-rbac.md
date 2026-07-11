---
title: "Bài giải — Lab Session 3: Networking & RBAC"
session: 3
order: 2
summary: "Lời giải: Service ClusterIP/NodePort, Namespace dev/staging, cấu hình RBAC."
---

## Chuẩn bị

Đảm bảo cluster đang chạy (ví dụ minikube):

```bash
minikube start
kubectl get nodes
```

---

## Lab 3.1 — Service ClusterIP cho BE + FE gọi qua DNS

Mục tiêu: backend chỉ truy cập nội bộ (ClusterIP), frontend gọi backend qua tên DNS, và expose frontend ra ngoài bằng NodePort.

### Bước 1 — Deploy backend

Tạo file `backend.yaml`:

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: backend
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
          image: hashicorp/http-echo
          args: ["-text=hello from backend", "-listen=:8080"]
          ports:
            - containerPort: 8080
---
apiVersion: v1
kind: Service
metadata:
  name: backend-svc
spec:
  type: ClusterIP
  selector:
    app: backend
  ports:
    - port: 8080
      targetPort: 8080
```

```bash
kubectl apply -f backend.yaml
kubectl get svc backend-svc
```

> Vì sao ClusterIP: backend không cần lộ ra ngoài. `selector: app=backend` giúp Service tự bám vào đúng nhóm Pod dù Pod đổi IP.

### Bước 2 — Deploy frontend và test gọi backend qua DNS

Tạo file `frontend.yaml`:

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: frontend
spec:
  replicas: 1
  selector:
    matchLabels:
      app: frontend
  template:
    metadata:
      labels:
        app: frontend
    spec:
      containers:
        - name: frontend
          image: nginx:alpine
          ports:
            - containerPort: 80
---
apiVersion: v1
kind: Service
metadata:
  name: frontend-svc
spec:
  type: NodePort
  selector:
    app: frontend
  ports:
    - port: 80
      targetPort: 80
      nodePort: 30080
```

```bash
kubectl apply -f frontend.yaml
```

### Bước 3 — Test bằng curl từ trong pod

```bash
# Vào trong pod frontend
kubectl exec -it deploy/frontend -- sh

# Trong pod, gọi backend qua TÊN DNS, không dùng IP:
wget -qO- http://backend-svc:8080
# hoặc nếu có curl:
curl http://backend-svc:8080
# => hello from backend
```

> Vì sao gọi được bằng `backend-svc`: CoreDNS phân giải `backend-svc` → ClusterIP của Service, vì frontend và backend cùng namespace `default`. Không cần biết IP thật.

### Bước 4 — Expose frontend ra ngoài

```bash
# Cách 1: dùng NodePort đã khai báo (30080)
minikube ip           # lấy IP node
curl http://$(minikube ip):30080

# Cách 2: tiện hơn, minikube mở trình duyệt/URL giúp
minikube service frontend-svc
```

> Vì sao dùng `minikube service`: trên minikube, NodePort đôi khi không truy cập trực tiếp được từ host; lệnh này tạo đường hầm và trả về URL truy cập thực tế.

---

## Lab 3.2 — Namespace dev và staging

Mục tiêu: deploy cùng một app vào hai namespace tách biệt.

### Bước 1 — Tạo hai namespace

```bash
kubectl create namespace dev
kubectl create namespace staging
kubectl get namespaces
```

### Bước 2 — Deploy cùng app vào cả hai

Dùng lại `backend.yaml` nhưng apply vào từng namespace:

```bash
kubectl apply -f backend.yaml -n dev
kubectl apply -f backend.yaml -n staging
```

### Bước 3 — So sánh

```bash
kubectl get pods,svc -n dev
kubectl get pods,svc -n staging
```

Kết quả: cả hai namespace đều có Deployment `backend` và Service `backend-svc` **trùng tên mà không xung đột**.

> Vì sao không đụng nhau: object được đặt tên trong phạm vi namespace. Tên DNS đầy đủ cũng khác nhau: `backend-svc.dev.svc.cluster.local` và `backend-svc.staging.svc.cluster.local`. Muốn gọi chéo namespace phải dùng tên đầy đủ này.

---

## Lab 3.3 — RBAC: chặn deploy chéo môi trường

Mục tiêu: tạo ServiceAccount `dev-user` chỉ được `get`/`list` trong namespace `dev`, và chứng minh KHÔNG deploy được lên `staging`.

### Bước 1 — Tạo ServiceAccount trong dev

```bash
kubectl create serviceaccount dev-user -n dev
```

### Bước 2 — Tạo Role chỉ đọc trong dev

Tạo file `dev-role.yaml`:

```yaml
apiVersion: rbac.authorization.k8s.io/v1
kind: Role
metadata:
  namespace: dev
  name: dev-readonly
rules:
  - apiGroups: ["", "apps"]
    resources: ["pods", "deployments", "services"]
    verbs: ["get", "list"]
```

```bash
kubectl apply -f dev-role.yaml
```

> Vì sao chỉ `get`/`list`: đây là least privilege — dev-user được xem tài nguyên trong dev nhưng không được tạo/sửa/xóa. Không có `create` nghĩa là không deploy được.

### Bước 3 — Gán Role bằng RoleBinding (chỉ trong dev)

Tạo file `dev-rolebinding.yaml`:

```yaml
apiVersion: rbac.authorization.k8s.io/v1
kind: RoleBinding
metadata:
  namespace: dev
  name: dev-readonly-binding
subjects:
  - kind: ServiceAccount
    name: dev-user
    namespace: dev
roleRef:
  kind: Role
  name: dev-readonly
  apiGroup: rbac.authorization.k8s.io
```

```bash
kubectl apply -f dev-rolebinding.yaml
```

> Vì sao RoleBinding (không phải ClusterRoleBinding): RoleBinding giới hạn hiệu lực trong namespace `dev`. Chủ thể không nhận được bất kỳ quyền nào ở namespace khác, kể cả `staging`.

### Bước 4 — Chứng minh bằng kubectl auth can-i

```bash
# Trong dev: ĐƯỢC list pods => yes
kubectl auth can-i list pods \
  -n dev --as=system:serviceaccount:dev:dev-user
# => yes

# Trong dev: KHÔNG được tạo deployment => no
kubectl auth can-i create deployments \
  -n dev --as=system:serviceaccount:dev:dev-user
# => no

# Trong staging: KHÔNG được làm gì => no
kubectl auth can-i create deployments \
  -n staging --as=system:serviceaccount:dev:dev-user
# => no
kubectl auth can-i list pods \
  -n staging --as=system:serviceaccount:dev:dev-user
# => no
```

### Bước 5 — Thử deploy thật để xác nhận bị chặn

```bash
kubectl apply -f backend.yaml \
  -n staging --as=system:serviceaccount:dev:dev-user
# => Error from server (Forbidden): deployments.apps is forbidden:
#    User "system:serviceaccount:dev:dev-user" cannot create resource
#    "deployments" in API group "apps" in the namespace "staging"
```

> Vì sao bị Forbidden: API server kiểm tra RBAC trước khi thực hiện. dev-user không có RoleBinding nào trong `staging`, cũng không có `create` ở đâu cả, nên bị từ chối. Đây chính là least privilege hoạt động đúng.

---

## Dọn dẹp

```bash
kubectl delete -f frontend.yaml -f backend.yaml
kubectl delete namespace dev staging
```

## Tổng kết Lab

1. **3.1**: backend ClusterIP + frontend gọi qua DNS `backend-svc:8080`, expose bằng NodePort/`minikube service`.
2. **3.2**: cùng app sống song song trong `dev` và `staging` nhờ cô lập namespace.
3. **3.3**: Role + RoleBinding giới hạn `dev-user` chỉ đọc trong `dev`, chứng minh không deploy được lên `staging` bằng `kubectl auth can-i` và lỗi Forbidden thực tế.
