import { CPU_LEVEL_LABELS } from "../constants/board";
import type { CpuLevel, GameMode } from "../types/game";

const LEVELS: CpuLevel[] = [
  "sandbag",
  "weak",
  "mid",
  "strong",
  "extreme",
  "master",
  "supreme",
  "god",
];

interface ControlsBarProps {
  gameMode: GameMode;
  cpuLevel: CpuLevel;
  trueGodUnlocked: boolean;
  soundEnabled: boolean;
  volume: number;
  roomCode: string;
  onlineStatus: string;
  onModeChange: (mode: GameMode) => void;
  onLevelChange: (level: CpuLevel) => void;
  onToggleSound: () => void;
  onVolumeChange: (volume: number) => void;
  onReset: () => void;
  onRoomCodeChange: (code: string) => void;
  onOnlineConnect: (action: "host" | "join") => void;
}

export function ControlsBar({
  gameMode,
  cpuLevel,
  trueGodUnlocked,
  soundEnabled,
  volume,
  roomCode,
  onlineStatus,
  onModeChange,
  onLevelChange,
  onToggleSound,
  onVolumeChange,
  onReset,
  onRoomCodeChange,
  onOnlineConnect,
}: ControlsBarProps) {
  return (
    <>
      <div className="controls-bar">
        <div className="mode-pills">
          <button
            type="button"
            className={`btn ${gameMode === "cpu" ? "active-mode" : ""}`}
            onClick={() => onModeChange("cpu")}
          >
            🤖 CPU戦
          </button>
          <button
            type="button"
            className={`btn ${gameMode === "local" ? "local-mode" : ""}`}
            onClick={() => onModeChange("local")}
          >
            👥 2Pローカル
          </button>
          <button
            type="button"
            className={`btn ${gameMode === "online" ? "online-mode" : ""}`}
            onClick={() => onModeChange("online")}
          >
            🌐 オンライン
          </button>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <button type="button" className="btn" onClick={onToggleSound}>
            {soundEnabled ? "🔊 SOUND" : "🔇 MUTE"}
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={volume}
            onChange={(e) => onVolumeChange(Number(e.target.value))}
          />
          <button type="button" className="btn" onClick={onReset}>
            🔄 RESET
          </button>
        </div>
      </div>

      {gameMode === "cpu" && (
        <div className="sub-panel">
          <span className="cpu-level-label">CPU レベル:</span>
          <div className="level-row">
            {LEVELS.filter((lvl) => lvl !== "god" || trueGodUnlocked).map(
              (lvl) => (
                <button
                  key={lvl}
                  type="button"
                  className={`lvl-btn ${cpuLevel === lvl ? "active" : ""}`}
                  onClick={() => onLevelChange(lvl)}
                >
                  {CPU_LEVEL_LABELS[lvl]}
                </button>
              ),
            )}
          </div>
        </div>
      )}

      {gameMode === "online" && (
        <div className="sub-panel">
          <div className="online-controls">
            <input
              type="text"
              className="room-input"
              placeholder="合言葉 (例: dopa777)"
              maxLength={24}
              value={roomCode}
              onChange={(e) => onRoomCodeChange(e.target.value)}
            />
            <button
              type="button"
              className="btn active-mode"
              onClick={() => onOnlineConnect("host")}
            >
              📡 ルーム作成 (BLK)
            </button>
            <button
              type="button"
              className="btn local-mode"
              onClick={() => onOnlineConnect("join")}
            >
              🔗 参加する (WHT)
            </button>
          </div>
          <div className="online-status">{onlineStatus}</div>
        </div>
      )}
    </>
  );
}
