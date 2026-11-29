import { useCallback, useEffect, useRef, useState } from "react";
import { Board3D } from "./components/Board3D";
import { CaptureBurst } from "./components/CaptureBurst";
import { ControlsBar } from "./components/ControlsBar";
import { DopamineMeter } from "./components/DopamineMeter";
import { ResultModal } from "./components/ResultModal";
import { ScoreBoard } from "./components/ScoreBoard";
import { BLACK, CPU_LEVEL_LABELS, WHITE } from "./constants/board";
import {
  applyMoveToGrid,
  chooseAdvancedCpuMove,
  chooseHeuristicCpuMove,
  countDiscs,
  createInitialGrid,
  getFlips,
  getValidMoves,
  isCorner,
} from "./game/rules";
import { useTrueGodUnlock } from "./hooks/useTrueGodUnlock";
import { BackendOnlineClient } from "./services/onlineClient";
import { SFX } from "./services/sound";
import type {
  CellValue,
  Coord,
  CpuLevel,
  GameMode,
  OnlineRole,
  Player,
} from "./types/game";
import "./styles/tokens.css";
import "./styles/layout.css";
import "./styles/board.css";
import "./styles/overlays.css";

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
type ShakeIntensity = "light" | "heavy" | "extreme" | "corner";
const SHAKE_CLASSES = [
  "shake-light",
  "shake-heavy",
  "shake-extreme",
  "shake-corner",
] as const;

export default function App() {
  const { trueGodUnlocked, unlockTrueGod } = useTrueGodUnlock();

  const [gameMode, setGameMode] = useState<GameMode>("cpu");
  const [cpuLevel, setCpuLevel] = useState<CpuLevel>("mid");
  const [grid, setGrid] = useState<CellValue[][]>(() => createInitialGrid());
  const [currentPlayer, setCurrentPlayer] = useState<Player>(BLACK);
  const [lastMove, setLastMove] = useState<Coord | null>(null);
  const [flippingKeys, setFlippingKeys] = useState<Set<string>>(
    () => new Set(),
  );
  const [isAnimating, setIsAnimating] = useState(false);
  const [combo, setCombo] = useState(0);
  const [dopamine, setDopamine] = useState(15);
  const [statusMessage, setStatusMessage] = useState("⚡ YOUR TURN (BLK)!");
  const [resultOpen, setResultOpen] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [volume, setVolume] = useState(0.85);

  const [roomCode, setRoomCode] = useState("");
  const [onlineRole, setOnlineRole] = useState<OnlineRole>(null);
  const [onlineConnected, setOnlineConnected] = useState(false);
  const [onlineStatus, setOnlineStatus] = useState(
    "🧪 [MOCK] 合言葉を入力してルーム作成・参加を試せます（バックエンド未接続）",
  );

  const epochRef = useRef(0);
  const [onlineClient] = useState(() => new BackendOnlineClient());
  const shakeRootRef = useRef<HTMLDivElement | null>(null);
  const [burstState, setBurstState] = useState<{
    id: number;
    count: number | null;
  }>({
    id: 0,
    count: null,
  });
  const [cornerHit, setCornerHit] = useState(false);
  const burstTimerRef = useRef<number | null>(null);
  const cornerTimerRef = useRef<number | null>(null);

  const triggerShake = useCallback((intensity: ShakeIntensity) => {
    const el = shakeRootRef.current;
    if (!el) return;
    el.classList.remove(...SHAKE_CLASSES);
    void el.offsetWidth;
    el.classList.add(`shake-${intensity}`);
  }, []);

  useEffect(() => {
    document.body.classList.toggle("overdrive", dopamine >= 85);
  }, [dopamine]);

  useEffect(() => {
    return () => {
      onlineClient.disconnect();
    };
  }, [onlineClient]);

  const canLocalUserActNow = useCallback(() => {
    if (isAnimating || resultOpen) return false;
    if (gameMode === "cpu") return currentPlayer === BLACK;
    if (gameMode === "local") return true;
    if (gameMode === "online") {
      if (onlineRole === "SPECTATOR") return false;
      return onlineConnected && onlineRole === currentPlayer;
    }
    return false;
  }, [
    currentPlayer,
    gameMode,
    isAnimating,
    onlineConnected,
    onlineRole,
    resultOpen,
  ]);

  const finishGame = useCallback(
    (finalBoard: CellValue[][]) => {
      const counts = countDiscs(finalBoard);
      SFX.playVictory();

      if (
        gameMode === "cpu" &&
        cpuLevel === "supreme" &&
        counts.black > counts.white &&
        !trueGodUnlocked
      ) {
        unlockTrueGod();
      }
      setResultOpen(true);
    },
    [cpuLevel, gameMode, trueGodUnlocked, unlockTrueGod],
  );

  const resetBoardState = useCallback(
    (mode: GameMode, level: CpuLevel, notifyRemote: boolean) => {
      epochRef.current += 1;
      setResultOpen(false);
      setGrid(createInitialGrid());
      setCurrentPlayer(BLACK);
      setLastMove(null);
      setFlippingKeys(new Set());
      setIsAnimating(false);
      setCombo(0);
      setDopamine(15);

      if (notifyRemote && mode === "online") {
        onlineClient.sendReset();
      }

      if (mode === "cpu") {
        setStatusMessage(`⚡ YOUR TURN (${CPU_LEVEL_LABELS[level]})!`);
      } else if (mode === "local") {
        setStatusMessage("⚡ 1P (BLK) TURN!");
      } else {
        setStatusMessage(
          "🌐 オンラインモード: ルーム作成または参加してください",
        );
      }
    },
    [onlineClient],
  );

  const advanceTurnRef = useRef<
    | ((
        boardAfterMove: CellValue[][],
        prevPlayer: Player,
        epoch: number,
      ) => Promise<void>)
    | null
  >(null);

  const advanceTurn = useCallback(
    async (
      boardAfterMove: CellValue[][],
      prevPlayer: Player,
      epoch: number,
    ) => {
      if (epoch !== epochRef.current) return;
      const nextPlayer: Player = prevPlayer === BLACK ? WHITE : BLACK;
      const nextMoves = getValidMoves(boardAfterMove, nextPlayer);

      const runTurnFor = async (
        turnPlayer: Player,
        moves: Coord[],
        isPass: boolean,
      ) => {
        setCurrentPlayer(turnPlayer);

        if (gameMode === "cpu" && turnPlayer === WHITE) {
          setStatusMessage(
            isPass
              ? `💨 YOUR PASS! 🤖 CPU (${CPU_LEVEL_LABELS[cpuLevel]}) が思考中...`
              : `🤖 CPU (${CPU_LEVEL_LABELS[cpuLevel]}) が思考中...`,
          );
          await sleep(240);
          if (epoch !== epochRef.current) return;

          const moveOptions = moves.map((m) => ({
            ...m,
            flips: getFlips(boardAfterMove, m.r, m.c, WHITE),
          }));

          const chosen =
            cpuLevel === "master" ||
            cpuLevel === "supreme" ||
            cpuLevel === "god"
              ? chooseAdvancedCpuMove(boardAfterMove, moveOptions, cpuLevel)
              : chooseHeuristicCpuMove(boardAfterMove, moveOptions, cpuLevel)
                  .move;

          const flips = getFlips(boardAfterMove, chosen.r, chosen.c, WHITE);
          const nextBoard = applyMoveToGrid(
            boardAfterMove,
            chosen.r,
            chosen.c,
            WHITE,
            flips,
          );
          const hitCorner = isCorner(chosen.r, chosen.c);

          SFX.playPlace(1);
          setLastMove({ r: chosen.r, c: chosen.c });
          setFlippingKeys(new Set(flips.map((f) => `${f.r},${f.c}`)));
          setGrid(nextBoard);
          setCombo((prev) =>
            hitCorner
              ? prev + 2
              : flips.length >= 2
                ? prev + 1
                : Math.max(0, prev - 1),
          );
          setDopamine((prev) =>
            hitCorner ? 100 : Math.min(100, prev + flips.length * 9),
          );

          if (hitCorner) {
            triggerShake("corner");
            SFX.playCornerExplosion();
          } else if (flips.length >= 5) {
            triggerShake("extreme");
          } else if (flips.length >= 3) {
            triggerShake("heavy");
          } else {
            triggerShake("light");
          }

          await sleep(180);
          if (epoch !== epochRef.current) return;
          setFlippingKeys(new Set());
          await advanceTurnRef.current?.(nextBoard, WHITE, epoch);
          return;
        }

        setStatusMessage(
          isPass
            ? turnPlayer === BLACK
              ? "💨 CPU PASS! ⚡ YOUR TURN!"
              : "💨 PASS! 💖 WHITE TURN!"
            : turnPlayer === BLACK
              ? "⚡ BLACK TURN!"
              : "💖 WHITE TURN!",
        );
      };

      if (nextMoves.length > 0) {
        await runTurnFor(nextPlayer, nextMoves, false);
        return;
      }

      const fallbackMoves = getValidMoves(boardAfterMove, prevPlayer);
      if (fallbackMoves.length > 0) {
        SFX.playPass();
        await runTurnFor(prevPlayer, fallbackMoves, true);
        return;
      }

      finishGame(boardAfterMove);
    },
    [cpuLevel, finishGame, gameMode, triggerShake],
  );

  useEffect(() => {
    advanceTurnRef.current = advanceTurn;
  }, [advanceTurn]);

  const executeMove = useCallback(
    async (r: number, c: number, player: Player, fromRemote = false) => {
      if (isAnimating) return;
      const flips = getFlips(grid, r, c, player);
      if (flips.length === 0) return;

      if (!fromRemote && gameMode === "online") {
        onlineClient.sendMove(r, c, player);
      }
      const epoch = epochRef.current;
      setIsAnimating(true);
      setLastMove({ r, c });
      SFX.playPlace(combo + 1);
      const isPlayerMove =
        gameMode === "cpu"
          ? player === BLACK
          : gameMode === "online"
            ? !fromRemote
            : player === BLACK;

      const hitCorner = isCorner(r, c);
      if (hitCorner) {
        setCornerHit(true);
        if (cornerTimerRef.current) window.clearTimeout(cornerTimerRef.current);
        cornerTimerRef.current = window.setTimeout(
          () => setCornerHit(false),
          900,
        );
      }

      if (isPlayerMove && flips.length >= 5) {
        const nextId = Date.now();
        setBurstState({ id: nextId, count: flips.length });
        if (burstTimerRef.current) window.clearTimeout(burstTimerRef.current);
        burstTimerRef.current = window.setTimeout(() => {
          setBurstState((prev) =>
            prev.id === nextId ? { id: prev.id, count: null } : prev,
          );
        }, 1150);
      }

      const nextBoard = applyMoveToGrid(grid, r, c, player, flips);
      setFlippingKeys(new Set(flips.map((f) => `${f.r},${f.c}`)));
      setGrid(nextBoard);

      setCombo((prev) =>
        hitCorner
          ? prev + 2
          : flips.length >= 2
            ? prev + 1
            : Math.max(0, prev - 1),
      );
      setDopamine((prev) =>
        hitCorner ? 100 : Math.min(100, prev + flips.length * 9),
      );
      if (hitCorner) {
        triggerShake("corner");
        SFX.playCornerExplosion();
      } else if (flips.length >= 5) {
        triggerShake("extreme");
      } else if (flips.length >= 3) {
        triggerShake("heavy");
      } else {
        triggerShake("light");
      }

      await sleep(180);
      if (epoch !== epochRef.current) return;

      setFlippingKeys(new Set());
      setIsAnimating(false);
      await advanceTurn(nextBoard, player, epoch);
    },
    [
      advanceTurn,
      combo,
      gameMode,
      grid,
      isAnimating,
      onlineClient,
      triggerShake,
    ],
  );

  const handleCellClick = useCallback(
    (r: number, c: number) => {
      if (!canLocalUserActNow()) return;
      void executeMove(r, c, currentPlayer, false);
    },
    [canLocalUserActNow, currentPlayer, executeMove],
  );

  const handleModeChange = (nextMode: GameMode) => {
    if (gameMode === "online" && nextMode !== "online") {
      onlineClient.disconnect();
      setOnlineRole(null);
      setOnlineConnected(false);
    }
    setGameMode(nextMode);
    resetBoardState(nextMode, cpuLevel, false);
  };

  const handleLevelChange = (level: CpuLevel) => {
    if (level === "god" && !trueGodUnlocked) return;
    setCpuLevel(level);
    setGameMode("cpu");
    resetBoardState("cpu", level, false);
  };

  const handleOnlineConnect = (action: "host" | "join") => {
    onlineClient.connect(roomCode, action, {
      onRoleAssigned: (role, connected) => {
        setOnlineRole(role);
        setOnlineConnected(connected);
      },
      onSyncStart: () => {
        resetBoardState("online", cpuLevel, false);
      },
      onSyncState: (snap) => {
        setGrid(snap.grid);
        setCurrentPlayer(snap.currentPlayer);
        setLastMove(snap.lastMove);
        setCombo(snap.combo);
        setDopamine(snap.dopamine);
      },
      onSpectatorCount: (count) => {
        setOnlineStatus(`👀 観戦者: ${count}人`);
      },
      onRemoteMove: (r, c, player) => {
        void executeMove(r, c, player, true);
      },
      onReset: () => {
        resetBoardState("online", cpuLevel, false);
      },
      onStatusChange: (msg) => {
        setOnlineStatus(msg);
      },
    });
  };

  const validSet = new Set(
    canLocalUserActNow()
      ? getValidMoves(grid, currentPlayer).map((m) => `${m.r},${m.c}`)
      : [],
  );
  const counts = countDiscs(grid);

  return (
    <div
      id="shake-root"
      ref={shakeRootRef}
      className="app-container shake-light"
    >
      <header>
        <h1 className="title">DOPAMINE OTHELLO 3D</h1>
      </header>

      <ControlsBar
        gameMode={gameMode}
        cpuLevel={cpuLevel}
        trueGodUnlocked={trueGodUnlocked}
        soundEnabled={soundEnabled}
        volume={volume}
        roomCode={roomCode}
        onlineStatus={onlineStatus}
        onModeChange={handleModeChange}
        onLevelChange={handleLevelChange}
        onToggleSound={() => {
          const next = !soundEnabled;
          setSoundEnabled(next);
          SFX.setEnabled(next);
        }}
        onVolumeChange={(v) => {
          setVolume(v);
          SFX.setVolume(v);
        }}
        onReset={() => resetBoardState(gameMode, cpuLevel, true)}
        onRoomCodeChange={setRoomCode}
        onOnlineConnect={handleOnlineConnect}
      />

      <ScoreBoard
        currentPlayer={currentPlayer}
        blackCount={counts.black}
        whiteCount={counts.white}
      />

      <Board3D
        grid={grid}
        validSet={validSet}
        lastMove={lastMove}
        flippingKeys={flippingKeys}
        isBoosted={dopamine >= 85}
        cornerHit={cornerHit}
        onCellClick={handleCellClick}
      />
      <CaptureBurst burstId={burstState.id} count={burstState.count} />

      <div className="status-banner">{statusMessage}</div>

      <DopamineMeter dopamine={dopamine} combo={combo} />
      <ResultModal
        open={resultOpen}
        blackCount={counts.black}
        whiteCount={counts.white}
        onRestart={() => resetBoardState(gameMode, cpuLevel, true)}
      />
    </div>
  );
}
