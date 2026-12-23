interface ScoreScaleProps {
  score: number;
  band: string;
}

const MIN = 300;
const MAX = 900;

const SEGMENTS = [
  { from: 300, to: 550, label: "Poor", tone: "poor" },
  { from: 550, to: 650, label: "Needs work", tone: "needs-work" },
  { from: 650, to: 750, label: "Fair", tone: "fair" },
  { from: 750, to: 900, label: "Good", tone: "good" },
];

const TICKS = [300, 450, 600, 750, 900];

function pct(value: number): number {
  const clamped = Math.min(MAX, Math.max(MIN, value));
  return ((clamped - MIN) / (MAX - MIN)) * 100;
}

/** Horizontal 300-900 band scale with a marker. The one memorable element. */
export function ScoreScale({ score, band }: ScoreScaleProps) {
  return (
    <figure className="score-scale">
      <div className="scale-inner" aria-hidden="true">
        <div className="scale-track">
          {SEGMENTS.map((segment) => (
            <div
              key={segment.label}
              className={`scale-segment scale-segment--${segment.tone}`}
              style={{ width: `${pct(segment.to) - pct(segment.from)}%` }}
            />
          ))}
          <div className="scale-marker" style={{ left: `${pct(score)}%` }} />
        </div>
        <div className="scale-bands">
          {SEGMENTS.map((segment) => (
            <span
              key={segment.label}
              className={`scale-band${band === segment.label ? " is-current" : ""}`}
              style={{ width: `${pct(segment.to) - pct(segment.from)}%` }}
            >
              {segment.label}
            </span>
          ))}
        </div>
        <div className="scale-ticks">
          {TICKS.map((tick) => (
            <span key={tick}>{tick}</span>
          ))}
        </div>
      </div>
      <figcaption className="visually-hidden">
        Score {score} on a horizontal scale from 300 to 900, in the {band} band.
      </figcaption>
    </figure>
  );
}
