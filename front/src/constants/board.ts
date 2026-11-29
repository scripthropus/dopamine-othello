import type { CpuLevel } from "../types/game";
export const EMPTY = 0 as const;
export const BLACK = 1 as const;
export const WHITE = 2 as const;

export const DIRS: ReadonlyArray<readonly [number, number]> = [
  [-1, -1],
  [-1, 0],
  [-1, 1],
  [0, -1],
  [0, 1],
  [1, -1],
  [1, 0],
  [1, 1],
];

export const CORNER_KEYS = new Set(["0,0", "0,7", "7,0", "7,7"]);
export const TRUE_GOD_STORAGE_KEY =
  "hyper_dopamine_othello_true_god_unlocked_v1";

export const CPU_LEVEL_LABELS: Record<CpuLevel, string> = {
  sandbag: "忖度",
  weak: "弱",
  mid: "中",
  strong: "強",
  extreme: "極",
  master: "達人",
  supreme: "最強",
  god: "神",
};
