interface CaptureBurstProps {
  burstId: number;
  count: number | null;
}

export function CaptureBurst({ burstId, count }: CaptureBurstProps) {
  if (count === null || count < 5) return null;

  return (
    <div className="capture-burst-backdrop" aria-live="polite">
      <div key={burstId} className="capture-burst-box">
        <span className="capture-burst-tag">HEAVY CAPTURE</span>
        <span className="capture-burst-value">+{count}</span>
        <span className="capture-burst-unit">DISCS FLIPPED</span>
      </div>
    </div>
  );
}
