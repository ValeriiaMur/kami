const SHU = "#bc2d29"; // ginshu, the red of seal paste

export interface SealDesign {
  /** One character, or two at most. */
  char: string;
  shape: "square" | "round";
  /** haku: white character on a red block. shu: red character inside a red line. */
  style: "haku" | "shu";
}

export const DEFAULT_SEAL: SealDesign = { char: "紙", shape: "square", style: "haku" };

/** Press a seal onto the sheet: a little worn and never quite straight. */
export async function stampSeal(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  design: SealDesign,
): Promise<void> {
  const char = design.char.trim() || DEFAULT_SEAL.char;
  try {
    await document.fonts.load(`${size}px "Yuji Syuku"`, char);
  } catch {
    // The fallback serif will do.
  }
  const pad = size * 0.2;
  const c = document.createElement("canvas");
  c.width = c.height = Math.ceil(size + pad * 2);
  const g = c.getContext("2d")!;
  g.translate(c.width / 2, c.height / 2);
  g.rotate((Math.random() - 0.5) * 0.12);

  const h = size / 2;
  const outline = (inset: number) => {
    const k = h - inset;
    g.beginPath();
    if (design.shape === "round") {
      g.arc(0, 0, k, 0, Math.PI * 2);
    } else {
      const r = size * 0.09;
      g.moveTo(-k + r, -k);
      g.arcTo(k, -k, k, k, r);
      g.arcTo(k, k, -k, k, r);
      g.arcTo(-k, k, -k, -k, r);
      g.arcTo(-k, -k, k, -k, r);
      g.closePath();
    }
  };

  const glyphs = [...char].slice(0, 2);
  const fontSize = size * (glyphs.length > 1 ? 0.44 : design.shape === "round" ? 0.62 : 0.72);
  g.font = `${fontSize}px "Yuji Syuku", "Shippori Mincho", serif`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  const write = () => {
    // Two characters stack top to bottom, as on a real seal.
    glyphs.forEach((ch, i) => {
      const dy = glyphs.length > 1 ? (i - 0.5) * fontSize * 0.98 : 0;
      g.fillText(ch, 0, dy + fontSize * 0.05);
    });
  };

  g.fillStyle = SHU;
  g.strokeStyle = SHU;
  if (design.style === "haku") {
    outline(0);
    g.fill();
    g.globalCompositeOperation = "destination-out";
    write();
  } else {
    g.lineWidth = size * 0.065;
    outline(size * 0.035);
    g.stroke();
    write();
    g.globalCompositeOperation = "destination-out";
  }

  // Wear: specks where the paste did not take, and one corner pressed lighter.
  for (let i = 0; i < 260; i++) {
    g.globalAlpha = 0.4 + Math.random() * 0.6;
    g.beginPath();
    g.arc(
      (Math.random() - 0.5) * size,
      (Math.random() - 0.5) * size,
      (0.4 + Math.random() * 1.9) * (size / 104),
      0,
      Math.PI * 2,
    );
    g.fill();
  }
  const cx = (Math.random() < 0.5 ? -1 : 1) * h;
  const cy = (Math.random() < 0.5 ? -1 : 1) * h;
  const fade = g.createRadialGradient(cx, cy, 0, cx, cy, size * 0.7);
  fade.addColorStop(0, "rgba(0,0,0,0.4)");
  fade.addColorStop(1, "rgba(0,0,0,0)");
  g.globalAlpha = 1;
  g.fillStyle = fade;
  g.fillRect(-h, -h, size, size);

  ctx.save();
  ctx.globalAlpha = 0.93;
  ctx.drawImage(c, x - c.width / 2, y - c.height / 2);
  ctx.restore();
}
