/**
 * Module 2: Luyện nghe theo phương pháp Koch.
 * Người học bắt đầu từ 2 ký tự (K, M) ở tốc độ thật và mở rộng dần đến đủ 36 ký tự.
 */

import {
  ALPHANUMERIC_CHARS,
  CHAR_TO_MORSE,
  KOCH_ORDER,
  createMorseVisualElement,
} from '../core/morse.js';
import { registerModule } from '../core/registry.js';
import { loadKochProgress, saveKochProgress } from '../core/storage.js';

const DELAY_CORRECT_MS = 700;
const DELAY_WRONG_MS = 1600;

registerModule({
  id: 'luyen-nghe',
  title: 'Luyện nghe',
  order: 20,
  mount(container, context) {
    let progress = loadKochProgress();
    let sessionCorrect = 0;
    let sessionWrong = 0;
    let targetChar = null;
    let awaitingAnswer = false;
    let nextTimerId = null;
    let isTabActive = false;

    container.innerHTML = `
      <div class="panel-header">
        <h2 class="panel-title">Luyện nghe theo phương pháp Koch</h2>
        <p class="panel-desc">Nghe âm thanh và chọn ký tự tương ứng bằng bàn phím trên màn hình hoặc bàn phím máy tính.</p>
      </div>

      <div class="card koch-top-grid">
        <div class="koch-slider-row">
          <div class="koch-level-header">
            <label for="koch-level-slider">Số ký tự đang luyện</label>
            <output id="koch-level-output" for="koch-level-slider" class="koch-level-badge"></output>
          </div>
          <input type="range" id="koch-level-slider" min="2" max="36" step="1">
          <div id="koch-char-list" class="koch-char-list" aria-label="Danh sách ký tự đang học"></div>
          <p id="koch-weak-hint" class="koch-weak-hint"></p>
        </div>
      </div>

      <div class="card koch-stage">
        <div class="koch-controls">
          <button type="button" id="koch-start-btn" class="btn btn-amber">Bắt đầu / ký tự mới</button>
          <button type="button" id="koch-replay-btn" class="btn btn-primary" disabled>Nghe lại</button>
          <button type="button" id="koch-reset-session-btn" class="btn">Đặt lại điểm phiên</button>
        </div>

        <div class="koch-stats-bar" aria-live="polite">
          <span id="koch-stat-correct" class="stat-pill stat-correct">Đúng: 0</span>
          <span id="koch-stat-wrong" class="stat-pill stat-wrong">Sai: 0</span>
          <span id="koch-stat-rate" class="stat-pill">Tỉ lệ phiên: —</span>
        </div>

        <div id="koch-feedback" class="koch-feedback-box" aria-live="polite">
          <div class="koch-feedback-main">Bấm "Bắt đầu / ký tự mới" để nghe ký tự đầu tiên</div>
          <div class="koch-feedback-sub">Mẹo: khi đạt độ chính xác trên 90%, hãy kéo thanh trượt thêm 1 ký tự mới.</div>
        </div>

        <div id="koch-keyboard" class="virtual-keyboard" role="group" aria-label="Bàn phím trả lời luyện nghe"></div>
      </div>
    `;

    const levelSlider = container.querySelector('#koch-level-slider');
    const levelOutput = container.querySelector('#koch-level-output');
    const charListEl = container.querySelector('#koch-char-list');
    const weakHintEl = container.querySelector('#koch-weak-hint');
    const startBtn = container.querySelector('#koch-start-btn');
    const replayBtn = container.querySelector('#koch-replay-btn');
    const resetSessionBtn = container.querySelector('#koch-reset-session-btn');
    const statCorrectEl = container.querySelector('#koch-stat-correct');
    const statWrongEl = container.querySelector('#koch-stat-wrong');
    const statRateEl = container.querySelector('#koch-stat-rate');
    const feedbackEl = container.querySelector('#koch-feedback');
    const keyboardEl = container.querySelector('#koch-keyboard');

    const keyButtons = new Map();

    // Tạo bàn phím ảo A-Z, 0-9
    for (const ch of ALPHANUMERIC_CHARS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'vk-key';
      btn.textContent = ch;
      btn.dataset.key = ch;
      btn.addEventListener('click', () => handleAnswer(ch));
      keyboardEl.appendChild(btn);
      keyButtons.set(ch, btn);
    }

    function getActivePool() {
      return KOCH_ORDER.slice(0, progress.level);
    }

    /**
     * Tìm các ký tự yếu trong tập đang học (đã trả lời >= 2 lần và tỉ lệ đúng < 75%)
     */
    function getWeakCharsInPool(pool) {
      const weak = [];
      for (const ch of pool) {
        const st = progress.stats[ch];
        if (st && st.attempts >= 2) {
          const acc = st.correct / st.attempts;
          if (acc < 0.75) {
            weak.push({ char: ch, accuracy: Math.round(acc * 100), attempts: st.attempts });
          }
        }
      }
      weak.sort((a, b) => a.accuracy - b.accuracy);
      return weak;
    }

    function clearPendingTimer() {
      if (nextTimerId !== null) {
        clearTimeout(nextTimerId);
        nextTimerId = null;
      }
    }

    function clearKeyHighlights() {
      for (const btn of keyButtons.values()) {
        btn.classList.remove('is-correct', 'is-wrong');
      }
    }

    function syncKeyboardState() {
      const activeSet = new Set(getActivePool());
      for (const [ch, btn] of keyButtons.entries()) {
        // Chỉ bật các phím nằm trong tập ký tự Koch đang luyện
        btn.disabled = !activeSet.has(ch);
      }
    }

    function renderKochHeader() {
      const pool = getActivePool();
      levelSlider.value = String(progress.level);
      levelOutput.textContent = `${progress.level} / 36 ký tự`;

      const weakList = getWeakCharsInPool(pool);
      const weakSet = new Set(weakList.map((item) => item.char));

      charListEl.innerHTML = '';
      for (const ch of pool) {
        const chip = document.createElement('span');
        chip.className = 'koch-chip';
        if (weakSet.has(ch)) {
          chip.classList.add('is-weak');
        }

        const st = progress.stats[ch];
        if (st && st.attempts > 0) {
          const pct = Math.round((st.correct / st.attempts) * 100);
          chip.innerHTML = `<span>${ch}</span><span class="koch-chip-acc">${pct}%</span>`;
          chip.title = `Đúng ${st.correct}/${st.attempts} lần (${pct}%)`;
        } else {
          chip.textContent = ch;
        }
        charListEl.appendChild(chip);
      }

      if (weakList.length > 0) {
        const summary = weakList
          .slice(0, 5)
          .map((w) => `${w.char} (${w.accuracy}%)`)
          .join(', ');
        weakHintEl.textContent = `Gợi ý luyện thêm: ${summary}. Máy sẽ tự ưu tiên phát các ký tự này thường xuyên hơn.`;
      } else {
        weakHintEl.textContent =
          'Hệ thống lưu tỉ lệ đúng từng ký tự để gợi ý những ký tự bạn còn nhầm.';
      }

      syncKeyboardState();
    }

    function renderSessionStats() {
      statCorrectEl.textContent = `Đúng: ${sessionCorrect}`;
      statWrongEl.textContent = `Sai: ${sessionWrong}`;
      const total = sessionCorrect + sessionWrong;
      if (total === 0) {
        statRateEl.textContent = 'Tỉ lệ phiên: —';
      } else {
        const pct = Math.round((sessionCorrect / total) * 100);
        statRateEl.textContent = `Tỉ lệ phiên: ${pct}%`;
      }
    }

    function setIdleFeedback(mainText, subText = '') {
      feedbackEl.className = 'koch-feedback-box';
      feedbackEl.innerHTML = '';
      const main = document.createElement('div');
      main.className = 'koch-feedback-main';
      main.textContent = mainText;
      feedbackEl.appendChild(main);

      if (subText) {
        const sub = document.createElement('div');
        sub.className = 'koch-feedback-sub';
        sub.textContent = subText;
        feedbackEl.appendChild(sub);
      }
    }

    /**
     * Chọn ký tự tiếp theo trong tập Koch hiện tại (ưu tiên nhẹ các ký tự yếu).
     */
    function pickNextCharacter() {
      const pool = getActivePool();
      const weakList = getWeakCharsInPool(pool);

      if (weakList.length > 0 && Math.random() < 0.35) {
        const candidates = weakList.map((w) => w.char);
        const filtered =
          candidates.length > 1 ? candidates.filter((c) => c !== targetChar) : candidates;
        return filtered[Math.floor(Math.random() * filtered.length)];
      }

      return pool[Math.floor(Math.random() * pool.length)];
    }

    function promptNewCharacter() {
      clearPendingTimer();
      clearKeyHighlights();

      targetChar = pickNextCharacter();
      awaitingAnswer = true;
      replayBtn.disabled = false;

      setIdleFeedback('Đang chờ câu trả lời...', 'Bấm phím ký tự bạn vừa nghe được.');
      context.audio.playCharacter(targetChar);
    }

    function handleAnswer(chosenRaw) {
      if (!awaitingAnswer || !targetChar) return;
      const chosen = String(chosenRaw).toUpperCase();
      const pool = getActivePool();
      if (!pool.includes(chosen)) return;

      awaitingAnswer = false;
      clearPendingTimer();
      context.audio.stopAll();
      clearKeyHighlights();

      if (!progress.stats[targetChar]) {
        progress.stats[targetChar] = { attempts: 0, correct: 0 };
      }
      progress.stats[targetChar].attempts += 1;

      const isCorrect = chosen === targetChar;
      const chosenBtn = keyButtons.get(chosen);
      const targetBtn = keyButtons.get(targetChar);

      if (isCorrect) {
        sessionCorrect += 1;
        progress.stats[targetChar].correct += 1;
        if (chosenBtn) chosenBtn.classList.add('is-correct');

        feedbackEl.className = 'koch-feedback-box is-correct';
        feedbackEl.innerHTML = `
          <div class="koch-feedback-main">Chính xác: ${targetChar}</div>
        `;
      } else {
        sessionWrong += 1;
        if (chosenBtn) chosenBtn.classList.add('is-wrong');
        if (targetBtn) targetBtn.classList.add('is-correct');

        feedbackEl.className = 'koch-feedback-box is-wrong';
        feedbackEl.innerHTML = '';

        const main = document.createElement('div');
        main.className = 'koch-feedback-main';
        main.textContent = `Sai (bạn chọn ${chosen}) — Đáp án: ${targetChar}`;

        const sub = document.createElement('div');
        sub.className = 'koch-feedback-sub';
        const label = document.createElement('span');
        label.textContent = 'Mã chuẩn:';
        sub.appendChild(label);
        sub.appendChild(createMorseVisualElement(CHAR_TO_MORSE[targetChar]));

        feedbackEl.appendChild(main);
        feedbackEl.appendChild(sub);
      }

      progress = saveKochProgress(progress);
      renderSessionStats();
      renderKochHeader();

      const waitMs = isCorrect ? DELAY_CORRECT_MS : DELAY_WRONG_MS;
      nextTimerId = window.setTimeout(() => {
        nextTimerId = null;
        if (isTabActive) {
          promptNewCharacter();
        }
      }, waitMs);
    }

    // Sự kiện thanh trượt chọn số lượng ký tự Koch (2 - 36)
    levelSlider.addEventListener('input', () => {
      clearPendingTimer();
      context.audio.stopAll();
      awaitingAnswer = false;
      targetChar = null;
      replayBtn.disabled = true;
      clearKeyHighlights();

      progress.level = Number(levelSlider.value);
      progress = saveKochProgress(progress);
      renderKochHeader();
      setIdleFeedback(
        `Đã chọn ${progress.level} ký tự đầu tiên.`,
        'Bấm "Bắt đầu / ký tự mới" để phát âm thanh.'
      );
    });

    startBtn.addEventListener('click', () => {
      promptNewCharacter();
    });

    replayBtn.addEventListener('click', () => {
      if (targetChar) {
        context.audio.playCharacter(targetChar);
      }
    });

    resetSessionBtn.addEventListener('click', () => {
      clearPendingTimer();
      context.audio.stopAll();
      sessionCorrect = 0;
      sessionWrong = 0;
      awaitingAnswer = false;
      targetChar = null;
      replayBtn.disabled = true;
      clearKeyHighlights();
      renderSessionStats();
      setIdleFeedback('Đã đặt lại điểm phiên.', 'Bấm "Bắt đầu / ký tự mới" để bắt đầu lại.');
    });

    // Hỗ trợ bàn phím vật lý khi đang ở tab Luyện nghe
    window.addEventListener('keydown', (event) => {
      if (!isTabActive || !awaitingAnswer) return;
      if (event.ctrlKey || event.altKey || event.metaKey) return;
      const tag = document.activeElement?.tagName;
      if (tag === 'TEXTAREA' || (tag === 'INPUT' && document.activeElement?.type !== 'range')) {
        return;
      }

      const key = event.key.toUpperCase();
      if (ALPHANUMERIC_CHARS.includes(key)) {
        const pool = getActivePool();
        if (pool.includes(key)) {
          event.preventDefault();
          handleAnswer(key);
        }
      }
    });

    renderKochHeader();
    renderSessionStats();

    return {
      onActivate() {
        isTabActive = true;
      },
      onDeactivate() {
        isTabActive = false;
        clearPendingTimer();
        awaitingAnswer = false;
        clearKeyHighlights();
      },
    };
  },
});
