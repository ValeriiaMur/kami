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
      edge: 0.08,
    },
  },
];

export function paperById(id: string | null): PaperDef {
  return PAPERS.find((p) => p.id === id) ?? PAPERS[0];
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

  // Fibres.
  ctx.lineCap = "round";
  for (const set of t.fibres) {
    for (let i = 0; i < set.n; i++) {
      const len = between(set.len);
      const x = rnd() * W;
      const y = rnd() * H;
      const a = rnd() * Math.PI * 2;
      const bend = (rnd() - 0.5) * len * 0.5;
      const ex = x + Math.cos(a) * len;
      const ey = y + Math.sin(a) * len;
      const cx = (x + ex) / 2 + Math.cos(a + Math.PI / 2) * bend;
      const cy = (y + ey) / 2 + Math.sin(a + Math.PI / 2) * bend;
      ctx.strokeStyle = `rgba(${set.rgb},${between(set.alpha)})`;
      ctx.lineWidth = between(set.width);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(cx, cy, ex, ey);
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
}
