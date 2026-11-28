class SoundEngine {
  private ctx: AudioContext | null = null;
  public muted = false;

  private getContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    volume = 0.08,
    delay = 0
  ) {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playClick() {
    this.playTone(480, 320, 0.06, 'triangle', 0.05);
  }

  playHit(isCrit = false) {
    if (isCrit) {
      this.playTone(260, 75, 0.22, 'sawtooth', 0.11);
      this.playTone(620, 440, 0.16, 'triangle', 0.08, 0.04);
    } else {
      this.playTone(190, 70, 0.16, 'sawtooth', 0.08);
    }
  }

  playHeal() {
    this.playTone(440, 660, 0.18, 'sine', 0.07);
    this.playTone(587, 880, 0.24, 'sine', 0.06, 0.09);
  }

  playShield() {
    this.playTone(240, 360, 0.2, 'triangle', 0.08);
    this.playTone(360, 480, 0.16, 'sine', 0.05, 0.06);
  }

  playVictory() {
    this.playTone(392, 392, 0.16, 'triangle', 0.08, 0);
    this.playTone(493.88, 493.88, 0.16, 'triangle', 0.08, 0.14);
    this.playTone(587.33, 587.33, 0.28, 'triangle', 0.09, 0.28);
    this.playTone(783.99, 783.99, 0.42, 'sine', 0.09, 0.44);
  }

  playDefeat() {
    this.playTone(311, 277, 0.22, 'sawtooth', 0.06, 0);
    this.playTone(261, 196, 0.36, 'sawtooth', 0.06, 0.2);
  }
}

export const soundFX = new SoundEngine();
