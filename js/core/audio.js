/**
 * Bộ phát âm thanh Morse bằng Web Audio API (OscillatorNode + GainNode).
 * Đồng bộ chính xác với đèn tín hiệu trên giao diện và hỗ trợ dừng tức thì.
 */

import { CHAR_TO_MORSE, buildMorseTimeline, getUnitSeconds } from './morse.js';

const RAMP_SECONDS = 0.005; // Làm mềm biên âm 5ms để tránh tiếng "tách" ở loa
const PEAK_GAIN = 0.25;

class MorseAudioEngine {
  constructor() {
    this.ctx = null;
    this.wpm = 12;
    this.frequency = 600;

    // Trạng thái phát chuỗi tự động
    this.activeOsc = null;
    this.activeGain = null;
    this.rafId = null;
    this.endTimeoutId = null;
    this.activeIntervals = []; // [{ start, end }] tính theo ctx.currentTime
    this.onFinishCallback = null;

    // Trạng thái gõ phím thủ công (giữ liên tục)
    this.manualOsc = null;
    this.manualGain = null;
    this.isManualPlaying = false;

    // Trạng thái đèn tín hiệu
    this.lampLit = false;
    this.lampListeners = new Set();
    this.playbackListeners = new Set();
  }

  configure({ wpm, frequency }) {
    if (wpm !== undefined) {
      this.wpm = Math.min(30, Math.max(5, Number(wpm) || 12));
    }
    if (frequency !== undefined) {
      this.frequency = Math.min(900, Math.max(400, Number(frequency) || 600));
      if (this.manualOsc && this.ctx) {
        this.manualOsc.frequency.setValueAtTime(this.frequency, this.ctx.currentTime);
      }
    }
  }

  onLampChange(listener) {
    this.lampListeners.add(listener);
    return () => this.lampListeners.delete(listener);
  }

  onPlaybackStateChange(listener) {
    this.playbackListeners.add(listener);
    return () => this.playbackListeners.delete(listener);
  }

  setLamp(isLit) {
    if (this.lampLit === isLit) return;
    this.lampLit = isLit;
    for (const fn of this.lampListeners) {
      fn(isLit);
    }
  }

  notifyPlaybackState(isPlaying) {
    for (const fn of this.playbackListeners) {
      fn(isPlaying);
    }
  }

  /**
   * Khởi tạo hoặc đánh thức AudioContext (phải gọi từ sự kiện thao tác người dùng).
   */
  ensureContext() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  /**
   * Dừng ngay mọi âm thanh đang phát hoặc đã lên lịch (khi đổi tab hoặc phát âm mới).
   */
  stopAll() {
    this.stopSequence(false);
    this.stopManualTone();
    this.setLamp(false);
  }

  stopSequence(completedNaturally = false) {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.endTimeoutId !== null) {
      clearTimeout(this.endTimeoutId);
      this.endTimeoutId = null;
    }
    this.activeIntervals = [];

    if (this.activeGain && this.ctx) {
      try {
        const now = this.ctx.currentTime;
        this.activeGain.gain.cancelScheduledValues(now);
        this.activeGain.gain.setValueAtTime(this.activeGain.gain.value, now);
        this.activeGain.gain.linearRampToValueAtTime(0, now + RAMP_SECONDS);
      } catch {
        // Bỏ qua nếu node đã kết thúc
      }
    }

    if (this.activeOsc && this.ctx) {
      const oscToStop = this.activeOsc;
      try {
        oscToStop.stop(this.ctx.currentTime + RAMP_SECONDS + 0.005);
      } catch {
        // Node đã dừng
      }
    }

    const hadActive = Boolean(this.activeOsc || this.onFinishCallback);
    this.activeOsc = null;
    this.activeGain = null;

    if (!this.isManualPlaying) {
      this.setLamp(false);
    }

    const cb = this.onFinishCallback;
    this.onFinishCallback = null;

    if (hadActive) {
      this.notifyPlaybackState(false);
    }
    if (cb) {
      cb({ completed: completedNaturally });
    }
  }

  /**
   * Phát một ký tự đơn lẻ (A-Z, 0-9, . , ? /)
   */
  playCharacter(char, onFinish) {
    const code = CHAR_TO_MORSE[String(char).toUpperCase()];
    if (!code) {
      if (onFinish) onFinish({ completed: false });
      return false;
    }
    return this.playMorseString(code, onFinish);
  }

  /**
   * Phát chuỗi mã Morse theo đúng quy tắc thời gian 1-3-1-3-7 đơn vị.
   */
  playMorseString(morseString, onFinish) {
    this.stopAll();

    const timeline = buildMorseTimeline(morseString);
    if (timeline.length === 0) {
      if (onFinish) onFinish({ completed: false });
      return false;
    }

    const ctx = this.ensureContext();
    if (!ctx) {
      if (onFinish) onFinish({ completed: false });
      return false;
    }

    const unitSec = getUnitSeconds(this.wpm);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(this.frequency, ctx.currentTime);
    gain.gain.setValueAtTime(0, ctx.currentTime);

    osc.connect(gain);
    gain.connect(ctx.destination);

    let cursor = ctx.currentTime + 0.015;
    const intervals = [];

    for (const step of timeline) {
      const duration = step.units * unitSec;
      if (step.type === 'on') {
        const start = cursor;
        const end = cursor + duration;
        const ramp = Math.min(RAMP_SECONDS, duration * 0.25);

        gain.gain.setValueAtTime(0, start);
        gain.gain.linearRampToValueAtTime(PEAK_GAIN, start + ramp);
        gain.gain.setValueAtTime(PEAK_GAIN, Math.max(start + ramp, end - ramp));
        gain.gain.linearRampToValueAtTime(0, end);

        intervals.push({ start, end });
      }
      cursor += duration;
    }

    const finishTime = cursor;
    osc.start(ctx.currentTime + 0.01);
    osc.stop(finishTime + 0.02);

    this.activeOsc = osc;
    this.activeGain = gain;
    this.activeIntervals = intervals;
    this.onFinishCallback = onFinish || null;
    this.notifyPlaybackState(true);

    // Vòng lặp đồng bộ đèn tín hiệu chính xác với đồng hồ của AudioContext
    const syncLamp = () => {
      if (!this.activeOsc || !this.ctx) return;
      const now = this.ctx.currentTime;
      let lit = false;
      for (const iv of this.activeIntervals) {
        if (now >= iv.start && now < iv.end) {
          lit = true;
          break;
        }
      }
      this.setLamp(lit);
      if (now < finishTime) {
        this.rafId = requestAnimationFrame(syncLamp);
      }
    };
    this.rafId = requestAnimationFrame(syncLamp);

    const totalMs = Math.max(0, (finishTime - ctx.currentTime) * 1000) + 25;
    this.endTimeoutId = window.setTimeout(() => {
      this.stopSequence(true);
    }, totalMs);

    return true;
  }

  /**
   * Bắt đầu phát âm liên tục khi người dùng nhấn giữ phím gõ Morse.
   */
  startManualTone() {
    if (this.isManualPlaying) return;
    this.stopSequence(false);

    const ctx = this.ensureContext();
    this.isManualPlaying = true;
    this.setLamp(true);

    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(this.frequency, now);
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(PEAK_GAIN, now + RAMP_SECONDS);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);

    this.manualOsc = osc;
    this.manualGain = gain;
  }

  /**
   * Ngắt âm liên tục khi người dùng nhả phím gõ Morse.
   */
  stopManualTone() {
    if (!this.isManualPlaying && !this.manualOsc) return;
    this.isManualPlaying = false;

    if (this.manualGain && this.manualOsc && this.ctx) {
      const now = this.ctx.currentTime;
      const osc = this.manualOsc;
      const gain = this.manualGain;
      try {
        gain.gain.cancelScheduledValues(now);
        gain.gain.setValueAtTime(gain.gain.value, now);
        gain.gain.linearRampToValueAtTime(0, now + RAMP_SECONDS);
        osc.stop(now + RAMP_SECONDS + 0.01);
      } catch {
        // Bỏ qua
      }
    }

    this.manualOsc = null;
    this.manualGain = null;

    if (!this.activeOsc) {
      this.setLamp(false);
    }
  }

  get isSequencePlaying() {
    return Boolean(this.activeOsc);
  }
}

export const audioEngine = new MorseAudioEngine();
