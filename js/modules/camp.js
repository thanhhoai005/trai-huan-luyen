/**
 * Module 5: Trại huấn luyện (chỗ chờ mở rộng kiến thức ở giai đoạn tiếp theo).
 * Khi có nội dung chính thức, chỉ cần bỏ `disabled: true` và cập nhật hàm mount().
 */

import { registerModule } from '../core/registry.js';

registerModule({
  id: 'trai-huan-luyen',
  title: 'Trại huấn luyện',
  badge: 'Sắp có',
  disabled: true,
  order: 50,
  mount(container) {
    container.innerHTML = `
      <div class="card">
        <h2 class="panel-title">Trại huấn luyện — Sắp có</h2>
        <p class="panel-desc">Khu vực bài học lịch sử, quy ước liên lạc và kỹ năng thực địa sẽ được bổ sung ở giai đoạn sau.</p>
      </div>
    `;
  },
});
