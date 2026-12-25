# Hướng dẫn deploy Chatly lên Cloudflare Pages (hỗ trợ CNAME `chatly.devs.li`)

Chatly đã được cấu hình chạy trên **Cloudflare Pages** (dùng `dist/_worker.js` và `dist/_routes.json`, quản lý Bindings & biến môi trường trực tiếp trên Cloudflare Dashboard), phục vụ giao diện SPA từ CDN và chạy toàn bộ `/api/*` trên Pages Functions.

## 1. Tạo KV Namespace trên Cloudflare
1. Vào **Cloudflare Dashboard → Storage & Databases → KV → Create a namespace**.
2. Đặt tên: `CHATLY_KV`.

## 2. Tạo Cloudflare Pages Project & kết nối GitHub
1. Mở trang tạo Pages trực tiếp: `https://dash.cloudflare.com/?to=/:account/workers-and-pages/create/pages`
2. Chọn **Import an existing Git repository** → **GitHub** → chọn repo của bạn.
3. Điền cấu hình build:
   - **Build command**: `npm run build:cf`
   - **Build output directory**: `dist`
4. Nhấn **Save and Deploy**.

## 3. Gắn KV Binding
1. Vào Pages project vừa tạo → **Settings → Bindings → Add**.
2. Chọn **KV namespace**:
   - **Variable name**: `CHATLY_KV` *(viết đúng chữ hoa)*
   - **KV namespace**: chọn **`CHATLY_KV`**
3. Nhấn **Save**.

## 4. Thêm Environment Variables / Secrets
Vào **Settings → Variables and Secrets** (chọn loại **Secret** cho giá trị nhạy cảm):
- `OTP_SIGNING_SECRET`: chuỗi ngẫu nhiên dài 32+ ký tự (bắt buộc để gửi/xác thực OTP).
- `GMAIL_RELAY_URL` & `GMAIL_RELAY_SECRET` *(hoặc `RESEND_API_KEY` / `SENDGRID_API_KEY`)*
- `EMAIL_FROM`: ví dụ `Chatly <noreply@chatly.devs.li>`
- *(Tuỳ chọn)* `TURN_URL`, `TURN_USERNAME`, `TURN_CREDENTIAL`
- *(Tuỳ chọn)* `GITHUB_RELEASE_REPO`, `GITHUB_TOKEN`
- *(Tuỳ chọn)* `VITE_FIREBASE_APP_CHECK_SITE_KEY`, `VITE_FIREBASE_VAPID_KEY` (dùng khi build Vite, để dạng Text).

Sau đó vào **Deployments** và chạy **Retry deployment** (hoặc push commit mới) để Pages nạp KV binding và secrets mới.

## 5. Gắn tên miền `chatly.devs.li` (CNAME) & Firebase Auth
1. Trong Pages project → **Custom domains** → **Set up a custom domain** → nhập `chatly.devs.li`.
2. Sang trang quản lý DNS **DEVS.LI** → tạo/sửa bản ghi **CNAME** trỏ về địa chỉ `<project>.pages.dev` mà Cloudflare hiển thị.
3. Vào **Firebase Console → Authentication → Settings → Authorized domains** → đảm bảo có `chatly.devs.li` (và domain `*.pages.dev` nếu test trên link `.pages.dev`).
