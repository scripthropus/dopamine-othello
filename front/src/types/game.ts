export type CellValue = 0 | 1 | 2; // 0: EMPTY, 1: BLACK, 2: WHITE
export type Player = 1 | 2;
export type GameMode = "cpu" | "local" | "online";
export type OnlineRole = Player | "SPECTATOR" | null;

export type CpuLevel =
  | "sandbag"
  | "weak"
  | "mid"
  | "strong"
  | "extreme"
  | "master"
  | "supreme"
  | "god";

export interface Coord {
  r: number;
  c: number;
}

export interface MoveOption extends Coord {
  flips: Coord[];
}

export interface EngineProgress {
  phase: "mid" | "end";
  depth?: number;
  empties: number;
}
