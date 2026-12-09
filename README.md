# Trạm Tín Hiệu Morse

Website tĩnh bằng tiếng Việt để tra cứu, luyện nghe theo phương pháp Koch, dịch hai chiều, gõ phím tín hiệu và chơi game phản xạ mã Morse. Không cần bước biên dịch (build) và không phụ thuộc thư viện ngoài.

## Cách chạy

Vì dự án sử dụng chuẩn **ES Modules** (`<script type="module">`), hãy chạy qua một static server đơn giản tại thư mục gốc của dự án (trình duyệt chặn ES Modules qua `file://` vì chính sách CORS):

```powershell
# Cách 1 (Windows, không cần cài thêm bất kỳ phần mềm nào):
powershell -ExecutionPolicy Bypass -File .\server.ps1

# Cách 2: Dùng Python (nếu máy có cài Python)
python -m http.server 8080

# Cách 3: Dùng Node.js (nếu máy có cài Node)
npx serve -l 8080 .
```

Sau đó mở trình duyệt tại địa chỉ `http://localhost:8080` (hoặc dùng tiện ích **Live Server** trong VS Code / Antigravity và mở `index.html`).

## Cấu trúc thư mục

```text
morse-camp/
├── index.html              # Khung trang chính, cài đặt tốc độ/cao độ và đèn tín hiệu
├── css/
│   └── style.css           # Giao diện mobile-first, sáng/tối tự động, tương phản cao
├── js/
│   ├── app.js              # Khởi tạo cài đặt chung và dựng hệ thống tab động
│   ├── core/
│   │   ├── morse.js        # Bảng mã quốc tế, bỏ dấu tiếng Việt, mã hóa/giải mã, nhịp thời gian
│   │   ├── audio.js        # Phát âm Web Audio API (oscillator) và đồng bộ đèn tín hiệu
│   │   ├── storage.js      # Lưu cài đặt, tiến độ Koch và kỷ lục game vào localStorage
│   │   └── registry.js     # Cơ chế đăng ký module/tab mở rộng
│   └── modules/
│       ├── index.js        # Danh sách nạp các module tính năng
│       ├── reference.js    # Tab 1: Bảng mã đầy đủ (A–Z, 0–9, . , ? /)
│       ├── listening.js    # Tab 2: Luyện nghe theo phương pháp Koch
│       ├── translator.js   # Tab 3: Dịch hai chiều & phím gõ Morse
│       ├── game.js         # Tab 4: Trò chơi phản xạ 60 giây
│       └── camp.js         # Tab 5: Trại huấn luyện (chỗ chờ "Sắp có")
└── README.md
```

## Hướng dẫn thêm một module mới

Hệ thống điều hướng tự động tạo tab và khung nội dung từ `registerModule()` mà không cần sửa `index.html` hay `js/app.js`.

**Bước 1:** Tạo file mới trong `js/modules/`, ví dụ `js/modules/flashcard.js`:

```js
import { registerModule } from '../core/registry.js';

registerModule({
  id: 'the-ghi-nho',
  title: 'Thẻ ghi nhớ',
  order: 45, // Thứ tự xuất hiện trên thanh tab
  mount(container, context) {
    container.innerHTML = `
      <div class="card">
        <h2 class="panel-title">Ôn tập nhanh SOS</h2>
        <button type="button" id="demo-sos-btn" class="btn btn-amber">Phát tín hiệu SOS</button>
      </div>
    `;

    container.querySelector('#demo-sos-btn').addEventListener('click', () => {
      // Dùng bộ phát âm chung (tự tuân theo tốc độ WPM, cao độ Hz và nháy đèn tín hiệu)
      context.audio.playMorseString('... --- ...');
    });

    return {
      onActivate() {
        // Chạy mỗi khi người dùng mở sang tab này
      },
      onDeactivate() {
        // Chạy khi người dùng rời sang tab khác (âm thanh đã được app.js dừng tự động)
      },
    };
  },
});
```

**Bước 2:** Mở `js/modules/index.js` và thêm một dòng import:

```js
import './flashcard.js';
```

> Khi muốn mở khóa mục **Trại huấn luyện**, chỉ cần mở `js/modules/camp.js`, xóa dòng `disabled: true` (và `badge: 'Sắp có'`) rồi điền nội dung vào hàm `mount()`.
