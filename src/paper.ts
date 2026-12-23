/** Small seeded generator so a sheet looks the same every time it is redrawn. */
export function mulberry32(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Internal sheet resolution. CSS scales it; export uses it as is. */
export const SHEET_W = 1100;
export const SHEET_H = 1512;

/**
 * How a paper takes ink. The direction of each difference follows published
 * sources (kōzo bleeds most, gampi least and carries a brush-load furthest);
 * the amounts are tuned by eye.
 */
export interface InkBehaviour {
  /** Strength of the soft halo that soaks out of slow strokes. */
  bleed: number;
  /** Halo width as a multiple of stroke width. */
  bleedSize: number;
  /** Constant roughness: how much the surface breaks the stroke up. */
  dryBias: number;
  /** Ink load below which dry streaks begin. */
  dryOnset: number;
  /** How far one dip carries, relative to hanshi. */
  capacity: number;
  /** Chance of ink running out along a fibre. */
  feather: number;
  /** Brush sound: 0 is glassy and quiet, 1 is coarse and loud. */
  rough: number;
}

interface FibreSet {
  n: number;
  len: [number, number];
  width: [number, number];
  rgb: string;
  alpha: [number, number];
}

interface Texture {
  base: string;
  clouds: number;
  cloudLight: number;
  cloudDark: number;
  grain: number;
  fibres: FibreSet[];
  /** A soft diagonal highlight, for glossy sheets. */
  sheen: number;
  /** Strength of the bamboo-screen lines left in a handmade sheet. */
  laid: number;
  /** Depth in pixels of an untrimmed, feathered edge. 0 is a cut edge. */
  deckle: number;
  edge: number;
}

export type PaperId = "hanshi" | "kozo" | "gampi";

export interface PaperDef {
  id: PaperId;
  name: string;
  kanji: string;
  reading: string;
  gloss: string;
  title: string;
  aside: string;
  ink: InkBehaviour;
  tex: Texture;
}

export const PAPERS: PaperDef[] = [
  {
    id: "hanshi",
    name: "Hanshi",
    kanji: "半紙",
    reading: "hanshi",
    gloss: "half-sheet",
    title: "Hanshi — the half-sheet where every brush begins",
    aside:
      "This is the handmade, unsized kind, which takes ink quickly and lets it spread. School hanshi is mostly machine-made and treated to bleed less. As the brush empties, strokes break into dry streaks.",
    ink: {
      bleed: 1,
      bleedSize: 1.9,
      dryBias: 0,
      dryOnset: 0.42,
      capacity: 1,
      feather: 0.015,
      rough: 0.5,
    },
    tex: {
      base: "#f4efe3",
      clouds: 70,
      cloudLight: 0.1,
      cloudDark: 0.05,
      grain: 13,
      fibres: [
        { n: 3200, len: [6, 40], width: [0.5, 1.2], rgb: "255,254,248", alpha: [0.2, 0.6] },
        { n: 420, len: [50, 200], width: [0.5, 1.1], rgb: "255,254,250", alpha: [0.12, 0.37] },
        { n: 700, len: [5, 31], width: [0.4, 1.0], rgb: "150,128,96", alpha: [0.04, 0.13] },
      ],
      sheen: 0,
      laid: 0,
      deckle: 0,
      edge: 0.1,
    },
  },
  {
    id: "kozo",
    name: "Kōzo",
    kanji: "楮",
    reading: "kōzo",
    gloss: "paper mulberry",
    title: "Kōzo — long, strong fibres that pull the ink outward",
    aside:
      "Paper mulberry fibres are long and thick, and the gaps between them draw ink out of the stroke. Kōzo bleeds the most of these three, so small characters are hard to keep sharp.",
    ink: {
      bleed: 1.7,
      bleedSize: 2.5,
      dryBias: 0,
      dryOnset: 0.42,
      capacity: 0.8,
      feather: 0.1,
      rough: 0.75,
    },
    tex: {
      base: "#efe7d6",
      clouds: 120,
      cloudLight: 0.14,
      cloudDark: 0.08,
      grain: 16,
      fibres: [
        { n: 1500, len: [10, 60], width: [0.6, 1.4], rgb: "255,253,244", alpha: [0.25, 0.65] },
        { n: 700, len: [120, 420], width: [0.7, 1.8], rgb: "255,253,245", alpha: [0.16, 0.48] },
        { n: 260, len: [160, 520], width: [0.6, 1.4], rgb: "168,144,104", alpha: [0.06, 0.16] },
        { n: 500, len: [3, 14], width: [0.8, 1.8], rgb: "120,96,64", alpha: [0.06, 0.2] },
      ],
      sheen: 0,
      laid: 0.05,
      deckle: 20,
      edge: 0.12,
    },
  },
  {
    id: "gampi",
    name: "Gampi",
    kanji: "雁皮",
    reading: "gampi",
    gloss: "bark of a wild shrub",
    title: "Gampi — smooth and glossy, the fine sheet once kept for letters",
    aside:
      "Ink stays where the brush puts it. Edges are crisp, there is little bleed, and one dip of the brush goes a long way.",
    ink: {
      bleed: 0.12,
      bleedSize: 1.35,
      dryBias: 0,
      dryOnset: 0.24,
      capacity: 1.5,
      feather: 0,
      rough: 0.12,
    },
    tex: {
      base: "#eee3c9",
      clouds: 40,
      cloudLight: 0.07,
      cloudDark: 0.035,
      grain: 6,
      fibres: [
        { n: 900, len: [4, 18], width: [0.4, 0.8], rgb: "255,252,238", alpha: [0.08, 0.22] },
        { n: 160, len: [4, 16], width: [0.4, 0.8], rgb: "160,136,92", alpha: [0.03, 0.08] },
      ],
      sheen: 0.16,
      laid: 0.035,
      deckle: 12,
      edge: 0.08,
    },
  },
];

export function paperById(id: string | null): PaperDef {
  return PAPERS.find((p) => p.id === id) ?? PAPERS[0];
}

function hash(n: number): number {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
}
function smooth(x: number): number {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  return hash(i) + (hash(i + 1) - hash(i)) * u;
}

/** Procedural sheet. A placeholder until real scans exist. */
export function drawPaper(canvas: HTMLCanvasElement, def: PaperDef, seed: number): void {
  canvas.width = SHEET_W;
  canvas.height = SHEET_H;
  const ctx = canvas.getContext("2d")!;
  const rnd = mulberry32(seed);
  const W = SHEET_W;
  const H = SHEET_H;
  const t = def.tex;
  const between = (r: [number, number]) => r[0] + rnd() * (r[1] - r[0]);

  ctx.fillStyle = t.base;
  ctx.fillRect(0, 0, W, H);

  // Uneven pulp density: large, barely visible light and dark clouds.
  for (let i = 0; i < t.clouds; i++) {
    const x = rnd() * W;
    const y = rnd() * H;
    const r = 120 + rnd() * 360;
    const light = rnd() > 0.5;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const c = light ? "255,253,246" : "196,180,150";
    g.addColorStop(0, `rgba(${c},${light ? t.cloudLight : t.cloudDark})`);
    g.addColorStop(1, `rgba(${c},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Fine grain.
  const img = ctx.getImageData(0, 0, W, H);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (rnd() - 0.5) * t.grain;
    d[i] += n;
    d[i + 1] += n;
    d[i + 2] += n * 0.9;
  }
  ctx.putImageData(img, 0, 0);

  // Screen lines: a handmade sheet keeps a faint print of the bamboo screen
  // it was formed on, fine lines one way and wider-spaced threads the other.
  if (t.laid > 0) {
    ctx.lineWidth = 1;
    for (let y = 3 + rnd() * 4; y < H; y += 6.5) {
      ctx.strokeStyle = `rgba(110,90,60,${t.laid * (0.5 + rnd() * 0.5)})`;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y + (rnd() - 0.5) * 3);
      ctx.stroke();
    }
    ctx.lineWidth = 2.5;
    for (let x = 60 + rnd() * 60; x < W; x += 150 + rnd() * 14) {
      ctx.strokeStyle = `rgba(255,253,244,${t.laid * 2.2})`;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + (rnd() - 0.5) * 6, H);
      ctx.stroke();
    }
  }

  // Fibres. Long ones wander and fade out at both ends.
  ctx.lineCap = "round";
  for (const set of t.fibres) {
    for (let i = 0; i < set.n; i++) {
      const len = between(set.len);
      const x = rnd() * W;
      const y = rnd() * H;
      const a = rnd() * Math.PI * 2;
      const alpha = between(set.alpha);
      ctx.lineWidth = between(set.width);
      const ex = x + Math.cos(a) * len;
      const ey = y + Math.sin(a) * len;
      const nx = Math.cos(a + Math.PI / 2);
      const ny = Math.sin(a + Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(x, y);
      if (len > 45) {
        const g = ctx.createLinearGradient(x, y, ex, ey);
        g.addColorStop(0, `rgba(${set.rgb},0)`);
        g.addColorStop(0.2, `rgba(${set.rgb},${alpha})`);
        g.addColorStop(0.8, `rgba(${set.rgb},${alpha})`);
        g.addColorStop(1, `rgba(${set.rgb},0)`);
        ctx.strokeStyle = g;
        const b1 = (rnd() - 0.5) * len * 0.55;
        const b2 = (rnd() - 0.5) * len * 0.55;
        ctx.bezierCurveTo(
          x + (ex - x) * 0.33 + nx * b1,
          y + (ey - y) * 0.33 + ny * b1,
          x + (ex - x) * 0.66 + nx * b2,
          y + (ey - y) * 0.66 + ny * b2,
          ex,
          ey,
        );
      } else {
        ctx.strokeStyle = `rgba(${set.rgb},${alpha})`;
        const bend = (rnd() - 0.5) * len * 0.5;
        ctx.quadraticCurveTo((x + ex) / 2 + nx * bend, (y + ey) / 2 + ny * bend, ex, ey);
      }
      ctx.stroke();
    }
  }

  if (t.sheen > 0) {
    const g = ctx.createLinearGradient(0, H * 0.1, W, H * 0.75);
    g.addColorStop(0.15, "rgba(255,252,240,0)");
    g.addColorStop(0.45, `rgba(255,252,240,${t.sheen})`);
    g.addColorStop(0.75, "rgba(255,252,240,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  // Edges sit a touch darker, as a thin sheet does on a dark underlay.
  const edge = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.78);
  edge.addColorStop(0, "rgba(120,100,70,0)");
  edge.addColorStop(1, `rgba(120,100,70,${t.edge})`);
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, W, H);

  if (t.deckle > 0) deckle(ctx, t, rnd);
}

/**
 * Deckle: the uneven, feathered edge a sheet has when it is formed by hand
 * and never trimmed. Cut away an irregular margin, thin it, and leave a few
 * fibres trailing past it.
 */
function deckle(ctx: CanvasRenderingContext2D, t: Texture, rnd: () => number): void {
  const W = SHEET_W;
  const H = SHEET_H;
  const o = [rnd() * 500, rnd() * 500, rnd() * 500, rnd() * 500];
  const inset = (k: number, side: number, scale: number) =>
    t.deckle *
    scale *
    (0.12 +
      0.88 *
        (0.6 * smooth(k / 95 + o[side]) +
          0.3 * smooth(k / 21 + o[side] * 2) +
          0.1 * smooth(k / 6 + o[side] * 3)));

  ctx.save();
  ctx.globalCompositeOperation = "destination-out";
  ctx.fillStyle = "#000";
  for (const pass of [
    { scale: 1, alpha: 1 },
    { scale: 1.6, alpha: 0.35 },
  ]) {
    ctx.globalAlpha = pass.alpha;
    // Each side on its own, so the corners where two sides overlap are cut too.
    const cut = (trace: () => void) => {
      ctx.beginPath();
      trace();
      ctx.closePath();
      ctx.fill();
    };
    cut(() => {
      ctx.moveTo(0, 0);
      for (let x = 0; x <= W; x += 5) ctx.lineTo(x, inset(x, 0, pass.scale));
      ctx.lineTo(W, 0);
    });
    cut(() => {
      ctx.moveTo(0, H);
      for (let x = 0; x <= W; x += 5) ctx.lineTo(x, H - inset(x, 1, pass.scale));
      ctx.lineTo(W, H);
    });
    cut(() => {
      ctx.moveTo(0, 0);
      for (let y = 0; y <= H; y += 5) ctx.lineTo(inset(y, 2, pass.scale), y);
      ctx.lineTo(0, H);
    });
    cut(() => {
      ctx.moveTo(W, 0);
      for (let y = 0; y <= H; y += 5) ctx.lineTo(W - inset(y, 3, pass.scale), y);
      ctx.lineTo(W, H);
    });
  }
  ctx.restore();

  // Stray fibres reaching past the edge.
  ctx.lineCap = "round";
  for (let i = 0; i < 380; i++) {
    const side = Math.floor(rnd() * 4);
    const k = rnd() * (side < 2 ? W : H);
    const depth = inset(k, side, 1);
    const reach = depth * (0.2 + rnd() * 0.6);
    const drift = (rnd() - 0.5) * t.deckle * 2.4;
    let x0: number, y0: number, x1: number, y1: number;
    if (side === 0) [x0, y0, x1, y1] = [k, depth + 3, k + drift, depth - reach];
    else if (side === 1) [x0, y0, x1, y1] = [k, H - depth - 3, k + drift, H - depth + reach];
    else if (side === 2) [x0, y0, x1, y1] = [depth + 3, k, depth - reach, k + drift];
    else [x0, y0, x1, y1] = [W - depth - 3, k, W - depth + reach, k + drift];
    ctx.strokeStyle = `rgba(250,245,232,${0.35 + rnd() * 0.4})`;
    ctx.lineWidth = 0.6 + rnd() * 0.9;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  }
}
