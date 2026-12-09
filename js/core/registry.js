/**
 * Cơ chế đăng ký module / tab mở rộng.
 * Mỗi tính năng tự đăng ký qua registerModule() mà không cần sửa HTML hay code điều hướng lõi.
 */

const modules = [];

/**
 * Đăng ký một module tính năng vào ứng dụng.
 * @param {Object} definition
 * @param {string} definition.id - Định danh duy nhất (dùng cho tab và hash URL)
 * @param {string} definition.title - Tên hiển thị trên thanh tab
 * @param {number} [definition.order=100] - Thứ tự xuất hiện trên thanh tab
 * @param {string} [definition.badge] - Nhãn phụ (ví dụ: "Sắp có")
 * @param {boolean} [definition.disabled=false] - Vô hiệu hóa tab (chỗ chờ tính năng mới)
 * @param {(container: HTMLElement, context: Object) => (Object|void)} definition.mount - Khởi tạo giao diện
 */
export function registerModule(definition) {
  if (!definition || !definition.id || !definition.title) {
    throw new Error('Module cần có đầy đủ id và title.');
  }
  if (modules.some((m) => m.id === definition.id)) {
    throw new Error(`Module "${definition.id}" đã được đăng ký.`);
  }
  modules.push({
    order: 100,
    badge: '',
    disabled: false,
    ...definition,
  });
}

export function getRegisteredModules() {
  return [...modules].sort((a, b) => a.order - b.order);
}
