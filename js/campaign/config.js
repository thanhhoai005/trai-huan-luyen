/**
 * Cấu hình chung cho chế độ Chiến dịch "Điện Đài Không Ngủ" (Mục 10).
 * Tách riêng cờ cấu hình để chủ dự án dễ bật/tắt sau khi đối chiếu nguồn lịch sử.
 */

export const CAMPAIGN_CONFIG = {
  disclaimerText:
    'Câu chuyện, bối cảnh không có thật, chỉ xây dựng hư cấu cho phù hợp mạch truyện.',
  showHistoricalDates: false,
  readMore: {
    enabled: false,
  },
};

/**
 * Danh sách 5 chương của chiến dịch.
 * Lượt này chỉ mở Chương 1; Chương 2–5 ở trạng thái "Sắp ra mắt".
 */
export const CAMPAIGN_CHAPTERS_META = [
  {
    id: 'ch1',
    number: 1,
    title: 'Tiếng gõ đầu tiên',
    genericSetting: 'vùng bưng biền Đồng Tháp Mười',
    historicalSetting: 'Gò Tháp – Đồng Tháp Mười · khoảng 1946–1948',
    lettersPreview: 'K M R S U A P T',
    status: 'available',
    dataUrl: './js/campaign/data/chapter1.json',
  },
  {
    id: 'ch2',
    number: 2,
    title: 'Đêm mưa trên cánh đồng',
    genericSetting: 'vùng kênh rạch, rừng tràm Nam Bộ',
    historicalSetting: 'Xẻo Quít – vùng Kiến Phong · khoảng 1960–1962',
    lettersPreview: 'L O W I . N J E',
    status: 'coming_soon',
  },
  {
    id: 'ch3',
    number: 3,
    title: 'Điện khẩn',
    genericSetting: 'căn cứ thông tin giữa rừng miền Đông',
    historicalSetting: 'Dương Minh Châu – Tây Ninh · thập niên 1960',
    lettersPreview: 'F 0 Y , V G 5 /',
    status: 'coming_soon',
  },
  {
    id: 'ch4',
    number: 4,
    title: 'Nhịp gõ của người lạ',
    genericSetting: 'trạm thông tin vùng núi rừng miền Trung',
    historicalSetting: 'Nước Oa – Trà My, Quảng Nam · 1972–1973',
    lettersPreview: 'Q 9 Z H 3 8 B ?',
    status: 'coming_soon',
  },
  {
    id: 'ch5',
    number: 5,
    title: 'Bức điện cuối cùng',
    genericSetting: 'căn gác nhỏ bình dị',
    historicalSetting: 'Sài Gòn · đầu năm 1975',
    lettersPreview: '4 2 7 C 1 D 6 X',
    status: 'coming_soon',
  },
];
