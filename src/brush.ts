import { PAPERS, SHEET_H, SHEET_W, type InkBehaviour } from "./paper";

export interface BrushHooks {
  /** Ink left in the brush, 0 to 1. */
  onLoad(load: number): void;
  /** Called while a stroke is moving. Speed is sheet pixels per millisecond. */
  onMove(speed: number, pressure: number): void;
  onLift(): void;
  onTouch(): void;
  /** A finished stroke: length in sheet pixels, average speed in pixels per millisecond. */
  onStroke?(stroke: { length: number; speed: number }): void;
  /** The brush has been held still on the paper long enough to bloom. */
  onHold?(): void;
}

const INK = "#1b1715";
/** Sheet pixels a medium brush can travel on one dip. */
const CAPACITY = 7000;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function hash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}
/** Smooth 1D noise in 0..1. */
function noise(x: number): number {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  return lerp(hash(i), hash(i + 1), u);
}

interface Pt {
  x: number;
  y: number;
  w: number;
}

/**
 * An ink brush on an absorbent sheet.
 * Width follows stylus pressure, or speed for fingers and mice. The brush
 * carries a finite load of ink: as it empties, or when it moves fast, the
 * bristles separate into dry streaks. Slow strokes and pauses bleed.
 */
export class Brush {
  /** Nominal width in sheet pixels. */
  base = 44;
  load = 1;
  /** When false, touches leave no mark. */
  enabled = true;
  /** The sheet under the brush. */
  paper: InkBehaviour = PAPERS[0].ink;

  private ctx: CanvasRenderingContext2D;
  private active: number | null = null;
  private penSeen = false;
  private prevMid: Pt | null = null;
  private last: Pt | null = null;
  private dirX = 0;
  private dirY = 1;
  private vel = 0;
  private w = 0;
  private lastT = 0;
  private lastMoveAt = 0;
  private travelled = 0;
  private strokeSeed = 0;
  private raf = 0;
  private strokeLen = 0;
  private strokeT0 = 0;
  private held = false;
  private halos: HTMLCanvasElement[];
  /** Where the stroke in progress is drawn: the sheet, or the wet layer for pale ink. */
  private cur: CanvasRenderingContext2D;
  private wetCtx: CanvasRenderingContext2D | null = null;
  /**
   * Ink strength. 1 is full black; lower is ink thinned with water, which
   * dries grey and darkens where strokes cross.
   */
  density = 1;

  constructor(
    private canvas: HTMLCanvasElement,
    private hooks: BrushHooks,
  ) {
    canvas.width = SHEET_W;
    canvas.height = SHEET_H;
    this.ctx = canvas.getContext("2d")!;
    this.cur = this.ctx;
    this.halos = [1, 2, 3, 4].map(makeHalo);

    canvas.addEventListener("pointerdown", this.down);
    canvas.addEventListener("pointermove", this.move);
    canvas.addEventListener("pointerup", this.up);
    canvas.addEventListener("pointercancel", this.up);
    canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  }

  get busy(): boolean {
    return this.active !== null;
  }

  dip(): void {
    this.load = 1;
    this.hooks.onLoad(this.load);
  }

  clear(): void {
    this.ctx.clearRect(0, 0, SHEET_W, SHEET_H);
    this.wetCtx?.clearRect(0, 0, SHEET_W, SHEET_H);
  }

  /** A second canvas, shown above the sheet, that holds a pale stroke until it is lifted. */
  useWetLayer(wet: HTMLCanvasElement): void {
    wet.width = SHEET_W;
    wet.height = SHEET_H;
    this.wetCtx = wet.getContext("2d")!;
  }

  setDensity(density: number): void {
    this.density = density;
    if (this.wetCtx) this.wetCtx.canvas.style.opacity = String(density);
  }

  /** Draw a stroke from code. Points are sheet pixels; t is milliseconds. */
  simulate(points: { x: number; y: number; t: number }[]): void {
    if (points.length === 0) return;
    this.begin(points[0].x, points[0].y, points[0].t, null);
    for (let i = 1; i < points.length; i++) {
      this.extend(points[i].x, points[i].y, points[i].t, null);
    }
    this.finish();
  }

  private toSheet(e: PointerEvent): { x: number; y: number } {
    const r = this.canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) * SHEET_W) / r.width,
      y: ((e.clientY - r.top) * SHEET_H) / r.height,
    };
  }

  private pressureOf(e: PointerEvent): number | null {
    return e.pointerType === "pen" && e.pressure > 0 ? e.pressure : null;
  }

  private down = (e: PointerEvent): void => {
    if (!this.enabled || this.active !== null) return;
    if (e.pointerType === "pen") this.penSeen = true;
    // Once a stylus is in use, a resting palm should not leave marks.
    if (this.penSeen && e.pointerType === "touch") return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    e.preventDefault();
    this.active = e.pointerId;
    this.canvas.setPointerCapture(e.pointerId);
    this.hooks.onTouch();
    const p = this.toSheet(e);
    this.begin(p.x, p.y, e.timeStamp, this.pressureOf(e));
    this.raf = requestAnimationFrame(this.dwell);
  };

  private move = (e: PointerEvent): void => {
    if (e.pointerId !== this.active) return;
    e.preventDefault();
    const batch = e.getCoalescedEvents?.() ?? [];
    const events = batch.length > 0 ? batch : [e];
    for (const ev of events) {
      const p = this.toSheet(ev);
      this.extend(p.x, p.y, ev.timeStamp, this.pressureOf(ev));
    }
  };

  private up = (e: PointerEvent): void => {
    if (e.pointerId !== this.active) return;
    this.active = null;
    cancelAnimationFrame(this.raf);
    this.finish();
    this.hooks.onLift();
  };

  private begin(x: number, y: number, t: number, pressure: number | null): void {
    this.strokeSeed = Math.random() * 1000;
    this.cur = this.density < 1 && this.wetCtx ? this.wetCtx : this.ctx;
    this.vel = 0;
    this.lastT = t;
    this.strokeLen = 0;
    this.strokeT0 = t;
    this.held = false;
    this.lastMoveAt = performance.now();
    this.w = pressure !== null ? this.base * (0.25 + 1.35 * pressure) * 0.6 : this.base * 0.45;
    this.last = { x, y, w: this.w };
    this.prevMid = { x, y, w: this.w };
    this.stamp(x, y, this.w, 1, 0, 0);
    this.hooks.onLoad(this.load);
  }

  private extend(x: number, y: number, t: number, pressure: number | null): void {
    const last = this.last;
    const prevMid = this.prevMid;
    if (!last || !prevMid) return;
    const dx = x - last.x;
    const dy = y - last.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.75) return;
    const dt = Math.max(1, t - this.lastT);
    this.strokeLen += dist;
    this.lastT = t;
    this.lastMoveAt = performance.now();
    this.vel = lerp(this.vel, dist / dt, 0.3);
    this.dirX = dx / dist;
    this.dirY = dy / dist;

    const target =
      pressure !== null
        ? this.base * (0.25 + 1.35 * pressure)
        : this.base * clamp(1.3 - this.vel * 0.28, 0.35, 1.3);
    this.w = lerp(this.w, target, 0.22);

    const cur: Pt = { x, y, w: this.w };
    const mid: Pt = { x: (last.x + x) / 2, y: (last.y + y) / 2, w: (last.w + this.w) / 2 };
    this.curve(prevMid, last, mid);
    this.prevMid = mid;
    this.last = cur;

    this.hooks.onMove(this.vel, pressure ?? 0.7);
    this.hooks.onLoad(this.load);
  }

  private finish(): void {
    const last = this.last;
    const prevMid = this.prevMid;
    if (!last || !prevMid) return;
    this.curve(prevMid, prevMid, last);
    // A stroke lifted in motion sweeps out to a point.
    if (this.vel > 0.35) {
      const len = Math.min(last.w * 3, this.vel * 30 + last.w * 0.5);
      const steps = Math.max(2, Math.ceil(len / Math.max(1, last.w * 0.12)));
      for (let i = 1; i <= steps; i++) {
        const k = i / steps;
        const w = Math.max(1, last.w * (1 - k) ** 1.4);
        this.stamp(
          last.x + this.dirX * len * k,
          last.y + this.dirY * len * k,
          w,
          this.dirX,
          this.dirY,
          len / steps,
        );
      }
    }
    this.last = null;
    this.prevMid = null;
    // A pale stroke settles into the sheet as one even wash.
    if (this.wetCtx && this.cur === this.wetCtx) {
      this.ctx.globalAlpha = this.density;
      this.ctx.drawImage(this.wetCtx.canvas, 0, 0);
      this.ctx.globalAlpha = 1;
      this.wetCtx.clearRect(0, 0, SHEET_W, SHEET_H);
      this.cur = this.ctx;
    }
    this.hooks.onLoad(this.load);
    const dur = Math.max(1, this.lastT - this.strokeT0);
    this.hooks.onStroke?.({ length: this.strokeLen, speed: this.strokeLen / dur });
  }

  /** Stamp along a quadratic curve from a to b with control point c. */
  private curve(a: Pt, c: Pt, b: Pt): void {
    const len = Math.hypot(c.x - a.x, c.y - a.y) + Math.hypot(b.x - c.x, b.y - c.y);
    if (len < 0.01) return;
    const step = Math.max(1, Math.min(a.w, b.w) * 0.07);
    const n = Math.max(1, Math.ceil(len / step));
    const ds = len / n;
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      const u = 1 - t;
      const x = u * u * a.x + 2 * u * t * c.x + t * t * b.x;
      const y = u * u * a.y + 2 * u * t * c.y + t * t * b.y;
      let tx = 2 * u * (c.x - a.x) + 2 * t * (b.x - c.x);
      let ty = 2 * u * (c.y - a.y) + 2 * t * (b.y - c.y);
      const tl = Math.hypot(tx, ty) || 1;
      tx /= tl;
      ty /= tl;
      this.stamp(x, y, lerp(a.w, b.w, t), tx, ty, ds);
    }
  }

  private stamp(x: number, y: number, w: number, tx: number, ty: number, ds: number): void {
    if (this.load <= 0.02) return;
    const ctx = this.cur;
    this.travelled += ds;
    const p = this.paper;
    this.load = Math.max(0, this.load - (ds * (w / this.base)) / (CAPACITY * p.capacity));

    const lowInk = clamp((p.dryOnset - this.load) / (p.dryOnset - 0.04), 0, 1);
    const fast = clamp((this.vel - 2.4) / 3, 0, 0.6);
    const catchy = p.dryBias * (0.3 + 0.7 * noise(this.travelled * 0.012 + this.strokeSeed * 3));
    const dryness = clamp(lowInk + fast * (0.4 + (1 - this.load) * 0.6) + catchy, 0, 1);

    ctx.fillStyle = INK;

    // Wet body of the stroke.
    const body = 0.34 * (1 - dryness) ** 3;
    if (body > 0.004) {
      const wobble = 0.96 + noise(this.travelled * 0.05 + this.strokeSeed) * 0.08;
      ctx.globalAlpha = body;
      ctx.beginPath();
      ctx.arc(x, y, (w / 2) * wobble, 0, Math.PI * 2);
      ctx.fill();
    }

    // Bristles: each lays its own thin line and drops out as the brush dries,
    // outer hairs first.
    const n = clamp(Math.round(w / 2.2), 4, 30);
    const nx = -ty;
    const ny = tx;
    const half = Math.max(ds, 1) / 2 + 0.25;
    ctx.globalAlpha = lerp(0.8, 0.55, dryness);
    ctx.strokeStyle = INK;
    ctx.lineWidth = (w / n) * 1.15;
    ctx.lineCap = "butt";
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n - 0.5;
      const seed = hash(i * 7.3 + this.strokeSeed);
      const v = noise(this.travelled * 0.018 * (0.6 + seed) + seed * 100);
      const threshold = dryness * (0.72 + Math.abs(t) * 1.0) - 0.05;
      if (v <= threshold) continue;
      // Hairs wander a little, so streaks are not ruler-straight.
      const drift = (noise(this.travelled * 0.006 + seed * 40) - 0.5) * (w / n) * 1.4;
      const bx = x + nx * (t * w + drift);
      const by = y + ny * (t * w + drift);
      ctx.moveTo(bx - tx * half, by - ty * half);
      ctx.lineTo(bx + tx * half, by + ty * half);
    }
    ctx.stroke();

    // Bleed: slow, wet strokes soak outward.
    if (this.vel < 0.6 && this.load > 0.3) {
      // Uneven blots, nudged off the line, so the soaked edge is not a clean outline.
      const s = w * p.bleedSize * (0.8 + Math.random() * 0.45);
      const jx = (Math.random() - 0.5) * w * 0.3;
      const jy = (Math.random() - 0.5) * w * 0.3;
      ctx.globalAlpha = 0.04 * p.bleed * (1 - this.vel / 0.6) * this.load;
      ctx.drawImage(this.pickHalo(), x + jx - s / 2, y + jy - s / 2, s, s);
    }

    // Feathering: on a fibrous sheet, wet ink sometimes runs off along a strand.
    if (p.feather > 0 && this.load > 0.3 && dryness < 0.6 && Math.random() < p.feather * (ds / 4)) {
      const side = Math.random() < 0.5 ? -1 : 1;
      const a = Math.atan2(ny * side, nx * side) + (Math.random() - 0.5) * 1.9;
      const len = 6 + Math.random() * w * 0.7;
      const sx = x + nx * side * w * 0.46;
      const sy = y + ny * side * w * 0.46;
      const bend = (Math.random() - 0.5) * len * 0.5;
      ctx.globalAlpha = 0.16 + Math.random() * 0.22;
      ctx.lineWidth = 0.6 + Math.random() * 1.1;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(
        sx + Math.cos(a) * len * 0.5 - Math.sin(a) * bend,
        sy + Math.sin(a) * len * 0.5 + Math.cos(a) * bend,
        sx + Math.cos(a) * len,
        sy + Math.sin(a) * len,
      );
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  private pickHalo(): HTMLCanvasElement {
    return this.halos[(Math.random() * this.halos.length) | 0];
  }

  /** A brush held still keeps feeding ink into the paper. */
  private dwell = (): void => {
    if (this.active === null) return;
    const last = this.last;
    const still = performance.now() - this.lastMoveAt;
    if (still > 700 && !this.held) {
      this.held = true;
      this.hooks.onHold?.();
    }
    if (last && still > 80 && this.load > 0.15) {
      this.vel = lerp(this.vel, 0, 0.2);
      const reach = 0.6 + 0.9 * Math.min(1, this.paper.bleed);
      const r = Math.min(last.w * reach, last.w * 0.55 + still * 0.02 * this.paper.bleed);
      const ctx = this.cur;
      ctx.globalAlpha = 0.022 * Math.max(0.25, this.paper.bleed);
      ctx.drawImage(this.pickHalo(), last.x - r, last.y - r, r * 2, r * 2);
      ctx.globalAlpha = 1;
      this.load = Math.max(0, this.load - 0.0004);
      this.hooks.onLoad(this.load);
    }
    this.raf = requestAnimationFrame(this.dwell);
  };
}

function makeHalo(seed: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, "rgba(27,23,21,1)");
  grad.addColorStop(0.55, "rgba(27,23,21,0.55)");
  grad.addColorStop(1, "rgba(27,23,21,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  // Bite soft pieces out of the rim so each blot is lopsided.
  g.globalCompositeOperation = "destination-out";
  for (let i = 0; i < 7; i++) {
    const a = hash(seed * 31 + i) * Math.PI * 2;
    const d = 40 + hash(seed * 17 + i * 3) * 22;
    const r = 14 + hash(seed * 7 + i * 5) * 20;
    const x = 64 + Math.cos(a) * d;
    const y = 64 + Math.sin(a) * d;
    const bite = g.createRadialGradient(x, y, 0, x, y, r);
    bite.addColorStop(0, "rgba(0,0,0,0.85)");
    bite.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = bite;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  return c;
}
