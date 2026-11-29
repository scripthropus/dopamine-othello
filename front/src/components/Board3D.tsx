import { EMPTY, WHITE } from "../constants/board";
import { isCorner } from "../game/rules";
import type { CellValue, Coord } from "../types/game";

interface Board3DProps {
  grid: CellValue[][];
  validSet: Set<string>;
  lastMove: Coord | null;
  flippingKeys: Set<string>;
  isBoosted: boolean;
  cornerHit: boolean;
  onCellClick: (r: number, c: number) => void;
}

export function Board3D({
  grid,
  validSet,
  lastMove,
  flippingKeys,
  isBoosted,
  cornerHit,
  onCellClick,
}: Board3DProps) {
  const stageClass = [
    "board-stage",
    isBoosted ? "is-boosted" : "",
    cornerHit ? "corner-hit" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={stageClass}>
      <div className="board-wrapper">
        <div className="board">
          {grid.map((row, r) =>
            row.map((cell, c) => {
              const key = `${r},${c}`;
              const valid = validSet.has(key);
              const last = lastMove?.r === r && lastMove?.c === c;

              return (
                <div
                  key={key}
                  className={`cell ${isCorner(r, c) ? "corner-cell" : ""} ${
                    valid ? "valid" : ""
                  } ${last ? "last-move" : ""}`}
                  onClick={() => onCellClick(r, c)}
                >
                  {cell !== EMPTY ? (
                    <div className="disc-container">
                      <div
                        className={`disc ${cell === WHITE ? "white" : ""} ${
                          flippingKeys.has(key) ? "flipping" : ""
                        }`}
                      >
                        <div className="disc-face disc-front" />
                        <div className="disc-face disc-back" />
                      </div>
                    </div>
                  ) : (
                    valid && <div className="valid-dot" />
                  )}
                </div>
              );
            }),
          )}
        </div>
      </div>
    </div>
  );
}
