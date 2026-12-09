/**
 * Sổ tay báo vụ (Trang 1), Bộ sưu tập ký ức, Huy hiệu và Nhiệm vụ phụ "Tìm trang giấy bị thất lạc".
 * Luôn render dòng thư người chơi bằng textContent để chống chèn HTML.
 */

import { getUnlockedLetters, getUnlockedWords } from './lesson.js';
import { addCodexNoteIfMissing, writeCampaignSave } from './save.js';
import { renderStampSvg } from './svg.js';

const SOUVENIR_LABELS = {
  pencil: 'Cây bút chì cụt',
  can: 'Chiếc ca sắt móp',
  scarf: 'Chiếc khăn rằn cũ',
};

export function openCodexModal({ chapterData, save, audio, onSaveUpdated }) {
  const existing = document.getElementById('ddk-codex-overlay');
  if (existing) existing.remove();

  const overlay = document.createElement('div');
  overlay.id = 'ddk-codex-overlay';
  overlay.className = 'ddk-modal-overlay';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', 'Sổ tay báo vụ — Trang 1');

  const unlockedLetters = getUnlockedLetters(chapterData, save);
  const unlockedWords = getUnlockedWords(chapterData, save);
  const allBadges = [chapterData.rewards.mainBadge, ...(chapterData.rewards.subBadges || [])];
  const passedLesson7 = Boolean(save.ch1.lessons?.['7']?.passed);

  const modal = document.createElement('div');
  modal.className = 'ddk-codex-sheet';

  modal.innerHTML = `
    <div class="ddk-codex-header">
      <div>
        <span class="ddk-codex-kicker">CUỐN SỔ BỌC VẢI · ${chapterData.codexPage1.title.toUpperCase()}</span>
        <h3 class="ddk-codex-title">Sổ tay báo vụ</h3>
      </div>
      <button type="button" class="btn btn-sm ddk-codex-close">Đóng sổ</button>
    </div>

    <div class="ddk-coffee-stain" aria-hidden="true"></div>

    <blockquote class="ddk-handwritten-quote">“${chapterData.codexPage1.handwritten}”</blockquote>

    <section class="ddk-codex-section">
      <h4>Bảng ký tự đã mở khóa (${unlockedLetters.length}/8)</h4>
      <p class="ddk-codex-sub">Bấm vào ký tự để nghe lại. Bạn có thể tự sửa mẹo nhớ theo cách của mình.</p>
      <div id="ddk-codex-letters" class="ddk-codex-letters"></div>
    </section>

    <section class="ddk-codex-section">
      <h4>Từ vựng đã mở khóa</h4>
      <div id="ddk-codex-words" class="ddk-codex-words"></div>
    </section>

    <section class="ddk-codex-section">
      <h4>Dòng thư gửi về nhà (Cảnh 3)</h4>
      <div id="ddk-codex-letter-box" class="ddk-codex-letter-box"></div>
    </section>

    <section class="ddk-codex-section">
      <h4>Ghi chú &amp; Manh mối</h4>
      <ul id="ddk-codex-notes" class="ddk-codex-notes"></ul>
      <div id="ddk-sidequest-box"></div>
    </section>

    <section class="ddk-codex-section">
      <h4>Bộ sưu tập ký ức &amp; Huy hiệu</h4>
      <p class="ddk-codex-memory">
        <strong>Vật phẩm #1:</strong> <span id="ddk-memory-slot1"></span>
      </p>
      <div id="ddk-codex-badges" class="ddk-badge-grid"></div>
    </section>

    ${
      save.ch1.completed
        ? `<div class="ddk-codex-stamp-wrap">${renderStampSvg(chapterData.rewards.rank)}</div>`
        : ''
    }
  `;

  overlay.appendChild(modal);
  document.body.appendChild(overlay);

  // 1. Bảng ký tự (ký hiệu + tích/te + mẹo nhớ chỉnh được)
  const lettersEl = modal.querySelector('#ddk-codex-letters');
  if (unlockedLetters.length === 0) {
    lettersEl.innerHTML = '<p class="ddk-codex-empty">Chưa mở khóa ký tự nào. Hoàn thành Bài 1 ở Cảnh 2 để ghi vào sổ.</p>';
  } else {
    for (const item of unlockedLetters) {
      const row = document.createElement('div');
      row.className = 'ddk-codex-letter-row';

      const playBtn = document.createElement('button');
      playBtn.type = 'button';
      playBtn.className = 'ddk-codex-char-btn';
      playBtn.innerHTML = `<strong>${item.ch}</strong><span>${item.glyph}</span><small>${item.read}</small>`;
      playBtn.addEventListener('click', () => {
        audio.playMorseFarnsworth(item.code, {
          charWpm: save.settings.slow ? 12 : 18,
          effWpm: save.settings.slow ? 6 : 12,
          toneHz: save.settings.toneHz,
          volume: save.settings.volume,
        });
      });

      const memoInput = document.createElement('input');
      memoInput.type = 'text';
      memoInput.className = 'ddk-codex-memo-input';
      memoInput.maxLength = 90;
      memoInput.value = save.ch1.customMnemonics?.[item.ch] ?? item.mnemonic;
      memoInput.setAttribute('aria-label', `Mẹo nhớ cho chữ ${item.ch}`);
      memoInput.addEventListener('change', () => {
        save.ch1.customMnemonics[item.ch] = memoInput.value.trim() || item.mnemonic;
        writeCampaignSave(save);
        if (onSaveUpdated) onSaveUpdated();
      });

      row.appendChild(playBtn);
      row.appendChild(memoInput);
      lettersEl.appendChild(row);
    }
  }

  // 2. Từ vựng đã mở khóa
  const wordsEl = modal.querySelector('#ddk-codex-words');
  if (unlockedWords.length === 0) {
    wordsEl.innerHTML = '<p class="ddk-codex-empty">Từ vựng sẽ tự mở sau Bài 5 khi đủ các chữ cái tạo thành từ.</p>';
  } else {
    for (const w of unlockedWords) {
      const chip = document.createElement('span');
      chip.className = 'ddk-word-chip';
      chip.textContent = w;
      wordsEl.appendChild(chip);
    }
  }

  // 3. Dòng thư người chơi (in bằng textContent tuyệt đối an toàn, không nhận HTML)
  const letterBox = modal.querySelector('#ddk-codex-letter-box');
  if (save.ch1.letter && save.ch1.letter.trim()) {
    letterBox.textContent = save.ch1.letter;
  } else {
    letterBox.textContent = '(Chưa có dòng thư nào — bạn có thể viết ở Cảnh 3.)';
  }

  // 4. Ghi chú & Nhiệm vụ phụ "Tìm trang giấy bị thất lạc"
  const notesEl = modal.querySelector('#ddk-codex-notes');
  if (!save.ch1.codexNotes || save.ch1.codexNotes.length === 0) {
    const li = document.createElement('li');
    li.className = 'ddk-codex-empty';
    li.textContent = 'Chưa có ghi chú thêm.';
    notesEl.appendChild(li);
  } else {
    for (const note of save.ch1.codexNotes) {
      const li = document.createElement('li');
      li.textContent = note.text;
      notesEl.appendChild(li);
    }
  }

  const sqBox = modal.querySelector('#ddk-sidequest-box');
  if (save.ch1.sidequestDone) {
    sqBox.innerHTML = `<p class="ddk-sq-done">✓ Đã giải nhiệm vụ phụ “${chapterData.sidequest.title}”.</p>`;
  } else if (passedLesson7) {
    sqBox.innerHTML = `
      <div class="ddk-sq-card">
        <strong>Nhiệm vụ phụ: ${chapterData.sidequest.title}</strong>
        <p>${chapterData.sidequest.where}</p>
        <p class="ddk-sq-code">Mảnh giấy ghi: <code>−−  ·−  −</code></p>
        <div class="ddk-sq-row">
          <input type="text" id="ddk-sq-input" class="ddk-codex-memo-input" maxlength="10" placeholder="Gõ 3 chữ cái (ví dụ: ...)">
          <button type="button" id="ddk-sq-submit" class="btn btn-sm btn-amber">Giải mã</button>
        </div>
        <p id="ddk-sq-msg" class="ddk-codex-sub"></p>
      </div>
    `;
    const sqInput = sqBox.querySelector('#ddk-sq-input');
    const sqMsg = sqBox.querySelector('#ddk-sq-msg');
    sqBox.querySelector('#ddk-sq-submit').addEventListener('click', () => {
      const val = sqInput.value.trim().toUpperCase();
      if (val === chapterData.sidequest.scrap.answer) {
        save.ch1.sidequestDone = true;
        addCodexNoteIfMissing(save, {
          id: 'sidequest_mat',
          text: chapterData.sidequest.reward.codexNote,
        });
        writeCampaignSave(save);
        if (onSaveUpdated) onSaveUpdated();
        openCodexModal({ chapterData, save, audio, onSaveUpdated });
      } else {
        sqMsg.textContent = 'Chưa đúng 3 chữ cái trên mảnh giấy (−− ·− −). Thử tra bảng phía trên nhé!';
      }
    });
  } else {
    sqBox.innerHTML = `<p class="ddk-codex-empty">Nhiệm vụ phụ “${chapterData.sidequest.title}” sẽ đọc được sau khi qua Bài 7.</p>`;
  }

  // 5. Vật phẩm ký ức & Huy hiệu
  modal.querySelector('#ddk-memory-slot1').textContent =
    SOUVENIR_LABELS[save.player.souvenir] || 'Cây bút chì cụt';

  const badgesEl = modal.querySelector('#ddk-codex-badges');
  for (const b of allBadges) {
    const earned = save.ch1.badges.includes(b.id);
    const chip = document.createElement('div');
    chip.className = `ddk-badge-card${earned ? ' is-earned' : ''}`;
    chip.innerHTML = `
      <span class="ddk-badge-icon" aria-hidden="true">${earned ? '★' : '☆'}</span>
      <div>
        <strong>${b.name}</strong>
        <small>${b.when}</small>
      </div>
    `;
    badgesEl.appendChild(chip);
  }

  function close() {
    overlay.remove();
    window.removeEventListener('keydown', onEsc);
  }
  function onEsc(e) {
    if (e.key === 'Escape') close();
  }
  modal.querySelector('.ddk-codex-close').addEventListener('click', close);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) close();
  });
  window.addEventListener('keydown', onEsc);
}
