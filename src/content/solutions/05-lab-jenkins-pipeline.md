---
title: "Bài giải — Lab Session 5: Jenkins Pipeline & AI script"
session: 5
order: 4
summary: "Lời giải: Jenkins bằng Docker, webhook, Jenkinsfile Build–Test–Deploy, shell script."
---

## Lab 5.1 — Chạy Jenkins bằng Docker

Mục tiêu: dựng Jenkins trong container, giữ dữ liệu qua volume, truy cập tại cổng 8080.

1. **Tạo một named volume** để lưu dữ liệu Jenkins bền vững:

```bash
docker volume create jenkins_home
```

> Vì sao: container là ephemeral — xóa container là mất sạch job, plugin, cấu hình. Volume `jenkins_home` sống độc lập với vòng đời container, nên dựng lại container vẫn còn nguyên dữ liệu.

2. **Chạy Jenkins** với volume gắn vào `/var/jenkins_home` và map cổng 8080:

```bash
docker run -d \
  --name jenkins \
  -p 8080:8080 \
  -p 50000:50000 \
  -v jenkins_home:/var/jenkins_home \
  jenkins/jenkins:lts-jdk17
```

Giải thích các cờ:

| Cờ | Ý nghĩa |
|----|---------|
| `-d` | chạy nền (detached) |
| `--name jenkins` | đặt tên container cho dễ quản lý |
| `-p 8080:8080` | cổng giao diện web |
| `-p 50000:50000` | cổng cho agent kết nối vào |
| `-v jenkins_home:/var/jenkins_home` | gắn volume giữ dữ liệu |

3. **Lấy mật khẩu mở khóa lần đầu** (initial admin password):

```bash
docker exec jenkins cat /var/jenkins_home/secrets/initialAdminPassword
```

4. Mở trình duyệt tại `http://localhost:8080`, dán mật khẩu vừa lấy để **unlock**.

5. Chọn **Install suggested plugins** để cài bộ plugin phổ biến (Git, Pipeline...). Sau đó tạo tài khoản admin đầu tiên.

> Vì sao dùng tag `lts-jdk17` thay vì `latest`: `lts` (Long-Term Support) ổn định cho production; ghim JDK giúp môi trường tái lập chính xác, tránh "bản latest tự đổi làm hỏng build".

---

## Lab 5.2 — Webhook GitHub → Jenkins

Mục tiêu: mỗi khi có commit push lên GitHub, Jenkins tự chạy build.

1. Trong Jenkins, tạo một **Pipeline job**, ở phần **Build Triggers** tick chọn **GitHub hook trigger for GITScm polling**.

2. Trên GitHub, vào **Settings → Webhooks → Add webhook** của repo:
   - **Payload URL:** `http://<JENKINS_PUBLIC_URL>:8080/github-webhook/`
   - **Content type:** `application/json`
   - **Which events:** chọn *Just the push event*.

3. Bấm **Add webhook**. GitHub sẽ gửi một ping thử; nếu thấy dấu tích xanh là kết nối thành công.

> Vì sao dùng webhook thay vì polling: webhook là cơ chế *push* — GitHub chủ động gọi Jenkins ngay khi có commit, build khởi động tức thì. Polling thì Jenkins phải hỏi Git định kỳ, vừa trễ vừa tốn tài nguyên.

**Trường hợp không có GitHub (Git server tự dựng):** dùng server-side hook `post-receive` để gọi Jenkins. Tạo file `hooks/post-receive` trên bare repo:

```bash
#!/bin/sh
# post-receive hook: báo Jenkins build khi nhận push
curl -X POST http://localhost:8080/job/my-app/build \
  --user "admin:${JENKINS_API_TOKEN}"
```

> Vì sao đặt ở server-side: hook `post-receive` chạy trên Git server sau khi nhận push, dev không thể bỏ qua (khác client-side hook). Đây là điểm trigger đáng tin cậy.

---

## Lab 5.3 — Jenkinsfile declarative đầy đủ

Mục tiêu: pipeline Checkout → Build → Unit Test → Build Image → Deploy lên Kubernetes. Đặt file tên `Jenkinsfile` ở gốc repo.

```groovy
pipeline {
    agent any

    environment {
        IMAGE_NAME = "my-registry.example.com/my-app"
        IMAGE_TAG  = "${env.BUILD_NUMBER}"
        REGISTRY_CRED = credentials('docker-registry-cred')
    }

    stages {
        stage('Checkout') {
            steps {
                checkout scm
            }
        }

        stage('Build') {
            steps {
                echo "Đang build ứng dụng..."
                sh 'make build'
            }
        }

        stage('Unit Test') {
            steps {
                echo "Đang chạy unit test..."
                sh 'make test'
            }
        }

        stage('Build Image') {
            steps {
                sh "docker build -t ${IMAGE_NAME}:${IMAGE_TAG} ."
                sh "echo ${REGISTRY_CRED_PSW} | docker login my-registry.example.com -u ${REGISTRY_CRED_USR} --password-stdin"
                sh "docker push ${IMAGE_NAME}:${IMAGE_TAG}"
            }
        }

        stage('Deploy') {
            steps {
                sh "kubectl set image deployment/my-app my-app=${IMAGE_NAME}:${IMAGE_TAG}"
                sh "kubectl rollout status deployment/my-app"
            }
        }
    }

    post {
        success {
            echo "Pipeline thành công — đã deploy ${IMAGE_TAG}"
        }
        failure {
            echo "Pipeline thất bại — không có gì được deploy."
        }
    }
}
```

Điểm mấu chốt:

- `checkout scm` — lấy đúng commit đã trigger build.
- `IMAGE_TAG = "${env.BUILD_NUMBER}"` — mỗi build một tag duy nhất, không dùng `latest`. *Vì sao:* tag cố định giúp truy vết chính xác image nào đang chạy và rollback dễ dàng.
- `credentials('docker-registry-cred')` tự tạo hai biến `_USR` và `_PSW`; dùng `--password-stdin` để **không lộ mật khẩu** trong log.
- `kubectl set image` cập nhật image của deployment, Kubernetes tự rolling update; `rollout status` chờ và xác nhận deploy xong.
- Block `post` báo kết quả — nếu test fail, các stage sau **không chạy**, không image nào bị deploy.

> Vì sao đặt Jenkinsfile trong repo: pipeline tiến hóa cùng code, được review qua Pull Request và có đầy đủ lịch sử — khác hẳn cấu hình bấm tay trên UI.

---

## Lab 5.4 — Shell script tự trigger build (AI gợi ý)

Mục tiêu: một git hook cục bộ gọi Jenkins API để kích hoạt build. Script dưới đây do AI gợi ý — **bạn phải review trước khi dùng**.

Tạo file `.git/hooks/post-commit` (client-side) hoặc dùng ở `post-receive` (server-side):

```bash
#!/usr/bin/env bash
set -euo pipefail

# Cấu hình lấy từ biến môi trường, KHÔNG hardcode token vào script
JENKINS_URL="${JENKINS_URL:?Chua dat JENKINS_URL}"
JOB_NAME="${JENKINS_JOB:?Chua dat JENKINS_JOB}"
JENKINS_USER="${JENKINS_USER:?Chua dat JENKINS_USER}"
JENKINS_TOKEN="${JENKINS_TOKEN:?Chua dat JENKINS_TOKEN}"

echo "Đang trigger build cho job: ${JOB_NAME}"

http_code=$(curl -sS -o /dev/null -w "%{http_code}" \
  -X POST "${JENKINS_URL}/job/${JOB_NAME}/build" \
  --user "${JENKINS_USER}:${JENKINS_TOKEN}")

if [ "${http_code}" = "201" ]; then
  echo "Đã trigger build thành công."
else
  echo "Lỗi khi trigger build. HTTP code: ${http_code}" >&2
  exit 1
fi
```

Nhớ cấp quyền chạy cho hook:

```bash
chmod +x .git/hooks/post-commit
```

### Cảnh báo: luôn review script do AI sinh ra

> Vì sao phải review: AI có thể gợi ý script *chạy được* nhưng không *an toàn*. Trước khi dùng bất kỳ script nào, hãy kiểm tra:

- **Không hardcode secret:** token phải lấy từ biến môi trường (như trên), tuyệt đối không viết thẳng vào script rồi commit — vào lịch sử Git là lộ vĩnh viễn.
- **Kiểm soát lỗi:** `set -euo pipefail` để script dừng khi có lỗi thay vì âm thầm chạy tiếp.
- **Xác thực URL/endpoint:** đảm bảo gọi đúng Jenkins của bạn, không phải một domain lạ AI vô tình chèn.
- **Quyền tối thiểu:** dùng Jenkins API token (tạo trong *User → Configure → API Token*) thay vì mật khẩu tài khoản, và token chỉ nên có quyền trigger job.
- **Đọc từng dòng:** không chạy lệnh mình chưa hiểu, đặc biệt các lệnh có `rm`, `curl | sh`, hay ghi đè file.

> Nguyên tắc vàng: AI là trợ lý gợi ý, không phải người chịu trách nhiệm. Bạn là người ký duyệt cuối cùng cho mọi dòng code chạm tới hệ thống thật.

---

## Tổng kết Lab

1. **5.1** — Dựng Jenkins bằng Docker, volume `jenkins_home` giữ dữ liệu, cổng 8080, unlock và cài plugin.
2. **5.2** — Nối webhook GitHub (hoặc `post-receive` hook) để commit tự trigger build.
3. **5.3** — Jenkinsfile declarative Checkout → Build → Test → Image → Deploy, dùng credentials và tag theo build number.
4. **5.4** — Git hook gọi Jenkins API bằng `curl`, secret lấy từ env, và luôn review kỹ script AI trước khi chạy.
