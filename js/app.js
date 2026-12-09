/**
 * Điểm khởi chạy ứng dụng: gắn kết cài đặt chung, đèn tín hiệu và điều phối các tab module.
 */

import { audioEngine } from './core/audio.js';
import { getUnitMs } from './core/morse.js';
import { getRegisteredModules } from './core/registry.js';
import { loadSettings, saveSettings } from './core/storage.js';
import './modules/index.js';

function initApp() {
  let settings = loadSettings();
  audioEngine.configure(settings);

  const wpmSlider = document.getElementById('wpm-slider');
  const wpmValue = document.getElementById('wpm-value');
  const freqSlider = document.getElementById('freq-slider');
  const freqValue = document.getElementById('freq-value');
  const unitReadout = document.getElementById('unit-readout');
  const signalLamp = document.getElementById('signal-lamp');
  const testStopBtn = document.getElementById('test-stop-btn');
  const tabsContainer = document.getElementById('module-tabs');
  const panelsContainer = document.getElementById('module-panels');

  const settingsListeners = new Set();

  function updateSettingsUI() {
    wpmSlider.value = String(settings.wpm);
    wpmValue.textContent = `${settings.wpm} từ/phút`;
    freqSlider.value = String(settings.frequency);
    freqValue.textContent = `${settings.frequency} Hz`;
    unitReadout.textContent = `1 chấm = ${Math.round(getUnitMs(settings.wpm))} ms`;
  }

  function applyNewSettings(partial) {
    settings = saveSettings({ ...settings, ...partial });
    audioEngine.configure(settings);
    updateSettingsUI();
    for (const listener of settingsListeners) {
      listener(settings);
    }
  }

  wpmSlider.addEventListener('input', () => {
    applyNewSettings({ wpm: Number(wpmSlider.value) });
  });

  freqSlider.addEventListener('input', () => {
    applyNewSettings({ frequency: Number(freqSlider.value) });
  });

  // Đèn tín hiệu nhấp nháy đồng bộ với âm thanh và phím gõ
  audioEngine.onLampChange((isLit) => {
    signalLamp.classList.toggle('is-lit', isLit);
  });

  audioEngine.onPlaybackStateChange((isPlaying) => {
    testStopBtn.classList.toggle('is-playing', isPlaying);
    testStopBtn.textContent = isPlaying ? 'Dừng âm' : 'Nghe thử';
  });

  testStopBtn.addEventListener('click', () => {
    if (audioEngine.isSequencePlaying) {
      audioEngine.stopAll();
    } else {
      // Phát tín hiệu mẫu "VVV" hoặc "SOS" ngắn để người dùng cảm nhận tốc độ và cao độ
      audioEngine.playMorseString('... --- ...');
    }
  });

  updateSettingsUI();

  // Khởi tạo hệ thống tab động từ danh sách module đã đăng ký
  const registeredModules = getRegisteredModules();
  const mountedInstances = new Map();
  const tabButtons = new Map();
  const panelElements = new Map();
  let activeModuleId = null;

  const appContext = {
    audio: audioEngine,
    getSettings: () => ({ ...settings }),
    onSettingsChange: (fn) => {
      settingsListeners.add(fn);
      return () => settingsListeners.delete(fn);
    },
    isModuleActive: (id) => activeModuleId === id,
  };

  for (const mod of registeredModules) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = `tab-${mod.id}`;
    btn.className = 'tab-btn';
    btn.setAttribute('role', 'tab');
    btn.setAttribute('aria-selected', 'false');
    btn.setAttribute('aria-controls', `panel-${mod.id}`);
    btn.tabIndex = -1;

    const titleSpan = document.createElement('span');
    titleSpan.textContent = mod.title;
    btn.appendChild(titleSpan);

    if (mod.badge) {
      const badgeSpan = document.createElement('span');
      badgeSpan.className = 'tab-badge';
      badgeSpan.textContent = mod.badge;
      btn.appendChild(badgeSpan);
    }

    if (mod.disabled) {
      btn.disabled = true;
      btn.setAttribute('aria-disabled', 'true');
      btn.title = `${mod.title} (${mod.badge || 'Sắp có'})`;
    } else {
      btn.addEventListener('click', () => activateModule(mod.id, true));
    }

    tabsContainer.appendChild(btn);
    tabButtons.set(mod.id, btn);

    const panel = document.createElement('section');
    panel.id = `panel-${mod.id}`;
    panel.className = 'module-panel';
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', `tab-${mod.id}`);
    panel.hidden = true;

    panelsContainer.appendChild(panel);
    panelElements.set(mod.id, panel);
  }

  // Điều hướng bàn phím Mũi tên Trái / Phải / Home / End trên thanh tab
  tabsContainer.addEventListener('keydown', (event) => {
    const enabledMods = registeredModules.filter((m) => !m.disabled);
    if (enabledMods.length === 0) return;

    const currentIndex = enabledMods.findIndex(
      (m) => tabButtons.get(m.id) === document.activeElement
    );
    if (currentIndex === -1) return;

    let nextIndex = -1;
    if (event.key === 'ArrowRight') {
      nextIndex = (currentIndex + 1) % enabledMods.length;
    } else if (event.key === 'ArrowLeft') {
      nextIndex = (currentIndex - 1 + enabledMods.length) % enabledMods.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = enabledMods.length - 1;
    }

    if (nextIndex !== -1) {
      event.preventDefault();
      const targetMod = enabledMods[nextIndex];
      const targetBtn = tabButtons.get(targetMod.id);
      targetBtn.focus();
      activateModule(targetMod.id, true);
    }
  });

  function activateModule(moduleId, updateHash = false) {
    const targetMod = registeredModules.find((m) => m.id === moduleId && !m.disabled);
    if (!targetMod || activeModuleId === targetMod.id) return;

    // Dừng âm thanh ngay lập tức khi đổi tab
    audioEngine.stopAll();

    if (activeModuleId && mountedInstances.has(activeModuleId)) {
      const prevInstance = mountedInstances.get(activeModuleId);
      if (prevInstance && typeof prevInstance.onDeactivate === 'function') {
        prevInstance.onDeactivate();
      }
    }

    for (const [id, btn] of tabButtons.entries()) {
      const isSelected = id === targetMod.id;
      btn.setAttribute('aria-selected', isSelected ? 'true' : 'false');
      if (!btn.disabled) {
        btn.tabIndex = isSelected ? 0 : -1;
      }
    }

    for (const [id, panel] of panelElements.entries()) {
      panel.hidden = id !== targetMod.id;
    }

    activeModuleId = targetMod.id;

    // Khởi tạo giao diện module lần đầu mở tab (lazy mount)
    if (!mountedInstances.has(targetMod.id)) {
      const panel = panelElements.get(targetMod.id);
      const lifecycle = targetMod.mount(panel, appContext) || {};
      mountedInstances.set(targetMod.id, lifecycle);
    }

    const currentInstance = mountedInstances.get(targetMod.id);
    if (currentInstance && typeof currentInstance.onActivate === 'function') {
      currentInstance.onActivate();
    }

    if (updateHash) {
      try {
        history.replaceState(null, '', `#${targetMod.id}`);
      } catch {
        // Bỏ qua trên môi trường file:// hạn chế replaceState
      }
    }
  }

  // Chọn tab ban đầu theo hash URL hoặc tab khả dụng đầu tiên
  const initialHash = window.location.hash.replace(/^#/, '');
  const firstEnabled = registeredModules.find((m) => !m.disabled);
  const initialTarget =
    registeredModules.find((m) => m.id === initialHash && !m.disabled) || firstEnabled;

  if (initialTarget) {
    activateModule(initialTarget.id, false);
  }

  window.__MORSE_APP_READY__ = true;
}

initApp();
