/**
 * Bảng mã Morse quốc tế (ITU), quy tắc thời gian chuẩn và các hàm mã hóa / giải mã.
 */

export const MORSE_GROUPS = [
  {
    id: 'letters',
    label: 'Chữ cái (A–Z)',
    entries: [
      ['A', '.-'],
      ['B', '-...'],
      ['C', '-.-.'],
      ['D', '-..'],
      ['E', '.'],
      ['F', '..-.'],
      ['G', '--.'],
      ['H', '....'],
      ['I', '..'],
      ['J', '.---'],
      ['K', '-.-'],
      ['L', '.-..'],
      ['M', '--'],
      ['N', '-.'],
      ['O', '---'],
      ['P', '.--.'],
      ['Q', '--.-'],
      ['R', '.-.'],
      ['S', '...'],
      ['T', '-'],
      ['U', '..-'],
      ['V', '...-'],
      ['W', '.--'],
      ['X', '-..-'],
      ['Y', '-.--'],
      ['Z', '--..'],
    ],
  },
  {
    id: 'digits',
    label: 'Chữ số (0–9)',
    entries: [
      ['0', '-----'],
      ['1', '.----'],
      ['2', '..---'],
      ['3', '...--'],
      ['4', '....-'],
      ['5', '.....'],
      ['6', '-....'],
      ['7', '--...'],
      ['8', '---..'],
      ['9', '----.'],
    ],
  },
  {
    id: 'punctuation',
    label: 'Dấu câu (. , ? /)',
    entries: [
      ['.', '.-.-.-'],
      [',', '--..--'],
      ['?', '..--..'],
      ['/', '-..-.'],
    ],
  },
];

/**
 * Bảng sắp xếp theo nhóm Tích (.) – Te (-) và các cặp đối xứng để dễ học thuộc & thống kê.
 * Gồm 5 nhóm cặp trái/phải theo chuẩn hướng đạo / trại huấn luyện (có thêm CH = ---- và Â = .-.-).
 */
export const MORSE_SYMMETRY_GROUPS = [
  {
    id: 'sym-pure',
    label: 'Nhóm 1: Toàn tích (.) ↔ Toàn te (-)',
    pairs: [
      [['E', '.'], ['T', '-']],
      [['I', '..'], ['M', '--']],
      [['S', '...'], ['O', '---']],
      [['H', '....'], ['CH', '----']],
    ],
  },
  {
    id: 'sym-edge',
    label: 'Nhóm 2: Tích trước te sau ↔ Te trước tích sau',
    pairs: [
      [['A', '.-'], ['N', '-.']],
      [['U', '..-'], ['D', '-..']],
      [['V', '...-'], ['B', '-...']],
    ],
  },
  {
    id: 'sym-mirror-1',
    label: 'Nhóm 3: Cặp đối xứng (R–K, W–G, L–Y, P–X)',
    pairs: [
      [['R', '.-.'], ['K', '-.-']],
      [['W', '.--'], ['G', '--.']],
      [['L', '.-..'], ['Y', '-.--']],
      [['P', '.--.'], ['X', '-..-']],
    ],
  },
  {
    id: 'sym-mirror-2',
    label: 'Nhóm 4: Cặp đối xứng (F–Q, Â–C, J–Z)',
    pairs: [
      [['F', '..-.'], ['Q', '--.-']],
      [['Â', '.-.-'], ['C', '-.-.']],
      [['J', '.---'], ['Z', '--..']],
    ],
  },
  {
    id: 'sym-digits',
    label: 'Nhóm 5: Chữ số đối xứng (1–5 ↔ 6–0)',
    pairs: [
      [['1', '.----'], ['6', '-....']],
      [['2', '..---'], ['7', '--...']],
      [['3', '...--'], ['8', '---..']],
      [['4', '....-'], ['9', '----.']],
      [['5', '.....'], ['0', '-----']],
    ],
  },
];

// Ánh xạ hai chiều ký tự <-> mã Morse
export const CHAR_TO_MORSE = {};
export const MORSE_TO_CHAR = {};

for (const group of MORSE_GROUPS) {
  for (const [char, code] of group.entries) {
    CHAR_TO_MORSE[char] = code;
    MORSE_TO_CHAR[code] = char;
  }
}

// Thứ tự học chuẩn 36 ký tự theo phương pháp Koch
export const KOCH_ORDER = [
  'K', 'M', 'R', 'S', 'U', 'A', 'P', 'T', 'L', 'O', 'W', 'I',
  'N', 'J', 'E', 'F', '0', 'Y', 'V', 'G', '5', 'Q', '9', 'Z',
  'H', '3', '8', 'B', '4', '2', '7', 'C', '1', 'D', '6', 'X',
];

// Danh sách ký tự cho bàn phím ảo A-Z, 0-9 (dùng cho Game và Luyện nghe)
export const ALPHANUMERIC_CHARS = [
  ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  ...'0123456789',
];

/**
 * Quy tắc thời gian chuẩn PARIS:
 * - 1 đơn vị (giây) = 1.2 / WPM
 * - Chấm (.) = 1 đơn vị
 * - Gạch (-) = 3 đơn vị
 * - Nghỉ giữa các nét trong 1 chữ = 1 đơn vị
 * - Nghỉ giữa các chữ = 3 đơn vị
 * - Nghỉ giữa các từ = 7 đơn vị
 */
export function getUnitSeconds(wpm) {
  const safeWpm = Math.min(30, Math.max(5, Number(wpm) || 12));
  return 1.2 / safeWpm;
}

export function getUnitMs(wpm) {
  return getUnitSeconds(wpm) * 1000;
}

/**
 * Tính thời lượng giãn cách theo chuẩn Farnsworth (ITU-R M.1677-1 / ARRL):
 * - u = 1.2 / c (giây) với c là tốc độ ký tự (charWpm)
 * - ta = (60*c - 37.2*s) / (s*c) với s là tốc độ hiệu dụng (effWpm <= c)
 * - nghỉ giữa chữ = 3*ta / 19; nghỉ giữa từ = 7*ta / 19
 * Khi s >= c sẽ trả về đúng tỉ lệ chuẩn 3*u và 7*u.
 */
export function getFarnsworthTimings(charWpm, effWpm = charWpm) {
  const c = Math.min(35, Math.max(5, Number(charWpm) || 18));
  const s = Math.min(c, Math.max(4, Number(effWpm) || c));
  const dotSec = 1.2 / c;
  const dashSec = 3 * dotSec;
  const intraGapSec = dotSec;

  if (s >= c) {
    return {
      charWpm: c,
      effWpm: c,
      dotSec,
      dashSec,
      intraGapSec,
      letterGapSec: 3 * dotSec,
      wordGapSec: 7 * dotSec,
    };
  }

  const ta = (60 * c - 37.2 * s) / (s * c);
  return {
    charWpm: c,
    effWpm: s,
    dotSec,
    dashSec,
    intraGapSec,
    letterGapSec: (3 * ta) / 19,
    wordGapSec: (7 * ta) / 19,
  };
}

/**
 * Bỏ dấu tiếng Việt bằng chuẩn hóa NFD và chuyển đ/Đ thành d/D.
 */
export function normalizeVietnameseText(input) {
  if (!input) return '';
  return String(input)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toUpperCase();
}

/**
 * Chuyển văn bản thành chuỗi Morse.
 * - Các chữ cách nhau 1 khoảng trắng (" ")
 * - Các từ ngăn cách bằng " / "
 * - Trả về cả danh sách ký tự không hỗ trợ (nếu có) để giao diện hiển thị gợi ý
 */
export function encodeTextToMorse(text) {
  const normalized = normalizeVietnameseText(text);
  const trimmed = normalized.trim();
  if (!trimmed) {
    return { morse: '', skippedChars: [] };
  }

  const skippedSet = new Set();
  const rawWords = trimmed.split(/\s+/);
  const encodedWords = [];

  for (const word of rawWords) {
    const encodedLetters = [];
    for (const ch of word) {
      if (CHAR_TO_MORSE[ch]) {
        encodedLetters.push(CHAR_TO_MORSE[ch]);
      } else {
        skippedSet.add(ch);
      }
    }
    if (encodedLetters.length > 0) {
      encodedWords.push(encodedLetters.join(' '));
    }
  }

  return {
    morse: encodedWords.join(' / '),
    skippedChars: Array.from(skippedSet),
  };
}

/**
 * Giải mã chuỗi Morse sang văn bản tiếng Việt không dấu (in hoa).
 * - Các chữ trong từ tách bằng khoảng trắng
 * - Các từ tách bằng dấu "/" (hoặc từ 2 dấu "/" liên tiếp)
 * - Ký tự Morse lạ không thuộc bảng mã sẽ hiện "?"
 */
export function decodeMorseToText(morseInput) {
  if (!morseInput) return '';
  // Chuẩn hóa một số ký tự chấm/gạch thường bị gõ nhầm trên điện thoại (như –, —, •, ·)
  const cleaned = String(morseInput)
    .replace(/[•·∙]/g, '.')
    .replace(/[–—−_]/g, '-')
    .trim();

  if (!cleaned) return '';

  const wordChunks = cleaned.split(/\s*\/+\s*/);
  const decodedWords = [];

  for (const chunk of wordChunks) {
    const trimmedChunk = chunk.trim();
    if (!trimmedChunk) continue;
    const letterTokens = trimmedChunk.split(/\s+/);
    let wordStr = '';
    for (const token of letterTokens) {
      if (!token) continue;
      wordStr += MORSE_TO_CHAR[token] ?? '?';
    }
    if (wordStr) {
      decodedWords.push(wordStr);
    }
  }

  return decodedWords.join(' ');
}

/**
 * Biến chuỗi Morse (ví dụ "... --- / ...") thành lịch trình phát âm thanh theo đơn vị chuẩn.
 * Trả về mảng các đoạn [{ type: 'on' | 'off', units: number }]
 */
export function buildMorseTimeline(morseString) {
  if (!morseString) return [];
  const cleaned = String(morseString)
    .replace(/[•·∙]/g, '.')
    .replace(/[–—−_]/g, '-')
    .trim();
  if (!cleaned) return [];

  const wordChunks = cleaned
    .split(/\s*\/+\s*/)
    .map((chunk) => chunk.trim())
    .filter(Boolean);

  const timeline = [];

  wordChunks.forEach((wordChunk, wordIdx) => {
    const letters = wordChunk
      .split(/\s+/)
      .map((token) => token.replace(/[^.-]/g, ''))
      .filter(Boolean);

    letters.forEach((letterCode, letterIdx) => {
      for (let i = 0; i < letterCode.length; i++) {
        const symbol = letterCode[i];
        timeline.push({
          type: 'on',
          units: symbol === '-' ? 3 : 1,
        });
        // Nghỉ 1 đơn vị giữa các nét trong cùng 1 chữ
        if (i < letterCode.length - 1) {
          timeline.push({ type: 'off', units: 1 });
        }
      }
      // Nghỉ 3 đơn vị giữa các chữ trong cùng 1 từ
      if (letterIdx < letters.length - 1) {
        timeline.push({ type: 'off', units: 3 });
      }
    });

    // Nghỉ 7 đơn vị giữa các từ
    if (wordIdx < wordChunks.length - 1 && letters.length > 0) {
      timeline.push({ type: 'off', units: 7 });
    }
  });

  return timeline;
}

/**
 * Tạo phần tử DOM biểu diễn hình mã Morse (chấm tròn nhỏ, gạch dài).
 */
export function createMorseVisualElement(code, className = '') {
  const wrap = document.createElement('span');
  wrap.className = `morse-visual ${className}`.trim();
  wrap.setAttribute('aria-label', formatMorseAriaLabel(code));

  for (const sym of code) {
    if (sym === '.') {
      const dot = document.createElement('span');
      dot.className = 'morse-dot';
      wrap.appendChild(dot);
    } else if (sym === '-') {
      const dash = document.createElement('span');
      dash.className = 'morse-dash';
      wrap.appendChild(dash);
    }
  }
  return wrap;
}

function formatMorseAriaLabel(code) {
  return code
    .split('')
    .map((s) => (s === '.' ? 'chấm' : 'gạch'))
    .join(' ');
}
