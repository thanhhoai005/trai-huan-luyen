/**
 * Dữ liệu cốt truyện & nhiệm vụ cho chiến dịch "Đường Sóng Không Tắt" (1947–1975).
 * Bạn có thể tự do chỉnh sửa lời thoại, mật lệnh, thời gian hoặc thêm chương mới ngay tại đây.
 */

export const CAMP_RANKS = [
  { minCompleted: 0, title: 'Tân binh Thông tin', note: 'Hoàn thành chương đầu tiên để nhận quân hàm chính thức.' },
  { minCompleted: 1, title: 'Chiến sĩ Báo vụ', note: 'Đã làm chủ nhịp tích – te trong thực chiến.' },
  { minCompleted: 3, title: 'Tiểu đội trưởng Điện đài', note: 'Giữ vững làn sóng giữa vòng vây và rừng sâu.' },
  { minCompleted: 5, title: 'Anh hùng Sóng điện', note: 'Hoàn thành trọn vẹn chiến dịch Đường Sóng Không Tắt!' },
];

/**
 * Mỗi chương hỗ trợ 3 kiểu nhiệm vụ (missionType):
 * - 'receive': Thu mật lệnh (nghe âm thanh / đèn tín hiệu rồi giải mã chữ)
 * - 'transmit': Phát điện mật bằng phím gõ Morse
 * - 'both': Thu mật lệnh xong lập tức phát tín hiệu xác nhận bằng phím gõ Morse
 */
export const CAMP_CHAPTERS = [
  {
    id: 'ch1-viet-bac',
    number: 1,
    year: 'Thu – Đông 1947',
    location: 'Chiến khu Việt Bắc',
    title: 'Tín hiệu đầu tiên trong sương',
    image: './assets/camp/ch1-viet-bac.jpg',
    missionType: 'receive',
    timeLimitSec: 65,
    briefing:
      'Đêm sương dày phủ kín lán thông tin trên sườn núi Việt Bắc. Bạn vừa nhận ca trực đầu tiên bên chiếc máy thu cũ. Bỗng đèn tín hiệu bật sáng — Sở chỉ huy đang truyền xuống một mật lệnh ngắn kiểm tra tình hình tuyến đóng quân.',
    objective: 'Lắng nghe tín hiệu Morse và giải mã chính xác mật lệnh từ Sở chỉ huy.',
    receiveMessage: 'AN TOAN',
    successStory:
      'Bản giải mã "AN TOAN" đã được ghi vào sổ trực. Đồng chí tổ trưởng gật đầu hài lòng: "Nhịp tai tốt lắm! Từ đêm nay, làn sóng chiến khu có thêm một tay báo vụ vững vàng."',
  },
  {
    id: 'ch2-dien-bien',
    number: 2,
    year: 'Tháng 3 / 1954',
    location: 'Hầm chỉ huy Điện Biên Phủ',
    title: 'Bức điện khẩn giữa làn pháo',
    image: './assets/camp/ch2-dien-bien.jpg',
    missionType: 'transmit',
    timeLimitSec: 50,
    briefing:
      'Tiếng pháo rung chuyển nóc hầm chữ A. Đường dây hữu tuyến ra tiền tiêu vừa bị đứt, chỉ còn chiếc máy vô tuyến dã chiến. Bạn phải phát ngay tín hiệu cấp cứu quen thuộc về tuyến sau trước khi đài dò sóng địch khóa được tọa độ hầm.',
    objective: 'Nhấn giữ Phím gõ Morse để phát chính xác tín hiệu cấp cứu "SOS".',
    transmitMessage: 'SOS',
    successStory:
      'Ba hồi chấm – gạch – chấm vang gọn gàng xuyên qua màn nhiễu! Chỉ vài phút sau, đội công binh đã nhận được tin và kịp thời nối lại tuyến liên lạc.',
  },
  {
    id: 'ch3-truong-son',
    number: 3,
    year: 'Mùa mưa 1966',
    location: 'Tuyến đường Trường Sơn',
    title: 'Đổi tọa độ hành quân',
    image: './assets/camp/ch3-truong-son.jpg',
    missionType: 'receive',
    timeLimitSec: 60,
    briefing:
      'Đoàn xe vận tải đang ém quân dưới tán rừng già tránh máy bay trinh sát. Giữa tiếng mưa rừng rả rích, đài trung tâm phát gấp mật lệnh mang kèm chữ số báo điểm tập kết mới cho toàn đội.',
    objective: 'Nghe kỹ cả chữ cái lẫn chữ số và giải mã đúng mật lệnh hành quân.',
    receiveMessage: 'DOI 5',
    successStory:
      'Chính xác là "DOI 5"! Ngay trong đêm, đoàn xe chuyển hướng êm ru vào vị trí trú quân mới an toàn tuyệt đối.',
  },
  {
    id: 'ch4-vong-vay',
    number: 4,
    year: 'Đêm xuân 1968',
    location: 'Trạm thu phát tiền phương',
    title: 'Giữ sóng giữa vòng vây',
    image: './assets/camp/ch4-vong-vay.jpg',
    missionType: 'transmit',
    timeLimitSec: 70,
    briefing:
      'Đèn pha địch đang quét từ xa qua bãi lau sậy. Tổ điện đài vừa dựng vội dây ăng-ten dã chiến và chỉ có hơn một phút để phát mật lệnh mở đường cho mũi tiến công trước khi phải thu máy rút quân.',
    objective: 'Dùng Phím gõ Morse phát trọn vẹn mật lệnh gồm 2 từ: "MO CUA".',
    transmitMessage: 'MO CUA',
    successStory:
      'Tín hiệu cuối cùng vừa dứt cũng là lúc bạn kịp tắt máy và rút gọn dây ăng-ten. Mũi xung kích nhận được lệnh đúng giờ G!',
  },
  {
    id: 'ch5-1975',
    number: 5,
    year: 'Tháng 4 / 1975',
    location: 'Sở chỉ huy Chiến dịch Hồ Chí Minh',
    title: 'Mệnh lệnh tổng tiến công',
    image: './assets/camp/ch5-1975.jpg',
    missionType: 'both',
    timeLimitSec: 85,
    briefing:
      'Bình minh lịch sử đang lên trên các cánh quân. Bức điện tối mật từ Bộ Chỉ huy vừa phát tới đài trực chiến. Bạn cần giải mã chính xác mệnh lệnh tổng tiến công, sau đó lập tức gõ Morse phát tín hiệu xác nhận "RO" về Tổng đài!',
    objective: 'Bước 1: Thu & giải mã mật lệnh. Bước 2: Phát Morse xác nhận "RO".',
    receiveMessage: 'TIEN LEN',
    transmitMessage: 'RO',
    successStory:
      'Mệnh lệnh "TIEN LEN" đã được tiếp nhận và xác nhận "RO" thông suốt trên toàn mặt trận! Đường sóng kháng chiến đã hoàn thành sứ mệnh lịch sử vẻ vang.',
  },
];

export function getRankForCompletedCount(completedCount) {
  let current = CAMP_RANKS[0];
  for (const rank of CAMP_RANKS) {
    if (completedCount >= rank.minCompleted) {
      current = rank;
    }
  }
  return current;
}
