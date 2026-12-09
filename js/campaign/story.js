/**
 * Engine chạy 7 cảnh (S1–S7) của Chương 1 "Tiếng gõ đầu tiên" từ chapter1.json.
 * Giữ nguyên 100% lời thoại, tên nhân vật, tên huy hiệu từ JSON.
 */

import { CHAR_TO_MORSE, encodeTextToMorse } from '../core/morse.js';
import { ambientEngine } from './ambient.js';
import { CAMPAIGN_CONFIG } from './config.js';
import { mountReceivePad, mountSendControl } from './input.js';
import {
  createDuelState,
  evaluateLessonScore,
  generateLessonQuestions,
  getTopConfusedLetters,
  hasMasteredAllLessons,
} from './lesson.js';
import {
  addBadgeIfMissing,
  addCodexNoteIfMissing,
  recordLetterAttempt,
  writeCampaignSave,
} from './save.js';
import { renderOilLampSvg, renderPortraitSvg, renderSceneSvg, renderStampSvg } from './svg.js';

export function createChapter1Runner({
  stageEl,
  chapterData,
  save,
  audio,
  onOpenCodex,
  onBackToHub,
  onStatusBarUpdate,
}) {
  let destroyed = false;
  let activeCleanup = [];
  let currentLampLevel = 3;
  let currentLampMax = 3;
  let signalLit = false;

  const unsubLamp = audio.onLampChange((lit) => {
    signalLit = lit;
    updateLampVisualInDom();
  });

  function cleanupSubControllers() {
    for (const fn of activeCleanup) {
      try {
        fn();
      } catch {
        // Bỏ qua
      }
    }
    activeCleanup = [];
    audio.stopAll();
  }

  function formatText(raw) {
    if (!raw) return '';
    return String(raw).replace(/\{xh\}/g, save.player.honorific || 'bạn');
  }

  function getSpeed(lessonDef) {
    if (save.settings.slow) {
      return { charWpm: 12, effWpm: 6 };
    }
    return {
      charWpm: lessonDef?.speed?.charWpm ?? 18,
      effWpm: lessonDef?.speed?.effWpm ?? 8,
    };
  }

  function playMorse(morseStr, speedObj, extra = {}) {
    return audio.playMorseFarnsworth(morseStr, {
      charWpm: speedObj.charWpm,
      effWpm: speedObj.effWpm,
      toneHz: save.settings.toneHz,
      volume: save.settings.volume,
      ...extra,
    });
  }

  function updateLampVisualInDom() {
    const slot = stageEl.querySelector('#ddk-live-lamp-slot');
    if (slot) {
      slot.innerHTML = renderOilLampSvg(currentLampLevel, currentLampMax, signalLit);
    }
    if (onStatusBarUpdate) {
      onStatusBarUpdate({ lampLevel: currentLampLevel, lampMax: currentLampMax, signalLit });
    }
  }

  function getSceneIndex(sceneId) {
    const idx = chapterData.scenes.findIndex((s) => s.id === sceneId);
    return idx === -1 ? 0 : idx;
  }

  function goToScene(sceneId, beatIndex = 0) {
    cleanupSubControllers();
    save.ch1.scene = sceneId;
    save.ch1.beatIndex = beatIndex;
    if (!save.ch1.startedAt) save.ch1.startedAt = Date.now();
    writeCampaignSave(save);

    const scene = chapterData.scenes[getSceneIndex(sceneId)];
    if (save.settings.ambient) {
      ambientEngine.configure({ enabled: true, volume: save.settings.volume });
      ambientEngine.startAmbient(scene.ambient || []);
    } else {
      ambientEngine.stopAmbient();
    }

    currentLampMax = scene.id === 'S6' && save.ch1.reviewedBeforeBoss ? 4 : 3;
    currentLampLevel = currentLampMax;
    renderCurrentBeat();
  }

  function advanceBeat() {
    const sceneIdx = getSceneIndex(save.ch1.scene);
    const scene = chapterData.scenes[sceneIdx];
    const nextBeat = (save.ch1.beatIndex || 0) + 1;

    if (nextBeat < scene.beats.length) {
      save.ch1.beatIndex = nextBeat;
      writeCampaignSave(save);
      renderCurrentBeat();
      return;
    }

    // Chuyển sang cảnh kế tiếp
    if (sceneIdx + 1 < chapterData.scenes.length) {
      goToScene(chapterData.scenes[sceneIdx + 1].id, 0);
    } else {
      onBackToHub();
    }
  }

  /**
   * Bỏ qua cắt cảnh: nhảy thẳng tới beat tương tác/bài học tiếp theo trong cảnh hiện tại,
   * hoặc sang cảnh tiếp theo nếu cảnh hiện tại chỉ còn đoạn đọc.
   */
  function skipCutscene() {
    const sceneIdx = getSceneIndex(save.ch1.scene);
    const scene = chapterData.scenes[sceneIdx];
    const interactiveActions = new Set([
      'chooseHonorific',
      'pickSouvenir',
      'runLesson',
      'firstWordEvent',
      'prepChoice',
      'bossRun',
      'endChapter',
    ]);

    for (let i = (save.ch1.beatIndex || 0) + 1; i < scene.beats.length; i++) {
      const b = scene.beats[i];
      if (b.k === 'do' && interactiveActions.has(b.action)) {
        save.ch1.beatIndex = i;
        writeCampaignSave(save);
        renderCurrentBeat();
        return;
      }
    }

    // Nếu đang ở S7 mà bấm Bỏ qua cắt cảnh -> tới thẳng endChapter để nhận thưởng
    if (scene.id === 'S7') {
      const endIdx = scene.beats.findIndex((b) => b.k === 'do' && b.action === 'endChapter');
      if (endIdx !== -1) {
        save.ch1.beatIndex = endIdx;
        writeCampaignSave(save);
        renderCurrentBeat();
        return;
      }
    }

    // Nếu không còn beat bắt buộc trong cảnh hiện tại -> qua cảnh kế tiếp
    if (sceneIdx + 1 < chapterData.scenes.length) {
      goToScene(chapterData.scenes[sceneIdx + 1].id, 0);
    }
  }

  function renderSceneShell(scene, isPlayDarkMode = false) {
    const showScrap = scene.id !== 'S1';
    const scrapUnlocked = Boolean(save.ch1.lessons?.['7']?.passed);
    const showHotspot = scene.id === 'S1' && !save.ch1.hotspotSeen;

    stageEl.innerHTML = `
      <div class="ddk-scene-shell ${isPlayDarkMode ? 'is-play-mode' : 'is-story-mode'}">
        <div class="ddk-scene-topbar">
          <div class="ddk-scene-meta">
            <span class="ddk-scene-badge">${scene.id}</span>
            <strong>${scene.title}</strong>
          </div>
          <div class="ddk-scene-top-actions">
            <div id="ddk-live-lamp-slot" class="ddk-live-lamp-slot">
              ${renderOilLampSvg(currentLampLevel, currentLampMax, signalLit)}
            </div>
            <button type="button" id="ddk-skip-cutscene-btn" class="btn btn-sm">${chapterData.ui.buttons.skip}</button>
          </div>
        </div>

        <div id="ddk-scene-art" class="ddk-scene-art">
          ${renderSceneSvg(scene.bg, {
            showHotspot,
            showScrap,
            scrapUnlocked,
            lampLit: signalLit,
            lampLevel: currentLampLevel,
          })}
        </div>

        <div id="ddk-beat-body" class="ddk-beat-body"></div>
      </div>
    `;

    stageEl.querySelector('#ddk-skip-cutscene-btn').addEventListener('click', skipCutscene);

    // Gắn sự kiện cho điểm chạm nhánh sậy (S1) và mảnh giấy dưới bàn tre (S2–S7)
    const scrapEl = stageEl.querySelector('[data-scrap="trang_giay"]');
    if (scrapEl) {
      const openScrap = () => onOpenCodex();
      scrapEl.addEventListener('click', openScrap);
      scrapEl.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openScrap();
        }
      });
    }

    return stageEl.querySelector('#ddk-beat-body');
  }

  function renderCurrentBeat() {
    if (destroyed) return;
    cleanupSubControllers();

    const scene = chapterData.scenes[getSceneIndex(save.ch1.scene)];
    const beat = scene.beats[save.ch1.beatIndex || 0];
    if (!beat) {
      advanceBeat();
      return;
    }

    const isDarkGameplay =
      beat.k === 'do' &&
      ['runLesson', 'firstWordEvent', 'prepChoice', 'bossRun'].includes(beat.action);

    const bodyEl = renderSceneShell(scene, isDarkGameplay);

    // 1. Dẫn truyện (narr)
    if (beat.k === 'narr') {
      bodyEl.innerHTML = `
        <div class="ddk-paper-box">
          <p class="ddk-narr-text">${formatText(beat.text)}</p>
          <div class="ddk-beat-footer">
            <button type="button" id="ddk-next-btn" class="btn btn-amber">Tiếp tục →</button>
          </div>
        </div>
      `;
      bodyEl.querySelector('#ddk-next-btn').addEventListener('click', advanceBeat);
      return;
    }

    // 2. Thoại nhân vật (say)
    if (beat.k === 'say') {
      const charInfo = chapterData.characters[beat.who] || { name: beat.who };
      bodyEl.innerHTML = `
        <div class="ddk-paper-box ddk-say-box">
          <div class="ddk-say-row">
            ${renderPortraitSvg(beat.who)}
            <div>
              <div class="ddk-speaker-name">${charInfo.name}</div>
              <p class="ddk-say-text">“${formatText(beat.text)}”</p>
            </div>
          </div>
          <div class="ddk-beat-footer">
            <button type="button" id="ddk-next-btn" class="btn btn-amber">Tiếp tục →</button>
          </div>
        </div>
      `;
      bodyEl.querySelector('#ddk-next-btn').addEventListener('click', advanceBeat);
      return;
    }

    // 3. Lựa chọn thoại (choice)
    if (beat.k === 'choice') {
      // Trường hợp s4_result (tự chọn nhánh theo kết quả song đấu thắng / thua)
      if (beat.id === 's4_result') {
        const cond = save.ch1.duelOutcome === 'win' ? 'win' : 'lose';
        const opt = beat.options.find((o) => o.cond === cond) || beat.options[0];
        if (opt.badge) {
          addBadgeIfMissing(save, opt.badge);
          writeCampaignSave(save);
        }
        const charInfo = chapterData.characters[opt.reply.who] || { name: opt.reply.who };
        bodyEl.innerHTML = `
          <div class="ddk-paper-box ddk-say-box">
            <div class="ddk-say-row">
              ${renderPortraitSvg(opt.reply.who)}
              <div>
                <div class="ddk-speaker-name">${charInfo.name}</div>
                <p class="ddk-say-text">“${formatText(opt.reply.text)}”</p>
              </div>
            </div>
            <div class="ddk-beat-footer">
              <button type="button" id="ddk-next-btn" class="btn btn-amber">Tiếp tục →</button>
            </div>
          </div>
        `;
        bodyEl.querySelector('#ddk-next-btn').addEventListener('click', advanceBeat);
        return;
      }

      bodyEl.innerHTML = `
        <div class="ddk-paper-box">
          <div id="ddk-choice-list" class="ddk-choice-list"></div>
          <div id="ddk-choice-reply" hidden></div>
        </div>
      `;
      const listEl = bodyEl.querySelector('#ddk-choice-list');
      const replyEl = bodyEl.querySelector('#ddk-choice-reply');

      beat.options.forEach((opt) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn ddk-choice-btn';
        btn.textContent = formatText(opt.label);
        btn.addEventListener('click', () => {
          if (opt.reply) {
            const charInfo = chapterData.characters[opt.reply.who] || { name: opt.reply.who };
            listEl.hidden = true;
            replyEl.hidden = false;
            replyEl.innerHTML = `
              <div class="ddk-say-row">
                ${renderPortraitSvg(opt.reply.who)}
                <div>
                  <div class="ddk-speaker-name">${charInfo.name}</div>
                  <p class="ddk-say-text">“${formatText(opt.reply.text)}”</p>
                </div>
              </div>
              <div class="ddk-beat-footer">
                <button type="button" id="ddk-next-btn" class="btn btn-amber">Tiếp tục →</button>
              </div>
            `;
            replyEl.querySelector('#ddk-next-btn').addEventListener('click', advanceBeat);
          } else {
            advanceBeat();
          }
        });
        listEl.appendChild(btn);
      });
      return;
    }

    // 4. Các hành động của engine (do)
    if (beat.k === 'do') {
      handleDoBeat(beat, scene, bodyEl);
    }
  }

  function handleDoBeat(beat, scene, bodyEl) {
    switch (beat.action) {
      case 'tapHotspot': {
        bodyEl.innerHTML = `
          <div class="ddk-paper-box">
            <p class="ddk-narr-text">${beat.prompt} (tùy chọn — bạn có thể chạm vào điểm sáng trên tranh hoặc bấm nút bên dưới).</p>
            <div id="ddk-hotspot-reveal" hidden></div>
            <div class="action-row">
              <button type="button" id="ddk-touch-reed-btn" class="btn btn-amber">${beat.prompt}</button>
              <button type="button" id="ddk-next-btn" class="btn">Đi tiếp →</button>
            </div>
          </div>
        `;
        const reveal = () => {
          save.ch1.hotspotSeen = true;
          addCodexNoteIfMissing(save, { id: beat.id, text: beat.codexHint });
          writeCampaignSave(save);
          const revEl = bodyEl.querySelector('#ddk-hotspot-reveal');
          revEl.hidden = false;
          revEl.innerHTML = `<p class="ddk-reveal-box">${beat.reveal}</p>`;
          const touchBtn = bodyEl.querySelector('#ddk-touch-reed-btn');
          if (touchBtn) touchBtn.hidden = true;
        };
        bodyEl.querySelector('#ddk-touch-reed-btn').addEventListener('click', reveal);
        const svgSpot = stageEl.querySelector('[data-hotspot="dau_di_duong"]');
        if (svgSpot) {
          svgSpot.addEventListener('click', reveal);
          svgSpot.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              reveal();
            }
          });
        }
        bodyEl.querySelector('#ddk-next-btn').addEventListener('click', advanceBeat);
        break;
      }

      case 'chooseHonorific': {
        bodyEl.innerHTML = `
          <div class="ddk-paper-box">
            <p class="ddk-narr-text"><strong>${beat.prompt}</strong></p>
            <div id="ddk-xh-options" class="ddk-choice-inline"></div>
          </div>
        `;
        const wrap = bodyEl.querySelector('#ddk-xh-options');
        beat.options.forEach((opt) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `btn ${save.player.honorific === opt ? 'btn-amber' : ''}`;
          btn.textContent = opt;
          btn.addEventListener('click', () => {
            save.player.honorific = opt;
            writeCampaignSave(save);
            advanceBeat();
          });
          wrap.appendChild(btn);
        });
        break;
      }

      case 'pickSouvenir': {
        bodyEl.innerHTML = `
          <div class="ddk-paper-box">
            <p class="ddk-narr-text"><strong>${beat.prompt}</strong></p>
            <div id="ddk-souvenir-options" class="ddk-choice-list"></div>
          </div>
        `;
        const wrap = bodyEl.querySelector('#ddk-souvenir-options');
        beat.options.forEach((opt) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `btn ddk-choice-btn ${save.player.souvenir === opt.id ? 'btn-amber' : ''}`;
          btn.textContent = opt.label;
          btn.addEventListener('click', () => {
            save.player.souvenir = opt.id;
            writeCampaignSave(save);
            advanceBeat();
          });
          wrap.appendChild(btn);
        });
        break;
      }

      case 'demoTone': {
        bodyEl.innerHTML = `
          <div class="ddk-paper-box">
            <p class="ddk-narr-text">Thầy Sáu gõ thử một nhịp để bạn nghe rõ độ dài giữa <strong>tích (·)</strong> và <strong>te (−)</strong>:</p>
            <div class="ddk-demo-wave" id="ddk-demo-wave">
              <span class="ddk-wave-bar is-dash">te (−)</span>
              <span class="ddk-wave-bar is-dot">tích (·)</span>
              <span class="ddk-wave-bar is-dash">te (−)</span>
            </div>
            <div class="action-row">
              <button type="button" id="ddk-demo-play-btn" class="btn btn-amber">${beat.label}</button>
              <button type="button" id="ddk-next-btn" class="btn">Tiếp tục →</button>
            </div>
          </div>
        `;
        bodyEl.querySelector('#ddk-demo-play-btn').addEventListener('click', () => {
          playMorse(beat.pattern, { charWpm: save.settings.slow ? 12 : 18, effWpm: 8 });
        });
        bodyEl.querySelector('#ddk-next-btn').addEventListener('click', advanceBeat);
        break;
      }

      case 'writeLetter': {
        bodyEl.innerHTML = `
          <div class="ddk-paper-box">
            <label class="field-label" for="ddk-letter-input">Viết một dòng gửi về nhà (tối đa ${beat.maxChars} ký tự):</label>
            <input
              type="text"
              id="ddk-letter-input"
              class="inline-text-input"
              maxlength="${beat.maxChars}"
              placeholder="${beat.placeholder}"
            >
            <p class="helper-note">Thư chỉ lưu trên máy bạn. ${beat.hint}</p>
            <div class="action-row">
              <button type="button" id="ddk-save-letter-btn" class="btn btn-amber">Ghi vào trang đầu sổ</button>
              <button type="button" id="ddk-skip-letter-btn" class="btn">Bỏ qua</button>
            </div>
          </div>
        `;
        const input = bodyEl.querySelector('#ddk-letter-input');
        input.value = save.ch1.letter || '';
        bodyEl.querySelector('#ddk-save-letter-btn').addEventListener('click', () => {
          save.ch1.letter = input.value.slice(0, beat.maxChars);
          writeCampaignSave(save);
          advanceBeat();
        });
        bodyEl.querySelector('#ddk-skip-letter-btn').addEventListener('click', advanceBeat);
        break;
      }

      case 'codexNote': {
        bodyEl.innerHTML = `
          <div class="ddk-paper-box">
            <p class="ddk-narr-text"><em>${beat.text}</em></p>
            <div class="action-row">
              <button type="button" id="ddk-thay-rhythm-btn" class="btn btn-amber">Nghe tín hiệu chào ngủ của Thầy Sáu</button>
              <button type="button" id="ddk-next-btn" class="btn">Ghi vào sổ &amp; tiếp tục →</button>
            </div>
          </div>
        `;
        const playGoodnight = () => {
          // Nhịp chào ngủ "K" (-.-) có khoảng ngập ngừng 160ms ở tiếng cuối — lưu mảng gapsMs cho Chương 4 & 5
          playMorse('-.-', { charWpm: 16, effWpm: 10 }, {
            hesitateLastGapMs: 160,
            onFinish: ({ gapsMs }) => {
              if (beat.recordRhythm && Array.isArray(gapsMs) && gapsMs.length > 0) {
                save.ch1.thayRhythmMs = gapsMs;
                writeCampaignSave(save);
              }
            },
          });
        };
        bodyEl.querySelector('#ddk-thay-rhythm-btn').addEventListener('click', playGoodnight);
        bodyEl.querySelector('#ddk-next-btn').addEventListener('click', () => {
          addCodexNoteIfMissing(save, { id: beat.id, text: beat.text });
          if (beat.recordRhythm && save.ch1.thayRhythmMs.length === 0) {
            save.ch1.thayRhythmMs = [75, 235];
          }
          writeCampaignSave(save);
          advanceBeat();
        });
        break;
      }

      case 'runLesson': {
        const lessonDef = chapterData.lessons.find((l) => l.id === beat.lesson);
        if (beat.duel || lessonDef.mode === 'duel') {
          mountDuelLesson(bodyEl, lessonDef, scene.duel);
        } else {
          mountStandardLesson(bodyEl, lessonDef);
        }
        break;
      }

      case 'firstWordEvent': {
        mountFirstWordEvent(bodyEl, beat);
        break;
      }

      case 'prepChoice': {
        mountPrepChoice(bodyEl, beat);
        break;
      }

      case 'souvenirCallback':
      case 'souvenirCallbackS7': {
        const key = save.player.souvenir || 'pencil';
        const line = beat.map[key] || beat.map.pencil;
        bodyEl.innerHTML = `
          <div class="ddk-paper-box">
            <p class="ddk-narr-text">${formatText(line)}</p>
            <div class="ddk-beat-footer">
              <button type="button" id="ddk-next-btn" class="btn btn-amber">Tiếp tục →</button>
            </div>
          </div>
        `;
        bodyEl.querySelector('#ddk-next-btn').addEventListener('click', advanceBeat);
        break;
      }

      case 'bossRun': {
        mountBossStage(bodyEl, scene.boss);
        break;
      }

      case 'stampPage': {
        bodyEl.innerHTML = `
          <div class="ddk-paper-box ddk-stamp-stage">
            <p class="ddk-narr-text">Trang đầu tiên của cuốn sổ đã sẵn sàng đóng dấu quân hàm.</p>
            <div id="ddk-stamp-result" class="ddk-stamp-slot"></div>
            <div class="action-row" style="justify-content: center;">
              <button type="button" id="ddk-stamp-btn" class="btn btn-amber">Đóng dấu “${beat.text}”</button>
              <button type="button" id="ddk-open-codex-inline" class="btn">Sửa mẹo nhớ trong sổ</button>
              <button type="button" id="ddk-next-btn" class="btn btn-primary" hidden>Tiếp tục →</button>
            </div>
          </div>
        `;
        const stampBtn = bodyEl.querySelector('#ddk-stamp-btn');
        const nextBtn = bodyEl.querySelector('#ddk-next-btn');
        const slot = bodyEl.querySelector('#ddk-stamp-result');

        bodyEl.querySelector('#ddk-open-codex-inline').addEventListener('click', onOpenCodex);
        stampBtn.addEventListener('click', () => {
          ambientEngine.playStampSfx();
          slot.innerHTML = renderStampSvg(beat.text);
          stampBtn.hidden = true;
          nextBtn.hidden = false;
        });
        nextBtn.addEventListener('click', advanceBeat);
        break;
      }

      case 'endChapter': {
        save.ch1.completed = true;
        if (!save.ch1.completedAt) save.ch1.completedAt = Date.now();
        addBadgeIfMissing(save, chapterData.rewards.mainBadge.id);
        if (hasMasteredAllLessons(save)) {
          addBadgeIfMissing(save, 'thanh_thao_ch1');
        }
        writeCampaignSave(save);

        const elapsedMin = save.ch1.startedAt
          ? Math.max(1, Math.round((save.ch1.completedAt - save.ch1.startedAt) / 60000))
          : 1;

        bodyEl.innerHTML = `
          <div class="ddk-paper-box ddk-end-card">
            <span class="ddk-codex-kicker">HOÀN THÀNH CHƯƠNG 1</span>
            <h3 class="ddk-codex-title">${chapterData.title}</h3>
            <div class="ddk-stamp-slot">${renderStampSvg(chapterData.rewards.rank)}</div>
            <p class="ddk-narr-text">
              Quân hàm: <strong>${chapterData.rewards.rank}</strong> · Huy hiệu chính: <strong>${chapterData.rewards.mainBadge.name}</strong>
              (Tổng số huy hiệu đã đạt: ${save.ch1.badges.length}/6 · Thời lượng phiên: ~${elapsedMin} phút).
            </p>
            <div class="action-row">
              <button type="button" id="ddk-end-open-codex" class="btn btn-amber">Mở Sổ tay Trang 1</button>
              <button type="button" id="ddk-end-to-hub" class="btn btn-primary">Về màn chọn chương</button>
            </div>
            <p class="ddk-disclaimer-inline">${CAMPAIGN_CONFIG.disclaimerText}</p>
          </div>
        `;
        bodyEl.querySelector('#ddk-end-open-codex').addEventListener('click', onOpenCodex);
        bodyEl.querySelector('#ddk-end-to-hub').addEventListener('click', onBackToHub);
        break;
      }

      default:
        advanceBeat();
    }
  }

  // =========================================================================
  // BÀI HỌC CHUẨN (Bài 1, 2, 3 Nhịp mưa, 4, 5, 7)
  // =========================================================================
  function mountStandardLesson(bodyEl, lessonDef) {
    const newInfos = lessonDef.new.map((ch) => chapterData.letters.find((l) => l.ch === ch));

    // Pha 1: Giới thiệu & nghe mẫu ký tự mới (đặc biệt Bài 1 hiện song song K và M + dạng sóng)
    bodyEl.innerHTML = `
      <div class="ddk-play-box">
        <div class="ddk-lesson-head">
          <span class="ddk-lesson-tag">Bài ${lessonDef.id} / 7</span>
          <strong>Ký tự mới: ${lessonDef.new.join(', ')}</strong>
        </div>

        <div id="ddk-intro-cards" class="ddk-intro-cards"></div>

        <div class="action-row" style="justify-content: center;">
          <button type="button" id="ddk-start-quiz-btn" class="btn btn-amber">Bắt đầu 10 câu thử</button>
        </div>
      </div>
    `;

    const introWrap = bodyEl.querySelector('#ddk-intro-cards');
    for (const info of newInfos) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'ddk-intro-char-card';
      card.innerHTML = `
        <span class="ddk-intro-ch">${info.ch}</span>
        <span class="ddk-intro-glyph">${info.glyph}</span>
        <span class="ddk-intro-read">${info.read}</span>
        <small>${info.mnemonic}</small>
      `;
      card.addEventListener('click', () => {
        playMorse(info.code, getSpeed(lessonDef));
      });
      introWrap.appendChild(card);
    }

    bodyEl.querySelector('#ddk-start-quiz-btn').addEventListener('click', () => {
      runQuizLoop(bodyEl, lessonDef);
    });
  }

  function runQuizLoop(bodyEl, lessonDef) {
    const questions = generateLessonQuestions(lessonDef, save.ch1.errorStats);
    const isRain = lessonDef.mode === 'rainEcho';
    let qIdx = 0;
    let correctCount = 0;
    let unassistedCorrect = 0;
    let hintLevel = 0;
    let consecutiveWrongChar = null;
    let consecutiveWrongCount = 0;
    let awaiting = false;
    let nextTimer = null;
    let hintTimer = null;

    activeCleanup.push(() => {
      if (nextTimer) clearTimeout(nextTimer);
      if (hintTimer) clearTimeout(hintTimer);
    });

    bodyEl.innerHTML = `
      <div class="ddk-play-box">
        <div class="ddk-lesson-head">
          <span id="ddk-q-progress" class="ddk-lesson-tag">Câu 1 / ${questions.length}</span>
          <span id="ddk-q-score">Đúng: 0</span>
        </div>

        ${
          isRain
            ? `<div id="ddk-rain-stage" class="ddk-rain-stage" aria-label="Nhịp giọt mưa trên lá chuối">
                 <div class="ddk-rain-leaf">Lá chuối hứng nhịp mưa…</div>
                 <div id="ddk-rain-drops" class="ddk-rain-drops"></div>
               </div>`
            : ''
        }

        <div id="ddk-hint-overlay" class="ddk-hint-overlay" aria-live="polite"></div>
        <div id="ddk-quiz-feedback" class="ddk-quiz-feedback" aria-live="polite"></div>
        <div id="ddk-thay-tip" class="ddk-thay-tip" hidden></div>

        <div class="action-row" style="justify-content: center; margin-top: 8px; margin-bottom: 12px;">
          <button type="button" id="ddk-hear-again-btn" class="btn btn-sm btn-amber">${chapterData.ui.buttons.hearAgain}</button>
          <button type="button" id="ddk-hint-btn" class="btn btn-sm">${chapterData.ui.buttons.hint}</button>
        </div>

        <div id="ddk-quiz-pad-slot"></div>
      </div>
    `;

    const progressEl = bodyEl.querySelector('#ddk-q-progress');
    const scoreEl = bodyEl.querySelector('#ddk-q-score');
    const hintOverlay = bodyEl.querySelector('#ddk-hint-overlay');
    const feedbackEl = bodyEl.querySelector('#ddk-quiz-feedback');
    const thayTipEl = bodyEl.querySelector('#ddk-thay-tip');
    const hearBtn = bodyEl.querySelector('#ddk-hear-again-btn');
    const hintBtn = bodyEl.querySelector('#ddk-hint-btn');
    const rainDropsEl = bodyEl.querySelector('#ddk-rain-drops');
    const padSlot = bodyEl.querySelector('#ddk-quiz-pad-slot');

    const padCtrl = mountReceivePad(padSlot, {
      letters: lessonDef.pool,
      onChar: (chosen, btn) => handleAnswer(chosen, btn),
    });
    activeCleanup.push(() => padCtrl.destroy());

    function playQuestionChar(ch) {
      const code = CHAR_TO_MORSE[ch];
      if (rainDropsEl) rainDropsEl.innerHTML = '';
      playMorse(code, getSpeed(lessonDef), {
        onPulse: (sym) => {
          if (rainDropsEl) {
            const drop = document.createElement('span');
            drop.className = `ddk-rain-drop ${sym === '-' ? 'is-dash' : 'is-dot'}`;
            drop.textContent = sym === '-' ? '−' : '·';
            rainDropsEl.appendChild(drop);
          }
        },
      });
    }

    function askCurrent() {
      if (qIdx >= questions.length) {
        finishQuiz();
        return;
      }
      const ch = questions[qIdx];
      hintLevel = 0;
      awaiting = true;
      padCtrl.setDisabled(false);
      padCtrl.clearHighlights();
      hintOverlay.textContent = '';
      feedbackEl.textContent = isRain
        ? 'Nghe nhịp giọt mưa rồi bấm chữ ngay sau giọt cuối.'
        : 'Lắng nghe và chọn ký tự tương ứng.';
      feedbackEl.className = 'ddk-quiz-feedback';
      progressEl.textContent = `Câu ${qIdx + 1} / ${questions.length}`;
      scoreEl.textContent = `Đúng: ${correctCount}`;
      hintBtn.disabled = false;
      hintBtn.textContent = chapterData.ui.buttons.hint;
      playQuestionChar(ch);
    }

    hearBtn.addEventListener('click', () => {
      if (qIdx < questions.length) playQuestionChar(questions[qIdx]);
    });

    hintBtn.addEventListener('click', () => {
      if (!awaiting || qIdx >= questions.length) return;
      const ch = questions[qIdx];
      const info = chapterData.letters.find((l) => l.ch === ch);
      if (hintLevel === 0) {
        // Gợi ý cấp 1: hiện mờ chấm - gạch trong 2 giây
        hintLevel = 1;
        hintOverlay.textContent = `Gợi ý: ${info.glyph} (${info.read})`;
        if (hintTimer) clearTimeout(hintTimer);
        hintTimer = window.setTimeout(() => {
          hintOverlay.textContent = '';
        }, 2000);
        hintBtn.textContent = lessonDef.pool.length > 2 ? 'Gợi ý (còn 2 đáp án)' : 'Đã dùng gợi ý';
        if (lessonDef.pool.length <= 2) hintBtn.disabled = true;
      } else if (hintLevel === 1 && lessonDef.pool.length > 2) {
        // Gợi ý cấp 2: thu còn 2 đáp án
        hintLevel = 2;
        const decoy = lessonDef.pool.find((c) => c !== ch) || lessonDef.pool[0];
        padCtrl.restrictToPair([ch, decoy]);
        hintBtn.disabled = true;
        hintBtn.textContent = 'Đã thu còn 2 đáp án';
      }
    });

    function handleAnswer(chosen, btn) {
      if (!awaiting || qIdx >= questions.length) return;
      awaiting = false;
      audio.stopAll();
      const target = questions[qIdx];
      const isCorrect = chosen === target;

      recordLetterAttempt(save, target, isCorrect);
      writeCampaignSave(save);

      if (isCorrect) {
        correctCount += 1;
        if (hintLevel === 0) unassistedCorrect += 1;
        consecutiveWrongChar = null;
        consecutiveWrongCount = 0;
        thayTipEl.hidden = true;
        btn.classList.add('is-correct');

        // Hiệu ứng giọt dầu làm ngọn lửa sáng hơn ở S2
        currentLampLevel = Math.min(currentLampMax, currentLampLevel + 1);
        updateLampVisualInDom();

        const msg =
          chapterData.ui.feedbackCorrect[qIdx % chapterData.ui.feedbackCorrect.length];
        feedbackEl.className = 'ddk-quiz-feedback is-correct';
        feedbackEl.textContent = `${msg} (${target})`;

        nextTimer = window.setTimeout(() => {
          qIdx += 1;
          askCurrent();
        }, 700);
      } else {
        btn.classList.add('is-wrong');
        const targetBtn = padCtrl.btnMap.get(target);
        if (targetBtn) targetBtn.classList.add('is-correct');

        if (consecutiveWrongChar === target) {
          consecutiveWrongCount += 1;
        } else {
          consecutiveWrongChar = target;
          consecutiveWrongCount = 1;
        }

        // Sai 3 lần liên tiếp cùng 1 ký tự -> Thầy Sáu hiện ra kèm mẹo nhớ
        if (consecutiveWrongCount >= 3) {
          const info = chapterData.letters.find((l) => l.ch === target);
          thayTipEl.hidden = false;
          thayTipEl.innerHTML = `
            <div class="ddk-say-row">
              ${renderPortraitSvg('thay_sau')}
              <div>
                <div class="ddk-speaker-name">Thầy Sáu nhắc mẹo chữ ${target} (${info.glyph})</div>
                <p>“${info.read} — ${save.ch1.customMnemonics?.[target] || info.mnemonic}.”</p>
              </div>
            </div>
          `;
        }

        const msg = chapterData.ui.feedbackWrong[qIdx % chapterData.ui.feedbackWrong.length];
        const info = chapterData.letters.find((l) => l.ch === target);
        feedbackEl.className = 'ddk-quiz-feedback is-wrong';
        feedbackEl.textContent = `${msg} Đáp án: ${target} (${info.glyph})`;

        // Thầy gõ lại chữ đó một lần
        playQuestionChar(target);

        nextTimer = window.setTimeout(() => {
          qIdx += 1;
          askCurrent();
        }, 1500);
      }
    }

    function finishQuiz() {
      padCtrl.destroy();
      const result = evaluateLessonScore(correctCount, unassistedCorrect, questions.length);
      const key = String(lessonDef.id);
      const prev = save.ch1.lessons[key] || {
        best: 0,
        bestUnassisted: 0,
        attempts: 0,
        passed: false,
      };
      save.ch1.lessons[key] = {
        best: Math.max(prev.best || 0, correctCount),
        bestUnassisted: Math.max(prev.bestUnassisted || 0, unassistedCorrect),
        attempts: (prev.attempts || 0) + 1,
        passed: Boolean(prev.passed || result.passed),
      };
      writeCampaignSave(save);

      const tierLabel = result.perfect
        ? 'Hoàn hảo (100%, không gợi ý)'
        : result.mastered
          ? 'Thành thạo (≥ 90%, không gợi ý)'
          : result.passed
            ? 'Qua bài (≥ 80%)'
            : 'Chưa đạt 80% — thử lại nhé';

      bodyEl.innerHTML = `
        <div class="ddk-paper-box">
          <h3 class="ddk-codex-title">Kết quả Bài ${lessonDef.id}</h3>
          <p class="ddk-narr-text">
            Đúng: <strong>${correctCount}/${questions.length} (${result.percent}%)</strong> · Không gợi ý: <strong>${unassistedCorrect}/${questions.length}</strong><br>
            Đánh giá: <strong>${tierLabel}</strong>
          </p>
          <div class="action-row">
            ${
              result.passed
                ? '<button type="button" id="ddk-lesson-continue" class="btn btn-amber">Đi tiếp →</button>'
                : ''
            }
            <button type="button" id="ddk-lesson-retry" class="btn">Làm lại bài này</button>
          </div>
        </div>
      `;

      const contBtn = bodyEl.querySelector('#ddk-lesson-continue');
      if (contBtn) contBtn.addEventListener('click', advanceBeat);
      bodyEl.querySelector('#ddk-lesson-retry').addEventListener('click', () => {
        runQuizLoop(bodyEl, lessonDef);
      });
    }

    askCurrent();
  }

  // =========================================================================
  // SỰ KIỆN "TỪ ĐẦU TIÊN" MAU (Cảnh 4, sau Bài 5)
  // =========================================================================
  function mountFirstWordEvent(bodyEl, beat) {
    const targetWord = beat.word; // "MAU"
    let typed = '';

    bodyEl.innerHTML = `
      <div class="ddk-play-box">
        <div class="ddk-lesson-head">
          <span class="ddk-lesson-tag">TỪ ĐẦU TIÊN</span>
          <strong>Nghe cả 3 chữ ghép thành từ!</strong>
        </div>
        <div id="ddk-fw-display" class="ddk-word-display">_ _ _</div>
        <p id="ddk-fw-feedback" class="ddk-quiz-feedback">Bấm “Nghe lại” rồi ghép đủ 3 chữ bạn nghe được.</p>
        <div class="action-row" style="justify-content: center; margin-bottom: 12px;">
          <button type="button" id="ddk-fw-play" class="btn btn-sm btn-amber">${chapterData.ui.buttons.hearAgain}</button>
        </div>
        <div id="ddk-fw-pad"></div>
      </div>
    `;

    const displayEl = bodyEl.querySelector('#ddk-fw-display');
    const fbEl = bodyEl.querySelector('#ddk-fw-feedback');
    const { morse } = encodeTextToMorse(targetWord);

    const playWord = () => {
      playMorse(morse, save.settings.slow ? { charWpm: 12, effWpm: 6 } : { charWpm: 18, effWpm: 10 });
    };
    bodyEl.querySelector('#ddk-fw-play').addEventListener('click', playWord);

    const padCtrl = mountReceivePad(bodyEl.querySelector('#ddk-fw-pad'), {
      letters: ['K', 'M', 'R', 'S', 'U', 'A'],
      allowDelete: true,
      onDelete: () => {
        typed = typed.slice(0, -1);
        displayEl.textContent = typed.padEnd(targetWord.length, '_').split('').join(' ');
      },
      onChar: (ch) => {
        if (typed.length >= targetWord.length) return;
        typed += ch;
        displayEl.textContent = typed.padEnd(targetWord.length, '_').split('').join(' ');
        if (typed.length === targetWord.length) {
          if (typed === targetWord) {
            padCtrl.destroy();
            addBadgeIfMissing(save, 'tu_dau_tien');
            writeCampaignSave(save);
            bodyEl.innerHTML = `
              <div class="ddk-paper-box">
                <div class="ddk-word-glow">${targetWord}</div>
                <div class="ddk-say-row" style="margin-top: 10px;">
                  ${renderPortraitSvg('thay_sau')}
                  <div>
                    <div class="ddk-speaker-name">Thầy Sáu gật đầu từ xa</div>
                    <p class="ddk-narr-text">${beat.successText}</p>
                    <p class="helper-note">Mở khóa huy hiệu: <strong>Từ đầu tiên</strong>.</p>
                  </div>
                </div>
                <div class="ddk-beat-footer">
                  <button type="button" id="ddk-next-btn" class="btn btn-amber">Tiếp tục →</button>
                </div>
              </div>
            `;
            bodyEl.querySelector('#ddk-next-btn').addEventListener('click', advanceBeat);
          } else {
            fbEl.className = 'ddk-quiz-feedback is-wrong';
            fbEl.textContent = `Chưa phải "${typed}" — nghe lại 3 chữ nhé!`;
            typed = '';
            displayEl.textContent = '_ _ _';
            playWord();
          }
        }
      },
    });
    activeCleanup.push(() => padCtrl.destroy());
    playWord();
  }

  // =========================================================================
  // SONG ĐẤU VỚI ÚT LỤA (Bài 6 — Cảnh 4)
  // =========================================================================
  function mountDuelLesson(bodyEl, lessonDef, duelConfig) {
    const questions = generateLessonQuestions(lessonDef, save.ch1.errorStats);
    const duel = createDuelState(duelConfig);
    let roundActive = false;
    let utTimer = null;
    let nextTimer = null;
    let unassistedPlayerWins = 0;

    activeCleanup.push(() => {
      if (utTimer) clearTimeout(utTimer);
      if (nextTimer) clearTimeout(nextTimer);
    });

    bodyEl.innerHTML = `
      <div class="ddk-play-box">
        <div class="ddk-lesson-head">
          <span class="ddk-lesson-tag">Bài 6 · Song đấu (Ký tự mới: P ·−−·)</span>
          <span id="ddk-duel-round">Lượt 1 / ${duel.rounds}</span>
        </div>

        <div class="ddk-duel-bars">
          <div class="ddk-duel-row">
            <span>Bạn</span>
            <div class="ddk-duel-track"><div id="ddk-bar-player" class="ddk-duel-fill is-player" style="width: 0%"></div></div>
            <strong id="ddk-score-player">0</strong>
          </div>
          <div class="ddk-duel-row">
            <span>Út Lụa</span>
            <div class="ddk-duel-track"><div id="ddk-bar-ut" class="ddk-duel-fill is-ut" style="width: 0%"></div></div>
            <strong id="ddk-score-ut">0</strong>
          </div>
        </div>

        <p id="ddk-duel-status" class="ddk-quiz-feedback">Bấm “Bắt đầu song đấu” để thi tai với Út Lụa!</p>

        <div class="action-row" style="justify-content: center; margin-bottom: 10px;">
          <button type="button" id="ddk-duel-start" class="btn btn-amber">Bắt đầu song đấu</button>
          <button type="button" id="ddk-duel-hear" class="btn btn-sm" hidden>${chapterData.ui.buttons.hearAgain}</button>
        </div>

        <div id="ddk-duel-pad"></div>
      </div>
    `;

    const roundEl = bodyEl.querySelector('#ddk-duel-round');
    const barPlayer = bodyEl.querySelector('#ddk-bar-player');
    const barUt = bodyEl.querySelector('#ddk-bar-ut');
    const scorePlayerEl = bodyEl.querySelector('#ddk-score-player');
    const scoreUtEl = bodyEl.querySelector('#ddk-score-ut');
    const statusEl = bodyEl.querySelector('#ddk-duel-status');
    const startBtn = bodyEl.querySelector('#ddk-duel-start');
    const hearBtn = bodyEl.querySelector('#ddk-duel-hear');

    const padCtrl = mountReceivePad(bodyEl.querySelector('#ddk-duel-pad'), {
      letters: lessonDef.pool,
      onChar: (ch, btn) => onPlayerPick(ch, btn),
    });
    padCtrl.setDisabled(true);
    activeCleanup.push(() => padCtrl.destroy());

    function updateBars() {
      barPlayer.style.width = `${(duel.playerScore / duel.rounds) * 100}%`;
      barUt.style.width = `${(duel.utScore / duel.rounds) * 100}%`;
      scorePlayerEl.textContent = String(duel.playerScore);
      scoreUtEl.textContent = String(duel.utScore);
    }

    function startRound() {
      if (duel.currentRound >= duel.rounds) {
        finishDuel();
        return;
      }
      const target = questions[duel.currentRound];
      roundActive = true;
      padCtrl.setDisabled(false);
      padCtrl.clearHighlights();
      roundEl.textContent = `Lượt ${duel.currentRound + 1} / ${duel.rounds}`;
      statusEl.className = 'ddk-quiz-feedback';
      statusEl.textContent = 'Nghe nhanh và bấm trước Út Lụa!';

      playMorse(CHAR_TO_MORSE[target], getSpeed(lessonDef), {
        onFinish: () => {
          if (!roundActive) return;
          // Sau khi âm phát xong, Út Lụa bắt đầu phản xạ theo utReactionSec (85% chính xác)
          const reactionMs = Math.round(duel.utReactionSec * 1000);
          utTimer = window.setTimeout(() => {
            if (!roundActive) return;
            const utCorrect = Math.random() < duel.accuracy;
            if (utCorrect) {
              roundActive = false;
              padCtrl.setDisabled(true);
              duel.utScore += 1;
              duel.adjustAfterRound();
              updateBars();
              const taunt = duel.taunts[duel.currentRound % duel.taunts.length] || '';
              statusEl.className = 'ddk-quiz-feedback is-wrong';
              statusEl.textContent = `Út Lụa nhanh hơn! (Đáp án: ${target}) — “${taunt}”`;
              nextTimer = window.setTimeout(() => {
                duel.currentRound += 1;
                startRound();
              }, 1100);
            }
          }, reactionMs);
        },
      });
    }

    function onPlayerPick(ch, btn) {
      if (!roundActive) return;
      roundActive = false;
      if (utTimer) clearTimeout(utTimer);
      audio.stopAll();
      padCtrl.setDisabled(true);

      const target = questions[duel.currentRound];
      const isCorrect = ch === target;
      recordLetterAttempt(save, target, isCorrect);
      writeCampaignSave(save);

      if (isCorrect) {
        btn.classList.add('is-correct');
        duel.playerScore += 1;
        unassistedPlayerWins += 1;
        statusEl.className = 'ddk-quiz-feedback is-correct';
        statusEl.textContent = `Bạn nhanh hơn! Đúng chữ ${target}.`;
      } else {
        btn.classList.add('is-wrong');
        duel.utScore += 1;
        statusEl.className = 'ddk-quiz-feedback is-wrong';
        statusEl.textContent = `Nhầm sang ${ch} (đáp án: ${target}) — Út Lụa ghi điểm!`;
      }

      duel.adjustAfterRound();
      updateBars();

      nextTimer = window.setTimeout(() => {
        duel.currentRound += 1;
        startRound();
      }, 950);
    }

    function finishDuel() {
      padCtrl.destroy();
      const playerWon = duel.didPlayerWin();
      save.ch1.duelOutcome = playerWon ? 'win' : 'lose';

      const prev = save.ch1.lessons['6'] || { best: 0, bestUnassisted: 0, attempts: 0, passed: false };
      save.ch1.lessons['6'] = {
        best: Math.max(prev.best || 0, duel.playerScore),
        bestUnassisted: Math.max(prev.bestUnassisted || 0, unassistedPlayerWins),
        attempts: (prev.attempts || 0) + 1,
        passed: true, // Duel không chặn truyện
      };
      writeCampaignSave(save);
      advanceBeat();
    }

    hearBtn.addEventListener('click', () => {
      if (roundActive) {
        playMorse(CHAR_TO_MORSE[questions[duel.currentRound]], getSpeed(lessonDef));
      }
    });

    startBtn.addEventListener('click', () => {
      startBtn.hidden = true;
      hearBtn.hidden = false;
      startRound();
    });
  }

  // =========================================================================
  // CHUẨN BỊ TRƯỚC GIỜ TRỰC (Cảnh 5: Ôn lại 3 chữ hay nhầm + Tập gõ phím 5 chữ)
  // =========================================================================
  function mountPrepChoice(bodyEl, beat) {
    function renderPrepMenu() {
      const doneReview = Boolean(save.ch1.prepDone?.review);
      const doneKey = Boolean(save.ch1.prepDone?.keypractice);
      const bothDone = doneReview && doneKey;

      bodyEl.innerHTML = `
        <div class="ddk-play-box">
          <div class="ddk-lesson-head">
            <span class="ddk-lesson-tag">CHUẨN BỊ TRƯỚC CA TRỰC</span>
            <strong>Làm đủ cả 2 phần (chọn thứ tự tùy ý)</strong>
          </div>
          <p class="ddk-quiz-feedback">
            ${
              save.ch1.reviewedBeforeBoss
                ? '✓ Đã kích hoạt thưởng: bắt đầu Cảnh 6 với 4 mức đèn!'
                : 'Mẹo: làm “Ôn lại” trước phần tập gõ sẽ được thưởng +1 mức đèn cho Cảnh 6.'
            }
          </p>
          <div class="ddk-choice-list">
            <button type="button" id="ddk-prep-review" class="btn ddk-choice-btn ${doneReview ? 'is-done' : 'btn-amber'}">
              ${doneReview ? '✓ Đã xong: ' : ''}${beat.tasks[0].label}
            </button>
            <button type="button" id="ddk-prep-key" class="btn ddk-choice-btn ${doneKey ? 'is-done' : ''}">
              ${doneKey ? '✓ Đã xong: ' : ''}${beat.tasks[1].label}
            </button>
          </div>
          ${
            bothDone
              ? '<div class="ddk-beat-footer"><button type="button" id="ddk-prep-finish" class="btn btn-amber">Sẵn sàng vào ca trực 3 phút →</button></div>'
              : ''
          }
        </div>
      `;

      bodyEl.querySelector('#ddk-prep-review').addEventListener('click', () => {
        if (!save.ch1.prepDone.keypractice) {
          save.ch1.reviewedBeforeBoss = true;
          writeCampaignSave(save);
        }
        runReviewMiniTask(renderPrepMenu);
      });

      bodyEl.querySelector('#ddk-prep-key').addEventListener('click', () => {
        runKeyPracticeMiniTask(renderPrepMenu);
      });

      const finishBtn = bodyEl.querySelector('#ddk-prep-finish');
      if (finishBtn) finishBtn.addEventListener('click', advanceBeat);
    }

    function runReviewMiniTask(onDone) {
      const confused = getTopConfusedLetters(chapterData, save, 3);
      let idx = 0;
      bodyEl.innerHTML = `
        <div class="ddk-play-box">
          <div class="ddk-lesson-head">
            <span class="ddk-lesson-tag">ÔN LẠI 3 KÝ TỰ HAY NHẦM</span>
            <strong>${confused.join(' · ')}</strong>
          </div>
          <p id="ddk-rev-fb" class="ddk-quiz-feedback">Nghe và chọn đúng ký tự (1 / 3).</p>
          <div class="action-row" style="justify-content: center; margin-bottom: 10px;">
            <button type="button" id="ddk-rev-hear" class="btn btn-sm btn-amber">${chapterData.ui.buttons.hearAgain}</button>
          </div>
          <div id="ddk-rev-pad"></div>
        </div>
      `;
      const fb = bodyEl.querySelector('#ddk-rev-fb');
      const playCur = () =>
        playMorse(CHAR_TO_MORSE[confused[idx]], save.settings.slow ? { charWpm: 12, effWpm: 6 } : { charWpm: 18, effWpm: 12 });

      bodyEl.querySelector('#ddk-rev-hear').addEventListener('click', playCur);

      const padCtrl = mountReceivePad(bodyEl.querySelector('#ddk-rev-pad'), {
        letters: chapterData.letters.map((l) => l.ch),
        onChar: (ch) => {
          if (ch === confused[idx]) {
            idx += 1;
            if (idx >= confused.length) {
              padCtrl.destroy();
              save.ch1.prepDone.review = true;
              writeCampaignSave(save);
              onDone();
            } else {
              fb.className = 'ddk-quiz-feedback is-correct';
              fb.textContent = `Chuẩn! Tiếp câu ${idx + 1} / ${confused.length}.`;
              playCur();
            }
          } else {
            fb.className = 'ddk-quiz-feedback is-wrong';
            fb.textContent = `Chưa phải ${ch}, nghe lại chữ ${idx + 1}/${confused.length} nhé.`;
            playCur();
          }
        },
      });
      activeCleanup.push(() => padCtrl.destroy());
      playCur();
    }

    function runKeyPracticeMiniTask(onDone) {
      const sampleChars = ['T', 'A', 'S', 'U', 'P'];
      let idx = 0;

      bodyEl.innerHTML = `
        <div class="ddk-play-box">
          <div class="ddk-lesson-head">
            <span class="ddk-lesson-tag">TẬP GÕ PHÍM (5 KÝ TỰ MẪU)</span>
            <span id="ddk-kp-step">1 / 5</span>
          </div>
          <div id="ddk-kp-target" class="ddk-word-display"></div>
          <p id="ddk-kp-fb" class="ddk-quiz-feedback">Gõ đúng ký tự trên bằng 2 nút tích/te hoặc 1 phím ma-níp.</p>
          <div id="ddk-kp-send-slot"></div>
        </div>
      `;

      const stepEl = bodyEl.querySelector('#ddk-kp-step');
      const targetEl = bodyEl.querySelector('#ddk-kp-target');
      const fbEl = bodyEl.querySelector('#ddk-kp-fb');

      function showTarget() {
        const ch = sampleChars[idx];
        const info = chapterData.letters.find((l) => l.ch === ch);
        stepEl.textContent = `${idx + 1} / ${sampleChars.length}`;
        targetEl.innerHTML = `${ch} <small>(${info.glyph} · ${info.read})</small>`;
      }

      const sendCtrl = mountSendControl(bodyEl.querySelector('#ddk-kp-send-slot'), {
        inputMode: save.settings.inputMode,
        keyWpm: save.settings.keyWpm,
        uiButtons: chapterData.ui.buttons,
        audio,
        getToneHz: () => save.settings.toneHz,
        getVolume: () => save.settings.volume,
        onModeChange: (m) => {
          save.settings.inputMode = m;
          writeCampaignSave(save);
        },
        onKeyWpmChange: (w) => {
          save.settings.keyWpm = w;
          writeCampaignSave(save);
        },
        onCommitLetter: ({ char }) => {
          if (char === sampleChars[idx]) {
            idx += 1;
            if (idx >= sampleChars.length) {
              sendCtrl.destroy();
              save.ch1.prepDone.keypractice = true;
              writeCampaignSave(save);
              onDone();
            } else {
              fbEl.className = 'ddk-quiz-feedback is-correct';
              fbEl.textContent = `Tốt lắm! Tiếp theo: ${sampleChars[idx]}`;
              showTarget();
            }
          } else {
            fbEl.className = 'ddk-quiz-feedback is-wrong';
            fbEl.textContent = `Vừa gõ ra "${char}", cần gõ "${sampleChars[idx]}". Thử lại nhé!`;
          }
        },
      });
      activeCleanup.push(() => sendCtrl.destroy());
      showTarget();
    }

    renderPrepMenu();
  }

  // =========================================================================
  // CẢNH QUYẾT ĐỊNH S6 — BA PHÚT GIỮ LIÊN LẠC (4 bước, 3/4 mức đèn, không làm lại từ đầu)
  // =========================================================================
  function mountBossStage(bodyEl, bossConfig) {
    const startLamp = save.ch1.reviewedBeforeBoss
      ? bossConfig.lamp.startWithReviewBonus
      : bossConfig.lamp.start;
    currentLampMax = startLamp;
    currentLampLevel = startLamp;
    updateLampVisualInDom();

    let stepIndex = Math.min(bossConfig.steps.length - 1, Math.max(0, save.ch1.bossStepIndex || 0));
    let totalErrorsLost = save.ch1.bossErrorsTotal || 0;
    let freeHintAvailable = false;
    let stepTimerId = null;
    let stepRemainingSec = 0;
    let currentCtrl = null;

    function clearStepTimer() {
      if (stepTimerId !== null) {
        clearInterval(stepTimerId);
        stepTimerId = null;
      }
      if (currentCtrl && currentCtrl.destroy) {
        currentCtrl.destroy();
        currentCtrl = null;
      }
    }
    activeCleanup.push(clearStepTimer);

    function renderStep(useSlowOnce = false) {
      clearStepTimer();
      audio.stopAll();
      const step = bossConfig.steps[stepIndex];
      if (!step) {
        onBossSuccess();
        return;
      }

      save.ch1.bossStepIndex = stepIndex;
      writeCampaignSave(save);

      stepRemainingSec = step.windowSec;
      const expectedClean = step.expect.trim().toUpperCase();
      const expectedNoSpace = expectedClean.replace(/\s+/g, '');
      let enteredChars = [];

      bodyEl.innerHTML = `
        <div class="ddk-play-box ddk-boss-box">
          <div class="ddk-lesson-head">
            <span class="ddk-lesson-tag">Bước ${step.n} / 4 · ${step.mode === 'receive' ? 'NHẬN TIN' : 'GỬI TIN'}</span>
            <span id="ddk-boss-clock" class="ddk-boss-clock">⏱ ${stepRemainingSec}s</span>
          </div>

          <div class="ddk-boss-lamp-bar" aria-live="polite">
            Mức đèn: <strong id="ddk-boss-lamp-num">${currentLampLevel} / ${currentLampMax}</strong>
          </div>

          <p class="ddk-boss-prompt">${step.text || step.prompt}</p>
          ${
            step.mode === 'send'
              ? `<p class="ddk-codex-sub" style="color: #D9C8A0;">Quy ước trạm: SAU = “${bossConfig.conventions.SAU}”, TAP = “${bossConfig.conventions.TAP}”.</p>`
              : ''
          }

          <div id="ddk-boss-slots" class="ddk-boss-slots"></div>
          <p id="ddk-boss-fb" class="ddk-quiz-feedback"></p>

          <div class="action-row" style="justify-content: center; margin-bottom: 10px;">
            ${
              step.mode === 'receive'
                ? `<button type="button" id="ddk-boss-replay" class="btn btn-sm btn-amber">
                     ${chapterData.ui.buttons.hearAgain}${step.replayCostSec ? ` (−${step.replayCostSec}s)` : ''}
                   </button>`
                : ''
            }
            ${
              freeHintAvailable
                ? '<button type="button" id="ddk-boss-free-hint" class="btn btn-sm">Dùng gợi ý miễn phí của Út Lụa</button>'
                : ''
            }
          </div>

          <div id="ddk-boss-input-slot"></div>
        </div>
      `;

      const clockEl = bodyEl.querySelector('#ddk-boss-clock');
      const lampNumEl = bodyEl.querySelector('#ddk-boss-lamp-num');
      const slotsEl = bodyEl.querySelector('#ddk-boss-slots');
      const fbEl = bodyEl.querySelector('#ddk-boss-fb');
      const inputSlot = bodyEl.querySelector('#ddk-boss-input-slot');

      function renderSlots() {
        slotsEl.innerHTML = '';
        let pos = 0;
        for (const ch of expectedClean) {
          if (ch === ' ') {
            const sp = document.createElement('span');
            sp.className = 'ddk-slot-space';
            sp.textContent = '/';
            slotsEl.appendChild(sp);
            continue;
          }
          const box = document.createElement('span');
          box.className = 'ddk-slot-char';
          if (pos < enteredChars.length) {
            box.classList.add('is-filled');
            box.textContent = enteredChars[pos];
          } else if (pos === enteredChars.length) {
            box.classList.add('is-active');
            box.textContent = step.mode === 'send' ? ch : '_';
          } else {
            box.textContent = step.mode === 'send' ? ch : '_';
          }
          slotsEl.appendChild(box);
          pos += 1;
        }
      }

      function applyLampError(reasonMsg) {
        currentLampLevel = Math.max(0, currentLampLevel - bossConfig.lamp.lossPerError);
        totalErrorsLost += 1;
        save.ch1.bossErrorsTotal = totalErrorsLost;
        writeCampaignSave(save);

        lampNumEl.textContent = `${currentLampLevel} / ${currentLampMax}`;
        updateLampVisualInDom();

        if (currentLampLevel <= 0) {
          onBossStepFail();
          return true;
        }
        fbEl.className = 'ddk-quiz-feedback is-wrong';
        fbEl.textContent = reasonMsg;
        return false;
      }

      function handleNextChar(char) {
        const expectedChar = expectedNoSpace[enteredChars.length];
        if (char === expectedChar) {
          enteredChars.push(char);
          renderSlots();
          fbEl.className = 'ddk-quiz-feedback is-correct';
          fbEl.textContent = `Chuẩn chữ ${char}!`;
          if (enteredChars.length >= expectedNoSpace.length) {
            clearStepTimer();
            stepIndex += 1;
            window.setTimeout(() => renderStep(false), 550);
          }
        } else {
          applyLampError(`Sai chữ (nhập ${char}) — ngọn đèn giảm 1 mức!`);
        }
      }

      const playStepReceive = (forceSlow = false) => {
        const { morse } = encodeTextToMorse(expectedClean);
        const spd =
          forceSlow || save.settings.slow
            ? { charWpm: 12, effWpm: 6 }
            : { charWpm: 18, effWpm: 14 };
        if (step.noise === 'thunder') {
          window.setTimeout(() => ambientEngine.playThunderSfx(), 900);
        }
        playMorse(morse, spd, { thunderDuck: step.noise === 'thunder' && !forceSlow });
      };

      const replayBtn = bodyEl.querySelector('#ddk-boss-replay');
      if (replayBtn) {
        replayBtn.addEventListener('click', () => {
          if (step.replayCostSec) {
            stepRemainingSec = Math.max(1, stepRemainingSec - step.replayCostSec);
            clockEl.textContent = `⏱ ${stepRemainingSec}s`;
          }
          playStepReceive(false);
        });
      }

      const hintBtn = bodyEl.querySelector('#ddk-boss-free-hint');
      if (hintBtn) {
        hintBtn.addEventListener('click', () => {
          freeHintAvailable = false;
          hintBtn.hidden = true;
          const nextExpected = expectedNoSpace[enteredChars.length];
          const info = chapterData.letters.find((l) => l.ch === nextExpected);
          fbEl.className = 'ddk-quiz-feedback';
          fbEl.textContent = `Gợi ý của Út Lụa: chữ tiếp theo là ${nextExpected} (${info?.glyph || ''}).`;
        });
      }

      if (step.mode === 'receive') {
        currentCtrl = mountReceivePad(inputSlot, {
          letters: chapterData.letters.map((l) => l.ch),
          onChar: (ch) => handleNextChar(ch),
        });
        playStepReceive(useSlowOnce);
      } else {
        currentCtrl = mountSendControl(inputSlot, {
          inputMode: save.settings.inputMode,
          keyWpm: save.settings.keyWpm,
          uiButtons: chapterData.ui.buttons,
          audio,
          getToneHz: () => save.settings.toneHz,
          getVolume: () => save.settings.volume,
          onModeChange: (m) => {
            save.settings.inputMode = m;
            writeCampaignSave(save);
          },
          onKeyWpmChange: (w) => {
            save.settings.keyWpm = w;
            writeCampaignSave(save);
          },
          onCommitLetter: ({ char }) => handleNextChar(char),
        });
      }

      renderSlots();

      // Đồng hồ đếm ngược cửa sổ từng bước
      stepTimerId = window.setInterval(() => {
        stepRemainingSec -= 1;
        clockEl.textContent = `⏱ ${Math.max(0, stepRemainingSec)}s`;
        if (stepRemainingSec <= 0) {
          clearStepTimer();
          const extinguished = applyLampError('Hết giờ bước này (−1 mức đèn). Phát lại ở chế độ chậm một lần!');
          if (!extinguished) {
            window.setTimeout(() => renderStep(true), 900);
          }
        }
      }, 1000);
    }

    function onBossStepFail() {
      clearStepTimer();
      audio.stopAll();
      ambientEngine.playMatchSfx();
      const failLine = bossConfig.onFail.line;
      const charInfo = chapterData.characters[failLine.who] || { name: failLine.who };

      bodyEl.innerHTML = `
        <div class="ddk-boss-fail-box">
          <div class="ddk-say-row">
            ${renderPortraitSvg(failLine.who)}
            <div>
              <div class="ddk-speaker-name">${charInfo.name}</div>
              <p class="ddk-say-text">“${formatText(failLine.text)}”</p>
              <p class="helper-note" style="color: #E8DCC0;">Đèn sẽ hồi về ${startLamp} mức và bạn có thêm 1 gợi ý miễn phí. Chỉ làm lại Bước ${stepIndex + 1}!</p>
            </div>
          </div>
          <div class="ddk-beat-footer">
            <button type="button" id="ddk-boss-retry-step" class="btn btn-amber">Thắp lại đèn &amp; làm tiếp Bước ${stepIndex + 1}</button>
          </div>
        </div>
      `;

      bodyEl.querySelector('#ddk-boss-retry-step').addEventListener('click', () => {
        currentLampLevel = startLamp;
        freeHintAvailable = true;
        updateLampVisualInDom();
        renderStep(false);
      });
    }

    function onBossSuccess() {
      clearStepTimer();
      save.ch1.bossStepIndex = 0;
      if (totalErrorsLost === 0) {
        addBadgeIfMissing(save, 'binh_tinh');
      }
      writeCampaignSave(save);

      // Hiệu ứng đèn bừng sáng + trạm Sau gõ đáp lại (SAU)
      currentLampLevel = currentLampMax;
      signalLit = true;
      updateLampVisualInDom();
      playMorse('... .- ..-', { charWpm: 18, effWpm: 14 });

      const winLine = bossConfig.onSuccess.line;
      const charInfo = chapterData.characters[winLine.who] || { name: winLine.who };

      bodyEl.innerHTML = `
        <div class="ddk-paper-box">
          <div class="ddk-say-row">
            ${renderPortraitSvg(winLine.who)}
            <div>
              <div class="ddk-speaker-name">${charInfo.name}</div>
              <p class="ddk-say-text">“${formatText(winLine.text)}”</p>
              ${
                totalErrorsLost === 0
                  ? '<p class="helper-note">Mở khóa huy hiệu: <strong>Bình tĩnh</strong> (không mất mức đèn nào)!</p>'
                  : ''
              }
            </div>
          </div>
          <div class="ddk-beat-footer">
            <button type="button" id="ddk-boss-done-btn" class="btn btn-amber">Sang Cảnh 7 →</button>
          </div>
        </div>
      `;

      bodyEl.querySelector('#ddk-boss-done-btn').addEventListener('click', advanceBeat);
    }

    renderStep(false);
  }

  // Khởi chạy ngay cảnh đã lưu
  goToScene(save.ch1.scene || 'S1', save.ch1.beatIndex || 0);

  return {
    jumpToScene(sceneId) {
      goToScene(sceneId, 0);
    },
    destroy() {
      destroyed = true;
      cleanupSubControllers();
      ambientEngine.stopAmbient();
      unsubLamp();
    },
  };
}
