/**
 * Module 4: Trò chơi phản xạ Morse 60 giây.
 * Hai chế độ: "Nhìn mã, đoán ký tự" và "Nghe mã, đoán ký tự".
 * Tính điểm: đúng +10 + thưởng combo (+2 mỗi lần đúng liên tiếp, tối đa +20); sai -5 (không âm) và reset combo.
 */

import {
  ALPHANUMERIC_CHARS,
  CHAR_TO_MORSE,
  createMorseVisualElement,
} from '../core/morse.js';
import { registerModule } from '../core/registry.js';
import { loadGameRecords, saveGameHighScore } from '../core/storage.js';

const GAME_DURATION_SEC = 60;

/**
 * Hàm tính điểm thuần khiết để đảm bảo quy tắc điểm & combo chính xác:
 * - Đúng lần đầu (combo = 0): +10 điểm, combo tăng lên 1
 * - Đúng liên tiếp lần 2 (combo = 1): +10 + 2 = +12 điểm, combo tăng lên 2
 * - Thưởng combo tối đa +20 (tức tối đa +30 điểm/câu)
 * - Sai: trừ 5 điểm (không xuống dưới 0), combo về 0
 */
export function calculateNextGameScore(currentScore, currentCombo, isCorrect) {
  if (isCorrect) {
    const bonus = Math.min(currentCombo * 2, 20);
    const delta = 10 + bonus;
    return {
      score: currentScore + delta,
      combo: currentCombo + 1,
      delta,
      bonus,
    };
  }
  const nextScore = Math.max(0, currentScore - 5);
  return {
    score: nextScore,
    combo: 0,
    delta: nextScore - currentScore,
    bonus: 0,
  };
}

registerModule({
  id: 'choi-game',
  title: 'Chơi 60 giây',
  order: 40,
  mount(container, context) {
    let mode = 'visual'; // 'visual' | 'audio'
    let isRunning = false;
    let isTabActive = false;

    let score = 0;
    let combo = 0;
    let maxCombo = 0;
    let correctCount = 0;
    let wrongCount = 0;
    let currentChar = null;
    let endTimeMs = 0;
    let tickIntervalId = null;

    container.innerHTML = `
      <div class="panel-header">
        <h2 class="panel-title">Thử thách phản xạ 60 giây</h2>
        <p class="panel-desc">Đúng +10 điểm kèm thưởng chuỗi liên tiếp (+2 mỗi câu, tối đa +20). Sai -5 điểm và mất chuỗi combo.</p>
      </div>

      <div class="card">
        <div class="game-mode-switch" role="group" aria-label="Chọn chế độ chơi">
          <button type="button" id="mode-visual-btn" class="mode-option-btn" aria-pressed="true">
            <span>Nhìn mã, đoán ký tự</span>
          </button>
          <button type="button" id="mode-audio-btn" class="mode-option-btn" aria-pressed="false">
            <span>Nghe mã, đoán ký tự</span>
          </button>
        </div>

        <div class="game-hud" aria-live="off">
          <div class="hud-box">
            <span class="hud-label">Thời gian</span>
            <span id="hud-time" class="hud-value">60s</span>
          </div>
          <div class="hud-box">
            <span class="hud-label">Điểm</span>
            <span id="hud-score" class="hud-value">0</span>
          </div>
          <div class="hud-box">
            <span class="hud-label">Combo</span>
            <span id="hud-combo" class="hud-value">0</span>
          </div>
          <div class="hud-box">
            <span class="hud-label">Kỷ lục</span>
            <span id="hud-record" class="hud-value">0</span>
          </div>
        </div>

        <div class="game-arena">
          <div id="game-prompt-box" class="game-prompt-box">
            <div>Chọn chế độ và bấm <strong>Bắt đầu 60 giây</strong> để xuất phát.</div>
          </div>

          <div id="game-feedback-line" class="game-feedback-line" aria-live="polite"></div>

          <div class="action-row" style="margin-top: 0; justify-content: center;">
            <button type="button" id="game-start-btn" class="btn btn-amber">Bắt đầu 60 giây</button>
            <button type="button" id="game-replay-btn" class="btn btn-primary" hidden>Nghe lại mã</button>
            <button type="button" id="game-stop-btn" class="btn" hidden>Kết thúc sớm</button>
          </div>
        </div>

        <div id="game-keyboard" class="virtual-keyboard" role="group" aria-label="Bàn phím đoán ký tự"></div>
      </div>
    `;

    const modeVisualBtn = container.querySelector('#mode-visual-btn');
    const modeAudioBtn = container.querySelector('#mode-audio-btn');
    const hudTime = container.querySelector('#hud-time');
    const hudScore = container.querySelector('#hud-score');
    const hudCombo = container.querySelector('#hud-combo');
    const hudRecord = container.querySelector('#hud-record');
    const promptBox = container.querySelector('#game-prompt-box');
    const feedbackLine = container.querySelector('#game-feedback-line');
    const startBtn = container.querySelector('#game-start-btn');
    const replayBtn = container.querySelector('#game-replay-btn');
    const stopBtn = container.querySelector('#game-stop-btn');
    const keyboardEl = container.querySelector('#game-keyboard');

    const keyButtons = new Map();
    for (const ch of ALPHANUMERIC_CHARS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'vk-key';
      btn.textContent = ch;
      btn.disabled = true;
      btn.addEventListener('click', () => submitGuess(ch));
      keyboardEl.appendChild(btn);
      keyButtons.set(ch, btn);
    }

    function getCurrentRecord() {
      const records = loadGameRecords();
      return records.highScores[mode] || 0;
    }

    function updateHud(remainingSeconds = GAME_DURATION_SEC) {
      hudTime.textContent = `${remainingSeconds}s`;
      hudScore.textContent = String(score);
      const nextBonus = Math.min(combo * 2, 20);
      hudCombo.textContent = combo > 0 ? `${combo} (+${nextBonus})` : '0';
      hudRecord.textContent = String(getCurrentRecord());
    }

    function setKeyboardEnabled(enabled) {
      for (const btn of keyButtons.values()) {
        btn.disabled = !enabled;
        btn.classList.remove('is-correct', 'is-wrong');
      }
    }

    function selectMode(newMode) {
      if (isRunning || mode === newMode) return;
      mode = newMode;
      modeVisualBtn.setAttribute('aria-pressed', mode === 'visual' ? 'true' : 'false');
      modeAudioBtn.setAttribute('aria-pressed', mode === 'audio' ? 'true' : 'false');
      feedbackLine.textContent = '';
      feedbackLine.className = 'game-feedback-line';
      promptBox.innerHTML =
        mode === 'visual'
          ? '<div>Chế độ <strong>Nhìn mã</strong>: quan sát chấm/gạch và bấm nhanh ký tự đúng.</div>'
          : '<div>Chế độ <strong>Nghe mã</strong>: lắng nghe tín hiệu âm thanh và đoán ký tự.</div>';
      updateHud(GAME_DURATION_SEC);
    }

    function pickRandomChar() {
      let next = ALPHANUMERIC_CHARS[Math.floor(Math.random() * ALPHANUMERIC_CHARS.length)];
      if (ALPHANUMERIC_CHARS.length > 1 && next === currentChar) {
        next = ALPHANUMERIC_CHARS[Math.floor(Math.random() * ALPHANUMERIC_CHARS.length)];
      }
      return next;
    }

    function presentQuestion() {
      currentChar = pickRandomChar();
      const code = CHAR_TO_MORSE[currentChar];
      promptBox.innerHTML = '';

      if (mode === 'visual') {
        const visual = createMorseVisualElement(code, 'morse-visual-lg');
        promptBox.appendChild(visual);
      } else {
        const label = document.createElement('div');
        label.innerHTML = '<strong>Đang phát tín hiệu...</strong> Hãy lắng nghe và chọn đáp án.';
        promptBox.appendChild(label);
        context.audio.playCharacter(currentChar);
      }
    }

    function startGame() {
      stopTimerOnly();
      context.audio.stopAll();

      isRunning = true;
      score = 0;
      combo = 0;
      maxCombo = 0;
      correctCount = 0;
      wrongCount = 0;
      currentChar = null;

      modeVisualBtn.disabled = true;
      modeAudioBtn.disabled = true;
      startBtn.hidden = true;
      stopBtn.hidden = false;
      replayBtn.hidden = mode !== 'audio';

      feedbackLine.textContent = '';
      feedbackLine.className = 'game-feedback-line';
      setKeyboardEnabled(true);

      endTimeMs = performance.now() + GAME_DURATION_SEC * 1000;
      updateHud(GAME_DURATION_SEC);
      presentQuestion();

      tickIntervalId = window.setInterval(() => {
        const remainingMs = endTimeMs - performance.now();
        if (remainingMs <= 0) {
          finishGame(true);
        } else {
          updateHud(Math.ceil(remainingMs / 1000));
        }
      }, 150);
    }

    function stopTimerOnly() {
      if (tickIntervalId !== null) {
        clearInterval(tickIntervalId);
        tickIntervalId = null;
      }
    }

    function finishGame(completedFullTime) {
      if (!isRunning) return;
      isRunning = false;
      stopTimerOnly();
      context.audio.stopAll();

      modeVisualBtn.disabled = false;
      modeAudioBtn.disabled = false;
      startBtn.hidden = false;
      startBtn.textContent = 'Chơi ván mới';
      stopBtn.hidden = true;
      replayBtn.hidden = true;
      setKeyboardEnabled(false);

      const previousRecord = getCurrentRecord();
      const isNewRecord = completedFullTime && score > 0 && saveGameHighScore(mode, score);

      updateHud(0);
      feedbackLine.textContent = '';
      feedbackLine.className = 'game-feedback-line';

      promptBox.innerHTML = '';
      if (isNewRecord) {
        const badge = document.createElement('div');
        badge.className = 'new-record-banner';
        badge.textContent = `Kỷ lục mới! (${score} điểm — kỷ lục cũ ${previousRecord})`;
        promptBox.appendChild(badge);
      }

      const summary = document.createElement('div');
      summary.innerHTML = `
        <div style="font-size: 1.2rem; font-weight: 800;">Tổng điểm: ${score}</div>
        <div style="font-size: 0.92rem; margin-top: 4px;">
          Đúng: ${correctCount} · Sai: ${wrongCount} · Chuỗi combo cao nhất: ${maxCombo}
        </div>
      `;
      promptBox.appendChild(summary);
    }

    function submitGuess(guessedRaw) {
      if (!isRunning || !currentChar) return;
      const guessed = String(guessedRaw).toUpperCase();
      if (!ALPHANUMERIC_CHARS.includes(guessed)) return;

      const isCorrect = guessed === currentChar;
      const answerChar = currentChar;
      const result = calculateNextGameScore(score, combo, isCorrect);

      score = result.score;
      combo = result.combo;
      if (combo > maxCombo) maxCombo = combo;

      if (isCorrect) {
        correctCount += 1;
        feedbackLine.className = 'game-feedback-line is-correct';
        const bonusNote = result.bonus > 0 ? ` (gồm +${result.bonus} combo)` : '';
        feedbackLine.textContent = `Đúng ${answerChar}! +${result.delta} điểm${bonusNote}`;
      } else {
        wrongCount += 1;
        feedbackLine.className = 'game-feedback-line is-wrong';
        feedbackLine.textContent = `Sai (chọn ${guessed}, đáp án là ${answerChar}) · ${result.delta} điểm`;
      }

      const remainingSec = Math.max(0, Math.ceil((endTimeMs - performance.now()) / 1000));
      updateHud(remainingSec);
      presentQuestion();
    }

    modeVisualBtn.addEventListener('click', () => selectMode('visual'));
    modeAudioBtn.addEventListener('click', () => selectMode('audio'));
    startBtn.addEventListener('click', startGame);
    stopBtn.addEventListener('click', () => finishGame(false));
    replayBtn.addEventListener('click', () => {
      if (isRunning && mode === 'audio' && currentChar) {
        context.audio.playCharacter(currentChar);
      }
    });

    // Hỗ trợ bàn phím vật lý A-Z, 0-9 trong lúc ván đấu đang diễn ra
    window.addEventListener('keydown', (event) => {
      if (!isTabActive || !isRunning) return;
      if (event.ctrlKey || event.altKey || event.metaKey) return;
      const tag = document.activeElement?.tagName;
      if (tag === 'TEXTAREA' || (tag === 'INPUT' && document.activeElement?.type !== 'range')) {
        return;
      }

      const key = event.key.toUpperCase();
      if (ALPHANUMERIC_CHARS.includes(key)) {
        event.preventDefault();
        submitGuess(key);
      }
    });

    updateHud(GAME_DURATION_SEC);

    return {
      onActivate() {
        isTabActive = true;
        updateHud(isRunning ? Math.ceil((endTimeMs - performance.now()) / 1000) : GAME_DURATION_SEC);
      },
      onDeactivate() {
        isTabActive = false;
        if (isRunning) {
          finishGame(false);
        }
      },
    };
  },
});
