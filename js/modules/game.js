/**
 * Module 4: Trò chơi phản xạ Morse 60 giây.
 * Hai chế độ: "Nhìn mã, đoán ký tự" và "Nghe mã, đoán ký tự".
 * Hỗ trợ đăng nhập Google / Email (Firebase Auth) + Bảng xếp hạng chung & Lịch sử người chơi (Firestore),
 * tự động chuyển sang chế độ lưu cục bộ (nhập tên người chơi) khi chưa cấu hình Firebase.
 */

import {
  clearMyOnlineGameHistory,
  deleteOnlineHistoryEntry,
  fetchOnlineGameHistory,
  fetchOnlineLeaderboard,
  getCurrentUser,
  getUserDisplayName,
  initFirebase,
  isFirebaseConfigured,
  mapAuthErrorToVietnamese,
  onAuthChange,
  recordOnlineGameRun,
  registerWithEmail,
  signInWithEmail,
  signInWithGoogle,
  signOutUser,
} from '../core/firebase.js';
import {
  ALPHANUMERIC_CHARS,
  CHAR_TO_MORSE,
  createMorseVisualElement,
} from '../core/morse.js';
import { registerModule } from '../core/registry.js';
import {
  addLocalGameHistory,
  clearLocalGameHistory,
  deleteLocalGameHistoryEntry,
  getLocalLeaderboard,
  loadGameRecords,
  loadLocalGameHistory,
  loadLocalPlayerName,
  saveGameHighScore,
  saveLocalPlayerName,
} from '../core/storage.js';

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

function formatDateTime(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${dd}/${mm} ${hh}:${mi}`;
}

registerModule({
  id: 'choi-game',
  title: 'Chơi 60 giây',
  order: 40,
  mount(container, context) {
    const useCloud = isFirebaseConfigured();

    let mode = 'visual'; // 'visual' | 'audio'
    let boardTab = 'leaderboard'; // 'leaderboard' | 'history'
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

    let emailAuthMode = 'login'; // 'login' | 'register'
    let awaitingClearConfirm = false;
    let clearConfirmTimer = null;

    container.innerHTML = `
      <div class="panel-header">
        <h2 class="panel-title">Thử thách phản xạ 60 giây</h2>
        <p class="panel-desc">Đúng +10 điểm kèm thưởng chuỗi liên tiếp (+2 mỗi câu, tối đa +20). Sai -5 điểm và mất chuỗi combo.</p>
      </div>

      <section class="card auth-card" aria-labelledby="auth-heading">
        <div class="auth-header-row">
          <div>
            <h3 id="auth-heading" class="card-title" style="margin-bottom: 2px;">Tài khoản &amp; người chơi</h3>
            <p id="auth-status-text" class="helper-note" style="margin-top: 0;"></p>
          </div>
          <div id="auth-actions" class="auth-actions"></div>
        </div>

        <div id="local-name-box" class="local-name-box" hidden>
          <label class="field-label" for="local-player-name" style="margin-bottom: 4px;">Tên hiển thị trên bảng xếp hạng máy này</label>
          <div class="local-name-row">
            <input
              type="text"
              id="local-player-name"
              class="inline-text-input"
              maxlength="40"
              placeholder="Ví dụ: Nam, Lan, Đội 1..."
            >
          </div>
        </div>

        <form id="email-auth-form" class="email-auth-form" hidden>
          <div class="email-mode-tabs">
            <button type="button" id="email-tab-login" class="btn btn-sm" aria-pressed="true">Đăng nhập Email</button>
            <button type="button" id="email-tab-register" class="btn btn-sm" aria-pressed="false">Đăng ký tài khoản mới</button>
          </div>

          <div id="email-name-group" class="form-field" hidden>
            <label class="field-label" for="auth-display-name">Tên hiển thị trên bảng xếp hạng</label>
            <input type="text" id="auth-display-name" class="inline-text-input" maxlength="40" placeholder="Ví dụ: Minh Khôi">
          </div>

          <div class="form-grid-2">
            <div class="form-field">
              <label class="field-label" for="auth-email">Email</label>
              <input type="email" id="auth-email" class="inline-text-input" autocomplete="email" required placeholder="ban@example.com">
            </div>
            <div class="form-field">
              <label class="field-label" for="auth-password">Mật khẩu (tối thiểu 6 ký tự)</label>
              <input type="password" id="auth-password" class="inline-text-input" autocomplete="current-password" minlength="6" required placeholder="••••••">
            </div>
          </div>

          <div class="action-row" style="margin-top: 8px;">
            <button type="submit" id="email-submit-btn" class="btn btn-primary btn-sm">Đăng nhập</button>
            <button type="button" id="email-cancel-btn" class="btn btn-sm">Đóng</button>
          </div>
          <p id="auth-error-msg" class="auth-error-msg" role="alert" hidden></p>
        </form>
      </section>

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

      <section class="card" aria-labelledby="board-heading">
        <div class="board-header">
          <div>
            <h3 id="board-heading" class="card-title" style="margin-bottom: 2px;">Bảng xếp hạng &amp; lịch sử</h3>
            <p id="board-subtitle" class="helper-note" style="margin-top: 0;"></p>
          </div>
          <div class="board-header-actions">
            <button type="button" id="board-refresh-btn" class="btn btn-sm">Làm mới</button>
            <button type="button" id="board-clear-history-btn" class="btn btn-sm btn-danger-outline" hidden>Xóa lịch sử</button>
          </div>
        </div>

        <div class="ref-view-switch" role="group" aria-label="Chuyển giữa bảng xếp hạng và lịch sử">
          <button type="button" id="board-tab-lb" class="ref-view-btn" aria-pressed="true">
            Bảng xếp hạng
          </button>
          <button type="button" id="board-tab-history" class="ref-view-btn" aria-pressed="false">
            Lịch sử ván đấu
          </button>
        </div>

        <div id="board-content" class="board-content"></div>
      </section>
    `;

    // DOM refs: Auth
    const authStatusText = container.querySelector('#auth-status-text');
    const authActions = container.querySelector('#auth-actions');
    const localNameBox = container.querySelector('#local-name-box');
    const localNameInput = container.querySelector('#local-player-name');
    const emailAuthForm = container.querySelector('#email-auth-form');
    const emailTabLogin = container.querySelector('#email-tab-login');
    const emailTabRegister = container.querySelector('#email-tab-register');
    const emailNameGroup = container.querySelector('#email-name-group');
    const authDisplayNameInput = container.querySelector('#auth-display-name');
    const authEmailInput = container.querySelector('#auth-email');
    const authPasswordInput = container.querySelector('#auth-password');
    const emailSubmitBtn = container.querySelector('#email-submit-btn');
    const emailCancelBtn = container.querySelector('#email-cancel-btn');
    const authErrorMsg = container.querySelector('#auth-error-msg');

    // DOM refs: Game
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

    // DOM refs: Leaderboard & History
    const boardSubtitle = container.querySelector('#board-subtitle');
    const boardRefreshBtn = container.querySelector('#board-refresh-btn');
    const boardClearHistoryBtn = container.querySelector('#board-clear-history-btn');
    const boardTabLb = container.querySelector('#board-tab-lb');
    const boardTabHistory = container.querySelector('#board-tab-history');
    const boardContent = container.querySelector('#board-content');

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

    // --- Quản lý Auth / Tên người chơi ---
    localNameInput.value = loadLocalPlayerName();
    localNameInput.addEventListener('input', () => {
      saveLocalPlayerName(localNameInput.value);
    });

    function showAuthError(msg) {
      if (!msg) {
        authErrorMsg.hidden = true;
        authErrorMsg.textContent = '';
        return;
      }
      authErrorMsg.hidden = false;
      authErrorMsg.textContent = msg;
    }

    function setEmailFormMode(nextMode) {
      emailAuthMode = nextMode;
      emailTabLogin.setAttribute('aria-pressed', nextMode === 'login' ? 'true' : 'false');
      emailTabRegister.setAttribute('aria-pressed', nextMode === 'register' ? 'true' : 'false');
      emailNameGroup.hidden = nextMode !== 'register';
      authDisplayNameInput.required = nextMode === 'register';
      emailSubmitBtn.textContent = nextMode === 'register' ? 'Tạo tài khoản' : 'Đăng nhập';
      authPasswordInput.autocomplete = nextMode === 'register' ? 'new-password' : 'current-password';
      showAuthError('');
    }

    emailTabLogin.addEventListener('click', () => setEmailFormMode('login'));
    emailTabRegister.addEventListener('click', () => setEmailFormMode('register'));
    emailCancelBtn.addEventListener('click', () => {
      emailAuthForm.hidden = true;
      showAuthError('');
    });

    emailAuthForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      showAuthError('');
      emailSubmitBtn.disabled = true;
      try {
        if (emailAuthMode === 'register') {
          await registerWithEmail(
            authDisplayNameInput.value,
            authEmailInput.value,
            authPasswordInput.value
          );
        } else {
          await signInWithEmail(authEmailInput.value, authPasswordInput.value);
        }
        emailAuthForm.hidden = true;
        authPasswordInput.value = '';
        await refreshBoard();
      } catch (err) {
        showAuthError(mapAuthErrorToVietnamese(err));
      } finally {
        emailSubmitBtn.disabled = false;
      }
    });

    function renderAuthSection(user) {
      authActions.innerHTML = '';

      if (!useCloud) {
        localNameBox.hidden = false;
        emailAuthForm.hidden = true;
        authStatusText.textContent =
          'Đang dùng bảng xếp hạng cục bộ trên máy này. Điền cấu hình tại js/core/firebase-config.js để bật đăng nhập Google/Email & đua điểm nhiều điện thoại.';
        return;
      }

      localNameBox.hidden = true;

      if (user) {
        emailAuthForm.hidden = true;
        const name = getUserDisplayName(user);
        const emailSuffix = user.email ? ` (${user.email})` : '';
        authStatusText.textContent = `Đang đăng nhập: ${name}${emailSuffix} — điểm sẽ tự động gửi lên bảng xếp hạng chung.`;

        const logoutBtn = document.createElement('button');
        logoutBtn.type = 'button';
        logoutBtn.className = 'btn btn-sm';
        logoutBtn.textContent = 'Đăng xuất';
        logoutBtn.addEventListener('click', async () => {
          await signOutUser();
          await refreshBoard();
        });
        authActions.appendChild(logoutBtn);
      } else {
        authStatusText.textContent =
          'Đăng nhập bằng Google hoặc Email để lưu điểm và lịch sử lên bảng xếp hạng chung nhiều thiết bị.';

        const googleBtn = document.createElement('button');
        googleBtn.type = 'button';
        googleBtn.className = 'btn btn-sm btn-amber';
        googleBtn.textContent = 'Đăng nhập Google';
        googleBtn.addEventListener('click', async () => {
          showAuthError('');
          googleBtn.disabled = true;
          try {
            await signInWithGoogle();
            await refreshBoard();
          } catch (err) {
            emailAuthForm.hidden = false;
            showAuthError(mapAuthErrorToVietnamese(err));
          } finally {
            googleBtn.disabled = false;
          }
        });

        const emailBtn = document.createElement('button');
        emailBtn.type = 'button';
        emailBtn.className = 'btn btn-sm btn-primary';
        emailBtn.textContent = 'Dùng Email';
        emailBtn.addEventListener('click', () => {
          emailAuthForm.hidden = !emailAuthForm.hidden;
          showAuthError('');
        });

        authActions.appendChild(googleBtn);
        authActions.appendChild(emailBtn);
      }
    }

    if (useCloud) {
      initFirebase().then(() => {
        onAuthChange((user) => {
          renderAuthSection(user);
          refreshBoard();
        });
      });
    }
    renderAuthSection(getCurrentUser());

    // --- Bảng xếp hạng & Lịch sử ván đấu ---
    function resetClearConfirm() {
      awaitingClearConfirm = false;
      if (clearConfirmTimer !== null) {
        clearTimeout(clearConfirmTimer);
        clearConfirmTimer = null;
      }
      boardClearHistoryBtn.textContent = useCloud ? 'Xóa lịch sử của tôi' : 'Xóa lịch sử';
      boardClearHistoryBtn.classList.remove('is-confirming');
    }

    function setBoardTab(nextTab) {
      if (boardTab === nextTab) return;
      boardTab = nextTab;
      boardTabLb.setAttribute('aria-pressed', boardTab === 'leaderboard' ? 'true' : 'false');
      boardTabHistory.setAttribute('aria-pressed', boardTab === 'history' ? 'true' : 'false');
      resetClearConfirm();
      refreshBoard();
    }

    boardTabLb.addEventListener('click', () => setBoardTab('leaderboard'));
    boardTabHistory.addEventListener('click', () => setBoardTab('history'));
    boardRefreshBtn.addEventListener('click', () => refreshBoard());

    boardClearHistoryBtn.addEventListener('click', async () => {
      if (!awaitingClearConfirm) {
        awaitingClearConfirm = true;
        boardClearHistoryBtn.textContent = 'Bấm lần nữa để xóa';
        boardClearHistoryBtn.classList.add('is-confirming');
        clearConfirmTimer = window.setTimeout(resetClearConfirm, 4000);
        return;
      }

      boardClearHistoryBtn.disabled = true;
      try {
        if (useCloud) {
          await clearMyOnlineGameHistory();
        } else {
          clearLocalGameHistory();
        }
      } finally {
        boardClearHistoryBtn.disabled = false;
        resetClearConfirm();
        await refreshBoard();
      }
    });

    async function refreshBoard() {
      const modeLabel = mode === 'audio' ? 'Nghe mã' : 'Nhìn mã';
      const user = getCurrentUser();

      if (boardTab === 'leaderboard') {
        boardClearHistoryBtn.hidden = true;
        boardSubtitle.textContent = useCloud
          ? `Top điểm cao trực tuyến — chế độ ${modeLabel}.`
          : `Top điểm cao trên máy này — chế độ ${modeLabel}.`;

        boardContent.innerHTML = '<p class="helper-note">Đang tải bảng xếp hạng...</p>';
        try {
          const rows = useCloud
            ? await fetchOnlineLeaderboard(mode, 20)
            : getLocalLeaderboard(mode);

          boardContent.innerHTML = '';
          if (rows.length === 0) {
            boardContent.innerHTML = `<p class="helper-note">Chưa có ai lập điểm ở chế độ <strong>${modeLabel}</strong>. Hãy chơi ván 60 giây đầu tiên!</p>`;
            return;
          }

          const list = document.createElement('div');
          list.className = 'leaderboard-list';
          rows.forEach((entry, idx) => {
            const rank = idx + 1;
            const isMe = useCloud && user && entry.uid === user.uid;
            const item = document.createElement('div');
            item.className = `lb-row${rank <= 3 ? ' is-top3' : ''}${isMe ? ' is-me' : ''}`;

            const rankEl = document.createElement('span');
            rankEl.className = 'lb-rank';
            rankEl.textContent = `#${rank}`;

            const infoEl = document.createElement('div');
            infoEl.className = 'lb-info';
            const nameEl = document.createElement('div');
            nameEl.className = 'lb-name';
            nameEl.textContent = isMe ? `${entry.displayName} (Bạn)` : entry.displayName;

            const subEl = document.createElement('div');
            subEl.className = 'lb-sub';
            subEl.textContent = `Combo cao nhất: ${entry.maxCombo} · Đúng ${entry.correctCount} / Sai ${entry.wrongCount}`;

            infoEl.appendChild(nameEl);
            infoEl.appendChild(subEl);

            const scoreEl = document.createElement('span');
            scoreEl.className = 'lb-score';
            scoreEl.textContent = `${entry.score} đ`;

            item.appendChild(rankEl);
            item.appendChild(infoEl);
            item.appendChild(scoreEl);
            list.appendChild(item);
          });
          boardContent.appendChild(list);
        } catch {
          boardContent.innerHTML =
            '<p class="helper-note">Chưa thể tải bảng xếp hạng trực tuyến. Kiểm tra kết nối mạng hoặc quy tắc Firestore.</p>';
        }
      } else {
        boardSubtitle.textContent = useCloud
          ? 'Các ván 60 giây gần nhất của tất cả người chơi.'
          : 'Lịch sử các ván 60 giây đã chơi trên thiết bị này.';

        boardContent.innerHTML = '<p class="helper-note">Đang tải lịch sử...</p>';
        try {
          const items = useCloud ? await fetchOnlineGameHistory(30) : loadLocalGameHistory();

          const canClearAny = useCloud
            ? Boolean(user && items.some((it) => it.uid === user.uid))
            : items.length > 0;
          boardClearHistoryBtn.hidden = !canClearAny;
          if (!awaitingClearConfirm) {
            boardClearHistoryBtn.textContent = useCloud ? 'Xóa lịch sử của tôi' : 'Xóa lịch sử';
          }

          boardContent.innerHTML = '';
          if (items.length === 0) {
            boardContent.innerHTML =
              '<p class="helper-note">Chưa có lịch sử ván đấu nào. Hoàn thành 1 ván 60 giây để ghi nhận.</p>';
            return;
          }

          const list = document.createElement('div');
          list.className = 'history-list';

          for (const item of items) {
            const row = document.createElement('div');
            row.className = 'history-item';

            const info = document.createElement('div');
            info.className = 'history-item-info';

            const title = document.createElement('div');
            title.className = 'lb-name';
            const modeTag = item.mode === 'audio' ? 'Nghe mã' : 'Nhìn mã';
            title.textContent = `${item.displayName} — ${item.score} điểm (${modeTag})`;

            const meta = document.createElement('div');
            meta.className = 'history-item-meta';
            meta.textContent = `Đúng ${item.correctCount} · Sai ${item.wrongCount} · Combo ${item.maxCombo} · ${formatDateTime(item.playedAt)}`;

            info.appendChild(title);
            info.appendChild(meta);
            row.appendChild(info);

            const canDeleteRow = !useCloud || (user && item.uid === user.uid);
            if (canDeleteRow) {
              const delBtn = document.createElement('button');
              delBtn.type = 'button';
              delBtn.className = 'btn btn-sm btn-danger-outline';
              delBtn.textContent = 'Xóa';
              delBtn.addEventListener('click', async () => {
                if (useCloud) {
                  await deleteOnlineHistoryEntry(item.id);
                } else {
                  deleteLocalGameHistoryEntry(item.id);
                }
                await refreshBoard();
              });
              row.appendChild(delBtn);
            }

            list.appendChild(row);
          }

          boardContent.appendChild(list);
        } catch {
          boardContent.innerHTML =
            '<p class="helper-note">Chưa thể tải lịch sử trực tuyến. Kiểm tra kết nối mạng hoặc quy tắc Firestore.</p>';
        }
      }
    }

    // --- Logic Game 60 giây ---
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
      refreshBoard();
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

    async function finishGame(completedFullTime) {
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
      const isNewLocalRecord = completedFullTime && score > 0 && saveGameHighScore(mode, score);

      updateHud(0);
      feedbackLine.textContent = '';
      feedbackLine.className = 'game-feedback-line';

      promptBox.innerHTML = '';
      if (isNewLocalRecord) {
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

      // Ghi nhận vào bảng xếp hạng & lịch sử khi hoàn thành trọn 60 giây (hoặc có điểm > 0)
      if (completedFullTime) {
        const runData = { mode, score, maxCombo, correctCount, wrongCount };
        const syncNote = document.createElement('div');
        syncNote.className = 'helper-note';

        if (useCloud) {
          if (getCurrentUser()) {
            syncNote.textContent = 'Đang lưu điểm lên bảng xếp hạng chung...';
            promptBox.appendChild(syncNote);
            try {
              await recordOnlineGameRun(runData);
              syncNote.textContent = 'Đã lưu kết quả lên bảng xếp hạng chung!';
              await refreshBoard();
            } catch {
              syncNote.textContent = 'Không lưu được lên máy chủ (kiểm tra mạng hoặc đăng nhập lại).';
            }
          } else {
            syncNote.textContent = 'Hãy đăng nhập ở khung trên để gửi điểm lên bảng xếp hạng chung.';
            promptBox.appendChild(syncNote);
          }
        } else {
          const localName = saveLocalPlayerName(localNameInput.value) || 'Người chơi';
          addLocalGameHistory({ displayName: localName, ...runData });
          syncNote.textContent = `Đã lưu vào lịch sử & bảng xếp hạng dưới tên "${localName}".`;
          promptBox.appendChild(syncNote);
          await refreshBoard();
        }
      }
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
    refreshBoard();

    return {
      onActivate() {
        isTabActive = true;
        updateHud(isRunning ? Math.ceil((endTimeMs - performance.now()) / 1000) : GAME_DURATION_SEC);
        refreshBoard();
      },
      onDeactivate() {
        isTabActive = false;
        resetClearConfirm();
        if (isRunning) {
          finishGame(false);
        }
      },
    };
  },
});
