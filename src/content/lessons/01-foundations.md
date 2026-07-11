---
title: "Foundations & Cloud Landscape"
session: 1
duration: "90'"
order: 1
summary: "Vì sao cần orchestration, kiến trúc K8s, và bức tranh cloud (EKS/ECS/GKE, Cloud Build)."
---

![Kubernetes](https://upload.wikimedia.org/wikipedia/commons/3/39/Kubernetes_logo_without_workmark.svg)

# Session 1 — Foundations & Cloud Landscape

Chào mừng bạn đến với buổi học đầu tiên. Trước khi gõ một dòng `kubectl` nào, chúng ta cần trả lời một câu hỏi quan trọng hơn nhiều: **tại sao Kubernetes lại tồn tại?** Nếu bạn hiểu được *vấn đề* mà nó giải quyết, mọi khái niệm phía sau (Pod, Deployment, Service, reconcile loop...) sẽ trở nên tự nhiên thay vì là một mớ thuật ngữ phải học thuộc.

> Vì sao: Học công cụ mà không hiểu vấn đề gốc thì bạn chỉ "làm theo hướng dẫn". Hiểu vấn đề gốc thì bạn có thể tự suy luận khi gặp tình huống mới.

---

## 1. Cuộc sống trước khi có orchestration

Giả sử bạn đã đóng gói ứng dụng thành một Docker image và chạy nó trên một server bằng tay:

```bash
docker run -d --name api -p 8080:8080 myapp:1.0
```

Với một container trên một máy, mọi thứ ổn. Nhưng thực tế production không dừng ở đó. Hãy xem những gì sẽ "vỡ".

### 1.1. Container chết thì không tự dậy

Process trong container crash (hết RAM, bug, panic) → container dừng → ứng dụng của bạn *offline* cho đến khi có người phát hiện và chạy lại `docker run`. Lúc 3 giờ sáng thì ai làm việc đó?

> Vì sao cần K8s: Ta muốn hệ thống **tự chữa lành** (self-healing) — cái gì chết thì tự khởi động lại, không cần con người canh.

### 1.2. Scale bằng tay rất cực và dễ sai

Traffic tăng, bạn cần 5 bản sao của API. Bạn SSH vào từng máy, chạy `docker run` 5 lần, rồi tự cấu hình load balancer trỏ tới 5 cổng khác nhau. Khi traffic giảm, lại SSH vào tắt bớt. Mỗi lần là một cơ hội gõ nhầm.

> Vì sao cần K8s: Ta muốn nói "cho tôi 5 bản" và hệ thống tự lo phần còn lại — kể cả việc thay thế khi một bản chết.

### 1.3. Deploy phiên bản mới rất rủi ro

Muốn lên `myapp:2.0`? Cách thủ công là tắt `v1.0` rồi bật `v2.0`. Giữa hai thao tác đó là **downtime**. Nếu `v2.0` lỗi, bạn phải nhớ chính xác cách quay lại `v1.0` — dưới áp lực, đêm khuya.

> Vì sao cần K8s: Ta muốn deploy **cuốn chiếu** (rolling update) không downtime, và **rollback** chỉ bằng một lệnh.

### 1.4. Không biết cái gì chạy ở đâu

Có 10 server và 40 container. Container `payment` đang ở máy nào? Máy nào còn RAM để chạy thêm? Máy số 3 hỏng thì những gì đang chạy trên đó phải dời đi đâu? Quản lý bằng file Excel và trí nhớ là không khả thi.

> Vì sao cần K8s: Ta muốn coi **cả cụm máy như một máy tính lớn (pool tài nguyên)**, và để phần mềm quyết định đặt container ở đâu.

### Tóm lại: bài toán của orchestration

| Vấn đề thủ công | Điều ta thực sự muốn |
|---|---|
| Container chết phải bật tay | Self-healing tự động |
| Scale bằng SSH + gõ lệnh | Khai báo số lượng, hệ thống tự đạt |
| Deploy có downtime, khó rollback | Rolling update, rollback 1 lệnh |
| Không biết gì chạy ở đâu | Scheduler tự xếp chỗ trên pool node |
| Cấu hình network/LB thủ công | Service discovery & load balancing sẵn có |

**Kubernetes (K8s)** ra đời để giải quyết đúng danh sách này. Nó là một **container orchestrator**: hệ điều hành cho cả một cụm máy, chịu trách nhiệm chạy, giám sát, scale, và kết nối các container.

---

## 2. Ôn nhanh: Container vs VM

Vì K8s điều phối container, ta cần chắc chắn hiểu container khác VM ở đâu.

| | Virtual Machine (VM) | Container |
|---|---|---|
| Ảo hóa ở tầng | Phần cứng (qua hypervisor) | Hệ điều hành (chia sẻ kernel) |
| Kèm theo | Cả một OS guest đầy đủ | Chỉ app + thư viện cần thiết |
| Kích thước | Hàng GB | Thường hàng chục–vài trăm MB |
| Thời gian khởi động | Vài chục giây–phút | Mili giây đến vài giây |
| Mức cô lập | Rất mạnh (OS riêng) | Nhẹ hơn (chung kernel) |

> Vì sao container hợp với orchestration: Vì nhẹ và khởi động nhanh, ta có thể tạo/hủy hàng loạt bản sao trong tích tắc. Scale và self-healing chỉ khả thi khi việc "sinh ra một bản mới" rẻ và nhanh — điều VM không làm tốt.

Container **không thay thế** VM: trong thực tế, các node K8s thường chính là các VM trên cloud. Ta có container *bên trong* VM.

---

## 3. Kiến trúc Kubernetes

Một K8s **cluster** gồm hai loại thành phần: **Control Plane** (bộ não, ra quyết định) và **Worker Node** (nơi thực sự chạy container).

![Các thành phần của Kubernetes](https://kubernetes.io/images/docs/components-of-kubernetes.svg)

### 3.1. Control Plane — bộ não của cụm

Control Plane không chạy ứng dụng của bạn; nó quản lý trạng thái toàn cụm. Nó gồm nhiều thành phần được **tách rời có chủ đích**:

| Thành phần | Vai trò | Tại sao tách riêng |
|---|---|---|
| **API Server** | Cổng vào duy nhất; nhận mọi lệnh (`kubectl`, controller, node) qua REST | Một điểm vào duy nhất giúp tập trung xác thực, phân quyền, kiểm tra hợp lệ. Mọi thành phần khác chỉ nói chuyện qua API Server, không nói trực tiếp với nhau. |
| **etcd** | Cơ sở dữ liệu key-value, lưu **toàn bộ trạng thái** cụm | Tách phần "lưu trữ sự thật" ra riêng, bền vững và nhất quán. API Server không tự giữ state — nó đọc/ghi vào etcd. Mất etcd = mất trí nhớ cụm. |
| **Scheduler** | Quyết định Pod mới nên chạy trên node nào | Việc "xếp chỗ" là một bài toán riêng (dựa trên CPU/RAM còn trống, ràng buộc, ái lực). Tách ra để logic này thay thế/nâng cấp độc lập. |
| **Controller Manager** | Chạy các vòng lặp điều khiển: so trạng thái mong muốn với thực tế và sửa cho khớp | Đây là nơi hiện thực "self-healing". Tách riêng để mỗi loại controller (Deployment, Node, Job...) làm đúng một việc. |

> Vì sao kiến trúc "mọi thứ đi qua API Server": Nó biến API Server thành *nguồn sự thật giao tiếp* duy nhất. Nhờ vậy hệ thống dễ mở rộng — muốn thêm tính năng, bạn chỉ cần viết một controller mới lắng nghe API Server, không phải sửa lõi.

Ngoài ra còn **cloud-controller-manager** (trên môi trường cloud) để nói chuyện với hạ tầng nhà cung cấp (tạo load balancer, disk...).

### 3.2. Worker Node — nơi công việc thực sự diễn ra

Mỗi worker node chạy ba thành phần chính:

| Thành phần | Vai trò |
|---|---|
| **kubelet** | "Đại diện" của K8s trên node. Nhận lệnh từ Control Plane, đảm bảo các container trong Pod đang chạy đúng và báo cáo tình trạng về. |
| **kube-proxy** | Lo phần mạng trên node: định tuyến traffic tới đúng Pod, hiện thực Service. |
| **Container runtime** | Phần mềm thực sự chạy container (ví dụ containerd, CRI-O). kubelet ra lệnh, runtime thực thi. |

> Vì sao tách kubelet khỏi runtime: K8s không tự chạy container mà ủy thác cho runtime qua một chuẩn chung (CRI). Nhờ đó bạn có thể đổi runtime mà không phải viết lại K8s.

---

## 4. Các đối tượng cốt lõi và quan hệ

Đây là chuỗi trừu tượng từ lớn đến nhỏ:

```
Cluster → Node → Pod → (được quản lý bởi) ReplicaSet → (được quản lý bởi) Deployment
                    ↑
                 Service (địa chỉ mạng ổn định trỏ tới nhóm Pod)
```

### 4.1. Pod — đơn vị nhỏ nhất (không phải container)

Đây là điểm gây nhầm lẫn nhất cho người mới. K8s **không trực tiếp quản lý container**, nó quản lý **Pod**. Một Pod là một hoặc nhiều container luôn được xếp cùng nhau, chia sẻ chung network (cùng IP) và có thể chia sẻ volume.

> Vì sao Pod là đơn vị nhỏ nhất chứ không phải container: Có những container "sinh đôi" phải sống cùng nhau — ví dụ một app chính và một "sidecar" đẩy log. Chúng cần chung IP, cần được đặt cùng node, cần sinh/tử cùng nhau. Pod là cái "hộp" đảm bảo điều đó. Đa số Pod chỉ có 1 container, nhưng khái niệm Pod cho phép mô hình sidecar khi cần.

Pod là **phù du (ephemeral)**: nó có thể bị xóa và thay bằng Pod mới (IP mới) bất cứ lúc nào. Đây là lý do ta cần các lớp bên trên.

### 4.2. ReplicaSet — giữ đúng số lượng Pod

ReplicaSet đảm bảo luôn có đúng *N* bản sao Pod đang chạy. Một Pod chết? ReplicaSet tạo Pod mới thay thế. Đây chính là nơi "self-healing" và "scale" thành hình.

### 4.3. Deployment — quản lý ReplicaSet qua thời gian

Bạn hầu như không tạo ReplicaSet trực tiếp. Bạn tạo **Deployment**, và nó quản lý ReplicaSet giúp bạn.

> Vì sao cần thêm một lớp Deployment: ReplicaSet giỏi việc "giữ N bản", nhưng không lo việc *nâng cấp phiên bản*. Deployment thêm khả năng rolling update và rollback: khi bạn đổi image sang `v2.0`, Deployment tạo ReplicaSet mới, tăng dần Pod mới và giảm dần Pod cũ — không downtime. Lỗi thì `kubectl rollout undo`.

### 4.4. Service — địa chỉ ổn định giữa những Pod phù du

Vì Pod hay bị thay và đổi IP, ta không thể để client nhớ IP của từng Pod. **Service** cung cấp một địa chỉ (tên DNS + IP ảo) *cố định*, tự động cân bằng tải tới các Pod đang khỏe phía sau.

> Vì sao cần Service: Nó giải bài toán "làm sao gọi được một thứ luôn thay đổi địa chỉ". Service là điểm neo ổn định; các Pod đứng sau có thể sinh tử tùy ý.

---

## 5. Mô hình Declarative & Reconcile Loop — trái tim của K8s

Đây là ý tưởng quan trọng nhất buổi hôm nay. Hãy hiểu nó thật kỹ.

Có hai cách ra lệnh cho hệ thống:

- **Imperative (mệnh lệnh):** bạn ra từng bước — "tạo Pod này", "xóa Pod kia", "khởi động lại cái đó". Bạn chịu trách nhiệm cho *cách* đạt kết quả.
- **Declarative (khai báo):** bạn mô tả **trạng thái mong muốn** (desired state) — "tôi muốn 3 bản của `myapp:2.0`" — và để hệ thống tự tìm cách đạt được.

Kubernetes theo mô hình **declarative**. Bạn viết một file YAML mô tả điều mình muốn:

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: myapp
spec:
  replicas: 3
  selector:
    matchLabels:
      app: myapp
  template:
    metadata:
      labels:
        app: myapp
    spec:
      containers:
        - name: myapp
          image: myapp:2.0
          ports:
            - containerPort: 8080
```

Rồi bạn "gửi ước muốn" đó cho cụm:

```bash
kubectl apply -f deployment.yaml
```

### Reconcile loop hoạt động thế nào

Các controller trong Control Plane liên tục chạy một vòng lặp:

```
Lặp mãi mãi:
  1. Đọc DESIRED STATE (trạng thái mong muốn, lưu trong etcd)
  2. Quan sát ACTUAL STATE (thực tế đang chạy)
  3. Nếu khác nhau → hành động để kéo thực tế về gần mong muốn
```

Ví dụ: bạn khai báo `replicas: 3` nhưng chỉ có 2 Pod sống. Chênh lệch! Controller tạo thêm 1 Pod. Một node chết làm mất 1 Pod → lại chênh → lại tạo bù. Bạn không hề can thiệp.

> Vì sao mô hình này *mạnh*: Bạn chỉ cần khai báo "đích đến" một lần. Hệ thống *tự* duy trì đích đó mãi mãi, chống lại mọi biến cố (crash, node hỏng, xóa nhầm). Đây chính là gốc rễ của self-healing. So với imperative — nơi bạn phải liên tục ra lệnh và tự phát hiện lỗi — declarative giao gánh nặng đó cho máy.

> Vì sao YAML nên được lưu trong Git: Vì file khai báo *chính là* nguồn sự thật, đưa nó vào Git cho bạn lịch sử thay đổi, review, và khả năng tái tạo cụm. Đây là nền tảng của "GitOps" mà ta sẽ gặp ở các buổi sau.

---

## 6. Bức tranh Cloud: chọn chạy K8s ở đâu

Bạn có thể tự dựng K8s, hoặc dùng bản "managed" của nhà cung cấp cloud. Và có cả những orchestrator *không phải* K8s.

### 6.1. Các lựa chọn chính

| Dịch vụ | Là gì | Ai vận hành Control Plane |
|---|---|---|
| **Minikube / kubeadm** | K8s tự cài (học tập / tự quản) | Bạn |
| **EKS** (AWS) | Managed Kubernetes trên AWS | AWS lo Control Plane |
| **GKE** (Google) | Managed Kubernetes trên Google Cloud | Google lo Control Plane |
| **ECS** (AWS) | Orchestrator **riêng của AWS**, KHÔNG phải Kubernetes | AWS |
| **Cloud Build** (Google) | Dịch vụ CI/CD serverless: build image → đẩy lên registry | Google (không cần server) |

> Vì sao "managed" tồn tại: Tự vận hành Control Plane (etcd, API Server, vá lỗi, backup, HA) rất tốn công và dễ sai. EKS/GKE nhận phần khó đó, để bạn tập trung vào ứng dụng. Đổi lại bạn trả thêm tiền và mất một chút quyền kiểm soát tầng thấp.

### 6.2. ECS — điểm dễ nhầm

**ECS (Elastic Container Service) KHÔNG phải Kubernetes.** Đây là orchestrator do AWS tự thiết kế, dùng khái niệm riêng (Task, Task Definition, Service) thay vì Pod/Deployment.

> Vì sao chọn ECS thay vì EKS: Nếu bạn *chỉ* dùng AWS, muốn đơn giản, ít khái niệm, tích hợp sâu với hệ sinh thái AWS và không cần sự linh hoạt/đa đám mây của K8s — ECS nhẹ đầu hơn. Đặc biệt với ECS Fargate, bạn còn không phải quản lý node. Ngược lại, chọn **EKS** khi bạn cần chuẩn K8s (kỹ năng, công cụ, Helm, portable giữa các cloud) hoặc đội ngũ đã quen K8s.

### 6.3. Google Cloud Build — mảnh ghép CI/CD

Cloud Build không chạy ứng dụng của bạn lâu dài; nó là **serverless CI/CD**: nhận source code, build Docker image theo các bước bạn khai báo, rồi đẩy image lên registry để cluster (GKE/EKS...) kéo về chạy.

> Vì sao tách build ra khỏi cluster: Việc build image là ngắn hạn và tốn tài nguyên theo đợt. Dùng dịch vụ serverless chỉ trả tiền khi build, thay vì nuôi server build chạy suốt. Đây là bước "CI" nối liền code với "CD" trên K8s — chủ đề trọng tâm các buổi sau.

### 6.4. Tự quản vs Managed — chọn thế nào

| Tiêu chí | Tự quản (Minikube/kubeadm) | Managed (EKS/GKE) |
|---|---|---|
| Chi phí tiền mặt | Thấp (chỉ hạ tầng) | Cao hơn (phí quản lý + hạ tầng) |
| Công sức vận hành | Rất cao (bạn lo mọi thứ) | Thấp (nhà cung cấp lo Control Plane) |
| Độ khó | Cao | Trung bình |
| Kiểm soát tầng thấp | Toàn quyền | Hạn chế |
| Phù hợp khi | Học tập, lab, thử nghiệm, on-prem đặc thù | Production nghiêm túc, đội ngũ nhỏ, cần ổn định |

> Lời khuyên thực dụng: **Học** thì dùng Minikube trên máy bạn (miễn phí, nhanh). **Production** thì hầu như luôn nên dùng managed (EKS/GKE) trừ khi có lý do đặc biệt để tự quản.

---

## 7. Kết bài & nối sang Session 2

Điều quan trọng nhất cần mang theo khỏi buổi hôm nay không phải là tên các thành phần, mà là **tư duy declarative**:

- Bạn **mô tả trạng thái mong muốn**, không ra lệnh từng bước.
- Một **reconcile loop** liên tục kéo thực tế về khớp với mong muốn — đó là gốc của self-healing, scaling và rolling update.
- Mọi giao tiếp đi qua **API Server**; **etcd** giữ sự thật; **Scheduler** xếp chỗ; **Controller Manager** duy trì trạng thái.
- **Pod** là đơn vị nhỏ nhất; **Deployment** quản lý phiên bản; **Service** cho địa chỉ ổn định.
- Trên cloud: **EKS/GKE** là K8s managed, **ECS** là orchestrator riêng của AWS, **Cloud Build** lo phần build image cho pipeline CI/CD.

> Câu hỏi tự kiểm tra: Nếu bạn xóa tay một Pod do Deployment quản lý, chuyện gì xảy ra và *tại sao*? (Gợi ý: nghĩ về reconcile loop.)

**Session 2** sẽ chuyển từ lý thuyết sang thực hành: cài Minikube/kubectl, viết file YAML đầu tiên, `kubectl apply` một Deployment, và tận mắt thấy reconcile loop hồi sinh một Pod bạn cố tình xóa. Hẹn gặp lại.
