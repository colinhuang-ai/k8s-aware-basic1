---
title: "CI/CD: GitHooks → Jenkins → Deploy"
session: 5
duration: "90'"
order: 5
summary: "Vì sao cần CI/CD, GitHooks, dựng Jenkins bằng Docker và pipeline Build–Test–Deploy."
---

## Mục tiêu buổi học

Sau buổi này bạn sẽ hiểu **tại sao** một quy trình CI/CD lại quan trọng hơn nhiều so với việc deploy tay, biết dùng **GitHooks** đúng chỗ, dựng được **Jenkins bằng Docker** và viết một **pipeline Build → Test → Deploy** cơ bản lên Kubernetes.

Trọng tâm không phải là "gõ đúng lệnh", mà là hiểu vì sao mỗi mảnh ghép tồn tại. Khi hiểu lý do, bạn tự thiết kế được pipeline cho dự án của mình thay vì sao chép mù quáng.

---

## 1. Vì sao cần CI/CD?

Hãy tưởng tượng quy trình deploy thủ công điển hình: lập trình viên build code trên máy mình, copy file lên server bằng SCP, SSH vào chạy vài lệnh, rồi restart service. Cách này có ba vấn đề chí mạng:

- **Dễ lỗi (error-prone):** con người quên bước, gõ nhầm lệnh, deploy nhầm nhánh. Mỗi lần deploy là một lần "cầu nguyện".
- **Chậm:** mỗi lần release tốn hàng chục phút thao tác tay, không ai dám deploy nhiều lần trong ngày.
- **Không lặp lại được (not reproducible):** "máy tôi chạy được mà" — vì môi trường build của mỗi người mỗi khác. Không có bản ghi nào nói chính xác artifact này được build ra sao.

> Vì sao tự động hóa: máy móc làm đúng một quy trình hàng nghìn lần không mệt, không quên. CI/CD biến việc release từ một *sự kiện đáng sợ* thành một *thao tác thường ngày*.

### CI và CD khác nhau thế nào?

Hai khái niệm hay bị gộp làm một nhưng giải quyết vấn đề khác nhau:

| Khái niệm | Viết tắt | Trọng tâm | Câu hỏi trả lời |
|-----------|----------|-----------|-----------------|
| Continuous Integration | CI | Tích hợp code liên tục, tự động build + test mỗi khi có commit | "Code mới có làm hỏng gì không?" |
| Continuous Delivery | CD | Luôn giữ code ở trạng thái *sẵn sàng release*; deploy cần một cú bấm nút | "Ta có thể release bất cứ lúc nào không?" |
| Continuous Deployment | CD | Tự động deploy lên production khi qua hết test, không cần người bấm | "Có tự động lên production không?" |

> Vì sao tách CI và CD: CI bảo vệ chất lượng code (bắt lỗi sớm, khi sửa còn rẻ). CD bảo vệ tốc độ giao hàng. Một dự án có thể làm CI trước, chín muồi rồi mới tiến tới CD.

---

## 2. GitHooks — tự động hóa ngay tại Git

**Git hook** là các script Git tự chạy tại những thời điểm nhất định trong vòng đời commit/push. Chúng nằm trong thư mục `.git/hooks/`. Đây là *tuyến phòng thủ đầu tiên*, chạy ngay trên máy dev trước cả khi code rời khỏi laptop.

### Client-side hooks (chạy trên máy dev)

| Hook | Kích hoạt khi | Dùng để làm gì và *tại sao* |
|------|---------------|------------------------------|
| `pre-commit` | Trước khi commit được tạo | Chạy linter, format, kiểm tra secret. *Vì sao:* chặn code bẩn ngay từ đầu, rẻ hơn sửa sau. |
| `commit-msg` | Sau khi nhập message, trước khi lưu commit | Ép định dạng message (vd Conventional Commits). *Vì sao:* lịch sử git đọc được, tự sinh changelog. |
| `post-commit` | Sau khi commit hoàn tất | Thông báo, ghi log. *Vì sao:* commit đã xong nên chỉ dùng cho việc phụ, không chặn được commit. |
| `pre-push` | Trước khi đẩy lên remote | Chạy test nhanh, chặn push lên nhánh bảo vệ. *Vì sao:* rào chắn cuối trước khi code ảnh hưởng người khác. |

### Server-side hook

| Hook | Kích hoạt khi | Dùng để làm gì và *tại sao* |
|------|---------------|------------------------------|
| `post-receive` | Trên server Git, sau khi nhận push xong | Trigger deploy, gọi Jenkins, gửi thông báo. *Vì sao:* chạy tập trung nên không thể bị dev bỏ qua. |

> Vì sao phân biệt client-side vs server-side: client-side hook **có thể bị bỏ qua** (dev xóa hook, hoặc `git commit --no-verify`). Vì vậy đừng bao giờ coi chúng là bảo đảm cuối cùng. Kiểm tra *bắt buộc* phải đặt ở phía server (server-side hook hoặc trên CI), nơi dev không can thiệp được.

---

## 3. Luồng CI/CD tổng thể

Ghép các mảnh lại, một pipeline điển hình chạy như sau:

```
commit → (client hook: pre-commit/pre-push kiểm tra cục bộ)
       → push lên Git server
       → webhook / post-receive hook báo cho Jenkins
       → Jenkins: Checkout code
       → Build
       → Unit Test
       → Build Docker image + push lên registry
       → Deploy lên Kubernetes (kubectl apply)
```

> Vì sao dùng webhook thay vì để Jenkins hỏi liên tục (polling): webhook là *push* — commit tới đâu Jenkins biết ngay đó, phản hồi tức thì và không lãng phí tài nguyên hỏi Git mỗi phút một lần.

Mỗi bước là một "cổng chất lượng". Nếu unit test fail, pipeline dừng và **không** có image nào được build, không gì được deploy. Đây chính là giá trị: lỗi bị chặn *trước khi* chạm tới người dùng.

---

## 4. Vì sao chạy Jenkins trong Docker?

Jenkins có thể cài trực tiếp lên máy (WAR file, gói apt...), nhưng chạy trong Docker là lựa chọn hiện đại vì:

- **Môi trường sạch:** container khởi tạo từ image chuẩn, không dính "rác" cấu hình của máy chủ. Ai dựng cũng ra kết quả giống nhau.
- **Dễ dựng lại (reproducible):** cần Jenkins mới? Chỉ một lệnh `docker run`. Máy hỏng? Dựng lại trong vài phút, dữ liệu nằm ở volume.
- **Versioned:** ghim đúng phiên bản qua tag image (vd `jenkins/jenkins:lts-jdk17`). Nâng cấp hay rollback đều rõ ràng, không mơ hồ.
- **Cô lập:** Jenkins không đụng chạm phần mềm khác trên host.

> Vì sao vẫn cần volume dù chạy trong Docker: container vốn *ephemeral* (xóa là mất sạch). Dữ liệu Jenkins (job, plugin, cấu hình) phải nằm ở volume bền vững, nếu không xóa container là mất hết công cấu hình.

---

## 5. Jenkinsfile — Pipeline as Code

Jenkins cổ điển cấu hình job qua giao diện web (**Freestyle job**): bấm chuột điền form. Cách hiện đại là viết pipeline vào file `Jenkinsfile` đặt ngay trong repo — gọi là **Pipeline as Code**.

Ví dụ một declarative pipeline tối giản:

```groovy
pipeline {
    agent any
    stages {
        stage('Build') {
            steps {
                echo 'Đang build ứng dụng...'
            }
        }
        stage('Test') {
            steps {
                echo 'Đang chạy unit test...'
            }
        }
    }
}
```

Trong đó:

- `agent any` — chạy trên bất kỳ node/executor nào Jenkins có.
- `stages` — chuỗi giai đoạn, hiển thị trực quan trên UI.
- `stage` / `steps` — mỗi giai đoạn gồm các lệnh cụ thể.

### Vì sao Pipeline-as-code tốt hơn cấu hình UI?

| Tiêu chí | Freestyle (UI) | Jenkinsfile (code) |
|----------|----------------|--------------------|
| Version control | Không (cấu hình nằm trong Jenkins) | Có — nằm trong Git, review được qua Pull Request |
| Lịch sử thay đổi | Khó truy vết | `git log` rõ từng dòng, ai sửa gì |
| Nhân bản dự án | Chép tay từng ô | Copy file, sửa vài dòng |
| Khôi phục khi Jenkins hỏng | Mất sạch nếu không backup | Còn nguyên trong repo |
| Code review | Không | Có, như mọi code khác |

> Vì sao đây là bước ngoặt: khi pipeline là code nằm cùng ứng dụng, nó tiến hóa *cùng* code. Đổi cách build là một commit, được review, có lịch sử — thay vì một thay đổi "vô hình" ai đó bấm trên UI mà không ai biết.

---

## 6. Bảo mật cơ bản

CI/CD chạm tới registry, cluster, server production — nếu lộ credential, hậu quả rất nặng. Vài nguyên tắc tối thiểu:

- **Không hardcode secret** (mật khẩu, token, kubeconfig) vào Jenkinsfile hay commit lên Git. Một khi vào lịch sử Git, secret coi như đã lộ vĩnh viễn.
- Dùng **Jenkins Credentials Store**: lưu secret tại đó, trong pipeline gọi qua `credentials()` hoặc block `withCredentials`.

```groovy
environment {
    REGISTRY_CRED = credentials('docker-registry-cred')
}
```

- **Nguyên tắc quyền tối thiểu:** token/service account chỉ có đúng quyền cần thiết. Token deploy không cần quyền xóa cả cluster.
- **Xoay vòng (rotate) credential** định kỳ và khi nghi ngờ lộ.

> Vì sao coi trọng ngay từ đầu: pipeline tự động nghĩa là secret được dùng *tự động, liên tục*. Một secret lộ trong CI/CD có thể bị lạm dụng hàng loạt trước khi ai kịp nhận ra. An toàn phải là mặc định, không phải bổ sung sau.

---

## Tổng kết

- Deploy tay chậm, dễ lỗi, không lặp lại được — CI/CD giải quyết cả ba.
- **CI** giữ chất lượng code; **CD** giữ tốc độ giao hàng.
- **GitHooks** là tuyến phòng thủ đầu tiên; client-side có thể bị bỏ qua nên kiểm tra bắt buộc phải ở server.
- Chạy **Jenkins trong Docker** cho môi trường sạch, dễ dựng lại, có version — nhớ gắn volume để giữ dữ liệu.
- **Jenkinsfile (Pipeline as Code)** hơn hẳn Freestyle vì được version, review và khôi phục được.
- **Không bao giờ hardcode secret**; dùng credentials store và quyền tối thiểu.

Ở phần Lab, bạn sẽ tự tay dựng Jenkins bằng Docker, nối webhook, và viết một Jenkinsfile hoàn chỉnh deploy lên Kubernetes.
