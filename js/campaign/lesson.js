/**
 * Engine sinh câu hỏi, chấm điểm, mở khóa từ vựng và song đấu Út Lụa cho Chương 1.
 * Tuân thủ đúng quy tắc Mục 5 & Mục 6 (S4) trong chuong1_build_spec.md.
 */

export function evaluateLessonScore(correctTotal, unassistedCorrectTotal, totalQuestions = 10) {
  const safeTotal = Math.max(1, Number(totalQuestions) || 10);
  const ratio = correctTotal / safeTotal;
  const unassistedRatio = unassistedCorrectTotal / safeTotal;
  return {
    correctTotal,
    unassistedCorrectTotal,
    totalQuestions: safeTotal,
    percent: Math.round(ratio * 100),
    unassistedPercent: Math.round(unassistedRatio * 100),
    passed: ratio >= 0.8,
    mastered: unassistedRatio >= 0.9,
    perfect: unassistedCorrectTotal === safeTotal,
  };
}

function getLetterWeight(ch, errorStats) {
  const stat = errorStats?.[ch];
  if (!stat || !stat.asked) return 1;
  const errorRate = Math.min(1, Math.max(0, (stat.wrong || 0) / stat.asked));
  return 1 + 2 * errorRate;
}

function pickWeighted(candidates, errorStats, forbiddenChar = null) {
  const filtered =
    forbiddenChar && candidates.length > 1
      ? candidates.filter((c) => c !== forbiddenChar)
      : candidates;
  const weights = filtered.map((c) => getLetterWeight(c, errorStats));
  const total = weights.reduce((a, b) => a + b, 0);
  let r = Math.random() * total;
  for (let i = 0; i < filtered.length; i++) {
    r -= weights[i];
    if (r <= 0) return filtered[i];
  }
  return filtered[filtered.length - 1];
}

/**
 * Sinh đúng 10 câu hỏi cho một bài học:
 * - Ký tự mới chiếm >= 40% số câu (ít nhất 4/10)
 * - Bài 4 (focusPair: ['S', 'U']): 50% số câu là cặp dễ nhầm S/U (và U vẫn >= 40%)
 * - Các câu còn lại ưu tiên ký tự hay sai: trọng số = 1 + 2 * tỉ lệ sai
 * - Không để cùng một ký tự lặp 3 lần liên tiếp
 */
export function generateLessonQuestions(lessonDef, errorStats = {}) {
  const total = lessonDef.questions || 10;
  const newChars = [...lessonDef.new];
  const pool = [...lessonDef.pool];
  const minNewCount = Math.ceil(total * (lessonDef.newShare ?? 0.4));

  const bag = [];

  if (Array.isArray(lessonDef.focusPair) && lessonDef.focusPair.length === 2) {
    // Bài 4: 50% là cặp S/U (5 câu), đồng thời ký tự mới U >= 4 câu
    const pairCount = Math.ceil(total * 0.5);
    for (let i = 0; i < minNewCount; i++) {
      bag.push(newChars[i % newChars.length]);
    }
    const otherPairChar =
      lessonDef.focusPair.find((c) => !newChars.includes(c)) || lessonDef.focusPair[0];
    for (let i = minNewCount; i < pairCount; i++) {
      bag.push(otherPairChar);
    }
    while (bag.length < total) {
      bag.push(pickWeighted(pool, errorStats));
    }
  } else {
    // Đảm bảo ký tự mới >= 40%
    for (let i = 0; i < minNewCount; i++) {
      bag.push(newChars[i % newChars.length]);
    }
    while (bag.length < total) {
      bag.push(pickWeighted(pool, errorStats));
    }
  }

  // Xáo trộn và đảm bảo không có ký tự nào lặp 3 lần liên tiếp
  return arrangeWithoutTripleRepeat(bag, pool);
}

function arrangeWithoutTripleRepeat(items, pool) {
  const arr = [...items];
  for (let attempt = 0; attempt < 40; attempt++) {
    // Fisher-Yates shuffle
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    if (!hasTripleRepeat(arr)) return arr;
  }

  // Sửa trực tiếp nếu vẫn còn chuỗi 3 ký tự giống nhau
  for (let i = 2; i < arr.length; i++) {
    if (arr[i] === arr[i - 1] && arr[i] === arr[i - 2]) {
      const swapIdx = arr.findIndex((ch, idx) => idx > i && ch !== arr[i]);
      if (swapIdx !== -1) {
        [arr[i], arr[swapIdx]] = [arr[swapIdx], arr[i]];
      } else if (pool.length > 1) {
        arr[i] = pool.find((c) => c !== arr[i]) || arr[i];
      }
    }
  }
  return arr;
}

export function hasTripleRepeat(arr) {
  for (let i = 2; i < arr.length; i++) {
    if (arr[i] === arr[i - 1] && arr[i] === arr[i - 2]) return true;
  }
  return false;
}

/**
 * Lấy danh sách ký tự đã mở khóa dựa trên các bài đã qua (hoặc đang học).
 */
export function getUnlockedLetters(chapterData, save, includeLessonId = 0) {
  const passedIds = new Set();
  for (const [idStr, info] of Object.entries(save.ch1.lessons || {})) {
    if (info && info.passed) passedIds.add(Number(idStr));
  }
  if (includeLessonId > 0) passedIds.add(includeLessonId);

  return chapterData.letters.filter((item) => passedIds.has(item.lesson));
}

/**
 * Chỉ trả về các từ mà MỌI ký tự trong từ đều đã mở khóa (Mục 5 & Mục 11).
 */
export function getUnlockedWords(chapterData, save) {
  const unlockedSet = new Set(getUnlockedLetters(chapterData, save).map((l) => l.ch));
  const candidates = [
    ...(chapterData.wordbank?.afterLesson5 || []),
    ...(chapterData.wordbank?.afterLesson6 || []),
    ...(chapterData.wordbank?.afterLesson7 || []),
  ];
  return candidates.filter((word) =>
    word
      .replace(/\s+/g, '')
      .split('')
      .every((ch) => unlockedSet.has(ch))
  );
}

/**
 * Chọn 3 ký tự người chơi hay nhầm nhất (cho phần "Ôn lại" ở Cảnh 5).
 */
export function getTopConfusedLetters(chapterData, save, count = 3) {
  const all = chapterData.letters.map((l) => l.ch);
  const scored = all.map((ch) => {
    const st = save.ch1.errorStats?.[ch];
    const asked = st?.asked || 0;
    const wrong = st?.wrong || 0;
    const rate = asked > 0 ? wrong / asked : 0;
    return { ch, rate, wrong, asked };
  });
  scored.sort((a, b) => b.rate - a.rate || b.wrong - a.wrong);
  return scored.slice(0, count).map((s) => s.ch);
}

/**
 * Kiểm tra xem người chơi đã đạt Thành thạo Chương 1 (cả 7 bài >= 90% không dùng gợi ý) chưa.
 */
export function hasMasteredAllLessons(save) {
  for (let id = 1; id <= 7; id++) {
    const rec = save.ch1.lessons?.[String(id)];
    if (!rec || (rec.bestUnassisted || 0) < 9) {
      return false;
    }
  }
  return true;
}

/**
 * Bộ điều khiển phản xạ Út Lụa cho Song đấu Bài 6 (Cảnh 4).
 */
export function createDuelState(duelConfig) {
  const base = duelConfig?.baseReactionSec ?? 2.2;
  const adjust = duelConfig?.adjustPerRoundSec ?? 0.2;
  const [minSec, maxSec] = duelConfig?.clampSec ?? [1.2, 3.0];
  const accuracy = duelConfig?.accuracy ?? 0.85;

  return {
    rounds: duelConfig?.rounds ?? 10,
    currentRound: 0,
    playerScore: 0,
    utScore: 0,
    utReactionSec: base,
    accuracy,
    taunts: duelConfig?.taunts || [],
    adjustAfterRound() {
      // Nếu người chơi đang dẫn -> Út Lụa nhanh hơn; nếu Út Lụa đang dẫn -> Út Lụa chậm lại nhẹ
      if (this.playerScore > this.utScore) {
        this.utReactionSec = Math.max(minSec, Number((this.utReactionSec - adjust).toFixed(2)));
      } else if (this.utScore > this.playerScore) {
        this.utReactionSec = Math.min(maxSec, Number((this.utReactionSec + adjust).toFixed(2)));
      }
    },
    didPlayerWin() {
      const winThreshold = duelConfig?.winIfPlayerScoreAtLeast ?? 6;
      if (this.playerScore >= winThreshold) return true;
      if (this.playerScore === this.utScore && duelConfig?.tieCountsAs === 'win') return true;
      return false;
    },
  };
}
