/**
 * Module 3: Dịch hai chiều (Chữ <-> Morse) và Phím gõ Morse (Straight Key).
 */

import { decodeMorseToText, encodeTextToMorse, getUnitMs } from '../core/morse.js';
import { registerModule } from '../core/registry.js';
import {
  clearPracticeHistory,
  deletePracticePhrase,
  loadPracticeHistory,
  savePracticePhrase,
} from '../core/storage.js';

registerModule({
  id: 'dich-va-go',
  title: 'Dịch & gõ phím',
  order: 30,
  mount(container, context) {
    container.innerHTML = `
      <div class="panel-header">
        <h2 class="panel-title">Dịch hai chiều &amp; bàn gõ tín hiệu</h2>
        <p class="panel-desc">Tự động bỏ dấu tiếng Việt khi mã hóa. Các chữ cách nhau 1 khoảng trắng, các từ ngăn bằng " / ".</p>
      </div>

      <div class="translator-grid">
        <section class="card" aria-labelledby="t2m-heading">
          <h3 id="t2m-heading" class="card-title">Chữ sang Morse</h3>
          <label class="field-label" for="text-to-morse-input">Nhập chữ hoặc câu tiếng Việt</label>
          <textarea
            id="text-to-morse-input"
            class="text-input"
            rows="3"
            placeholder="Ví dụ: Xin chào hoặc SOS"
          ></textarea>
          <p id="t2m-skipped-note" class="helper-note" hidden></p>

          <div class="field-label" style="margin-top: 12px;">Kết quả mã Morse</div>
          <div id="text-to-morse-output" class="output-box" aria-live="polite">
            <span class="output-placeholder">Mã Morse sẽ hiện ngay tại đây...</span>
          </div>

          <div class="action-row">
            <button type="button" id="play-encoded-btn" class="btn btn-amber" disabled>Phát âm thanh</button>
            <button type="button" id="save-phrase-btn" class="btn btn-primary" disabled>Lưu câu này</button>
            <button type="button" id="send-to-decoder-btn" class="btn" disabled>Đưa sang ô giải mã</button>
            <button type="button" id="clear-text-btn" class="btn">Xóa chữ</button>
          </div>
        </section>

        <section class="card" aria-labelledby="m2t-heading">
          <h3 id="m2t-heading" class="card-title">Morse sang chữ</h3>
          <label class="field-label" for="morse-to-text-input">Nhập mã Morse (. và -, ngăn từ bằng /)</label>
          <textarea
            id="morse-to-text-input"
            class="text-input mono-input"
            rows="3"
            placeholder="Ví dụ: ... --- ..."
          ></textarea>

          <div class="field-label" style="margin-top: 12px;">Văn bản giải mã</div>
          <div id="morse-to-text-output" class="output-box" aria-live="polite">
            <span class="output-placeholder">Chữ giải mã sẽ hiện ngay tại đây...</span>
          </div>

          <div class="action-row">
            <button type="button" id="play-morse-input-btn" class="btn btn-primary" disabled>Phát mã này</button>
            <button type="button" id="clear-morse-btn" class="btn">Xóa mã Morse</button>
          </div>
        </section>
      </div>

      <section class="card keyer-card" aria-labelledby="keyer-heading">
        <h3 id="keyer-heading" class="card-title">Phím gõ Morse</h3>
        <p class="keyer-guide">
          Bấm giữ ngắn (dưới 2 đơn vị) để gõ <strong>chấm (.)</strong>, giữ lâu hơn để gõ <strong>gạch (-)</strong>.
          Nghỉ 3 đơn vị tự tách chữ, nghỉ 7 đơn vị tự thêm <strong>/</strong> tách từ. Kết quả tự điền vào ô Morse ở trên.
        </p>

        <button
          type="button"
          id="telegraph-key-btn"
          class="telegraph-key"
          aria-label="Phím gõ Morse. Nhấn giữ ngắn là chấm, giữ dài là gạch"
        >
          <span class="telegraph-key-label">GIỮ ĐỂ GÕ</span>
          <span id="telegraph-threshold-label" class="telegraph-key-sub">Chấm &lt; 200 ms</span>
        </button>

        <div id="keyer-status" class="keyer-status" aria-live="off">Sẵn sàng nhận tín hiệu</div>

        <div class="action-row" style="justify-content: center;">
          <button type="button" id="keyer-backspace-btn" class="btn">Xóa ký hiệu cuối</button>
          <button type="button" id="keyer-clear-btn" class="btn">Xóa toàn bộ ô Morse</button>
        </div>
      </section>

      <section class="card" aria-labelledby="history-heading">
        <div class="history-header">
          <div>
            <h3 id="history-heading" class="card-title" style="margin-bottom: 2px;">Câu luyện đã lưu &amp; lịch sử</h3>
            <p id="history-summary" class="helper-note" style="margin-top: 0;">Các câu bạn bấm "Phát âm thanh" hoặc "Lưu câu này" sẽ xuất hiện tại đây để dùng lại nhanh.</p>
          </div>
          <button type="button" id="clear-history-btn" class="btn btn-danger-outline" hidden>Xóa toàn bộ lịch sử</button>
        </div>

        <div id="practice-history-list" class="history-list"></div>
      </section>
    `;

    const textInput = container.querySelector('#text-to-morse-input');
    const skippedNote = container.querySelector('#t2m-skipped-note');
    const morseOutput = container.querySelector('#text-to-morse-output');
    const playEncodedBtn = container.querySelector('#play-encoded-btn');
    const savePhraseBtn = container.querySelector('#save-phrase-btn');
    const sendToDecoderBtn = container.querySelector('#send-to-decoder-btn');
    const clearTextBtn = container.querySelector('#clear-text-btn');

    const morseInput = container.querySelector('#morse-to-text-input');
    const textOutput = container.querySelector('#morse-to-text-output');
    const playMorseInputBtn = container.querySelector('#play-morse-input-btn');
    const clearMorseBtn = container.querySelector('#clear-morse-btn');

    const telegraphKey = container.querySelector('#telegraph-key-btn');
    const thresholdLabel = container.querySelector('#telegraph-threshold-label');
    const keyerStatus = container.querySelector('#keyer-status');
    const keyerBackspaceBtn = container.querySelector('#keyer-backspace-btn');
    const keyerClearBtn = container.querySelector('#keyer-clear-btn');

    const historySummary = container.querySelector('#history-summary');
    const clearHistoryBtn = container.querySelector('#clear-history-btn');
    const historyListEl = container.querySelector('#practice-history-list');

    let currentEncodedMorse = '';
    let playingSource = null; // 'encoded' | 'decoded' | 'history' | null
    let saveFlashTimer = null;
    let confirmClearTimer = null;
    let awaitingClearConfirm = false;

    // --- Chữ sang Morse ---
    function updateTextToMorse() {
      const { morse, skippedChars } = encodeTextToMorse(textInput.value);
      currentEncodedMorse = morse;

      if (morse) {
        morseOutput.textContent = morse;
        playEncodedBtn.disabled = false;
        savePhraseBtn.disabled = false;
        sendToDecoderBtn.disabled = false;
      } else {
        morseOutput.innerHTML = '<span class="output-placeholder">Mã Morse sẽ hiện ngay tại đây...</span>';
        playEncodedBtn.disabled = true;
        savePhraseBtn.disabled = true;
        sendToDecoderBtn.disabled = true;
      }

      if (skippedChars.length > 0) {
        skippedNote.hidden = false;
        skippedNote.className = 'helper-note is-warning';
        skippedNote.textContent = `Đã bỏ qua ký tự ngoài bảng mã: ${skippedChars.join(' ')}`;
      } else {
        skippedNote.hidden = true;
      }
    }

    // --- Morse sang chữ ---
    function updateMorseToText() {
      const raw = morseInput.value;
      const decoded = decodeMorseToText(raw);

      if (decoded) {
        textOutput.textContent = decoded;
        playMorseInputBtn.disabled = false;
      } else {
        textOutput.innerHTML = '<span class="output-placeholder">Chữ giải mã sẽ hiện ngay tại đây...</span>';
        playMorseInputBtn.disabled = true;
      }
    }

    function resetPlayButtons() {
      playingSource = null;
      playEncodedBtn.textContent = 'Phát âm thanh';
      playMorseInputBtn.textContent = 'Phát mã này';
    }

    textInput.addEventListener('input', updateTextToMorse);
    morseInput.addEventListener('input', () => {
      clearKeyerGapTimers();
      updateMorseToText();
    });

    playEncodedBtn.addEventListener('click', () => {
      if (playingSource === 'encoded' && context.audio.isSequencePlaying) {
        context.audio.stopAll();
        resetPlayButtons();
        return;
      }
      if (!currentEncodedMorse) return;
      // Tự ghi nhận vào lịch sử luyện tập mỗi khi phát âm thanh một câu/từ
      savePracticePhrase(textInput.value, currentEncodedMorse, true);
      renderPracticeHistory();

      playingSource = 'encoded';
      playEncodedBtn.textContent = 'Dừng phát';
      playMorseInputBtn.textContent = 'Phát mã này';
      context.audio.playMorseString(currentEncodedMorse, () => {
        resetPlayButtons();
      });
    });

    savePhraseBtn.addEventListener('click', () => {
      if (!currentEncodedMorse || !textInput.value.trim()) return;
      savePracticePhrase(textInput.value, currentEncodedMorse, false);
      renderPracticeHistory();

      if (saveFlashTimer !== null) clearTimeout(saveFlashTimer);
      savePhraseBtn.textContent = 'Đã lưu!';
      saveFlashTimer = window.setTimeout(() => {
        saveFlashTimer = null;
        savePhraseBtn.textContent = 'Lưu câu này';
      }, 1200);
    });

    playMorseInputBtn.addEventListener('click', () => {
      if (playingSource === 'decoded' && context.audio.isSequencePlaying) {
        context.audio.stopAll();
        resetPlayButtons();
        return;
      }
      const raw = morseInput.value.trim();
      if (!raw) return;
      playingSource = 'decoded';
      playMorseInputBtn.textContent = 'Dừng phát';
      playEncodedBtn.textContent = 'Phát âm thanh';
      context.audio.playMorseString(raw, () => {
        resetPlayButtons();
      });
    });

    sendToDecoderBtn.addEventListener('click', () => {
      morseInput.value = currentEncodedMorse;
      updateMorseToText();
    });

    clearTextBtn.addEventListener('click', () => {
      if (playingSource === 'encoded') context.audio.stopAll();
      textInput.value = '';
      updateTextToMorse();
      textInput.focus();
    });

    clearMorseBtn.addEventListener('click', () => {
      clearKeyerGapTimers();
      if (playingSource === 'decoded') context.audio.stopAll();
      morseInput.value = '';
      updateMorseToText();
      keyerStatus.textContent = 'Đã xóa ô Morse';
    });

    // --- Phím gõ Morse (Straight Key) ---
    let isKeyPressed = false;
    let activePointerId = null;
    let pressStartMs = 0;
    let letterGapTimer = null;
    let wordGapTimer = null;

    function updateThresholdReadout() {
      const twoUnitsMs = Math.round(getUnitMs(context.getSettings().wpm) * 2);
      thresholdLabel.textContent = `Chấm < ${twoUnitsMs} ms`;
    }

    context.onSettingsChange(() => {
      updateThresholdReadout();
    });
    updateThresholdReadout();

    function clearKeyerGapTimers() {
      if (letterGapTimer !== null) {
        clearTimeout(letterGapTimer);
        letterGapTimer = null;
      }
      if (wordGapTimer !== null) {
        clearTimeout(wordGapTimer);
        wordGapTimer = null;
      }
    }

    function appendMorseSymbol(symbol) {
      let current = morseInput.value;
      // Nếu người dùng tự gõ "/" ở cuối mà chưa có khoảng trắng, thêm khoảng trắng trước nét mới
      if (current.endsWith('/')) {
        current += ' ';
      }
      morseInput.value = current + symbol;
      updateMorseToText();
    }

    function scheduleGapSeparators() {
      clearKeyerGapTimers();
      const unitMs = getUnitMs(context.getSettings().wpm);

      // Nghỉ 3 đơn vị: tự thêm khoảng trắng tách chữ
      letterGapTimer = window.setTimeout(() => {
        letterGapTimer = null;
        const val = morseInput.value;
        if (val && !val.endsWith(' ') && !val.endsWith('/')) {
          morseInput.value = `${val} `;
          updateMorseToText();
          keyerStatus.textContent = 'Đã tách chữ (nghỉ 3 đơn vị)';
        }
      }, unitMs * 3);

      // Nghỉ 7 đơn vị: tự chuyển khoảng trắng cuối thành " / " tách từ
      wordGapTimer = window.setTimeout(() => {
        wordGapTimer = null;
        const val = morseInput.value.trimEnd();
        if (val && !val.endsWith('/')) {
          morseInput.value = `${val} / `;
          updateMorseToText();
          keyerStatus.textContent = 'Đã tách từ "/" (nghỉ 7 đơn vị)';
        }
      }, unitMs * 7);
    }

    function pressKeyDown() {
      if (isKeyPressed) return;
      isKeyPressed = true;
      clearKeyerGapTimers();
      resetPlayButtons();

      pressStartMs = performance.now();
      telegraphKey.classList.add('is-pressed');
      context.audio.startManualTone();
      keyerStatus.textContent = 'Đang phát tín hiệu...';
    }

    function releaseKeyUp() {
      if (!isKeyPressed) return;
      isKeyPressed = false;
      activePointerId = null;

      telegraphKey.classList.remove('is-pressed');
      context.audio.stopManualTone();

      const heldMs = Math.max(1, performance.now() - pressStartMs);
      const unitMs = getUnitMs(context.getSettings().wpm);
      // Dưới 2 đơn vị là chấm (.), từ 2 đơn vị trở lên là gạch (-)
      const isDot = heldMs < unitMs * 2;
      const symbol = isDot ? '.' : '-';

      appendMorseSymbol(symbol);
      keyerStatus.textContent = `Vừa gõ: ${isDot ? 'chấm (.)' : 'gạch (-)'} — giữ ${Math.round(heldMs)} ms`;
      scheduleGapSeparators();
    }

    function cancelKeyHold() {
      if (!isKeyPressed) return;
      isKeyPressed = false;
      activePointerId = null;
      telegraphKey.classList.remove('is-pressed');
      context.audio.stopManualTone();
      keyerStatus.textContent = 'Đã hủy nét đang giữ';
    }

    // Dùng Pointer Events để chạy mượt trên cả cảm ứng điện thoại và chuột máy tính
    telegraphKey.addEventListener('pointerdown', (event) => {
      if (event.button !== undefined && event.button !== 0) return;
      event.preventDefault();
      activePointerId = event.pointerId;
      try {
        telegraphKey.setPointerCapture(event.pointerId);
      } catch {
        // Bỏ qua nếu trình duyệt không hỗ trợ capture
      }
      pressKeyDown();
    });

    telegraphKey.addEventListener('pointerup', (event) => {
      if (activePointerId !== null && event.pointerId !== activePointerId) return;
      event.preventDefault();
      releaseKeyUp();
    });

    telegraphKey.addEventListener('pointercancel', (event) => {
      if (activePointerId !== null && event.pointerId !== activePointerId) return;
      cancelKeyHold();
    });

    telegraphKey.addEventListener('contextmenu', (event) => {
      event.preventDefault();
    });

    // Hỗ trợ phím Space / Enter khi người dùng focus vào nút tròn trên bàn phím
    telegraphKey.addEventListener('keydown', (event) => {
      if (event.code === 'Space' || event.code === 'Enter') {
        event.preventDefault();
        if (!event.repeat) {
          pressKeyDown();
        }
      }
    });

    telegraphKey.addEventListener('keyup', (event) => {
      if (event.code === 'Space' || event.code === 'Enter') {
        event.preventDefault();
        releaseKeyUp();
      }
    });

    telegraphKey.addEventListener('blur', () => {
      if (isKeyPressed) {
        releaseKeyUp();
      }
    });

    keyerBackspaceBtn.addEventListener('click', () => {
      clearKeyerGapTimers();
      let val = morseInput.value;
      if (!val) return;
      if (val.endsWith(' / ')) {
        val = val.slice(0, -3);
      } else {
        val = val.slice(0, -1);
      }
      morseInput.value = val;
      updateMorseToText();
      keyerStatus.textContent = 'Đã xóa ký hiệu cuối';
    });

    keyerClearBtn.addEventListener('click', () => {
      clearKeyerGapTimers();
      morseInput.value = '';
      updateMorseToText();
      keyerStatus.textContent = 'Đã xóa toàn bộ ô Morse';
    });

    // --- Lịch sử & câu luyện đã lưu ---
    function formatTimestamp(ts) {
      if (!ts) return '';
      const d = new Date(ts);
      const dd = String(d.getDate()).padStart(2, '0');
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const hh = String(d.getHours()).padStart(2, '0');
      const mi = String(d.getMinutes()).padStart(2, '0');
      return `${dd}/${mm} ${hh}:${mi}`;
    }

    function resetClearConfirm() {
      awaitingClearConfirm = false;
      if (confirmClearTimer !== null) {
        clearTimeout(confirmClearTimer);
        confirmClearTimer = null;
      }
      clearHistoryBtn.textContent = 'Xóa toàn bộ lịch sử';
      clearHistoryBtn.classList.remove('is-confirming');
    }

    function renderPracticeHistory() {
      const items = loadPracticeHistory();
      historyListEl.innerHTML = '';

      if (items.length === 0) {
        clearHistoryBtn.hidden = true;
        resetClearConfirm();
        historySummary.textContent =
          'Chưa có câu nào. Khi bạn bấm "Phát âm thanh" hoặc "Lưu câu này", câu luyện sẽ được lưu tại đây.';
        return;
      }

      clearHistoryBtn.hidden = false;
      historySummary.textContent = `Đã lưu ${items.length} câu luyện. Bấm "Dùng" để điền nhanh hoặc "Phát" để nghe ngay.`;

      for (const item of items) {
        const row = document.createElement('div');
        row.className = 'history-item';

        const info = document.createElement('div');
        info.className = 'history-item-info';

        const titleBtn = document.createElement('button');
        titleBtn.type = 'button';
        titleBtn.className = 'history-item-text';
        titleBtn.textContent = item.text;
        titleBtn.title = 'Bấm để điền câu này vào ô Chữ sang Morse';
        titleBtn.addEventListener('click', () => {
          textInput.value = item.text;
          updateTextToMorse();
          textInput.focus();
        });

        const morsePreview = document.createElement('div');
        morsePreview.className = 'history-item-morse';
        morsePreview.textContent = item.morse;

        const meta = document.createElement('div');
        meta.className = 'history-item-meta';
        const countText = item.count > 0 ? `Đã phát ${item.count} lần` : 'Đã lưu';
        meta.textContent = `${countText} · ${formatTimestamp(item.lastUsedAt)}`;

        info.appendChild(titleBtn);
        info.appendChild(morsePreview);
        info.appendChild(meta);

        const actions = document.createElement('div');
        actions.className = 'history-item-actions';

        const useBtn = document.createElement('button');
        useBtn.type = 'button';
        useBtn.className = 'btn btn-sm';
        useBtn.textContent = 'Dùng';
        useBtn.addEventListener('click', () => {
          textInput.value = item.text;
          updateTextToMorse();
          textInput.focus();
        });

        const playBtn = document.createElement('button');
        playBtn.type = 'button';
        playBtn.className = 'btn btn-sm btn-amber';
        playBtn.textContent = 'Phát';
        playBtn.addEventListener('click', () => {
          savePracticePhrase(item.text, item.morse, true);
          renderPracticeHistory();
          resetPlayButtons();
          playingSource = 'history';
          context.audio.playMorseString(item.morse, () => {
            if (playingSource === 'history') playingSource = null;
          });
        });

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'btn btn-sm btn-danger-outline';
        delBtn.textContent = 'Xóa';
        delBtn.setAttribute('aria-label', `Xóa câu "${item.text}" khỏi lịch sử`);
        delBtn.addEventListener('click', () => {
          deletePracticePhrase(item.id);
          renderPracticeHistory();
        });

        actions.appendChild(useBtn);
        actions.appendChild(playBtn);
        actions.appendChild(delBtn);

        row.appendChild(info);
        row.appendChild(actions);
        historyListEl.appendChild(row);
      }
    }

    clearHistoryBtn.addEventListener('click', () => {
      if (!awaitingClearConfirm) {
        awaitingClearConfirm = true;
        clearHistoryBtn.textContent = 'Bấm lần nữa để xóa hết';
        clearHistoryBtn.classList.add('is-confirming');
        confirmClearTimer = window.setTimeout(() => {
          resetClearConfirm();
        }, 4000);
        return;
      }

      clearPracticeHistory();
      resetClearConfirm();
      renderPracticeHistory();
    });

    renderPracticeHistory();

    return {
      onDeactivate() {
        clearKeyerGapTimers();
        cancelKeyHold();
        resetPlayButtons();
        resetClearConfirm();
      },
    };
  },
});
