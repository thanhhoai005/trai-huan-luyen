/**
 * Bộ tạo âm nền (gió, mưa, côn trùng, sấm) và hiệu ứng (đóng dấu cạch, giọt dầu, que diêm)
 * thuần Web Audio API — nhẹ, không cần tệp MP3.
 * Âm nền luôn nhỏ hơn tín hiệu Morse ít nhất ~12 dB và tự tạm dừng khi ẩn tab.
 */

import { audioEngine } from '../core/audio.js';

class CampaignAmbientEngine {
  constructor() {
    this.enabled = true;
    this.volume = 0.7;
    this.activeSource = null;
    this.activeGain = null;
    this.currentPreset = null;
  }

  configure({ enabled, volume }) {
    if (enabled !== undefined) this.enabled = Boolean(enabled);
    if (volume !== undefined) this.volume = Math.min(1, Math.max(0, Number(volume) || 0));

    if (!this.enabled || this.volume <= 0) {
      this.stopAmbient();
    } else if (this.activeGain && audioEngine.ctx) {
      // Giữ âm nền nhỏ hơn tín hiệu chính (~0.25) ít nhất 12 dB (<= ~0.045)
      const target = this.getAmbientGainForPreset(this.currentPreset);
      this.activeGain.gain.setTargetAtTime(target, audioEngine.ctx.currentTime, 0.15);
    }
  }

  getAmbientGainForPreset(preset) {
    const base = preset === 'rain_heavy' ? 0.042 : preset === 'rain' ? 0.032 : 0.018;
    return base * this.volume;
  }

  startAmbient(presetList = []) {
    this.stopAmbient();
    if (!this.enabled || this.volume <= 0 || !presetList || presetList.length === 0) return;

    const ctx = audioEngine.ensureContext();
    if (!ctx) return;

    const preset = presetList.includes('mua_to')
      ? 'rain_heavy'
      : presetList.includes('mua_la_chuoi')
        ? 'rain'
        : 'breeze';
    this.currentPreset = preset;

    // Tạo buffer nhiễu mềm 2 giây lặp lại rồi lọc thông dải theo cảnh
    const length = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      // Lọc nâu nhẹ để tiếng mưa/gió êm tai, không chói
      data[i] = (lastOut + 0.04 * white) / 1.04;
      lastOut = data[i];
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = preset === 'breeze' ? 'lowpass' : 'bandpass';
    filter.frequency.value = preset === 'rain_heavy' ? 900 : preset === 'rain' ? 1200 : 380;
    filter.Q.value = preset === 'breeze' ? 0.7 : 0.9;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(this.getAmbientGainForPreset(preset), ctx.currentTime + 0.4);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start();

    this.activeSource = src;
    this.activeGain = gain;
  }

  stopAmbient() {
    if (this.activeSource) {
      try {
        this.activeSource.stop();
      } catch {
        // Bỏ qua
      }
      this.activeSource = null;
    }
    this.activeGain = null;
    this.currentPreset = null;
  }

  /**
   * Hiệu ứng tiếng đóng dấu "cạch" (S7)
   */
  playStampSfx() {
    const ctx = audioEngine.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(165, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.09);
    gain.gain.setValueAtTime(0.28 * this.volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  /**
   * Hiệu ứng tiếng sấm rền xa (S6 bước 3)
   */
  playThunderSfx() {
    if (!this.enabled) return;
    const ctx = audioEngine.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const dur = 1.1;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    const ch = buf.getChannelData(0);
    let prev = 0;
    for (let i = 0; i < ch.length; i++) {
      prev = (prev + 0.08 * (Math.random() * 2 - 1)) / 1.08;
      ch[i] = prev;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 180;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14 * this.volume, now + 0.12);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
  }

  /**
   * Hiệu ứng que diêm xòe nhẹ khi Út Lụa thắp lại đèn (S6 fail)
   */
  playMatchSfx() {
    const ctx = audioEngine.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const dur = 0.28;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < ch.length; i++) {
      ch[i] = (Math.random() * 2 - 1) * (1 - i / ch.length);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 1800;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.08 * this.volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
  }
}

export const ambientEngine = new CampaignAmbientEngine();

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      ambientEngine.stopAmbient();
    }
  });
}
