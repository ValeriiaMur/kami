/**
 * Synthesised desk sounds: brush on paper, a dip in the inkstone, a sheet
 * being changed. Shaped noise stands in until real recordings exist.
 */
export class Sound {
  enabled = true;
  /** Surface under the brush: 0 glassy and quiet, 1 coarse and loud. */
  rough = 0.5;
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private brushGain!: GainNode;
  private brushTone!: BiquadFilterNode;
  private noise!: AudioBuffer;

  /** Must be called from a touch or click; browsers block audio otherwise. */
  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state !== "running") void this.ctx.resume();
      return;
    }
    const Ctor: typeof AudioContext | undefined =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    const ctx = new Ctor();
    this.ctx = ctx;

    this.master = ctx.createGain();
    this.master.gain.value = this.enabled ? 1 : 0;
    this.master.connect(ctx.destination);

    const len = ctx.sampleRate * 2;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    this.brushTone = ctx.createBiquadFilter();
    this.brushTone.type = "bandpass";
    this.brushTone.frequency.value = 2200;
    this.brushTone.Q.value = 0.6;
    const high = ctx.createBiquadFilter();
    high.type = "highpass";
    high.frequency.value = 600;
    this.brushGain = ctx.createGain();
    this.brushGain.gain.value = 0;
    src.connect(this.brushTone).connect(high).connect(this.brushGain).connect(this.master);
    src.start();
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
    if (this.ctx) this.master.gain.setTargetAtTime(on ? 1 : 0, this.ctx.currentTime, 0.02);
  }

  /** Follow the stroke: faster is louder and brighter, drier is thinner. */
  brush(speed: number, pressure: number, load: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    const level =
      Math.min(0.2, 0.02 + speed * 0.06) * (0.5 + pressure * 0.5) * (0.45 + this.rough * 1.1);
    this.brushGain.gain.setTargetAtTime(level, now, 0.04);
    const tone = 2600 - this.rough * 1500 + Math.min(speed, 4) * 650 + (1 - load) * 900;
    this.brushTone.frequency.setTargetAtTime(tone, now, 0.06);
  }

  /** Ink stick on stone: lower and steadier than a brush. */
  grind(speed: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    this.brushGain.gain.setTargetAtTime(Math.min(0.16, 0.02 + speed * 0.09), now, 0.05);
    this.brushTone.frequency.setTargetAtTime(520 + Math.min(speed, 3) * 180, now, 0.08);
  }

  /** A seal pressed down. */
  thump(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.frequency.setValueAtTime(120, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.16);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.3, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(g).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.26);
    this.burst(now, 0.08, 1800, 500, 0.08, "lowpass");
  }

  lift(): void {
    if (this.ctx) this.brushGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
  }

  dip(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.exponentialRampToValueAtTime(85, now + 0.14);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.16, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(og).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.22);
    this.burst(now + 0.03, 0.22, 700, 420, 0.1, "lowpass");
  }

  rustle(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    this.burst(now, 0.34, 900, 3600, 0.16, "bandpass");
    this.burst(now + 0.42, 0.3, 3200, 1100, 0.12, "bandpass");
  }

  private burst(
    at: number,
    dur: number,
    from: number,
    to: number,
    level: number,
    type: BiquadFilterType,
  ): void {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.Q.value = 0.8;
    f.frequency.setValueAtTime(from, at);
    f.frequency.exponentialRampToValueAtTime(to, at + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(level, at + dur * 0.25);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    src.connect(f).connect(g).connect(this.master);
    src.start(at, Math.random());
    src.stop(at + dur + 0.02);
  }
}
