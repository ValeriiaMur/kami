import { PAPERS, type PaperDef } from "./paper";

export interface Word {
  char: string;
  reading: string;
  meaning: string;
}

/** Single characters, each a common word on its own. */
export const WORDS: Word[] = [
  { char: "永", reading: "ei", meaning: "eternity" },
  { char: "花", reading: "hana", meaning: "flower" },
  { char: "月", reading: "tsuki", meaning: "moon" },
  { char: "風", reading: "kaze", meaning: "wind" },
  { char: "水", reading: "mizu", meaning: "water" },
  { char: "山", reading: "yama", meaning: "mountain" },
  { char: "心", reading: "kokoro", meaning: "heart" },
  { char: "雪", reading: "yuki", meaning: "snow" },
  { char: "光", reading: "hikari", meaning: "light" },
  { char: "道", reading: "michi", meaning: "way" },
  { char: "空", reading: "sora", meaning: "sky" },
  { char: "雨", reading: "ame", meaning: "rain" },
  { char: "木", reading: "ki", meaning: "tree" },
  { char: "火", reading: "hi", meaning: "fire" },
  { char: "星", reading: "hoshi", meaning: "star" },
  { char: "夢", reading: "yume", meaning: "dream" },
  { char: "和", reading: "wa", meaning: "harmony" },
  { char: "無", reading: "mu", meaning: "nothingness" },
  { char: "川", reading: "kawa", meaning: "river" },
  { char: "森", reading: "mori", meaning: "forest" },
  { char: "音", reading: "oto", meaning: "sound" },
  { char: "海", reading: "umi", meaning: "sea" },
  { char: "石", reading: "ishi", meaning: "stone" },
  { char: "土", reading: "tsuchi", meaning: "earth" },
  { char: "雲", reading: "kumo", meaning: "cloud" },
  { char: "竹", reading: "take", meaning: "bamboo" },
  { char: "鳥", reading: "tori", meaning: "bird" },
];

export interface Day {
  /** Local date, YYYY-MM-DD. */
  date: string;
  label: string;
  paper: PaperDef;
  word: Word;
}

/** The day chooses the paper and the character; everyone gets the same pair. */
export function today(now = new Date()): Day {
  const y = now.getFullYear();
  const m = now.getMonth();
  const d = now.getDate();
  const n = Math.floor(Date.UTC(y, m, d) / 86400000);
  const pad = (v: number) => String(v).padStart(2, "0");
  return {
    date: `${y}-${pad(m + 1)}-${pad(d)}`,
    label: now.toLocaleDateString(undefined, { day: "numeric", month: "long" }),
    paper: PAPERS[n % PAPERS.length],
    word: WORDS[n % WORDS.length],
  };
}
