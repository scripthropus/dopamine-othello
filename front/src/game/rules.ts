import { BLACK, CORNER_KEYS, DIRS, EMPTY, WHITE } from "../constants/board";
import type { CellValue, CpuLevel, MoveOption, Player } from "../types/game";

export function isCorner(r: number, c: number): boolean {
  return CORNER_KEYS.has(`${r},${c}`);
}

export function createInitialGrid(): CellValue[][] {
  const g: CellValue[][] = Array.from({ length: 8 }, () =>
    Array<CellValue>(8).fill(EMPTY),
  );
  g[3][3] = WHITE;
  g[3][4] = BLACK;
  g[4][3] = BLACK;
  g[4][4] = WHITE;
  return g;
}

export function cloneGrid(g: CellValue[][]): CellValue[][] {
  return g.map((row) => [...row]);
}

export function inBounds(r: number, c: number): boolean {
  return r >= 0 && r < 8 && c >= 0 && c < 8;
}

export function getFlips(
  board: CellValue[][],
  r: number,
  c: number,
  player: Player,
): Array<{ r: number; c: number }> {
  if (!inBounds(r, c) || board[r][c] !== EMPTY) return [];
  const opp: Player = player === BLACK ? WHITE : BLACK;
  const flips: Array<{ r: number; c: number }> = [];

  for (const [dr, dc] of DIRS) {
    let nr = r + dr;
    let nc = c + dc;
    const line: Array<{ r: number; c: number }> = [];
    while (inBounds(nr, nc) && board[nr][nc] === opp) {
      line.push({ r: nr, c: nc });
      nr += dr;
      nc += dc;
    }
    if (line.length > 0 && inBounds(nr, nc) && board[nr][nc] === player) {
      flips.push(...line);
    }
  }
  return flips;
}

export function getValidMoves(
  board: CellValue[][],
  player: Player,
): MoveOption[] {
  const moves: MoveOption[] = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const flips = getFlips(board, r, c, player);
      if (flips.length > 0) moves.push({ r, c, flips });
    }
  }
  return moves;
}

export function applyMoveToGrid(
  base: CellValue[][],
  r: number,
  c: number,
  player: Player,
  flips: Array<{ r: number; c: number }>,
): CellValue[][] {
  const next = cloneGrid(base);
  next[r][c] = player;
  for (const f of flips) {
    next[f.r][f.c] = player;
  }
  return next;
}

export function countDiscs(board: CellValue[][]): {
  black: number;
  white: number;
} {
  let black = 0;
  let white = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (board[r][c] === BLACK) black++;
      else if (board[r][c] === WHITE) white++;
    }
  }
  return { black, white };
}

const POS_WEIGHTS = [
  [120, -28, 20, 8, 8, 20, -28, 120],
  [-28, -45, -4, -2, -2, -4, -45, -28],
  [20, -4, 10, 4, 4, 10, -4, 20],
  [8, -2, 4, 2, 2, 4, -2, 8],
  [8, -2, 4, 2, 2, 4, -2, 8],
  [20, -4, 10, 4, 4, 10, -4, 20],
  [-28, -45, -4, -2, -2, -4, -45, -28],
  [120, -28, 20, 8, 8, 20, -28, 120],
];

export function chooseHeuristicCpuMove(
  board: CellValue[][],
  moves: MoveOption[],
  level: Exclude<CpuLevel, "master" | "supreme" | "god">,
): { move: MoveOption; sontakuTriggered: boolean } {
  if (level === "weak") {
    const sorted = [...moves].sort(
      (a, b) =>
        Math.random() * 60 -
        b.flips.length * 2 -
        (isCorner(b.r, b.c) ? 15 : 0) -
        (Math.random() * 60 -
          a.flips.length * 2 -
          (isCorner(a.r, a.c) ? 15 : 0)),
    );
    return { move: sorted[0], sontakuTriggered: false };
  }

  if (level === "mid") {
    let best = moves[0];
    let bestScore = -Infinity;
    for (const m of moves) {
      let score = m.flips.length * 11 + Math.random() * 14;
      if (isCorner(m.r, m.c)) score += 65;
      if (POS_WEIGHTS[m.r][m.c] < -20) score -= 16;
      if (score > bestScore) {
        bestScore = score;
        best = m;
      }
    }
    return { move: best, sontakuTriggered: false };
  }

  if (level === "strong") {
    let best = moves[0];
    let bestScore = -Infinity;
    for (const m of moves) {
      const after = applyMoveToGrid(board, m.r, m.c, WHITE, m.flips);
      const oppMoves = getValidMoves(after, BLACK);
      const oppCornerThreat = oppMoves.some((om) => isCorner(om.r, om.c));
      let score = POS_WEIGHTS[m.r][m.c] * 2.2 + m.flips.length * 6;
      if (oppCornerThreat) score -= 140;
      if (score > bestScore) {
        bestScore = score;
        best = m;
      }
    }
    return { move: best, sontakuTriggered: false };
  }

  if (level === "extreme") {
    let best = moves[0];
    let bestScore = -Infinity;
    for (const m of moves) {
      const after = applyMoveToGrid(board, m.r, m.c, WHITE, m.flips);
      const oppMoves = getValidMoves(after, BLACK);
      const score =
        POS_WEIGHTS[m.r][m.c] * 3 +
        m.flips.length * 8 -
        oppMoves.length * 12 +
        Math.random() * 20;
      if (score > bestScore) {
        bestScore = score;
        best = m;
      }
    }
    return { move: best, sontakuTriggered: false };
  }

  // sandbag（忖度モード）
  let best = moves[0];
  let bestScore = -Infinity;
  let sontakuTriggered = false;
  for (const m of moves) {
    const after = applyMoveToGrid(board, m.r, m.c, WHITE, m.flips);
    const playerMoves = getValidMoves(after, BLACK);
    let playerMaxFlips = 0;
    let playerCanCorner = false;
    for (const pm of playerMoves) {
      if (pm.flips.length > playerMaxFlips) playerMaxFlips = pm.flips.length;
      if (isCorner(pm.r, pm.c)) playerCanCorner = true;
    }
    let score =
      playerMaxFlips * 28 + playerMoves.length * 5 + Math.random() * 8;
    if (playerCanCorner) score += 260;
    if (isCorner(m.r, m.c)) score -= 180;
    if (score > bestScore) {
      bestScore = score;
      best = m;
      sontakuTriggered = playerCanCorner || playerMaxFlips >= 3;
    }
  }
  return { move: best, sontakuTriggered };
}

function evaluateBoard(board: CellValue[][], player: Player): number {
  const opp: Player = player === BLACK ? WHITE : BLACK;
  let score = 0;

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (board[r][c] === player) score += POS_WEIGHTS[r][c];
      else if (board[r][c] === opp) score -= POS_WEIGHTS[r][c];
    }
  }

  const myMobility = getValidMoves(board, player).length;
  const oppMobility = getValidMoves(board, opp).length;
  score += (myMobility - oppMobility) * 14;

  return score;
}

export function chooseAdvancedCpuMove(
  board: CellValue[][],
  moves: MoveOption[],
  level: "master" | "supreme" | "god",
): MoveOption {
  let best = moves[0];
  let bestScore = -Infinity;

  for (const m of moves) {
    const afterWhite = applyMoveToGrid(board, m.r, m.c, WHITE, m.flips);
    const oppMoves = getValidMoves(afterWhite, BLACK);
    const oppCanCorner = oppMoves.some((om) => isCorner(om.r, om.c));

    let score = evaluateBoard(afterWhite, WHITE) + m.flips.length * 6;
    if (isCorner(m.r, m.c)) score += 180;
    if (oppCanCorner) score -= level === "god" ? 320 : 220;

    if (level === "supreme" || level === "god") {
      if (oppMoves.length > 0) {
        let worstReply = Infinity;
        for (const om of oppMoves) {
          const afterBlack = applyMoveToGrid(
            afterWhite,
            om.r,
            om.c,
            BLACK,
            om.flips,
          );
          const replyVal =
            evaluateBoard(afterBlack, WHITE) - (isCorner(om.r, om.c) ? 260 : 0);
          if (replyVal < worstReply) worstReply = replyVal;
        }
        score = worstReply;
      }
    }

    if (level === "master") {
      score += Math.random() * 18;
    } else if (level === "supreme") {
      score += Math.random() * 4;
    }

    if (score > bestScore) {
      bestScore = score;
      best = m;
    }
  }

  return best;
}
