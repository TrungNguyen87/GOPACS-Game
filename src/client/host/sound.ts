/**
 * Sounds of the big screen, generated on the spot: nothing to download, nothing to
 * license. The most important one is the hum. A transformer on a 50 Hz grid hums at
 * 100 Hz, and louder and rougher when it is overloaded, so the room can hear the
 * congestion while it is solving it.
 */
export class Sound {
  private ctx: AudioContext | null = null;
  private humGain: GainNode | null = null;
  private buzzGain: GainNode | null = null;
  private level = 0;

  /** Browsers only allow sound after a click; call this from one. */
  switchOn(): void {
    if (this.ctx) return;
    try {
      this.ctx = new AudioContext();
    } catch {
      return;
    }
    void this.ctx.resume();
    this.buildHum(this.ctx);
    this.setHum(this.level);
  }

  switchOff(): void {
    void this.ctx?.close();
    this.ctx = null;
    this.humGain = null;
    this.buzzGain = null;
  }

  /** 0 is silence, 1 a transformer at its limit, 2 one in serious trouble. */
  setHum(level: number): void {
    this.level = level;
    if (!this.ctx || !this.humGain || !this.buzzGain) return;
    const now = this.ctx.currentTime;
    this.humGain.gain.setTargetAtTime(0.07 * Math.min(level, 2), now, 0.25);
    this.buzzGain.gain.setTargetAtTime(level > 1 ? 0.05 * Math.min(level - 1, 1) : 0, now, 0.15);
  }

  tick(): void {
    this.note(880, 0.05, 0.12, 'square');
  }

  /** An old telephone: two bursts of a bell that is really two bells. */
  ring(): void {
    for (const start of [0, 0.5]) {
      for (let i = 0; i < 8; i++) this.note(i % 2 ? 1175 : 1397, 0.09, 0.09, 'triangle', start + i * 0.048);
    }
  }

  /** The door of the day-ahead market falls shut. */
  slam(): void {
    this.note(98, 0.5, 0.35, 'triangle');
    this.note(62, 0.8, 0.35, 'sine', 0.03);
  }

  /** Something arrived or was accepted. */
  chime(): void {
    this.note(659, 0.22, 0.14, 'sine');
    this.note(988, 0.35, 0.14, 'sine', 0.09);
  }

  /** The forecast changes for the worse. */
  alarm(): void {
    for (const at of [0, 0.34, 0.68]) {
      this.note(466, 0.16, 0.14, 'sawtooth', at);
      this.note(349, 0.16, 0.14, 'sawtooth', at + 0.17);
    }
  }

  success(): void {
    [523, 659, 784, 1047].forEach((f, i) => this.note(f, 0.32, 0.13, 'triangle', i * 0.11));
  }

  /** The power goes out: everything winds down. */
  blackout(): void {
    if (!this.ctx) return;
    const { osc, gain } = this.voice('sawtooth', 0);
    osc.frequency.setValueAtTime(220, this.ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(28, this.ctx.currentTime + 1.6);
    gain.gain.setValueAtTime(0.2, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 1.7);
    osc.stop(this.ctx.currentTime + 1.8);
  }

  private buildHum(ctx: AudioContext): void {
    this.humGain = new GainNode(ctx, { gain: 0 });
    this.humGain.connect(ctx.destination);
    for (const [frequency, gain] of [[100, 1], [200, 0.55], [300, 0.22], [400, 0.16], [600, 0.06]] as const) {
      const osc = new OscillatorNode(ctx, { frequency });
      osc.connect(new GainNode(ctx, { gain })).connect(this.humGain);
      osc.start();
    }
    this.buzzGain = new GainNode(ctx, { gain: 0 });
    const buzz = new OscillatorNode(ctx, { type: 'sawtooth', frequency: 100 });
    buzz.connect(new BiquadFilterNode(ctx, { type: 'bandpass', frequency: 900, Q: 0.7 })).connect(this.buzzGain);
    this.buzzGain.connect(ctx.destination);
    buzz.start();
  }

  private voice(type: OscillatorType, delay: number): { osc: OscillatorNode; gain: GainNode } {
    const ctx = this.ctx!;
    const osc = new OscillatorNode(ctx, { type });
    const gain = new GainNode(ctx, { gain: 0 });
    osc.connect(gain).connect(ctx.destination);
    osc.start(ctx.currentTime + delay);
    return { osc, gain };
  }

  private note(frequency: number, length: number, volume: number, type: OscillatorType, delay = 0): void {
    if (!this.ctx) return;
    const { osc, gain } = this.voice(type, delay);
    const start = this.ctx.currentTime + delay;
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, start + length);
    osc.stop(start + length + 0.02);
  }
}
