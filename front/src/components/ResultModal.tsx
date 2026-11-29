interface ResultModalProps {
  open: boolean;
  blackCount: number;
  whiteCount: number;
  onRestart: () => void;
}

export function ResultModal({
  open,
  blackCount,
  whiteCount,
  onRestart,
}: ResultModalProps) {
  if (!open) return null;

  return (
    <div className="modal-backdrop show">
      <div className="modal-card">
        <h2 className="modal-title">GAME SET</h2>
        <p style={{ margin: "8px 0 16px", fontWeight: 800 }}>
          BLK: {blackCount} - WHT: {whiteCount}
        </p>
        <button type="button" className="btn-big" onClick={onRestart}>
          🔥 もう一回遊ぶ 🔥
        </button>
      </div>
    </div>
  );
}
