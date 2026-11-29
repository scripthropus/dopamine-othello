import { BLACK, WHITE } from "../constants/board";
import type { Player } from "../types/game";

interface ScoreBoardProps {
  currentPlayer: Player;
  blackCount: number;
  whiteCount: number;
}

export function ScoreBoard({
  currentPlayer,
  blackCount,
  whiteCount,
}: ScoreBoardProps) {
  return (
    <div className="scoreboard">
      <div
        className={`player-card p1 ${currentPlayer === BLACK ? "active" : ""}`}
      >
        <div>
          <span className="disc-mini black" />
          <strong>BLK</strong>
        </div>
        <span className="score-num">{blackCount}</span>
      </div>

      <div className="vs-pill">VS</div>

      <div
        className={`player-card p2 ${currentPlayer === WHITE ? "active" : ""}`}
      >
        <div>
          <span className="disc-mini white" />
          <strong>WHT</strong>
        </div>
        <span className="score-num">{whiteCount}</span>
      </div>
    </div>
  );
}
