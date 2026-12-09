/**
 * Bộ điều khiển nhập liệu cho chế độ Chiến dịch (Mục 4):
 * 1. Nhận tin (nghe -> chữ): bàn chọn đúng các ký tự đã mở khóa + nút xóa + hỗ trợ bàn phím.
 * 2. Gửi tin (chữ -> Morse): 2 chế độ chuyển đổi được:
 *    - Hai nút [tích] [te] (mặc định điện thoại), chốt khi bấm [Gửi chữ] hoặc im lặng >= 800ms.
 *    - Một phím (Space hoặc nút lớn, mặc định máy tính), u_in = 1.2/WPM (mặc định 8 WPM = 150ms),
 *      giữ < 2*u_in = tích, >= 2*u_in = te (không báo lỗi kể cả > 6*u_in), chốt chữ >= max(600ms, 4*u_in).
 */

import { MORSE_TO_CHAR, createMorseVisualElement } from '../core/morse.js';

/**
 * Tạo bàn chọn chữ cho chế độ Nhận tin (chỉ gồm các chữ đã mở khóa).
 */
export function mountReceivePad(container, options) {
  const {
    letters,
    allowDelete = false,
    allowSpace = false,
    onChar,
    onDelete,
    onSpace,
  } = options;

  container.innerHTML = '';
  const pad = document.createElement('div');
  pad.className = 'ddk-letter-pad';
  pad.setAttribute('role', 'group');
  pad.setAttribute('aria-label', 'Bàn chọn ký tự đã mở khóa');

  const btnMap = new Map();
  for (const ch of letters) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ddk-pad-btn';
    btn.textContent = ch;
    btn.dataset.char = ch;
    btn.addEventListener('click', () => {
      if (!btn.disabled && onChar) onChar(ch, btn);
    });
    pad.appendChild(btn);
    btnMap.set(ch, btn);
  }

  if (allowSpace) {
    const spBtn = document.createElement('button');
    spBtn.type = 'button';
    spBtn.className = 'ddk-pad-btn ddk-pad-util';
    spBtn.textContent = 'Cách từ';
    spBtn.addEventListener('click', () => {
      if (onSpace) onSpace();
    });
    pad.appendChild(spBtn);
  }

  if (allowDelete) {
    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'ddk-pad-btn ddk-pad-util';
    delBtn.textContent = 'Xóa';
    delBtn.addEventListener('click', () => {
      if (onDelete) onDelete();
    });
    pad.appendChild(delBtn);
  }

  container.appendChild(pad);

  // Hỗ trợ bàn phím vật lý
  const onKeyDown = (event) => {
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;

    if (event.key === 'Backspace' && allowDelete && onDelete) {
      event.preventDefault();
      onDelete();
      return;
    }
    if (event.key === ' ' && allowSpace && onSpace) {
      event.preventDefault();
      onSpace();
      return;
    }
    const key = event.key.toUpperCase();
    const btn = btnMap.get(key);
    if (btn && !btn.disabled && onChar) {
      event.preventDefault();
      onChar(key, btn);
    }
  };

  window.addEventListener('keydown', onKeyDown);

  return {
    btnMap,
    setDisabled(disabled) {
      for (const btn of btnMap.values()) btn.disabled = disabled;
    },
    restrictToPair(allowedList) {
      const set = new Set(allowedList);
      for (const [ch, btn] of btnMap.entries()) {
        btn.disabled = !set.has(ch);
      }
    },
    clearHighlights() {
      for (const btn of btnMap.values()) {
        btn.classList.remove('is-correct', 'is-wrong');
      }
    },
    destroy() {
      window.removeEventListener('keydown', onKeyDown);
    },
  };
}

/**
 * Tạo bộ điều khiển Gửi tin (Chữ -> Morse) hỗ trợ chuyển đổi mượt giữa 2 nút [tích]/[te] và 1 phím ma-níp.
 */
export function mountSendControl(container, options) {
  let mode = options.inputMode === 'key' ? 'key' : 'buttons';
  let keyWpm = Math.min(15, Math.max(5, Number(options.keyWpm) || 8));
  const buttonsText = options.uiButtons || {};
  const audio = options.audio;

  let currentCode = '';
  let autoCommitTimer = null;
  let isHeld = false;
  let activePointerId = null;
  let holdStartMs = 0;
  let destroyed = false;

  function clearCommitTimer() {
    if (autoCommitTimer !== null) {
      clearTimeout(autoCommitTimer);
      autoCommitTimer = null;
    }
  }

  function getUnitInputMs() {
    return (1.2 / keyWpm) * 1000;
  }

  function commitCurrentLetter() {
    clearCommitTimer();
    if (!currentCode) return;
    const codeToCommit = currentCode;
    currentCode = '';
    updateBufferView();
    const decoded = MORSE_TO_CHAR[codeToCommit] || '?';
    if (options.onCommitLetter) {
      options.onCommitLetter({ code: codeToCommit, char: decoded });
    }
  }

  function scheduleAutoCommit() {
    clearCommitTimer();
    const delayMs =
      mode === 'buttons'
        ? 800
        : Math.max(600, Math.round(4 * getUnitInputMs()));
    autoCommitTimer = window.setTimeout(() => {
      autoCommitTimer = null;
      if (!destroyed && currentCode) {
        commitCurrentLetter();
      }
    }, delayMs);
  }

  function appendSymbol(sym) {
    if (currentCode.length >= 6) return;
    currentCode += sym;
    updateBufferView();
    scheduleAutoCommit();
  }

  function updateBufferView() {
    const bufEl = container.querySelector('.ddk-send-buffer');
    if (!bufEl) return;
    bufEl.innerHTML = '';
    if (!currentCode) {
      bufEl.textContent = 'Đang chờ nhịp gõ…';
      return;
    }
    bufEl.appendChild(createMorseVisualElement(currentCode));
    const guess = MORSE_TO_CHAR[currentCode];
    const badge = document.createElement('span');
    badge.className = 'ddk-buffer-guess';
    badge.textContent = guess ? `→ ${guess}` : '→ ?';
    bufEl.appendChild(badge);
  }

  function render() {
    clearCommitTimer();
    container.innerHTML = `
      <div class="ddk-send-wrap">
        <div class="ddk-send-mode-bar">
          <div class="ddk-mode-pills" role="group" aria-label="Chọn kiểu gõ Morse">
            <button type="button" class="ddk-mini-pill" data-mode="buttons" aria-pressed="${mode === 'buttons'}">
              2 nút tích / te
            </button>
            <button type="button" class="ddk-mini-pill" data-mode="key" aria-pressed="${mode === 'key'}">
              1 phím (Space)
            </button>
          </div>
          ${
            mode === 'key'
              ? `<label class="ddk-keywpm-label">Nhịp gõ:
                   <input type="range" class="ddk-keywpm-slider" min="5" max="15" step="1" value="${keyWpm}">
                   <span class="ddk-keywpm-val">${keyWpm} WPM</span>
                 </label>`
              : ''
          }
        </div>

        <div class="ddk-send-buffer" aria-live="polite">Đang chờ nhịp gõ…</div>

        <div class="ddk-send-controls">
          ${
            mode === 'buttons'
              ? `
                <div class="ddk-two-buttons">
                  <button type="button" class="ddk-tich-btn">
                    <span class="ddk-btn-symbol">·</span>
                    <span>${buttonsText.tich || 'tích'}</span>
                  </button>
                  <button type="button" class="ddk-te-btn">
                    <span class="ddk-btn-symbol">−</span>
                    <span>${buttonsText.te || 'te'}</span>
                  </button>
                </div>
              `
              : `
                <div class="ddk-one-key-wrap">
                  <button type="button" class="telegraph-key ddk-manip-key" aria-label="Phím ma-níp điện báo">
                    <span class="telegraph-key-label">GIỮ PHÍM</span>
                    <span class="telegraph-key-sub">tích &lt; ${Math.round(2 * getUnitInputMs())} ms</span>
                  </button>
                </div>
              `
          }
        </div>

        <div class="ddk-send-actions">
          <button type="button" class="btn btn-sm btn-amber ddk-commit-btn">${buttonsText.sendLetter || 'Gửi chữ'}</button>
          ${
            options.allowEndWord
              ? `<button type="button" class="btn btn-sm ddk-endword-btn">${buttonsText.endWord || 'Hết từ'}</button>`
              : ''
          }
          <button type="button" class="btn btn-sm ddk-clear-buf-btn">Xóa nét</button>
        </div>
      </div>
    `;

    container.querySelectorAll('.ddk-mini-pill').forEach((pill) => {
      pill.addEventListener('click', () => {
        const next = pill.dataset.mode;
        if (next && next !== mode) {
          mode = next;
          if (options.onModeChange) options.onModeChange(mode);
          render();
        }
      });
    });

    const wpmSlider = container.querySelector('.ddk-keywpm-slider');
    if (wpmSlider) {
      wpmSlider.addEventListener('input', () => {
        keyWpm = Number(wpmSlider.value);
        const valEl = container.querySelector('.ddk-keywpm-val');
        if (valEl) valEl.textContent = `${keyWpm} WPM`;
        const subEl = container.querySelector('.ddk-manip-key .telegraph-key-sub');
        if (subEl) subEl.textContent = `tích < ${Math.round(2 * getUnitInputMs())} ms`;
        if (options.onKeyWpmChange) options.onKeyWpmChange(keyWpm);
      });
    }

    container.querySelector('.ddk-commit-btn').addEventListener('click', commitCurrentLetter);
    const endWordBtn = container.querySelector('.ddk-endword-btn');
    if (endWordBtn) {
      endWordBtn.addEventListener('click', () => {
        if (currentCode) commitCurrentLetter();
        if (options.onEndWord) options.onEndWord();
      });
    }
    container.querySelector('.ddk-clear-buf-btn').addEventListener('click', () => {
      clearCommitTimer();
      currentCode = '';
      updateBufferView();
    });

    if (mode === 'buttons') {
      const tichBtn = container.querySelector('.ddk-tich-btn');
      const teBtn = container.querySelector('.ddk-te-btn');
      tichBtn.addEventListener('click', () => {
        audio.playMorseFarnsworth('.', {
          charWpm: 16,
          effWpm: 16,
          toneHz: options.getToneHz ? options.getToneHz() : 600,
          volume: options.getVolume ? options.getVolume() : 0.7,
        });
        appendSymbol('.');
      });
      teBtn.addEventListener('click', () => {
        audio.playMorseFarnsworth('-', {
          charWpm: 16,
          effWpm: 16,
          toneHz: options.getToneHz ? options.getToneHz() : 600,
          volume: options.getVolume ? options.getVolume() : 0.7,
        });
        appendSymbol('-');
      });
    } else {
      const manipBtn = container.querySelector('.ddk-manip-key');
      const startHold = () => {
        if (isHeld) return;
        isHeld = true;
        clearCommitTimer();
        holdStartMs = performance.now();
        manipBtn.classList.add('is-pressed');
        if (options.getToneHz) {
          audio.configure({ frequency: options.getToneHz() });
        }
        audio.startManualTone();
      };
      const endHold = () => {
        if (!isHeld) return;
        isHeld = false;
        activePointerId = null;
        manipBtn.classList.remove('is-pressed');
        audio.stopManualTone();
        const heldMs = Math.max(1, performance.now() - holdStartMs);
        // < 2*u_in -> tích; >= 2*u_in (kể cả > 6*u_in) -> te, không báo lỗi
        const sym = heldMs < 2 * getUnitInputMs() ? '.' : '-';
        appendSymbol(sym);
      };

      manipBtn.addEventListener('pointerdown', (e) => {
        if (e.button !== undefined && e.button !== 0) return;
        e.preventDefault();
        activePointerId = e.pointerId;
        try {
          manipBtn.setPointerCapture(e.pointerId);
        } catch {
          // Bỏ qua
        }
        startHold();
      });
      manipBtn.addEventListener('pointerup', (e) => {
        if (activePointerId !== null && e.pointerId !== activePointerId) return;
        e.preventDefault();
        endHold();
      });
      manipBtn.addEventListener('pointercancel', () => {
        if (!isHeld) return;
        isHeld = false;
        activePointerId = null;
        manipBtn.classList.remove('is-pressed');
        audio.stopManualTone();
      });
      manipBtn.addEventListener('contextmenu', (e) => e.preventDefault());
    }

    updateBufferView();
  }

  // Hỗ trợ phím Space trên máy tính khi ở chế độ 1 phím (và phím . / - ở chế độ 2 nút)
  const onKeyDown = (e) => {
    if (destroyed) return;
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;

    if (mode === 'key' && e.code === 'Space') {
      e.preventDefault();
      if (!e.repeat && !isHeld) {
        isHeld = true;
        clearCommitTimer();
        holdStartMs = performance.now();
        const manipBtn = container.querySelector('.ddk-manip-key');
        if (manipBtn) manipBtn.classList.add('is-pressed');
        if (options.getToneHz) audio.configure({ frequency: options.getToneHz() });
        audio.startManualTone();
      }
    } else if (mode === 'buttons' && (e.key === '.' || e.key === 'j' || e.key === 'J')) {
      e.preventDefault();
      container.querySelector('.ddk-tich-btn')?.click();
    } else if (mode === 'buttons' && (e.key === '-' || e.key === 'k' || e.key === 'K')) {
      e.preventDefault();
      container.querySelector('.ddk-te-btn')?.click();
    } else if (e.key === 'Enter' && currentCode) {
      e.preventDefault();
      commitCurrentLetter();
    }
  };

  const onKeyUp = (e) => {
    if (destroyed) return;
    if (mode === 'key' && e.code === 'Space' && isHeld) {
      e.preventDefault();
      isHeld = false;
      const manipBtn = container.querySelector('.ddk-manip-key');
      if (manipBtn) manipBtn.classList.remove('is-pressed');
      audio.stopManualTone();
      const heldMs = Math.max(1, performance.now() - holdStartMs);
      const sym = heldMs < 2 * getUnitInputMs() ? '.' : '-';
      appendSymbol(sym);
    }
  };

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  render();

  return {
    resetBuffer() {
      clearCommitTimer();
      currentCode = '';
      updateBufferView();
    },
    destroy() {
      destroyed = true;
      clearCommitTimer();
      if (isHeld) {
        isHeld = false;
        audio.stopManualTone();
      }
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    },
  };
}
