---
title: "Networking, Multi-env & RBAC"
session: 3
duration: "90'"
order: 3
summary: "Kết nối FE↔BE bằng Service, tách môi trường bằng Namespace, kiểm soát quyền bằng RBAC."
---

## Mục tiêu buổi học

Sau buổi 2 bạn đã biết deploy Pod và Deployment. Nhưng một ứng dụng thực tế không chỉ có một khối chạy độc lập: frontend phải gọi được backend, backend phải gọi được database, và tất cả phải sống sót qua các lần Pod chết đi rồi sinh lại. Buổi này trả lời ba câu hỏi lớn:

1. Làm sao các thành phần **tìm và gọi nhau ổn định** khi IP luôn thay đổi? (Service + DNS)
2. Làm sao **tách môi trường** dev/staging/prod mà không dựng nhiều cluster? (Namespace)
3. Làm sao **kiểm soát ai được làm gì** trong cluster? (RBAC)

Trọng tâm buổi này là RBAC — phần dễ bị bỏ qua nhất nhưng lại quyết định độ an toàn của cả hệ thống.

---

## 1. Vì sao Pod IP không ổn định

Mỗi Pod khi khởi tạo được cấp một IP riêng trong mạng nội bộ của cluster. Nghe thì tiện, nhưng IP này **gắn với vòng đời của Pod**, không gắn với ứng dụng.

Khi nào Pod chết và sinh lại?

- Node chứa Pod bị lỗi hoặc restart.
- Bạn `kubectl rollout` một phiên bản mới → Pod cũ bị xóa, Pod mới lên.
- HPA/scaling tăng giảm số replica.
- Liveness probe fail → kubelet kill và tạo lại Pod.

Mỗi lần như vậy, Pod mới **gần như chắc chắn có IP khác**. Nếu frontend hard-code IP của backend, chỉ cần một lần backend rollout là frontend gọi vào hư không.

> Vì sao: Pod là "cattle, not pets" — bị coi như vật thể dùng-rồi-thay. Ta không được phụ thuộc vào danh tính (IP) của một Pod cụ thể, mà cần một lớp trừu tượng ổn định đứng phía trước nhóm Pod. Đó chính là Service.

---

## 2. Các loại Service

Service là một object có **IP ảo (ClusterIP) và tên DNS cố định**, đóng vai trò cân bằng tải tới nhóm Pod được chọn qua `selector`. Pod chết sinh lại tùy ý, nhưng Service không đổi.

| Loại | Phạm vi truy cập | Dùng khi nào |
|------|------------------|--------------|
| **ClusterIP** (mặc định) | Chỉ trong cluster | Giao tiếp nội bộ: FE→BE, BE→cache. Không muốn lộ ra ngoài. |
| **NodePort** | Mở một port (30000–32767) trên mọi Node | Test nhanh, môi trường dev/lab, không có LoadBalancer. |
| **LoadBalancer** | IP public qua load balancer của cloud | Production trên cloud (AWS/GCP/Azure). |
| **Ingress** (không phải Service) | HTTP/HTTPS routing theo host/path | Nhiều dịch vụ chung một entrypoint, cần TLS, định tuyến theo domain. |

> Vì sao chọn ClusterIP cho backend: backend không cần và không nên truy cập trực tiếp từ ngoài. Mở ra ngoài là mở thêm bề mặt tấn công. Cứ để nó ClusterIP, chỉ frontend trong cluster gọi được.

NodePort mở cùng một port trên mọi Node và forward vào Service. Tiện cho lab nhưng ở production ít dùng vì port cao khó nhớ, không có TLS, và phơi bày Node ra ngoài. Trên cloud thật, ta dùng LoadBalancer hoặc (phổ biến hơn) một Ingress Controller đứng trước nhiều Service.

---

## 3. Service discovery bằng DNS nội bộ

Điểm hay nhất của Service là bạn **không cần biết IP của nó**. Kubernetes chạy một DNS server nội bộ tên **CoreDNS**. Mỗi Service được cấp một bản ghi DNS theo mẫu:

```
<tên-service>.<namespace>.svc.cluster.local
```

Nên frontend chỉ cần gọi:

```
http://backend-svc:8080
```

Cơ chế hoạt động:

1. Khi tạo Service `backend-svc` trong namespace `default`, CoreDNS tự tạo bản ghi A trỏ `backend-svc.default.svc.cluster.local` về ClusterIP của Service.
2. Mỗi Pod được kubelet cấu hình `/etc/resolv.conf` trỏ về CoreDNS, kèm `search default.svc.cluster.local ...`.
3. Vì cùng namespace nằm trong `search domain`, gõ ngắn gọn `backend-svc` là đủ; khác namespace thì cần `backend-svc.tên-namespace`.
4. Traffic tới ClusterIP được kube-proxy (qua iptables/IPVS) phân phối tới các Pod đang khỏe mạnh.

> Vì sao dùng tên thay vì IP: tên DNS là hợp đồng ổn định giữa các dịch vụ. IP đằng sau có thể đổi hàng chục lần mỗi ngày, nhưng `backend-svc:8080` thì bất biến. Đây là nền tảng của kiến trúc microservice trên K8s.

---

## 4. Namespace — tách môi trường

Namespace là cách chia một cluster thành nhiều "phòng" logic. Object trong namespace này không nhìn thấy object trong namespace khác (trừ khi gọi qua DNS đầy đủ).

Vì sao tách dev/staging bằng namespace:

- **Cô lập tên**: cả hai môi trường đều có Deployment tên `web`, Service tên `backend-svc` mà không đụng nhau.
- **Resource Quota**: giới hạn CPU/RAM cho `dev` để một môi trường không nuốt hết tài nguyên của môi trường khác.
- **Phân quyền (RBAC)**: gán quyền theo namespace — dev-user chỉ được thao tác trong `dev`, không đụng được `staging`.

So với việc tách bằng **cluster riêng cho mỗi môi trường**:

| Tiêu chí | Namespace | Cluster riêng |
|----------|-----------|---------------|
| Chi phí hạ tầng | Thấp (chung control plane) | Cao (mỗi cluster một bộ) |
| Mức cô lập | Logic (mềm) | Vật lý (cứng) |
| Vận hành | Đơn giản, một context | Phức tạp, nhiều context |
| Phù hợp | dev/staging, team nhỏ | prod tách biệt hoàn toàn, tuân thủ bảo mật cao |

> Vì sao thường dùng namespace cho dev/staging: rẻ và nhanh, đủ cô lập cho các môi trường không phải production. Production nhạy cảm thì nhiều tổ chức vẫn tách cluster riêng để cô lập vật lý sự cố và bán kính ảnh hưởng khi bị xâm nhập.

---

## 5. RBAC — trọng tâm

RBAC (Role-Based Access Control) là cơ chế trả lời câu hỏi: **"Chủ thể X có được thực hiện hành động Y trên tài nguyên Z không?"**

### 5.1 Vì sao cần RBAC

Mặc định, nếu ai cũng dùng chung một kubeconfig admin thì ai cũng có thể xóa Deployment production, đọc mọi Secret, tạo Pod chạy tùy ý. Đó là thảm họa chờ xảy ra.

> Vì sao least privilege: mỗi người/dịch vụ chỉ nên có đúng quyền tối thiểu cần cho công việc. Một dev CI chỉ cần deploy vào `dev` thì không được có quyền đọc Secret production. Nếu token của họ bị lộ, thiệt hại bị giới hạn trong phạm vi hẹp thay vì toàn cluster.

### 5.2 Các thành phần

RBAC ghép hai nửa: **định nghĩa quyền** (Role/ClusterRole) và **gán quyền cho chủ thể** (RoleBinding/ClusterRoleBinding).

| Object | Phạm vi | Ý nghĩa |
|--------|---------|---------|
| **Role** | Trong một namespace | Tập hợp quyền, chỉ có hiệu lực trong namespace đó |
| **ClusterRole** | Toàn cluster | Quyền cho tài nguyên cluster-scoped (node, PV) hoặc dùng lại ở nhiều namespace |
| **RoleBinding** | Trong một namespace | Gán một Role (hoặc ClusterRole) cho chủ thể, giới hạn trong namespace |
| **ClusterRoleBinding** | Toàn cluster | Gán ClusterRole cho chủ thể trên toàn cluster |

Về chủ thể (subject):

- **User**: con người, quản lý bên ngoài K8s (certificate, OIDC...). K8s không có object "User".
- **ServiceAccount**: danh tính cho tiến trình/Pod hoặc CI/CD chạy trong cluster. Đây là object thật trong K8s, dùng cho tự động hóa.

> Vì sao tách Role và Binding: Role định nghĩa "được làm gì", Binding định nghĩa "ai được nhận Role đó". Tách ra để tái sử dụng: một Role `viewer` có thể gán cho nhiều người khác nhau mà không viết lại quyền.

### 5.3 Verbs và Resources

Một `rule` trong Role gồm ba phần: `apiGroups`, `resources` và `verbs`.

- **verbs** — hành động: `get`, `list`, `watch` (đọc), `create`, `update`, `patch`, `delete` (ghi).
- **resources** — đối tượng: `pods`, `deployments`, `services`, `secrets`, `configmaps`...
- **apiGroups** — nhóm API: `""` (core: pod, service, configmap), `apps` (Deployment, ReplicaSet)...

Ví dụ một Role chỉ cho đọc Pod:

```yaml
rules:
  - apiGroups: [""]
    resources: ["pods"]
    verbs: ["get", "list", "watch"]
```

### 5.4 Kiểm chứng bằng kubectl auth can-i

Đừng đoán RBAC có đúng không — hãy kiểm tra bằng lệnh:

```bash
# Hỏi thay cho một ServiceAccount cụ thể
kubectl auth can-i list pods \
  --namespace dev \
  --as=system:serviceaccount:dev:dev-user

# Trả về "yes" hoặc "no"
kubectl auth can-i create deployments \
  --namespace staging \
  --as=system:serviceaccount:dev:dev-user
```

> Vì sao dùng `auth can-i`: nó mô phỏng chính xác quyết định của API server mà không cần thực sự thực hiện hành động nguy hiểm. Đây là công cụ vàng để chứng minh least privilege đã cấu hình đúng trước khi lên production.

---

## Tổng kết

- Pod IP không ổn định → dùng **Service** làm điểm truy cập bất biến.
- **ClusterIP** cho nội bộ, **NodePort** cho lab, **LoadBalancer/Ingress** cho production.
- **CoreDNS** cho phép gọi nhau bằng tên `service.namespace` thay vì IP.
- **Namespace** tách môi trường rẻ và nhanh; cluster riêng khi cần cô lập cứng.
- **RBAC** thực thi least privilege: Role/ClusterRole định nghĩa quyền, RoleBinding/ClusterRoleBinding gán cho User/ServiceAccount, kiểm chứng bằng `kubectl auth can-i`.

Phần Lab sẽ thực hành lần lượt cả ba: Service + DNS, Namespace dev/staging, và RBAC chặn deploy chéo môi trường.
