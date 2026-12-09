/**
 * Module 1: Bảng mã Morse quốc tế đầy đủ (A–Z, 0–9 và . , ? /).
 * Bấm vào từng ô để nghe âm thanh và xem đèn tín hiệu nhấp nháy theo nhịp.
 */

import { MORSE_GROUPS, createMorseVisualElement } from '../core/morse.js';
import { registerModule } from '../core/registry.js';

registerModule({
  id: 'bang-ma',
  title: 'Bảng mã',
  order: 10,
  mount(container, context) {
    const header = document.createElement('div');
    header.className = 'panel-header';
    header.innerHTML = `
      <h2 class="panel-title">Bảng mã Morse quốc tế</h2>
      <p class="panel-desc">Bấm vào bất kỳ ô ký tự nào để nghe âm thanh tương ứng với tốc độ hiện tại.</p>
    `;
    container.appendChild(header);

    let activeCell = null;

    function clearPlayingCell() {
      if (activeCell) {
        activeCell.classList.remove('is-playing');
        activeCell = null;
      }
    }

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
        const cell = document.createElement('button');
        cell.type = 'button';
        cell.className = 'ref-cell';
        cell.dataset.char = char;
        cell.dataset.code = code;

        const spokenCode = code
          .split('')
          .map((s) => (s === '.' ? 'chấm' : 'gạch'))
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

          context.audio.playCharacter(char, () => {
            if (activeCell === cell) {
              clearPlayingCell();
            }
          });
        });

        grid.appendChild(cell);
      }

      section.appendChild(grid);
      container.appendChild(section);
    }

    return {
      onDeactivate() {
        clearPlayingCell();
      },
    };
  },
});
