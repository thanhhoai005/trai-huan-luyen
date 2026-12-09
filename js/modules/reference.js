/**
 * Module 1: Bảng mã Morse quốc tế.
 * Hỗ trợ 2 kiểu xem:
 * - Theo nhóm Tích – Te & đối xứng (dễ học thuộc, kèm CH và Â theo chuẩn hướng đạo)
 * - Theo thứ tự bảng chữ cái A–Z, 0–9 và dấu câu (. , ? /)
 * Bấm vào từng ô để nghe âm thanh và xem đèn tín hiệu nhấp nháy theo nhịp.
 */

import {
  MORSE_GROUPS,
  MORSE_SYMMETRY_GROUPS,
  createMorseVisualElement,
} from '../core/morse.js';
import { registerModule } from '../core/registry.js';
import { loadReferenceViewMode, saveReferenceViewMode } from '../core/storage.js';

registerModule({
  id: 'bang-ma',
  title: 'Bảng mã',
  order: 10,
  mount(container, context) {
    let viewMode = loadReferenceViewMode(); // 'symmetry' | 'alpha'
    let activeCell = null;

    container.innerHTML = `
      <div class="panel-header">
        <h2 class="panel-title">Bảng mã Morse</h2>
        <p class="panel-desc">Bấm vào bất kỳ ô ký tự nào để nghe âm thanh theo tốc độ hiện tại.</p>
      </div>

      <div class="ref-view-switch" role="group" aria-label="Chọn kiểu sắp xếp bảng mã">
        <button type="button" id="ref-mode-symmetry" class="ref-view-btn" aria-pressed="false">
          Theo Tích – Te (đối xứng)
        </button>
        <button type="button" id="ref-mode-alpha" class="ref-view-btn" aria-pressed="false">
          Theo thứ tự A–Z
        </button>
      </div>

      <div id="ref-content"></div>
    `;

    const symmetryBtn = container.querySelector('#ref-mode-symmetry');
    const alphaBtn = container.querySelector('#ref-mode-alpha');
    const contentEl = container.querySelector('#ref-content');

    function clearPlayingCell() {
      if (activeCell) {
        activeCell.classList.remove('is-playing');
        activeCell = null;
      }
    }

    function createMorseCell(char, code, extraClass = '') {
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = `ref-cell ${extraClass}`.trim();
      cell.dataset.char = char;
      cell.dataset.code = code;

      const spokenCode = code
        .split('')
        .map((s) => (s === '.' ? 'tích' : 'te'))
        .join(' ');
      cell.setAttribute('aria-label', `Ký tự ${char}, mã ${spokenCode}. Bấm để nghe`);

      const charEl = document.createElement('span');
      charEl.className = 'ref-char';
      charEl.textContent = char;

      const visualWrap = document.createElement('span');
      visualWrap.className = 'ref-visual-wrap';
      visualWrap.appendChild(createMorseVisualElement(code));

      cell.appendChild(charEl);
      cell.appendChild(visualWrap);

      cell.addEventListener('click', () => {
        clearPlayingCell();
        activeCell = cell;
        cell.classList.add('is-playing');

        // Dùng playMorseString(code) để phát được cả các mã đặc biệt như CH (----) và Â (.-.-)
        context.audio.playMorseString(code, () => {
          if (activeCell === cell) {
            clearPlayingCell();
          }
        });
      });

      return cell;
    }

    function renderAlphaView() {
      contentEl.innerHTML = '';
      for (const group of MORSE_GROUPS) {
        const section = document.createElement('section');
        section.className = 'ref-group';

        const groupTitle = document.createElement('h3');
        groupTitle.className = 'ref-group-title';
        groupTitle.textContent = group.label;
        section.appendChild(groupTitle);

        const grid = document.createElement('div');
        grid.className = 'ref-grid';

        for (const [char, code] of group.entries) {
          grid.appendChild(createMorseCell(char, code));
        }

        section.appendChild(grid);
        contentEl.appendChild(section);
      }
    }

    function renderSymmetryView() {
      contentEl.innerHTML = '';

      const note = document.createElement('p');
      note.className = 'ref-sym-note';
      note.textContent =
        'Mỗi hàng là một cặp đảo ngược Tích (.) ↔ Te (-). Kèm CH (----) và Â (.-.-) theo bảng học trại huấn luyện.';
      contentEl.appendChild(note);

      for (const group of MORSE_SYMMETRY_GROUPS) {
        const section = document.createElement('section');
        section.className = 'ref-group';

        const groupTitle = document.createElement('h3');
        groupTitle.className = 'ref-group-title';
        groupTitle.textContent = group.label;
        section.appendChild(groupTitle);

        const list = document.createElement('div');
        list.className = 'ref-sym-list';

        for (const [leftEntry, rightEntry] of group.pairs) {
          const row = document.createElement('div');
          row.className = 'ref-sym-row';

          row.appendChild(createMorseCell(leftEntry[0], leftEntry[1], 'ref-cell-row'));

          const sep = document.createElement('span');
          sep.className = 'ref-sym-sep';
          sep.setAttribute('aria-hidden', 'true');
          sep.textContent = '↔';
          row.appendChild(sep);

          row.appendChild(createMorseCell(rightEntry[0], rightEntry[1], 'ref-cell-row'));
          list.appendChild(row);
        }

        section.appendChild(list);
        contentEl.appendChild(section);
      }

      // Giữ thêm nhóm dấu câu ở cuối để người học tra cứu đủ toàn bảng
      const punctGroup = MORSE_GROUPS.find((g) => g.id === 'punctuation');
      if (punctGroup) {
        const section = document.createElement('section');
        section.className = 'ref-group';

        const groupTitle = document.createElement('h3');
        groupTitle.className = 'ref-group-title';
        groupTitle.textContent = punctGroup.label;
        section.appendChild(groupTitle);

        const grid = document.createElement('div');
        grid.className = 'ref-grid';
        for (const [char, code] of punctGroup.entries) {
          grid.appendChild(createMorseCell(char, code));
        }

        section.appendChild(grid);
        contentEl.appendChild(section);
      }
    }

    function renderCurrentView() {
      clearPlayingCell();
      symmetryBtn.setAttribute('aria-pressed', viewMode === 'symmetry' ? 'true' : 'false');
      alphaBtn.setAttribute('aria-pressed', viewMode === 'alpha' ? 'true' : 'false');

      if (viewMode === 'symmetry') {
        renderSymmetryView();
      } else {
        renderAlphaView();
      }
    }

    function setViewMode(nextMode) {
      if (viewMode === nextMode) return;
      context.audio.stopAll();
      viewMode = saveReferenceViewMode(nextMode);
      renderCurrentView();
    }

    symmetryBtn.addEventListener('click', () => setViewMode('symmetry'));
    alphaBtn.addEventListener('click', () => setViewMode('alpha'));

    renderCurrentView();

    return {
      onDeactivate() {
        clearPlayingCell();
      },
    };
  },
});
