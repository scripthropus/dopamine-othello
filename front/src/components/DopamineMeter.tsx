interface DopamineMeterProps {
  dopamine: number;
  combo: number;
}

export function DopamineMeter({ dopamine, combo }: DopamineMeterProps) {
  return (
    <div className="dopamine-box">
      <div className="dopamine-header">
        <span className="dopamine-label">🧠 DOPAMINE METER</span>
        <span className="combo-badge">COMBO x{combo}</span>
      </div>
      <div className="meter-track">
        <div className="meter-fill" style={{ width: `${dopamine}%` }} />
      </div>
    </div>
  );
}
