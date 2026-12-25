# QuickQuiz

Nền tảng tạo bộ câu hỏi trắc nghiệm tương tác, tổ chức phòng thi trực tiếp bằng mã 6 chữ số và đồng bộ kết quả theo thời gian thực với Firebase Firestore.

## Tính năng chính

- **15 dạng câu hỏi tương tác** (kèm hỗ trợ khảo sát ý kiến):
  - **Căn bản (8):** Trắc nghiệm một đáp án, Chọn nhiều đáp án, Đúng / Sai, Điền vào chỗ trống, Câu hỏi mở, Điền vào bảng, Đoạn văn đọc hiểu (nhiều câu hỏi con), Video tương tác (nhúng YouTube).
  - **Tương tác nâng cao (7):** Kéo và thả, Thả xuống, Phân loại, Sắp xếp lại, Ghép đôi, Văn bản nóng, Bảng đối sánh.
- **Nhập câu hỏi tự động từ tệp & văn bản:** Hỗ trợ `DOCX`, `PDF`, `XLSX`, `CSV`, `TXT`, `JSON` hoặc dán trực tiếp nội dung đề thi. Tự động tách câu hỏi, khớp bảng đáp án cuối đề, suy luận môn học và cung cấp sẵn mẫu Excel / mẫu văn bản để tải về.
- **Tổ chức phòng thi & luyện tập:**
  - **Phòng thi trực tiếp (`live`):** Người chơi tham gia phòng chờ bằng mã 6 chữ số hoặc đường dẫn `?join=XXXXXX`, bắt đầu đồng loạt khi chủ phòng bấm nút, cập nhật bảng xếp hạng và thống kê từng câu theo thời gian thực.
  - **Giao bài tự làm (`homework`):** Người chơi nhập mã và làm bài theo tốc độ riêng.
  - Hỗ trợ xáo trộn câu hỏi/đáp án, chấm điểm theo tốc độ, chuỗi trả lời đúng (streak) và xem giải thích sau mỗi câu.
- **Báo cáo & theo dõi tiến độ:** Lưu lịch sử lượt làm bài, biểu đồ xu hướng độ chính xác qua từng lần làm lại cùng bộ đề và xem chi tiết câu trả lời.

## Công nghệ sử dụng

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS 4, Lucide Icons
- **Cơ sở dữ liệu & đồng bộ:** Firebase Firestore & Firebase Auth (đăng nhập ẩn danh tự động)
- **Xử lý tệp trên trình duyệt:** `mammoth` (DOCX), `pdfjs-dist` (PDF), `xlsx` (Excel/CSV)

## Yêu cầu môi trường

- [Node.js](https://nodejs.org/) (khuyến nghị bản LTS) hoặc [Bun](https://bun.sh/)

## Cài đặt và chạy dự án

```bash
git clone https://github.com/NguyenVietHoang-25021777/QuickQuiz.git
cd QuickQuiz

# Cài đặt thư viện (dùng bun hoặc npm)
bun install
# hoặc: npm install

# Khởi chạy môi trường phát triển (mặc định http://localhost:3000)
bun run dev
# hoặc: npm run dev
```

### Các lệnh thường dùng

| Lệnh | Mô tả |
| --- | --- |
| `npm run dev` | Chạy Vite dev server tại cổng `3000` (`--host=0.0.0.0`) |
| `npm run build` | Build bản production vào thư mục `dist/` |
| `npm run preview` | Xem trước bản build production |
| `npm run lint` | Kiểm tra kiểu dữ liệu với TypeScript (`tsc --noEmit`) |

### Chạy kiểm thử

Dự án có sẵn các kịch bản kiểm thử bộ phân tích tệp đề thi và logic chấm điểm tương tác:

```bash
npx tsx src/utils/fileQuestionParser.test.ts
npx tsx src/utils/interactiveGrading.test.ts
```

## Cấu hình Firebase

Cấu hình Firebase hiện được đặt trong [`src/lib/firebase.ts`](src/lib/firebase.ts). Nếu muốn kết nối sang dự án Firebase riêng của bạn:

1. Tạo dự án trên [Firebase Console](https://console.firebase.google.com/), bật **Cloud Firestore** và (tùy chọn) **Anonymous Authentication**.
2. Thay đối tượng `firebaseConfig` trong `src/lib/firebase.ts` bằng thông tin ứng dụng web của bạn.
3. Cấu trúc collection Firestore mà ứng dụng sử dụng:
   - `quizzes` — danh sách bộ câu hỏi
   - `sessions/{code}` và subcollection `sessions/{code}/participants` — phòng thi và tiến độ người tham gia
   - `attempts` — lịch sử kết quả làm bài

## Cấu trúc thư mục

```text
QuickQuiz/
├── public/                 # Tài nguyên tĩnh
├── src/
│   ├── assets/images/      # Ảnh bìa mặc định cho bộ câu hỏi
│   ├── components/         # Giao diện soạn đề, nhập tệp, phòng thi, làm bài và báo cáo
│   ├── data/               # Dữ liệu bộ đề mẫu (starterQuizzes.ts)
│   ├── lib/                # Khởi tạo Firebase & hồ sơ người dùng cục bộ
│   ├── services/           # Thao tác đọc/ghi & lắng nghe thời gian thực Firestore
│   ├── types/              # Định nghĩa kiểu dữ liệu câu hỏi, phòng thi và logic chấm điểm
│   ├── utils/              # Bộ phân tích tệp đề thi, mẫu văn bản và unit tests
│   ├── App.tsx             # Điều hướng chính của ứng dụng
│   └── main.tsx            # Điểm khởi chạy React
├── index.html
├── package.json
└── vite.config.ts
```
