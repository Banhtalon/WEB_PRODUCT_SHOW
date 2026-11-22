# LDBot — Chatbot hỗ trợ khách hàng quán ăn

LDBot tư vấn về quán, gợi ý món từ thực đơn, chỉnh giỏ từ câu đặt rõ ràng và chuyển đơn đến trang bếp. Tên, địa chỉ và hotline trong bản này là dữ liệu mẫu của dự án. Trước khi dùng cho quán thật, sửa thông tin trong `config.json` và các món trong `menu.csv`. Các tên gọi ngắn của một món nằm trong cột `aliases`, cách nhau bằng dấu `|`. Giữ cột `id` ổn định để giỏ đã lưu vẫn nhận ra món.

## 1. Chạy trên máy Windows

Cài Python 3.11 trở lên. Giải nén ZIP, mở thư mục chứa `app.py` bằng VS Code và mở Terminal PowerShell.

```powershell
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
Copy-Item .env.example .env
.\.venv\Scripts\python.exe app.py
```

Mở [trang khách](http://127.0.0.1:8000) và [trang bếp](http://127.0.0.1:8000/kitchen). Bếp yêu cầu tài khoản `bep` và mật khẩu do bạn đặt trong `.env`. Sau khi đổi cấu hình, dừng server bằng `Ctrl+C` rồi chạy lại.

## 2. Thêm Gemini API key

Tạo key tại [Google AI Studio](https://aistudio.google.com/app/apikey). Mở file `.env` vừa sao chép và điền:

```dotenv
GEMINI_API_KEY=điền_key_của_bạn
GEMINI_MODEL=gemini-3.5-flash-lite
KITCHEN_PASSWORD=ThayBangMatKhauRieng
```

`.env` dùng trên máy cá nhân. Chọn mật khẩu bếp riêng bằng ký tự ASCII. Khi deploy, khai báo các biến trong mục **Environment** của hosting. Kho mã đã bỏ qua `.env` qua `.gitignore`. Giữ API key ở backend.

Khi chưa có key hoặc Gemini gặp lỗi, LDBot trả lời các câu hỏi cơ bản từ thực đơn và thông tin quán. Các thao tác thêm, đổi, xóa món và gửi đơn dùng backend của LDBot. Gemini được dùng cho tư vấn và nhận tối đa 8 tin gần nhất làm ngữ cảnh.

## 3. Deploy trên Render

1. Tạo repo GitHub và đưa nội dung thư mục dự án lên thư mục gốc của repo. Repo có `app.py`, `requirements.txt`, `render.yaml` và thư mục `static`. Khi tải file qua GitHub trên web, nhớ kiểm tra cả hai file bắt đầu bằng dấu chấm là `.env.example` và `.gitignore`.
2. Trên [Render](https://dashboard.render.com/), chọn **New → Blueprint**, kết nối repo và triển khai theo `render.yaml`. Điền `GEMINI_API_KEY` khi Render hỏi. Có thể tạo **Web Service** thủ công để thử trước khi có key.
3. Nếu tạo thủ công, đặt **Runtime** là **Python 3**, **Build Command** là `pip install -r requirements.txt` và **Start Command** là `uvicorn app:app --host 0.0.0.0 --port $PORT`. Đặt **Health Check Path** là `/healthz`. Vào **Environment** để đặt `GEMINI_API_KEY`, `GEMINI_MODEL` và `KITCHEN_PASSWORD`. Nếu dùng Blueprint, Render tự sinh mật khẩu bếp. Xem hoặc đổi giá trị này trong **Environment**.
4. Sau khi trạng thái là **Live**, mở link `onrender.com` của dịch vụ. Thêm `/kitchen` để mở trang bếp. Dùng tài khoản `bep` và mật khẩu trong `KITCHEN_PASSWORD`.
5. Gói Free phù hợp demo. Dữ liệu đơn hàng SQLite trên gói này có thể mất khi server tắt, khởi động lại hoặc deploy lại. Để dùng cho khách thật và giữ đơn, dùng dịch vụ có đĩa lưu bền, mount đĩa vào `/var/data`, đặt `ORDER_DB_PATH=/var/data/orders.sqlite3` và kiểm tra đơn cũ còn sau khi khởi động lại. Xem [FastAPI trên Render](https://render.com/docs/deploy-fastapi) và [đĩa lưu bền](https://render.com/docs/disks).

## 4. Kịch bản thử demo

| Thao tác | Kết quả kỳ vọng |
| --- | --- |
| Hỏi “Burger gồm những thành phần gì?” | Bot tư vấn và giỏ giữ nguyên. |
| Hỏi “Món đó có gì?” ngay sau câu trên | Bot hiểu món vừa hỏi. |
| Nhắn “Tôi không muốn đặt burger” | Giỏ giữ nguyên. |
| Nhắn “Đặt 1 burger và 2 pizza” | Giỏ có 1 burger và 2 pizza. |
| Nhắn “Đổi còn 1 phần pizza” | Giỏ còn 1 burger và 1 pizza. |
| Tải lại trang | Giỏ và cuộc chat trong tab vẫn còn. |
| Bấm “Gửi đơn vào bếp” và mở `/kitchen` | Khách nhận mã đơn. Trang bếp hiển thị cùng mã và số lượng món. |
