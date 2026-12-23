import { Brush } from "./brush";
import { PAPERS, SHEET_H, SHEET_W, drawPaper, paperById, type PaperDef } from "./paper";
import { today, type Day } from "./ritual";
import { DEFAULT_SEAL, stampSeal, type SealDesign } from "./seal";
import { Sound } from "./sound";
import { addToBox, listBox, loadSheet, saveSheet, type SavedSheet } from "./store";

type Mode = "desk" | "ritual";
type Step = "grind" | "write" | "seal" | "kept";

const LAST_PAPER = "kami:paper";
const LAST_MODE = "kami:mode";
const WELCOMED = "kami:welcomed";
const RITUAL_KEY = "ritual-current";
const SEAL = "kami:seal";
/** Ink thinned with water. */
const PALE = 0.42;

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const stage = $("stage");
const desk = $("desk");
const mat = $("mat");
const sheet = $("sheet");
const paper = $<HTMLCanvasElement>("paper");
const ink = $<HTMLCanvasElement>("ink");
const wet = $<HTMLCanvasElement>("wet");
const guide = $("guide");
const copy = $("copy");
const papersEl = $("papers");
const stepsEl = $("steps");
const grind = $("grind");
const grindStick = $("grindStick");
const box = $("box");
const boxGrid = $("boxGrid");
const toast = $("toast");
const suzuri = $<HTMLButtonElement>("suzuri");
const soundBtn = $<HTMLButtonElement>("soundBtn");
const guideBtn = $<HTMLButtonElement>("guideBtn");
const newBtn = $<HTMLButtonElement>("newBtn");
const saveBtn = $<HTMLButtonElement>("saveBtn");
const howBtn = $<HTMLButtonElement>("howBtn");
const sealBtn = $<HTMLButtonElement>("sealBtn");
const tray = document.querySelector<HTMLElement>(".tray")!;
const inkCtx = () => ink.getContext("2d")!;

const sound = new Sound();
const query = new URLSearchParams(location.search);
const newSeed = () => (Math.random() * 1e9) | 0;
const reduceMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const wait = (ms: number) => new Promise((r) => window.setTimeout(r, ms));

let mode: Mode = localStorage.getItem(LAST_MODE) === "ritual" ? "ritual" : "desk";
let step: Step = "grind";
let day: Day = today();
let current: PaperDef = paperById(localStorage.getItem(LAST_PAPER));
let seed = newSeed();
let wrote = false;
let saveTimer = 0;
let calmTimer = 0;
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
    // In the ritual the room goes quiet while you write, and returns after.
    clearTimeout(calmTimer);
    calmTimer = window.setTimeout(() => stage.classList.remove("is-writing"), 900);
  },
  onTouch() {
    sound.unlock();
    clearTimeout(calmTimer);
    stage.classList.add("is-writing");
    if (!askedToPersist) {
      askedToPersist = true;
      void navigator.storage?.persist?.();
    }
  },
  onStroke({ length, speed }) {
    if (mode === "ritual" && length > 20 && !wrote) {
      wrote = true;
      sealBtn.disabled = false;
    }
    if (length < 220) return;
    if (speed < 0.9) tick("slow");
    if (speed > 1.8) tick("fast");
  },
  onHold() {
    tick("hold");
  },
});

brush.useWetLayer(wet);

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

/* ---------- saving ---------- */

const deskKey = (p: PaperDef) => `${p.id}-current`;

function inkBlob(): Promise<Blob | null> {
  return new Promise((resolve) => ink.toBlob(resolve, "image/png"));
}

async function saveNow(): Promise<void> {
  clearTimeout(saveTimer);
  if (mode === "ritual" && step === "grind") return;
  const key = mode === "ritual" ? RITUAL_KEY : deskKey(current);
  const meta =
    mode === "ritual"
      ? { load: brush.load, seed, date: day.date, step, wrote }
      : { load: brush.load, seed };
  const blob = await inkBlob();
  if (!blob) return;
  try {
    await saveSheet(key, { ink: blob, ...meta });
  } catch (err) {
    console.warn("Could not save the sheet on this device", err);
  }
}

function queueSave(): void {
  clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => void saveNow(), 500);
}

async function read(key: string): Promise<SavedSheet | undefined> {
  try {
    return await loadSheet(key);
  } catch (err) {
    console.warn("Could not read the saved sheet", err);
    return undefined;
  }
}

/** Put the current paper on the desk, with saved ink if there is any. */
async function paint(saved?: SavedSheet): Promise<void> {
  brush.clear();
  seed = saved?.seed ?? newSeed();
  if (saved) {
    inkCtx().drawImage(await createImageBitmap(saved.ink), 0, 0);
    brush.load = saved.load;
  }
  showLoad(brush.load);
  brush.paper = current.ink;
  sound.rough = current.ink.rough;
  drawPaper(paper, current, seed);
  // A handmade sheet has an uneven edge, so nothing square sits behind it.
  sheet.classList.toggle("is-deckled", current.tex.deckle > 0);
  sheet.style.background = current.tex.deckle > 0 ? "transparent" : current.tex.base;
}

/** The finished sheet as one image: ink multiplied over the paper. */
function compose(): Promise<Blob | null> {
  const out = document.createElement("canvas");
  out.width = SHEET_W;
  out.height = SHEET_H;
  const ctx = out.getContext("2d")!;
  ctx.drawImage(paper, 0, 0);
  ctx.globalCompositeOperation = "multiply";
  ctx.drawImage(ink, 0, 0);
  // Keep ink off the bare underlay past an uneven edge.
  ctx.globalCompositeOperation = "destination-in";
  ctx.drawImage(paper, 0, 0);
  return new Promise((res) => out.toBlob(res, "image/png"));
}

/* ---------- moving between sheets and modes ---------- */

/** Slide the sheet away, run the change, slide the next sheet in. */
async function changeSheet(change: () => Promise<void> | void): Promise<void> {
  if (changing || brush.busy) return;
  changing = true;
  sound.unlock();
  sound.rustle();
  sheet.classList.add("is-leaving");
  copy.classList.add("is-swapping");
  await wait(reduceMotion() ? 0 : 420);
  await change();
  sheet.classList.remove("is-leaving");
  sheet.classList.add("is-entering");
  void sheet.offsetWidth;
  sheet.classList.remove("is-entering");
  copy.classList.remove("is-swapping");
  changing = false;
}

function showMode(): void {
  stage.dataset.mode = mode;
  localStorage.setItem(LAST_MODE, mode);
  for (const b of document.querySelectorAll<HTMLButtonElement>(".menu [data-go]")) {
    if (b.dataset.go === mode) b.setAttribute("aria-current", "page");
    else b.removeAttribute("aria-current");
  }
}

async function enterDesk(def: PaperDef = paperById(localStorage.getItem(LAST_PAPER))): Promise<void> {
  mode = "desk";
  showMode();
  delete stage.dataset.step;
  if (copy.dataset.mode === "ritual") delete copy.dataset.mode;
  current = def;
  localStorage.setItem(LAST_PAPER, def.id);
  brush.enabled = true;
  const saved = await read(deskKey(def));
  if (!saved && brush.load < 0.05) brush.load = 1;
  await paint(saved);
  describe(def);
}

async function enterRitual(): Promise<void> {
  mode = "ritual";
  brush.setDensity(1);
  $("paleBtn").setAttribute("aria-pressed", "false");
  showMode();
  copy.dataset.mode = "ritual";
  guide.hidden = true;
  guideBtn.setAttribute("aria-pressed", "false");
  day = today();
  current = day.paper;
  $("ritChar").textContent = day.word.char;
  $("ritTitle").textContent = `${cap(day.word.reading)} — ${day.word.meaning}`;
  $("ritOn").textContent = `on ${day.paper.name.toLowerCase()} · ${day.label}`;
  document.title = `Kami — ${day.word.char}`;
  const saved = await read(RITUAL_KEY);
  if (saved && saved.date === day.date) {
    await paint(saved);
    wrote = Boolean(saved.wrote);
    setStep((saved.step as Step) ?? "write");
    if (step === "seal") previewSeal();
  } else {
    brush.load = 0;
    await paint();
    wrote = false;
    setStep("grind");
  }
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

async function go(target: Mode): Promise<void> {
  if (changing || brush.busy) return;
  if (target === mode && !onboarding()) return;
  if (onboarding()) delete copy.dataset.mode;
  await saveNow();
  await changeSheet(() => (target === "ritual" ? enterRitual() : enterDesk()));
}

for (const b of document.querySelectorAll<HTMLButtonElement>(".menu [data-go]")) {
  b.addEventListener("click", () => {
    if (b.dataset.go === "box") void openBox();
    else void go(b.dataset.go as Mode);
  });
}

/* ---------- desk: copy and paper picker ---------- */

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
  chip.addEventListener("click", async () => {
    if (def.id === current.id || changing || brush.busy) return;
    await saveNow();
    await changeSheet(() => enterDesk(def));
  });
  papersEl.append(chip);
}

/* ---------- ritual: grind, write once, seal, keep ---------- */

const RITUAL_TEXT: Record<Step, string> = {
  grind: "Grind the ink. Move in slow circles on the stone until the well is full.",
  write:
    "One sheet, written once. Look at the character, then write it in your own time. Dip when the brush runs dry.",
  seal: "Touch the sheet where your seal should sit.",
  kept: "Kept in your box. Tomorrow brings another paper and another character.",
};

function setStep(next: Step): void {
  step = next;
  stage.dataset.step = next;
  $("ritText").textContent = RITUAL_TEXT[next];
  brush.enabled = next === "write";
  sealBtn.disabled = !wrote;
  if (next === "grind") {
    ground = 0;
    grind.style.setProperty("--p", "0");
  }
}

let ground = 0;
let grinding: { x: number; y: number; t: number } | null = null;

grind.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  sound.unlock();
  grind.setPointerCapture(e.pointerId);
  grinding = { x: e.clientX, y: e.clientY, t: e.timeStamp };
  grind.classList.add("is-grinding");
  moveStick(e);
});
grind.addEventListener("pointermove", (e) => {
  if (!grinding || step !== "grind") return;
  const d = Math.hypot(e.clientX - grinding.x, e.clientY - grinding.y);
  const dt = Math.max(1, e.timeStamp - grinding.t);
  grinding = { x: e.clientX, y: e.clientY, t: e.timeStamp };
  moveStick(e);
  sound.grind(d / dt);
  // About ten unhurried circles of the stone.
  ground = Math.min(1, ground + d / (grind.clientWidth * 9));
  grind.style.setProperty("--p", ground.toFixed(3));
  if (ground >= 1) void finishGrinding();
});
const stopGrinding = () => {
  grinding = null;
  grind.classList.remove("is-grinding");
  sound.lift();
};
grind.addEventListener("pointerup", stopGrinding);
grind.addEventListener("pointercancel", stopGrinding);

function moveStick(e: PointerEvent): void {
  const r = grind.getBoundingClientRect();
  grindStick.style.transform = `translate(${e.clientX - r.left}px, ${e.clientY - r.top}px) translate(-50%, -60%) rotate(8deg)`;
}

async function finishGrinding(): Promise<void> {
  if (step !== "grind") return;
  stopGrinding();
  step = "write"; // guard against a second call while the sheet slides in
  await wait(reduceMotion() ? 0 : 500);
  await changeSheet(() => {
    brush.dip();
    setStep("write");
  });
}

sealBtn.addEventListener("click", () => {
  if (step !== "write" || !wrote) return;
  setStep("seal");
  previewSeal();
});

/* your own seal: one or two characters, a shape, and which part is red */

function loadSeal(): SealDesign {
  try {
    return { ...DEFAULT_SEAL, ...JSON.parse(localStorage.getItem(SEAL) ?? "{}") };
  } catch {
    return { ...DEFAULT_SEAL };
  }
}
const seal: SealDesign = loadSeal();
const sealChar = $<HTMLInputElement>("sealChar");
const sealShape = $<HTMLButtonElement>("sealShape");
const sealStyle = $<HTMLButtonElement>("sealStyle");
const sealPreview = $<HTMLCanvasElement>("sealPreview");

function previewSeal(): void {
  localStorage.setItem(SEAL, JSON.stringify(seal));
  sealChar.value = seal.char;
  sealShape.textContent = seal.shape === "square" ? "Square" : "Round";
  sealStyle.textContent = seal.style === "haku" ? "White on red" : "Red on white";
  const ctx = sealPreview.getContext("2d")!;
  void stampSeal(document.createElement("canvas").getContext("2d")!, 0, 0, 8, seal).then(() => {
    ctx.clearRect(0, 0, sealPreview.width, sealPreview.height);
    void stampSeal(ctx, sealPreview.width / 2, sealPreview.height / 2, 80, seal);
  });
}
sealChar.addEventListener("input", () => {
  seal.char = sealChar.value.trim() || DEFAULT_SEAL.char;
  const typed = sealChar.value;
  previewSeal();
  sealChar.value = typed;
});
sealShape.addEventListener("click", () => {
  seal.shape = seal.shape === "square" ? "round" : "square";
  previewSeal();
});
sealStyle.addEventListener("click", () => {
  seal.style = seal.style === "haku" ? "shu" : "haku";
  previewSeal();
});

ink.addEventListener("pointerdown", async (e) => {
  if (mode !== "ritual" || step !== "seal") return;
  e.preventDefault();
  const r = ink.getBoundingClientRect();
  const x = ((e.clientX - r.left) * SHEET_W) / r.width;
  const y = ((e.clientY - r.top) * SHEET_H) / r.height;
  step = "kept"; // one seal only
  sound.unlock();
  sound.thump();
  await stampSeal(inkCtx(), x, y, 104, seal);
  setStep("kept");
  await keep(true);
  await saveNow();
});

$("ritAgainBtn").addEventListener("click", () => {
  void changeSheet(async () => {
    await paint();
    brush.dip();
    wrote = false;
    setStep("write");
    queueSave();
  });
});
$("ritBoxBtn").addEventListener("click", () => void openBox());

/* ---------- box: kept sheets ---------- */

function say(text: string): void {
  toast.textContent = text;
  toast.classList.add("is-on");
  window.setTimeout(() => toast.classList.remove("is-on"), 2200);
}

async function keep(fromRitual: boolean): Promise<void> {
  const image = await compose();
  if (!image) return;
  try {
    await addToBox({
      date: today().date,
      paper: current.name,
      word: fromRitual ? day.word.char : undefined,
      reading: fromRitual ? day.word.reading : undefined,
      image,
    });
    if (!fromRitual) say("Kept in your box");
  } catch (err) {
    console.warn("Could not keep the sheet on this device", err);
    say("Could not keep this sheet");
  }
}

saveBtn.addEventListener("click", () => void keep(false));

let boxUrls: string[] = [];

async function openBox(): Promise<void> {
  boxGrid.textContent = "";
  let items: Awaited<ReturnType<typeof listBox>> = [];
  try {
    items = await listBox();
  } catch (err) {
    console.warn("Could not open the box", err);
  }
  if (items.length === 0) {
    const p = document.createElement("p");
    p.className = "box__empty";
    p.textContent = "Nothing kept yet. Finish a ritual, or press Keep at the open desk.";
    boxGrid.append(p);
  }
  for (const item of items) {
    const url = URL.createObjectURL(item.image);
    boxUrls.push(url);
    const when = new Date(`${item.date}T12:00:00`).toLocaleDateString(undefined, {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
    const card = document.createElement("button");
    card.type = "button";
    card.className = "kept";
    card.setAttribute("aria-label", `Sheet from ${when}. Share or download.`);
    const img = document.createElement("img");
    img.src = url;
    img.alt = "";
    const cap1 = document.createElement("span");
    cap1.className = "kept__when";
    cap1.textContent = when;
    const cap2 = document.createElement("span");
    cap2.className = "kept__what";
    cap2.textContent = item.word ? `${item.word} ${item.reading} · ${item.paper}` : item.paper;
    card.append(img, cap1, cap2);
    card.addEventListener("click", () => void share(item.image, `kami-${item.date}.png`));
    boxGrid.append(card);
  }
  box.hidden = false;
}

$("boxClose").addEventListener("click", () => {
  box.hidden = true;
  boxUrls.forEach((u) => URL.revokeObjectURL(u));
  boxUrls = [];
});

async function share(blob: Blob, name: string): Promise<void> {
  const file = new File([blob], name, { type: "image/png" });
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
  a.download = name;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/* ---------- first visit: a short practice on the real sheet ---------- */

function onboarding(): boolean {
  return copy.dataset.mode === "intro";
}

function tick(name: string): void {
  if (!onboarding()) return;
  const li = stepsEl.querySelector<HTMLLIElement>(`[data-step="${name}"]`);
  if (!li || li.classList.contains("is-done")) return;
  li.classList.add("is-done");
  markNext();
}

function markNext(): void {
  const items = [...stepsEl.querySelectorAll<HTMLLIElement>("li")];
  const next = items.find((li) => !li.classList.contains("is-done"));
  items.forEach((li) => li.classList.toggle("is-next", li === next));
}

async function startOnboarding(): Promise<void> {
  if (mode !== "desk") await go("desk");
  copy.classList.remove("is-practising");
  stepsEl.querySelectorAll("li").forEach((li) => li.classList.remove("is-done"));
  markNext();
  copy.dataset.mode = "intro";
}

async function endOnboarding(target: Mode): Promise<void> {
  if (changing || brush.busy) return;
  localStorage.setItem(WELCOMED, "1");
  // Practice marks go; the first real sheet is clean.
  if (stepsEl.querySelector(".is-done")) {
    brush.clear();
    brush.dip();
  }
  await go(target);
}

// On phones the welcome covers the screen first, then steps aside for the sheet.
$("introStart").addEventListener("click", () => {
  sound.unlock();
  copy.classList.add("is-practising");
});
// On phones the paper's description is folded away until asked for.
$("moreBtn").addEventListener("click", (e) => {
  const open = copy.classList.toggle("is-open");
  (e.currentTarget as HTMLElement).setAttribute("aria-expanded", String(open));
});
$("introRitual").addEventListener("click", () => void endOnboarding("ritual"));
$("introDesk").addEventListener("click", () => void endOnboarding("desk"));
howBtn.addEventListener("click", () => {
  if (onboarding()) void endOnboarding("desk");
  else void startOnboarding();
});

/* ---------- desk tools ---------- */

suzuri.addEventListener("click", () => {
  if (mode === "ritual" && step !== "write") return;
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
});

$("paleBtn").addEventListener("click", (e) => {
  const pale = brush.density === 1;
  brush.setDensity(pale ? PALE : 1);
  (e.currentTarget as HTMLElement).setAttribute("aria-pressed", String(pale));
});

newBtn.addEventListener("click", () => {
  void changeSheet(async () => {
    await paint();
    queueSave();
  });
});

// Stop the page itself from zooming under a writing hand.
document.addEventListener("gesturestart", (e) => e.preventDefault());

/* ---------- start ---------- */

async function start(): Promise<void> {
  fit();
  const first = !localStorage.getItem(WELCOMED) || query.has("intro");
  if (first) mode = "desk";
  if (mode === "ritual") await enterRitual();
  else await enterDesk();
  if (first) await startOnboarding();
  demo();
}

/** ?demo draws sample strokes; ?demo&paper=kozo picks the sheet; ?ritual=write jumps to a step. */
function demo(): void {
  const jump = query.get("ritual");
  if (jump) {
    delete copy.dataset.mode;
    void enterRitual().then(() => {
      if (jump !== "grind") {
        brush.dip();
        wrote = true;
        setStep(jump as Step);
        if (jump === "seal") previewSeal();
      }
      if (query.has("demo")) strokes();
      if (jump === "kept") void stampSeal(inkCtx(), 880, 1330, 104, seal);
    });
    return;
  }
  if (!query.has("demo")) return;
  void enterDesk(paperById(query.get("paper") ?? current.id)).then(strokes);
}

function strokes(): void {
  const was = brush.enabled;
  brush.enabled = true;
  brush.clear();
  brush.dip();
  if (query.has("pale")) brush.setDensity(PALE);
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
  brush.enabled = was;
}

void start();
