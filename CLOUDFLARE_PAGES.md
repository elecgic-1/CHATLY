# Hướng dẫn chuyển Chatly sang Cloudflare Pages (100% Cloudflare, không cần Render)

Chatly đã được cấu hình chạy ở chế độ **Cloudflare Pages Advanced Mode** (`dist/_worker.js` được build từ `cloudflare/worker.ts`), tách riêng hoàn toàn khỏi thư mục `/functions/` (Firebase Cloud Functions) và `server.ts` (dev preview).

## 1. Tạo KV Namespace trên Cloudflare
1. Vào **Cloudflare Dashboard → Storage & Databases → KV → Create a namespace**.
2. Đặt tên: `CHATLY_KV`.

## 2. Tạo Cloudflare Pages Project & kết nối GitHub
1. Vào **Workers & Pages → Create → Pages → Connect to Git**.
2. Chọn repo `elecgic-1/CHATLY`.
3. Điền cấu hình build:
   - **Framework preset**: `None`
   - **Build command**: `npm run build:cf`
   - **Build output directory**: `dist`
4. Nhấn **Save and Deploy** (lần đầu có thể deploy xong trước khi gắn KV & secret).

## 3. Gắn KV Binding
1. Vào Pages project vừa tạo → **Settings → Functions → KV namespace bindings → Add binding**.
2. Điền:
   - **Variable name**: `CHATLY_KV`
   - **KV namespace**: chọn `CHATLY_KV`
3. Lưu lại (Production & Preview).

## 4. Thêm Environment Variables / Secrets
Vào **Settings → Variables and Secrets** (chọn loại **Secret** cho giá trị nhạy cảm):
- `OTP_SIGNING_SECRET`: chuỗi ngẫu nhiên dài (ví dụ 32+ ký tự, bắt buộc để gửi/xác thực OTP).
- `GMAIL_RELAY_URL` & `GMAIL_RELAY_SECRET` *(hoặc `RESEND_API_KEY` / `SENDGRID_API_KEY`)*
- `EMAIL_FROM`: ví dụ `Chatly <noreply@chatly.devs.li>`
- *(Tuỳ chọn)* `TURN_URL`, `TURN_USERNAME`, `TURN_CREDENTIAL`
- *(Tuỳ chọn)* `GITHUB_RELEASE_REPO`, `GITHUB_TOKEN`
- *(Tuỳ chọn)* `VITE_FIREBASE_APP_CHECK_SITE_KEY`, `VITE_FIREBASE_VAPID_KEY` (dùng khi build Vite).

Sau đó vào **Deployments → Retry deployment** (hoặc push commit mới) để Pages nạp KV binding và secrets mới.

## 5. Gắn tên miền & Firebase Auth
1. Trong Pages project → **Custom domains** → thêm `chatly.devs.li` (đổi DNS từ Render sang Cloudflare Pages). App Desktop (`desktop/config.json`) đang trỏ sẵn về `https://chatly.devs.li` nên không cần đổi URL.
2. Vào **Firebase Console → Authentication → Settings → Authorized domains** → đảm bảo có `chatly.devs.li` (và domain `*.pages.dev` nếu bạn muốn test trên link preview).

## Ghi chú
- `public/_routes.json` chỉ chuyển `/api/*` qua Worker; toàn bộ file tĩnh và trang SPA được phục vụ trực tiếp từ CDN miễn phí của Cloudflare.
- Upload ảnh/video/file trong Chatly đang dùng Firestore chunked storage sẵn có nên không cần cấu hình thêm ổ đĩa server.
- Nếu trước đây bạn có tài khoản đăng ký bằng username lưu trong `.data/auth_directory.json` trên Render, hãy để user đăng nhập lại 1 lần bằng Google hoặc email/reset mật khẩu để đồng bộ lại vào `CHATLY_KV` (hoặc nhập key `dir:<username_lowercase>` vào KV).
