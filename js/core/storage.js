/**
 * Quản lý lưu trữ cài đặt và tiến độ người dùng qua localStorage.
 * Tự động chuyển sang bộ nhớ tạm (in-memory) nếu trình duyệt chặn localStorage.
 */

const STORAGE_PREFIX = 'morse_camp_v1_';
const memoryFallback = new Map();

const DEFAULT_SETTINGS = {
  wpm: 12,
  frequency: 600,
};

const DEFAULT_KOCH = {
  level: 2, // Số ký tự đang học (2 - 36)
  stats: {}, // { [char]: { attempts: number, correct: number } }
};

const DEFAULT_GAME = {
  highScores: {
    visual: 0,
    audio: 0,
  },
};

export function readStorage(key, fallbackValue) {
  const fullKey = STORAGE_PREFIX + key;
  try {
    const raw = window.localStorage.getItem(fullKey);
    if (raw === null) {
      return structuredCloneFallback(fallbackValue);
    }
    return JSON.parse(raw);
  } catch {
    if (memoryFallback.has(fullKey)) {
      return structuredCloneFallback(memoryFallback.get(fullKey));
    }
    return structuredCloneFallback(fallbackValue);
  }
}

export function writeStorage(key, value) {
  const fullKey = STORAGE_PREFIX + key;
  memoryFallback.set(fullKey, structuredCloneFallback(value));
  try {
    window.localStorage.setItem(fullKey, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function structuredCloneFallback(val) {
  if (val === null || typeof val !== 'object') return val;
  return JSON.parse(JSON.stringify(val));
}

export function loadSettings() {
  const saved = readStorage('settings', DEFAULT_SETTINGS);
  const wpm = clampNumber(saved?.wpm, 5, 30, DEFAULT_SETTINGS.wpm);
  const frequency = clampNumber(saved?.frequency, 400, 900, DEFAULT_SETTINGS.frequency);
  return { wpm, frequency };
}

export function saveSettings(settings) {
  const clean = {
    wpm: clampNumber(settings?.wpm, 5, 30, DEFAULT_SETTINGS.wpm),
    frequency: clampNumber(settings?.frequency, 400, 900, DEFAULT_SETTINGS.frequency),
  };
  writeStorage('settings', clean);
  return clean;
}

export function loadKochProgress() {
  const saved = readStorage('koch', DEFAULT_KOCH);
  const level = clampNumber(saved?.level, 2, 36, DEFAULT_KOCH.level);
  const stats = saved && typeof saved.stats === 'object' && saved.stats !== null ? saved.stats : {};
  return { level, stats };
}

export function saveKochProgress(progress) {
  const clean = {
    level: clampNumber(progress?.level, 2, 36, DEFAULT_KOCH.level),
    stats: progress?.stats && typeof progress.stats === 'object' ? progress.stats : {},
  };
  writeStorage('koch', clean);
  return clean;
}

export function loadGameRecords() {
  const saved = readStorage('game', DEFAULT_GAME);
  return {
    highScores: {
      visual: Math.max(0, Number(saved?.highScores?.visual) || 0),
      audio: Math.max(0, Number(saved?.highScores?.audio) || 0),
    },
  };
}

export function saveGameHighScore(mode, score) {
  const records = loadGameRecords();
  const current = records.highScores[mode] || 0;
  if (score > current) {
    records.highScores[mode] = score;
    writeStorage('game', records);
    return true;
  }
  return false;
}

function clampNumber(value, min, max, fallback) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num)));
}
