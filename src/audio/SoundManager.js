export class SoundManager {
  constructor() {
    this.context = null;
    this.masterGain = null;
    this.noiseBuffer = null;
    this.enabled = true;
    this.masterVolume = 0.78;
    this.lastPlayed = new Map();
    this.activeVoices = 0;
    this.maxVoices = 14;

    this.unlock = this.unlock.bind(this);
    window.addEventListener('pointerdown', this.unlock, { passive: true });
    window.addEventListener('keydown', this.unlock, { passive: true });
  }

  createContext() {
    if (this.context) return this.context;

    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return null;

    this.context = new AudioContextClass();
    this.masterGain = this.context.createGain();
    this.masterGain.gain.value = this.masterVolume;
    this.masterGain.connect(this.context.destination);
    return this.context;
  }

  async unlock() {
    const context = this.createContext();
    if (!context) return;

    if (context.state === 'suspended') {
      try {
        await context.resume();
      } catch {
        return;
      }
    }

    // نبضة صامتة لتثبيت تفعيل الصوت في بعض المتصفحات.
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    gain.gain.value = 0.00001;
    oscillator.connect(gain);
    gain.connect(this.masterGain);
    oscillator.start();
    oscillator.stop(context.currentTime + 0.01);
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
    if (this.enabled) this.unlock();
  }

  toggle() {
    this.setEnabled(!this.enabled);
    return this.enabled;
  }

  setVolume(value) {
    this.masterVolume = Math.max(0, Math.min(1, Number(value) || 0));
    if (this.masterGain && this.context) {
      this.masterGain.gain.setTargetAtTime(this.masterVolume, this.context.currentTime, 0.02);
    }
  }

  getNoiseBuffer() {
    const context = this.createContext();
    if (!context) return null;
    if (this.noiseBuffer) return this.noiseBuffer;

    const length = Math.floor(context.sampleRate * 1.2);
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);

    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    this.noiseBuffer = buffer;
    return buffer;
  }

  connectWithPan(node, pan = 0) {
    const context = this.context;
    if (!context || !this.masterGain) return;

    if (context.createStereoPanner) {
      const stereo = context.createStereoPanner();
      stereo.pan.value = Math.max(-1, Math.min(1, pan));
      node.connect(stereo);
      stereo.connect(this.masterGain);
    } else {
      node.connect(this.masterGain);
    }
  }

  reserveVoice(node) {
    if (this.activeVoices >= this.maxVoices) return false;
    this.activeVoices += 1;
    node.addEventListener('ended', () => {
      this.activeVoices = Math.max(0, this.activeVoices - 1);
    }, { once: true });
    return true;
  }

  playTone({
    frequency,
    endFrequency = frequency,
    duration,
    volume,
    type = 'sine',
    pan = 0,
    delay = 0
  }) {
    const context = this.context;
    if (!context) return;

    const now = context.currentTime + delay;
    const oscillator = context.createOscillator();
    if (!this.reserveVoice(oscillator)) return;
    const gain = context.createGain();

    oscillator.type = type;
    oscillator.frequency.setValueAtTime(Math.max(20, frequency), now);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, endFrequency), now + duration);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, volume), now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    oscillator.connect(gain);
    this.connectWithPan(gain, pan);
    oscillator.start(now);
    oscillator.stop(now + duration + 0.02);
  }

  playNoise({
    duration,
    volume,
    pan = 0,
    delay = 0,
    filterType = 'bandpass',
    frequency = 1200,
    q = 1.2,
    rate = 1
  }) {
    const context = this.context;
    const noiseBuffer = this.getNoiseBuffer();
    if (!context || !noiseBuffer) return;

    const now = context.currentTime + delay;
    const source = context.createBufferSource();
    if (!this.reserveVoice(source)) return;
    const filter = context.createBiquadFilter();
    const gain = context.createGain();

    source.buffer = noiseBuffer;
    source.playbackRate.value = Math.max(0.7, Math.min(1.4, rate));
    filter.type = filterType;
    filter.frequency.value = frequency;
    filter.Q.value = q;

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, volume), now + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    source.connect(filter);
    filter.connect(gain);
    this.connectWithPan(gain, pan);

    const maxOffset = Math.max(0, noiseBuffer.duration - duration - 0.01);
    source.start(now, Math.random() * maxOffset, duration + 0.01);
  }

  play(name, options = {}) {
    if (!this.enabled) return;

    const context = this.createContext();
    if (!context) return;

    if (context.state !== 'running') {
      context.resume()
        .then(() => this.play(name, options))
        .catch(() => {});
      return;
    }

    const cooldowns = {
      ball: 48,
      cushion: 60,
      landing: 55,
      pocket: 80,
      cue: 60,
      ui: 25,
      win: 250
    };

    const nowMs = performance.now();
    const last = this.lastPlayed.get(name) || 0;
    if (nowMs - last < (cooldowns[name] || 20)) return;
    this.lastPlayed.set(name, nowMs);

    const intensity = Math.max(0.05, Math.min(1, options.intensity ?? 1));
    const volume = Math.max(0.02, Math.min(1.2, options.volume ?? intensity));
    const rate = Math.max(0.75, Math.min(1.3, options.rate ?? 1));
    const pan = Math.max(-1, Math.min(1, options.pan ?? 0));

    switch (name) {
      case 'cue':
        this.playNoise({ duration: 0.045, volume: 0.30 * volume, pan, frequency: 1500, q: 1.8, rate });
        this.playTone({ frequency: 155 * rate, endFrequency: 100 * rate, duration: 0.085, volume: 0.20 * volume, type: 'triangle', pan });
        break;

      case 'ball':
        this.playNoise({ duration: 0.028, volume: 0.22 * volume, pan, frequency: 2350 * rate, q: 3.2, rate });
        this.playTone({ frequency: 560 * rate, endFrequency: 420 * rate, duration: 0.038, volume: 0.12 * volume, type: 'sine', pan });
        break;

      case 'cushion':
        this.playNoise({ duration: 0.055, volume: 0.19 * volume, pan, filterType: 'lowpass', frequency: 720, q: 0.7, rate });
        this.playTone({ frequency: 115 * rate, endFrequency: 72 * rate, duration: 0.10, volume: 0.18 * volume, type: 'triangle', pan });
        break;

      case 'pocket':
        this.playNoise({ duration: 0.15, volume: 0.24 * volume, pan, filterType: 'lowpass', frequency: 430, q: 0.8, rate: 0.88 });
        this.playTone({ frequency: 210, endFrequency: 72, duration: 0.28, volume: 0.22 * volume, type: 'sine', pan });
        this.playTone({ frequency: 105, endFrequency: 55, duration: 0.20, volume: 0.14 * volume, type: 'triangle', pan, delay: 0.04 });
        break;

      case 'landing':
        this.playNoise({ duration: 0.065, volume: 0.20 * volume, pan, filterType: 'lowpass', frequency: 320, q: 0.7, rate: 0.9 });
        this.playTone({ frequency: 92, endFrequency: 48, duration: 0.12, volume: 0.20 * volume, type: 'sine', pan });
        break;

      case 'ui':
        this.playTone({ frequency: 820, endFrequency: 610, duration: 0.045, volume: 0.12 * volume, type: 'square', pan });
        break;

      case 'win': {
        const notes = [523.25, 659.25, 783.99, 1046.5];
        notes.forEach((frequency, index) => {
          this.playTone({
            frequency,
            endFrequency: frequency,
            duration: 0.24,
            volume: 0.13 * volume,
            type: 'triangle',
            pan: 0,
            delay: index * 0.14
          });
        });
        break;
      }

      default:
        break;
    }
  }
}
