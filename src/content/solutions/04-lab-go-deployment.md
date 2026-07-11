---
title: "Bài giải — Lab Session 4: Go Deployment 3 replicas + probes"
session: 4
order: 3
summary: "Lời giải: Deployment cho app Go với 3 replicas, livenessProbe và readinessProbe."
---

# Bài giải — Lab Session 4: Go Deployment 3 replicas + probes

Mục tiêu: xây một ứng dụng Go nhỏ có hai endpoint sức khỏe (`/healthz` cho liveness, `/ready` cho readiness), đóng gói Docker, deploy lên Kubernetes với 3 replicas kèm probe và resources đầy đủ, rồi kiểm chứng self-healing.

<img src="https://upload.wikimedia.org/wikipedia/commons/0/05/Go_Logo_Blue.svg" alt="Go Logo" width="120" />

---

## Bước 1 — Viết app Go với /healthz và /ready

Tạo file `main.go`. App có một endpoint chính `/` và hai endpoint sức khỏe. Điểm tinh tế: `/ready` chỉ trả `200` sau khi app "khởi động xong" (giả lập nạp cache mất vài giây).

```go
package main

import (
	"fmt"
	"log"
	"net/http"
	"sync/atomic"
	"time"
)

// ready = 0 khi chưa sẵn sàng, = 1 khi đã sẵn sàng.
var ready int32

func main() {
	// Giả lập thời gian khởi động: nạp config/cache mất 5 giây.
	go func() {
		time.Sleep(5 * time.Second)
		atomic.StoreInt32(&ready, 1)
		log.Println("App đã sẵn sàng nhận traffic")
	}()

	http.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		fmt.Fprintln(w, "Xin chào từ go-api!")
	})

	// Liveness: chỉ cần tiến trình còn chạy và HTTP còn phản hồi.
	http.HandleFunc("/healthz", func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusOK)
		fmt.Fprintln(w, "ok")
	})

	// Readiness: chỉ 200 khi đã khởi động xong; ngược lại trả 503.
	http.HandleFunc("/ready", func(w http.ResponseWriter, r *http.Request) {
		if atomic.LoadInt32(&ready) == 1 {
			w.WriteHeader(http.StatusOK)
			fmt.Fprintln(w, "ready")
			return
		}
		w.WriteHeader(http.StatusServiceUnavailable)
		fmt.Fprintln(w, "not ready")
	})

	log.Println("Nghe trên cổng 8080")
	log.Fatal(http.ListenAndServe(":8080", nil))
}
```

> Vì sao tách `/healthz` và `/ready`: `/healthz` (liveness) luôn `200` khi tiến trình còn sống — restart chỉ nên xảy ra khi app thật sự chết. `/ready` (readiness) trả `503` trong 5 giây đầu để Kubernetes chưa gửi traffic vào Pod chưa nạp xong. Đây chính là cơ chế giúp rolling update không rớt request.

---

## Bước 2 — Dockerfile build image

Dùng multi-stage build cho image nhỏ gọn.

```dockerfile
# Giai đoạn build
FROM golang:1.22 AS builder
WORKDIR /app
COPY main.go .
RUN go mod init go-api && CGO_ENABLED=0 go build -o /go-api main.go

# Giai đoạn runtime — image tối giản
FROM gcr.io/distroless/static-debian12
COPY --from=builder /go-api /go-api
EXPOSE 8080
ENTRYPOINT ["/go-api"]
```

Build và (nếu dùng Minikube) nạp image vào cluster:

```bash
docker build -t go-api:1.0.0 .
minikube image load go-api:1.0.0
```

> Vì sao multi-stage + distroless: image cuối chỉ chứa binary tĩnh, không có shell hay package thừa → nhỏ, khởi động nhanh, và **giảm bề mặt tấn công** đáng kể so với image `golang` đầy đủ.

---

## Bước 3 — Deployment YAML đầy đủ + Service

Tạo file `deploy.yaml`:

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: go-api
  labels:
    app: go-api
spec:
  replicas: 3
  selector:
    matchLabels:
      app: go-api
  template:
    metadata:
      labels:
        app: go-api
    spec:
      containers:
        - name: go-api
          image: go-api:1.0.0
          imagePullPolicy: IfNotPresent
          ports:
            - containerPort: 8080
          livenessProbe:
            httpGet:
              path: /healthz
              port: 8080
            initialDelaySeconds: 5
            periodSeconds: 10
            timeoutSeconds: 2
            failureThreshold: 3
          readinessProbe:
            httpGet:
              path: /ready
              port: 8080
            initialDelaySeconds: 3
            periodSeconds: 5
            timeoutSeconds: 2
            failureThreshold: 3
          resources:
            requests:
              cpu: "100m"
              memory: "64Mi"
            limits:
              cpu: "500m"
              memory: "128Mi"
---
apiVersion: v1
kind: Service
metadata:
  name: go-api
spec:
  selector:
    app: go-api
  ports:
    - port: 80
      targetPort: 8080
  type: ClusterIP
```

Lưu ý: `Service.selector` (`app: go-api`) phải khớp `labels` của Pod template, nếu không Service sẽ không tìm thấy Pod nào.

---

## Bước 4 — Giải thích từng trường trong probe và VÌ SAO chọn giá trị đó

| Trường | Giá trị | Vì sao |
|--------|---------|--------|
| `initialDelaySeconds` (liveness) | 5 | Chờ 5s trước khi bắt đầu kiểm tra, để app kịp mở cổng 8080. Đặt quá thấp → app bị coi là "chết" ngay khi đang boot → restart vô hạn. |
| `periodSeconds` | 10 (liveness) / 5 (readiness) | Tần suất kiểm tra. Readiness kiểm tra dày hơn để **phát hiện Pod sẵn sàng sớm**, rút ngắn thời gian rolling update. |
| `timeoutSeconds` | 2 | Nếu probe không phản hồi trong 2s coi là fail. Đủ rộng cho một endpoint HTTP đơn giản, không quá dài gây phát hiện chậm. |
| `failureThreshold` | 3 | Phải fail 3 lần liên tiếp mới hành động. Tránh phản ứng thái quá với một trục trặc thoáng qua (network glitch). |
| `readinessProbe.initialDelaySeconds` | 3 | Nhỏ hơn liveness vì logic app: readiness sẽ tự trả 503 trong 5s đầu, ta muốn K8s bắt đầu hỏi sớm để chuyển sang ready ngay khi app xong. |

> Vì sao readiness `initialDelaySeconds` (3) nhỏ hơn thời gian khởi động (5s): ta CỐ Ý để readiness bắt đầu hỏi trước khi app ready. Trong khoảng đó app trả `503`, K8s giữ Pod ngoài Service. Đến giây thứ 5, `/ready` chuyển `200`, Pod được thêm vào endpoints. Nếu bỏ readiness đi, traffic sẽ vào ngay giây đầu và user gặp lỗi.

> Vì sao liveness KHÔNG trỏ `/ready`: nếu liveness dùng `/ready`, trong 5s khởi động app trả 503, liveness fail 3 lần và **restart Pod** — Pod không bao giờ lên được (CrashLoopBackOff). Đây là lỗi kinh điển cần tránh.

---

## Bước 5 — Apply và theo dõi

```bash
kubectl apply -f deploy.yaml
kubectl get pods -w
```

Quan sát: 3 Pod lần lượt chuyển `ContainerCreating` → `Running`. Cột `READY` ban đầu là `0/1` (đang trong 5s khởi động, readiness chưa pass), sau vài giây chuyển `1/1`.

Kiểm tra Service đã gom đủ endpoints:

```bash
kubectl get endpoints go-api
```

Bạn phải thấy **3 địa chỉ IP** (3 Pod) trong danh sách endpoints.

---

## Bước 6 — Kiểm chứng self-healing

Xóa thử một Pod và xem Deployment tự tạo lại:

```bash
# Lấy tên một Pod
kubectl get pods

# Xóa một Pod bất kỳ
kubectl delete pod <ten-pod>

# Theo dõi ngay
kubectl get pods -w
```

Quan sát: ngay khi một Pod chuyển `Terminating`, một Pod **mới** lập tức xuất hiện ở trạng thái `ContainerCreating`. Số lượng luôn quay về **3 replicas**.

> Vì sao xảy ra điều này: Deployment (qua ReplicaSet) chạy vòng lặp điều khiển liên tục so sánh desired (3) với actual. Khi actual tụt xuống 2, nó tạo ngay Pod thứ ba để khớp lại. Ta không hề ra lệnh "tạo Pod mới" — hệ thống tự làm. Đó chính là self-healing.

Kiểm tra thêm rằng trong lúc một Pod bị xóa, Service vẫn phục vụ nhờ 2 Pod còn lại (readiness đã gỡ Pod đang chết khỏi endpoints):

```bash
kubectl get endpoints go-api -w
```

---

## Tổng kết bài lab

1. App Go có `/healthz` (liveness, luôn 200 khi sống) và `/ready` (readiness, 503 trong lúc khởi động).
2. Dockerfile multi-stage → image nhỏ, an toàn.
3. Deployment 3 replicas với liveness/readiness và requests/limits.
4. `kubectl get pods -w` cho thấy vòng đời Pod và cột `READY` phản ánh readinessProbe.
5. `kubectl delete pod` chứng minh self-healing: cụm luôn duy trì 3 replicas.

Điểm cốt lõi cần nhớ: **liveness = restart khi chết, readiness = gỡ khỏi Service khi chưa/không sẵn sàng**. Cấu hình đúng hai probe này là ranh giới giữa một deployment "chạy tạm" và một deployment production thật sự chịu được sự cố.
