const SHU = "#bc2d29"; // ginshu, the red of seal paste

/**
 * Press a square seal onto the sheet: white character on a red block, a
 * little worn and never quite straight.
 */
export async function stampSeal(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  char: string,
): Promise<void> {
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
  const r = size * 0.09;
  g.fillStyle = SHU;
  g.beginPath();
  g.moveTo(-h + r, -h);
  g.arcTo(h, -h, h, h, r);
  g.arcTo(h, h, -h, h, r);
  g.arcTo(-h, h, -h, -h, r);
  g.arcTo(-h, -h, h, -h, r);
  g.closePath();
  g.fill();

  g.globalCompositeOperation = "destination-out";
  g.font = `${size * 0.74}px "Yuji Syuku", "Shippori Mincho", serif`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(char, 0, size * 0.04);

  // Wear: specks where the paste did not take, and one corner pressed lighter.
  for (let i = 0; i < 260; i++) {
    g.globalAlpha = 0.4 + Math.random() * 0.6;
    g.beginPath();
    g.arc((Math.random() - 0.5) * size, (Math.random() - 0.5) * size, 0.4 + Math.random() * 1.9, 0, Math.PI * 2);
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
