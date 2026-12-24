# Hướng dẫn deploy Chatly lên Cloudflare Workers (100% Cloudflare, không cần Render)

Chatly đã được cấu hình chạy trên **Cloudflare Workers + Static Assets** (`wrangler.toml`), tự động phục vụ giao diện SPA từ CDN và chạy toàn bộ `/api/*` trên Cloudflare Worker.

## 1. Tạo KV Namespace trên Cloudflare
1. Vào **Cloudflare Dashboard → Storage & Databases → KV → Create a namespace**.
2. Đặt tên: `CHATLY_KV`.

## 2. Tạo Cloudflare Worker & kết nối GitHub
1. Vào **Workers & Pages → Create → Import a repository**.
2. Chọn repo `elecgic-1/CHATLY`.
3. Điền 3 lệnh sau:
   - **Build command**: `npm run build:cf`
   - **Deploy command**: `npx wrangler deploy`
   - **Preview command**: `npx wrangler versions upload`
4. Nhấn **Save and Deploy**.

## 3. Gắn KV Binding
1. Vào Worker `chatly` vừa tạo → **Settings → Bindings → Add**.
2. Chọn **KV namespace**:
   - **Variable name**: `CHATLY_KV` *(viết đúng chữ hoa)*
   - **KV namespace**: chọn **`CHATLY_KV`**
3. Nhấn **Save / Deploy**.

## 4. Thêm Environment Variables / Secrets
Vào **Settings → Variables and Secrets** (chọn loại **Secret** cho giá trị nhạy cảm):
- `OTP_SIGNING_SECRET`: chuỗi ngẫu nhiên dài 32+ ký tự (bắt buộc để gửi/xác thực OTP).
- `GMAIL_RELAY_URL` & `GMAIL_RELAY_SECRET` *(hoặc `RESEND_API_KEY` / `SENDGRID_API_KEY`)*
- `EMAIL_FROM`: ví dụ `Chatly <noreply@chatly.devs.li>`
- *(Tuỳ chọn)* `TURN_URL`, `TURN_USERNAME`, `TURN_CREDENTIAL`
- *(Tuỳ chọn)* `GITHUB_RELEASE_REPO`, `GITHUB_TOKEN`
- *(Tuỳ chọn)* `VITE_FIREBASE_APP_CHECK_SITE_KEY`, `VITE_FIREBASE_VAPID_KEY` (dùng khi build Vite, để dạng Text).

Sau đó vào **Deployments** và chạy **Retry deployment** (hoặc push commit mới) để Worker nạp KV binding và secrets mới.

## 5. Gắn tên miền & Firebase Auth
1. Trong Worker `chatly` → **Settings → Domains & Routes → Add → Custom Domain** → nhập `chatly.devs.li`.
2. Vào **Firebase Console → Authentication → Settings → Authorized domains** → đảm bảo có `chatly.devs.li` (và domain `*.workers.dev` nếu bạn test trên link workers.dev).
