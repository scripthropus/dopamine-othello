import { BLACK, WHITE } from "../constants/board";
import type { CellValue, Coord, OnlineRole, Player } from "../types/game";

export interface OnlineCallbacks {
  onRoleAssigned: (role: OnlineRole, connected: boolean) => void;
  onSyncStart: () => void;
  onSyncState: (payload: {
    grid: CellValue[][];
    currentPlayer: Player;
    lastMove: Coord | null;
    combo: number;
    dopamine: number;
    spectatorCount: number;
  }) => void;
  onSpectatorCount: (count: number) => void;
  onRemoteMove: (r: number, c: number, player: Player) => void;
  onReset: () => void;
  onStatusChange: (message: string) => void;
}

export class BackendOnlineClient {
  private ws: WebSocket | null = null;
  private mockTimer: number | null = null;
  // バックエンド実装後に false に変更
  private readonly useMock = true;

  public connect(
    roomCode: string,
    action: "host" | "join",
    callbacks: OnlineCallbacks,
  ): void {
    this.disconnect();
    const trimmed = roomCode.trim();
    if (!trimmed) {
      callbacks.onStatusChange("⚠️ 合言葉を入力してください（例: dopa777）。");
      return;
    }

    if (this.useMock) {
      callbacks.onStatusChange(
        action === "host"
          ? `🧪 [MOCK] ルーム「${trimmed}」を作成中...`
          : `🧪 [MOCK] ルーム「${trimmed}」へ参加中...`,
      );
      this.mockTimer = window.setTimeout(() => {
        if (action === "host") {
          callbacks.onRoleAssigned(BLACK, true);
          callbacks.onStatusChange(
            `🧪 [MOCK] 合言葉「${trimmed}」でルーム作成完了（先手 BLK）。バックエンド接続時に本通信へ切替。`,
          );
        } else {
          callbacks.onRoleAssigned(WHITE, true);
          callbacks.onStatusChange(
            `🧪 [MOCK] 合言葉「${trimmed}」へ参加完了（後手 WHT）。バックエンド接続時に本通信へ切替。`,
          );
        }
        callbacks.onSyncStart();
      }, 250);
      return;
    }

    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const url = `${protocol}//${window.location.host}/ws?room=${encodeURIComponent(trimmed)}&action=${action}`;

    try {
      const socket = new WebSocket(url);
      this.ws = socket;

      socket.onopen = () => {
        callbacks.onStatusChange(
          "🔗 バックエンドと接続しました。ルーム状態を待機中...",
        );
      };

      socket.onmessage = (event) => {
        const msg = JSON.parse(event.data);
        switch (msg.type) {
          case "role_assign":
            callbacks.onRoleAssigned(msg.role, true);
            break;
          case "sync_start":
            callbacks.onSyncStart();
            break;
          case "sync_state":
            callbacks.onSyncState(msg);
            break;
          case "spectator_count":
            callbacks.onSpectatorCount(msg.count ?? 0);
            break;
          case "move":
            callbacks.onRemoteMove(msg.r, msg.c, msg.player);
            break;
          case "reset":
            callbacks.onReset();
            break;
        }
      };

      socket.onclose = () => {
        callbacks.onRoleAssigned(null, false);
        callbacks.onStatusChange("🔌 オンライン通信が切断されました。");
      };

      socket.onerror = () => {
        callbacks.onRoleAssigned(null, false);
        callbacks.onStatusChange("⚠️ オンライン通信に接続できません。");
      };
    } catch {
      callbacks.onStatusChange("⚠️ WebSocketの初期化に失敗しました。");
    }
  }

  public sendMove(r: number, c: number, player: Player): void {
    if (this.useMock) return;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: "move", r, c, player }));
    }
  }

  public sendReset(): void {
    if (this.useMock) return;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: "reset" }));
    }
  }

  public disconnect(): void {
    if (this.mockTimer !== null) {
      clearTimeout(this.mockTimer);
      this.mockTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
  }
}
