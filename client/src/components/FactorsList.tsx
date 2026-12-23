import type { FactorStatus, ScoreFactor } from "@creditcoach/shared";

const STATUS_LABEL: Record<FactorStatus, string> = {
  good: "Good",
  okay: "Okay",
  needs_attention: "Needs attention",
};

export function FactorsList({ factors }: { factors: ScoreFactor[] }) {
  if (factors.length === 0) {
    return <p className="empty-state">No factors to show for this profile.</p>;
  }

  return (
    <ul className="factors-list">
      {factors.map((factor) => (
        <li key={factor.id} className="factor">
          <div className="factor-head">
            <h3 className="factor-name">{factor.label}</h3>
            <span className={`status status--${factor.status}`}>{STATUS_LABEL[factor.status]}</span>
          </div>
          <p className="factor-reason">{factor.reason}</p>
          <p className="factor-weight">Weight {Math.round(factor.weight * 100)}% of the illustrative score</p>
        </li>
      ))}
    </ul>
  );
}
