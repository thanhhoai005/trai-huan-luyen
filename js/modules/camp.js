/**
 * Module 5: Trại huấn luyện — Chế độ Chiến dịch "Điện Đài Không Ngủ".
 * Lượt này mở trọn vẹn Chương 1 ("Tiếng gõ đầu tiên", 7 cảnh S1–S7);
 * Chương 2–5 hiển thị trạng thái "Sắp ra mắt".
 * Dữ liệu Chương 1 được lazy-load từ ./js/campaign/data/chapter1.json.
 */

import { ambientEngine } from '../campaign/ambient.js';
import { openCodexModal } from '../campaign/codex.js';
import { CAMPAIGN_CHAPTERS_META, CAMPAIGN_CONFIG } from '../campaign/config.js';
import {
  isSaveStorageBlocked,
  loadCampaignSave,
  resetCampaignSave,
  writeCampaignSave,
} from '../campaign/save.js';
import { createChapter1Runner } from '../campaign/story.js';
import { registerModule } from '../core/registry.js';

registerModule({
  id: 'trai-huan-luyen',
  title: 'Trại huấn luyện',
  order: 50,
  mount(container, context) {
    let save = loadCampaignSave();
    let chapter1Cache = null;
    let activeRunner = null;
    let awaitingResetConfirm = false;
    let resetTimer = null;

    async function loadChapter1Data() {
      if (chapter1Cache) return chapter1Cache;
      const res = await fetch('./js/campaign/data/chapter1.json');
      if (!res.ok) throw new Error('Không thể tải dữ liệu Chương 1.');
      chapter1Cache = await res.json();
      return chapter1Cache;
    }

    function applyReduceMotionClass() {
      container.classList.toggle('ddk-reduce-motion', Boolean(save.settings.reduceMotion));
    }

    function stopRunner() {
      if (activeRunner) {
        activeRunner.destroy();
        activeRunner = null;
      }
      ambientEngine.stopAmbient();
    }

    function renderSettingsToolbar(toolbarEl) {
      toolbarEl.innerHTML = `
        <div class="ddk-settings-strip" role="region" aria-label="Tùy chọn chế độ Chiến dịch">
          <label class="ddk-toggle-chip">
            <input type="checkbox" id="ddk-opt-slow" ${save.settings.slow ? 'checked' : ''}>
            <span>Chế độ chậm (12/6 WPM)</span>
          </label>
          <label class="ddk-toggle-chip">
            <input type="checkbox" id="ddk-opt-ambient" ${save.settings.ambient ? 'checked' : ''}>
            <span>Âm nền</span>
          </label>
          <label class="ddk-toggle-chip">
            <input type="checkbox" id="ddk-opt-motion" ${save.settings.reduceMotion ? 'checked' : ''}>
            <span>Giảm chuyển động</span>
          </label>
          <label class="ddk-slider-chip">
            <span>Âm lượng</span>
            <input type="range" id="ddk-opt-vol" min="0" max="1" step="0.05" value="${save.settings.volume}">
          </label>
          <label class="ddk-slider-chip">
            <span>Cao độ <strong id="ddk-opt-hz-val">${save.settings.toneHz} Hz</strong></span>
            <input type="range" id="ddk-opt-hz" min="500" max="800" step="10" value="${save.settings.toneHz}">
          </label>
        </div>
      `;

      toolbarEl.querySelector('#ddk-opt-slow').addEventListener('change', (e) => {
        save.settings.slow = e.target.checked;
        writeCampaignSave(save);
      });
      toolbarEl.querySelector('#ddk-opt-ambient').addEventListener('change', (e) => {
        save.settings.ambient = e.target.checked;
        ambientEngine.configure({ enabled: save.settings.ambient, volume: save.settings.volume });
        writeCampaignSave(save);
      });
      toolbarEl.querySelector('#ddk-opt-motion').addEventListener('change', (e) => {
        save.settings.reduceMotion = e.target.checked;
        applyReduceMotionClass();
        writeCampaignSave(save);
      });
      toolbarEl.querySelector('#ddk-opt-vol').addEventListener('input', (e) => {
        save.settings.volume = Number(e.target.value);
        ambientEngine.configure({ enabled: save.settings.ambient, volume: save.settings.volume });
        writeCampaignSave(save);
      });
      toolbarEl.querySelector('#ddk-opt-hz').addEventListener('input', (e) => {
        save.settings.toneHz = Number(e.target.value);
        toolbarEl.querySelector('#ddk-opt-hz-val').textContent = `${save.settings.toneHz} Hz`;
        writeCampaignSave(save);
      });
    }

    function renderHub() {
      stopRunner();
      save = loadCampaignSave();
      applyReduceMotionClass();

      const hasProgress =
        save.ch1.scene !== 'S1' ||
        save.ch1.beatIndex > 0 ||
        Object.keys(save.ch1.lessons || {}).length > 0;
      const rankText = save.ch1.completed ? 'Báo vụ hạng Ba' : 'Tân binh Thông tin';

      container.innerHTML = `
        <div class="ddk-hub">
          <div class="panel-header">
            <span class="station-tag" style="color: var(--signal-amber-deep);">CHẾ ĐỘ CHIẾN DỊCH</span>
            <h2 class="panel-title">Điện Đài Không Ngủ</h2>
            <p class="panel-desc">Hành trình của những người giữ tín hiệu — học để hiểu, học để truyền lại.</p>
          </div>

          <p class="ddk-disclaimer-banner" role="note">${CAMPAIGN_CONFIG.disclaimerText}</p>

          ${
            isSaveStorageBlocked()
              ? '<p class="ddk-storage-warn" role="alert">Trình duyệt đang chặn localStorage — tiến độ chỉ lưu tạm trong phiên này.</p>'
              : ''
          }

          <div id="ddk-hub-toolbar"></div>

          <section class="card ddk-profile-bar">
            <div>
              <div class="ddk-codex-kicker">QUÂN HÀM HIỆN TẠI</div>
              <strong>${rankText}</strong>
              <span class="helper-note" style="margin-left: 8px;">Huy hiệu Chương 1: ${save.ch1.badges.length}/6</span>
            </div>
            <div class="action-row" style="margin-top: 0;">
              <button type="button" id="ddk-hub-codex-btn" class="btn btn-sm">Mở Sổ tay</button>
              ${
                hasProgress
                  ? '<button type="button" id="ddk-hub-reset-btn" class="btn btn-sm btn-danger-outline">Chơi lại từ đầu</button>'
                  : ''
              }
            </div>
          </section>

          <div id="ddk-chapters-grid" class="ddk-chapters-grid"></div>

          <footer class="ddk-campaign-footer">
            <p>${CAMPAIGN_CONFIG.disclaimerText}</p>
          </footer>
        </div>
      `;

      renderSettingsToolbar(container.querySelector('#ddk-hub-toolbar'));

      container.querySelector('#ddk-hub-codex-btn').addEventListener('click', async () => {
        try {
          const data = await loadChapter1Data();
          openCodexModal({ chapterData: data, save, audio: context.audio });
        } catch {
          // Bỏ qua
        }
      });

      const resetBtn = container.querySelector('#ddk-hub-reset-btn');
      if (resetBtn) {
        resetBtn.addEventListener('click', () => {
          if (!awaitingResetConfirm) {
            awaitingResetConfirm = true;
            resetBtn.textContent = 'Bấm lần nữa để xóa tiến độ';
            resetBtn.classList.add('is-confirming');
            resetTimer = window.setTimeout(() => {
              awaitingResetConfirm = false;
              if (resetBtn.isConnected) {
                resetBtn.textContent = 'Chơi lại từ đầu';
                resetBtn.classList.remove('is-confirming');
              }
            }, 4000);
            return;
          }
          awaitingResetConfirm = false;
          if (resetTimer) clearTimeout(resetTimer);
          save = resetCampaignSave();
          renderHub();
        });
      }

      const grid = container.querySelector('#ddk-chapters-grid');
      for (const ch of CAMPAIGN_CHAPTERS_META) {
        const isCh1 = ch.id === 'ch1';
        const settingLabel = CAMPAIGN_CONFIG.showHistoricalDates
          ? ch.historicalSetting
          : ch.genericSetting;

        const card = document.createElement('article');
        card.className = `card ddk-chapter-card ${isCh1 ? 'is-available' : 'is-coming-soon'}`;
        card.innerHTML = `
          <div class="ddk-ch-top">
            <span class="ddk-ch-num">Chương ${ch.number}</span>
            <span class="ddk-ch-status ${isCh1 ? (save.ch1.completed ? 'is-done' : 'is-open') : 'is-soon'}">
              ${isCh1 ? (save.ch1.completed ? 'Đã hoàn thành' : hasProgress ? `Đang ở ${save.ch1.scene}` : 'Sẵn sàng') : 'Sắp ra mắt'}
            </span>
          </div>
          <h3 class="ddk-ch-title">${ch.title}</h3>
          <p class="ddk-ch-setting">${settingLabel}</p>
          <p class="ddk-ch-letters">Ký tự: <code>${ch.lettersPreview}</code></p>
          <div class="ddk-ch-actions">
            ${
              isCh1
                ? `<button type="button" id="ddk-play-ch1-btn" class="btn btn-amber" style="width: 100%;">
                     ${save.ch1.completed ? 'Chơi lại / Xem lại Chương 1' : hasProgress ? `Tiếp tục (${save.ch1.scene})` : 'Bắt đầu Chương 1'}
                   </button>`
                : '<button type="button" class="btn" disabled style="width: 100%;">Sắp ra mắt</button>'
            }
          </div>
        `;
        grid.appendChild(card);
      }

      const playCh1Btn = container.querySelector('#ddk-play-ch1-btn');
      if (playCh1Btn) {
        playCh1Btn.addEventListener('click', () => enterChapter1());
      }
    }

    async function enterChapter1() {
      // Đánh thức AudioContext từ thao tác bấm nút Bắt đầu (Mục 3)
      context.audio.ensureContext();
      save = loadCampaignSave();
      applyReduceMotionClass();

      container.innerHTML = '<div class="card"><p>Đang tải dữ liệu Chương 1…</p></div>';
      let chapterData;
      try {
        chapterData = await loadChapter1Data();
      } catch (err) {
        container.innerHTML = `<div class="card"><p>${err.message}</p><button type="button" id="ddk-err-back" class="btn">Quay lại</button></div>`;
        container.querySelector('#ddk-err-back').addEventListener('click', renderHub);
        return;
      }

      container.innerHTML = `
        <div class="ddk-player-shell">
          <div class="ddk-player-nav">
            <button type="button" id="ddk-back-hub-btn" class="btn btn-sm">← Chọn chương</button>
            <div class="ddk-scene-jump-wrap">
              <label for="ddk-scene-select" class="sr-only">Chuyển cảnh</label>
              <select id="ddk-scene-select" class="ddk-scene-select" aria-label="Chọn cảnh để xem lại">
                ${chapterData.scenes
                  .map((s) => `<option value="${s.id}" ${save.ch1.scene === s.id ? 'selected' : ''}>${s.id}: ${s.title}</option>`)
                  .join('')}
              </select>
            </div>
            <button type="button" id="ddk-side-codex-btn" class="btn btn-sm btn-primary">Sổ tay</button>
          </div>

          <div id="ddk-play-toolbar"></div>
          <div id="ddk-story-stage"></div>

          <footer class="ddk-campaign-footer">
            <p>${CAMPAIGN_CONFIG.disclaimerText}</p>
          </footer>
        </div>
      `;

      renderSettingsToolbar(container.querySelector('#ddk-play-toolbar'));

      const openCodex = () => {
        openCodexModal({ chapterData, save, audio: context.audio });
      };

      container.querySelector('#ddk-back-hub-btn').addEventListener('click', renderHub);
      container.querySelector('#ddk-side-codex-btn').addEventListener('click', openCodex);

      const sceneSelect = container.querySelector('#ddk-scene-select');
      activeRunner = createChapter1Runner({
        stageEl: container.querySelector('#ddk-story-stage'),
        chapterData,
        save,
        audio: context.audio,
        onOpenCodex: openCodex,
        onBackToHub: renderHub,
        onStatusBarUpdate: () => {
          if (sceneSelect && sceneSelect.value !== save.ch1.scene) {
            sceneSelect.value = save.ch1.scene;
          }
        },
      });

      sceneSelect.addEventListener('change', () => {
        if (activeRunner) activeRunner.jumpToScene(sceneSelect.value);
      });
    }

    renderHub();

    return {
      onActivate() {
        applyReduceMotionClass();
      },
      onDeactivate() {
        stopRunner();
      },
    };
  },
});
