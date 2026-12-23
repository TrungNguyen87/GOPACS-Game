/**
 * Sounds of the big screen, generated on the spot: nothing to download, nothing to
 * license. The most important one is the hum. A transformer on a 50 Hz grid hums at
 * 100 Hz, and louder and rougher when it is overloaded, so the room can hear the
 * congestion while it is solving it.
 */
export class Sound {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private humGain: GainNode | null = null;
  private buzzGain: GainNode | null = null;
  private level = 0;
  private on = false;

  /** `onChange`: the browser started or stopped the sound. */
  constructor(private readonly onChange: () => void) {}

  /** Can the room hear anything? Only after somebody has clicked on this window. */
  get running(): boolean {
    return this.ctx?.state === 'running';
  }

  /** Browsers only allow sound after a click or a key; call this from one. */
  unlock(): void {
    if (!this.ctx) this.build();
    if (this.ctx && !this.running) void this.ctx.resume().catch(() => undefined);
  }

  /** The game master switches the sound on and off. Once unlocked it never stops, or it would need another click. */
  setOn(on: boolean): void {
    this.on = on;
    if (this.ctx) this.out!.gain.setTargetAtTime(on ? 1 : 0, this.ctx.currentTime, 0.02);
  }

  close(): void {
    void this.ctx?.close().catch(() => undefined);
    this.ctx = null;
  }

  /** 0 is silence, 1 a transformer at its limit, 2 one in serious trouble. */
  setHum(level: number): void {
    this.level = level;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.humGain!.gain.setTargetAtTime(0.07 * Math.min(level, 2), now, 0.25);
    this.buzzGain!.gain.setTargetAtTime(level > 1 ? 0.05 * Math.min(level - 1, 1) : 0, now, 0.15);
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

  /** Struck twice, to get silence. The tones of a metal bar do not fit together, and that carries over many voices. */
  bell(): void {
    for (const at of [0, 0.7]) {
      for (const [frequency, length, volume] of [[1047, 3, 0.26], [2890, 1.4, 0.13], [5650, 0.5, 0.06]] as const) this.note(frequency, length, volume, 'sine', at);
    }
  }

  /** The door of the day-ahead market falls shut. */
  slam(delay: number): void {
    this.note(98, 0.5, 0.35, 'triangle', delay);
    this.note(62, 0.8, 0.35, 'sine', delay + 0.03);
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
    if (!this.running) return;
    const { osc, gain, now } = this.voice('sawtooth', 0);
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 1.6);
    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.7);
    osc.stop(now + 1.8);
  }

  private build(): void {
    try {
      this.ctx = new AudioContext();
    } catch {
      return;
    }
    this.ctx.onstatechange = this.onChange;
    this.out = new GainNode(this.ctx, { gain: this.on ? 1 : 0 });
    this.out.connect(this.ctx.destination);
    this.buildHum(this.ctx, this.out);
    this.setHum(this.level);
  }

  private buildHum(ctx: AudioContext, out: GainNode): void {
    this.humGain = new GainNode(ctx, { gain: 0 });
    this.humGain.connect(out);
    for (const [frequency, gain] of [[100, 1], [200, 0.55], [300, 0.22], [400, 0.16], [600, 0.06]] as const) {
      const osc = new OscillatorNode(ctx, { frequency });
      osc.connect(new GainNode(ctx, { gain })).connect(this.humGain);
      osc.start();
    }
    this.buzzGain = new GainNode(ctx, { gain: 0 });
    const buzz = new OscillatorNode(ctx, { type: 'sawtooth', frequency: 100 });
    buzz.connect(new BiquadFilterNode(ctx, { type: 'bandpass', frequency: 900, Q: 0.7 })).connect(this.buzzGain);
    this.buzzGain.connect(out);
    buzz.start();
  }

  private voice(type: OscillatorType, delay: number): { osc: OscillatorNode; gain: GainNode; now: number } {
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    const osc = new OscillatorNode(ctx, { type });
    const gain = new GainNode(ctx, { gain: 0 });
    osc.connect(gain).connect(this.out!);
    osc.start(now + delay);
    return { osc, gain, now };
  }

  /** Nothing is saved up while the browser does not allow sound: it would all come at once. */
  private note(frequency: number, length: number, volume: number, type: OscillatorType, delay = 0): void {
    if (!this.running) return;
    const { osc, gain, now } = this.voice(type, delay);
    const start = now + delay;
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, start + length);
    osc.stop(start + length + 0.02);
  }
}
