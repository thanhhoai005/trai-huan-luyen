/**
 * Quản lý lưu trạng thái chiến dịch "Điện Đài Không Ngủ" qua localStorage (khóa ddk.v1.save).
 * Bọc mọi thao tác đọc/ghi trong try/catch; nếu localStorage bị chặn sẽ chạy bằng bộ nhớ tạm và báo người chơi.
 */

const SAVE_KEY = 'ddk.v1.save';
let memoryState = null;
let storageBlocked = false;

function isLikelyMobile() {
  if (typeof window === 'undefined') return false;
  return (
    (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) ||
    window.innerWidth <= 768
  );
}

function prefersReducedMotionDefault() {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function createDefaultSave() {
  return {
    v: 1,
    player: {
      name: '',
      alias: '',
      honorific: 'bạn',
      souvenir: 'pencil',
    },
    ch1: {
      scene: 'S1',
      beatIndex: 0,
      lessons: {},
      errorStats: {},
      letter: '',
      thayRhythmMs: [],
      reviewedBeforeBoss: false,
      prepDone: { review: false, keypractice: false },
      duelOutcome: null,
      badges: [],
      codexNotes: [],
      customMnemonics: {},
      hotspotSeen: false,
      sidequestDone: false,
      bossStepIndex: 0,
      bossErrorsTotal: 0,
      completed: false,
      startedAt: null,
      completedAt: null,
    },
    settings: {
      toneHz: 600,
      volume: 0.7,
      slow: false,
      reduceMotion: prefersReducedMotionDefault(),
      ambient: true,
      inputMode: isLikelyMobile() ? 'buttons' : 'key',
      keyWpm: 8,
      subtitles: true,
    },
  };
}

function deepMergeDefault(raw) {
  const def = createDefaultSave();
  if (!raw || typeof raw !== 'object') return def;

  return {
    v: 1,
    player: { ...def.player, ...(raw.player || {}) },
    ch1: {
      ...def.ch1,
      ...(raw.ch1 || {}),
      lessons: { ...(raw.ch1?.lessons || {}) },
      errorStats: { ...(raw.ch1?.errorStats || {}) },
      prepDone: { ...def.ch1.prepDone, ...(raw.ch1?.prepDone || {}) },
      badges: Array.isArray(raw.ch1?.badges) ? [...raw.ch1.badges] : [],
      codexNotes: Array.isArray(raw.ch1?.codexNotes) ? [...raw.ch1.codexNotes] : [],
      customMnemonics: { ...(raw.ch1?.customMnemonics || {}) },
      thayRhythmMs: Array.isArray(raw.ch1?.thayRhythmMs) ? [...raw.ch1.thayRhythmMs] : [],
    },
    settings: { ...def.settings, ...(raw.settings || {}) },
  };
}

export function isSaveStorageBlocked() {
  return storageBlocked;
}

export function loadCampaignSave() {
  try {
    const rawStr = window.localStorage.getItem(SAVE_KEY);
    storageBlocked = false;
    if (!rawStr) {
      const fresh = memoryState ? deepMergeDefault(memoryState) : createDefaultSave();
      memoryState = fresh;
      return fresh;
    }
    const parsed = JSON.parse(rawStr);
    const merged = deepMergeDefault(parsed);
    memoryState = merged;
    return merged;
  } catch {
    storageBlocked = true;
    if (!memoryState) {
      memoryState = createDefaultSave();
    }
    return deepMergeDefault(memoryState);
  }
}

export function writeCampaignSave(state) {
  const clean = deepMergeDefault(state);
  memoryState = clean;
  try {
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(clean));
    storageBlocked = false;
    return true;
  } catch {
    storageBlocked = true;
    return false;
  }
}

export function resetCampaignSave() {
  const fresh = createDefaultSave();
  writeCampaignSave(fresh);
  return fresh;
}

export function addBadgeIfMissing(save, badgeId) {
  if (!badgeId) return false;
  if (!save.ch1.badges.includes(badgeId)) {
    save.ch1.badges.push(badgeId);
    return true;
  }
  return false;
}

export function addCodexNoteIfMissing(save, noteObj) {
  if (!noteObj || !noteObj.id) return false;
  if (!save.ch1.codexNotes.some((n) => n.id === noteObj.id)) {
    save.ch1.codexNotes.push(noteObj);
    return true;
  }
  return false;
}

export function recordLetterAttempt(save, char, isCorrect) {
  const ch = String(char || '').toUpperCase();
  if (!ch) return;
  if (!save.ch1.errorStats[ch]) {
    save.ch1.errorStats[ch] = { asked: 0, wrong: 0 };
  }
  save.ch1.errorStats[ch].asked += 1;
  if (!isCorrect) {
    save.ch1.errorStats[ch].wrong += 1;
  }
}
