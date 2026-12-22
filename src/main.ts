import { Brush } from "./brush";
import { PAPERS, SHEET_H, SHEET_W, drawPaper, paperById, type PaperDef } from "./paper";
import { Sound } from "./sound";
import { loadSheet, saveSheet } from "./store";

const LAST_PAPER = "kami:paper";
const WELCOMED = "kami:welcomed";
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const desk = $("desk");
const mat = $("mat");
const sheet = $("sheet");
const paper = $<HTMLCanvasElement>("paper");
const ink = $<HTMLCanvasElement>("ink");
const guide = $("guide");
const copy = $("copy");
const papersEl = $("papers");
const suzuri = $<HTMLButtonElement>("suzuri");
const soundBtn = $<HTMLButtonElement>("soundBtn");
const guideBtn = $<HTMLButtonElement>("guideBtn");
const newBtn = $<HTMLButtonElement>("newBtn");
const saveBtn = $<HTMLButtonElement>("saveBtn");
const howBtn = $<HTMLButtonElement>("howBtn");
const introBtn = $<HTMLButtonElement>("introBtn");
const stepsEl = $("steps");
const tray = document.querySelector<HTMLElement>(".tray")!;

const sound = new Sound();
const newSeed = () => (Math.random() * 1e9) | 0;
const reduceMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const wait = (ms: number) => new Promise((r) => window.setTimeout(r, ms));

let current: PaperDef = paperById(localStorage.getItem(LAST_PAPER));
let seed = newSeed();
let saveTimer = 0;
let askedToPersist = false;
let changing = false;

function showLoad(load: number): void {
  suzuri.style.setProperty("--load", load.toFixed(3));
  suzuri.classList.toggle("is-thirsty", load < 0.12);
}

const brush = new Brush(ink, {
  onLoad: showLoad,
  onMove(speed, pressure) {
    sound.brush(speed, pressure, brush.load);
  },
  onLift() {
    sound.lift();
    queueSave();
  },
  onTouch() {
    sound.unlock();
    if (!askedToPersist) {
      askedToPersist = true;
      void navigator.storage?.persist?.();
    }
  },
  onStroke({ length, speed }) {
    if (length < 220) return;
    if (speed < 0.9) tick("slow");
    if (speed > 1.8) tick("fast");
  },
  onHold() {
    tick("hold");
  },
});

/* ---------- layout: fit the sheet to the space between header and copy ---------- */

function fit(): void {
  const r = desk.getBoundingClientRect();
  const cs = getComputedStyle(desk);
  const padX = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight);
  const padY = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
  const gap = parseFloat(cs.columnGap) || 0;
  const rowGap = parseFloat(cs.rowGap) || 0;
  const matPad = parseFloat(getComputedStyle(mat).getPropertyValue("--mat-pad")) || 12;
  const stacked = cs.flexDirection === "column";
  const availW = r.width - padX - matPad * 2 - (stacked ? 0 : tray.offsetWidth + gap);
  const availH = r.height - padY - matPad * 2 - (stacked ? tray.offsetHeight + rowGap : 0);
  const ratio = SHEET_W / SHEET_H;
  const h = Math.max(120, Math.min(availH, availW / ratio));
  mat.style.setProperty("--sheet-h", `${h}px`);
  mat.style.setProperty("--sheet-w", `${h * ratio}px`);
}
new ResizeObserver(fit).observe(desk);

/* ---------- saving: each paper keeps its own sheet on this device ---------- */

const keyOf = (p: PaperDef) => `${p.id}-current`;

function inkBlob(): Promise<Blob | null> {
  return new Promise((resolve) => ink.toBlob(resolve, "image/png"));
}

async function saveNow(): Promise<void> {
  clearTimeout(saveTimer);
  const target = current;
  const snapshot = { load: brush.load, seed };
  const blob = await inkBlob();
  if (!blob) return;
  try {
    await saveSheet(keyOf(target), { ink: blob, ...snapshot });
  } catch (err) {
    console.warn("Could not save the sheet on this device", err);
  }
}

function queueSave(): void {
  clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => void saveNow(), 500);
}

/** Put a paper on the desk, with whatever was last written on it. */
async function lay(def: PaperDef): Promise<void> {
  current = def;
  localStorage.setItem(LAST_PAPER, def.id);
  brush.paper = def.ink;
  sound.rough = def.ink.rough;
  brush.clear();
  seed = newSeed();
  try {
    const saved = await loadSheet(keyOf(def));
    if (saved) {
      seed = saved.seed;
      const bmp = await createImageBitmap(saved.ink);
      ink.getContext("2d")!.drawImage(bmp, 0, 0);
      brush.load = saved.load;
      showLoad(saved.load);
    }
  } catch (err) {
    console.warn("Could not read the saved sheet", err);
  }
  drawPaper(paper, def, seed);
  sheet.style.background = def.tex.base;
}

/* ---------- copy and paper picker ---------- */

function describe(def: PaperDef): void {
  $("paperKanji").textContent = def.kanji;
  $("paperGloss").textContent = `(${def.reading}) ${def.gloss}`;
  $("paperTitle").textContent = def.title;
  $("paperAside").textContent = def.aside;
  document.title = `Kami — ${def.name}`;
  for (const chip of papersEl.querySelectorAll<HTMLButtonElement>(".chip")) {
    chip.setAttribute("aria-pressed", String(chip.dataset.id === def.id));
  }
}

for (const def of PAPERS) {
  const chip = document.createElement("button");
  chip.type = "button";
  chip.className = "chip";
  chip.dataset.id = def.id;
  chip.setAttribute("aria-label", `${def.name} paper`);
  chip.innerHTML = `<span class="chip__sheet" style="--c:${def.tex.base}"><span lang="ja">${def.kanji}</span></span><span class="chip__name">${def.name}</span>`;
  chip.addEventListener("click", () => void switchTo(def));
  papersEl.append(chip);
}

/** Slide the sheet away, run the change, slide the next sheet in. */
async function changeSheet(change: () => Promise<void> | void): Promise<void> {
  if (changing || brush.busy) return;
  changing = true;
  sound.unlock();
  sound.rustle();
  const still = reduceMotion();
  sheet.classList.add("is-leaving");
  copy.classList.add("is-swapping");
  await wait(still ? 0 : 420);
  await change();
  sheet.classList.remove("is-leaving");
  sheet.classList.add("is-entering");
  void sheet.offsetWidth;
  sheet.classList.remove("is-entering");
  copy.classList.remove("is-swapping");
  changing = false;
}

async function switchTo(def: PaperDef): Promise<void> {
  if (def.id === current.id || changing || brush.busy) return;
  await saveNow();
  await changeSheet(async () => {
    await lay(def);
    describe(def);
  });
}

/* ---------- first visit: a short practice on the real sheet ---------- */

function onboarding(): boolean {
  return copy.dataset.mode === "intro";
}

function tick(step: string): void {
  if (!onboarding()) return;
  const li = stepsEl.querySelector<HTMLLIElement>(`[data-step="${step}"]`);
  if (!li || li.classList.contains("is-done")) return;
  li.classList.add("is-done");
  markNext();
}

function markNext(): void {
  const items = [...stepsEl.querySelectorAll<HTMLLIElement>("li")];
  const next = items.find((li) => !li.classList.contains("is-done"));
  items.forEach((li) => li.classList.toggle("is-next", li === next));
  introBtn.textContent = next ? "Skip" : "Begin";
  introBtn.classList.toggle("pill--solid", !next);
}

function startOnboarding(): void {
  stepsEl.querySelectorAll("li").forEach((li) => li.classList.remove("is-done"));
  markNext();
  copy.dataset.mode = "intro";
}

async function endOnboarding(): Promise<void> {
  if (changing || brush.busy) return;
  localStorage.setItem(WELCOMED, "1");
  const practised = stepsEl.querySelector(".is-done") !== null;
  if (practised) {
    // Practice marks go; the first real sheet is clean and the brush is full.
    await changeSheet(() => {
      brush.clear();
      brush.dip();
      seed = newSeed();
      drawPaper(paper, current, seed);
      delete copy.dataset.mode;
      queueSave();
    });
  } else {
    delete copy.dataset.mode;
  }
}

introBtn.addEventListener("click", () => void endOnboarding());
howBtn.addEventListener("click", () => {
  if (onboarding()) void endOnboarding();
  else startOnboarding();
});

/* ---------- tools ---------- */

suzuri.addEventListener("click", () => {
  tick("dip");
  sound.unlock();
  sound.dip();
  brush.dip();
  suzuri.classList.remove("is-dipping");
  void suzuri.offsetWidth;
  suzuri.classList.add("is-dipping");
  queueSave();
});

for (const btn of document.querySelectorAll<HTMLButtonElement>(".size")) {
  btn.addEventListener("click", () => {
    brush.base = Number(btn.dataset.size);
    document.querySelectorAll(".size").forEach((b) => b.classList.toggle("is-active", b === btn));
  });
}

guideBtn.addEventListener("click", () => {
  const on = guide.hidden;
  guide.hidden = !on;
  guideBtn.setAttribute("aria-pressed", String(on));
});

soundBtn.addEventListener("click", () => {
  const on = !sound.enabled;
  sound.unlock();
  sound.setEnabled(on);
  soundBtn.setAttribute("aria-pressed", String(on));
  soundBtn.textContent = on ? "Sound on" : "Sound off";
});

newBtn.addEventListener("click", () => {
  void changeSheet(() => {
    brush.clear();
    seed = newSeed();
    drawPaper(paper, current, seed);
    queueSave();
  });
});

/** The finished sheet as one image: ink multiplied over the paper. */
function compose(): HTMLCanvasElement {
  const out = document.createElement("canvas");
  out.width = SHEET_W;
  out.height = SHEET_H;
  const ctx = out.getContext("2d")!;
  ctx.drawImage(paper, 0, 0);
  ctx.globalCompositeOperation = "multiply";
  ctx.drawImage(ink, 0, 0);
  return out;
}

saveBtn.addEventListener("click", async () => {
  const blob = await new Promise<Blob | null>((res) => compose().toBlob(res, "image/png"));
  if (!blob) return;
  const stamp = new Date().toISOString().slice(0, 10);
  const file = new File([blob], `${current.id}-${stamp}.png`, { type: "image/png" });
  // Phones and tablets offer their own "save image" sheet; elsewhere, download.
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (err) {
      if ((err as DOMException).name === "AbortError") return;
    }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = file.name;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(a.href), 2000);
});

// Stop the page itself from zooming under a writing hand.
document.addEventListener("gesturestart", (e) => e.preventDefault());

/* ---------- start ---------- */

fit();
describe(current);
if (!localStorage.getItem(WELCOMED) || new URLSearchParams(location.search).has("intro")) {
  startOnboarding();
}
void lay(current).then(() => {
  // ?demo draws a few strokes, for checking the brush without a hand.
  // ?demo&paper=kozo picks the sheet.
  const q = new URLSearchParams(location.search);
  if (!q.has("demo")) return;
  const def = paperById(q.get("paper") ?? current.id);
  current = def;
  brush.paper = def.ink;
  drawPaper(paper, def, seed);
  describe(def);
  brush.clear();
  brush.dip();
  const line = (x0: number, y0: number, x1: number, y1: number, ms: number, t0: number) => {
    const pts = [];
    const n = 40;
    for (let i = 0; i <= n; i++) {
      const k = i / n;
      pts.push({
        x: x0 + (x1 - x0) * k + Math.sin(k * 3) * 14,
        y: y0 + (y1 - y0) * k,
        t: t0 + ms * k,
      });
    }
    brush.simulate(pts);
  };
  line(250, 330, 850, 300, 900, 0); // slow: full and wet
  line(550, 200, 560, 1250, 1400, 2000); // slow vertical
  line(240, 620, 880, 1180, 260, 5000); // fast: thin, breaking
  brush.load = 0.3;
  line(880, 560, 220, 1220, 900, 7000); // low on ink
  brush.load = 0.16;
  line(200, 1380, 900, 1380, 800, 9000); // nearly empty
});
