import type { DashboardResponse } from "@creditcoach/shared";
import { ScoreScale } from "./ScoreScale";
import { TrendChart } from "./TrendChart";

const BAND_TONE: Record<string, string> = {
  Poor: "poor",
  "Needs work": "needs-work",
  Fair: "fair",
  Good: "good",
};

export function ScoreCard({ data }: { data: DashboardResponse }) {
  return (
    <section className="score-band-section" aria-labelledby="score-heading">
      <div className="score-card">
        <div className="score-main">
          <div className="score-header-row">
            <p className="eyebrow">Profile · {data.user.name}</p>
          </div>
          <h1 id="score-heading">Your illustrative score</h1>
          <div className="score-readout">
            <p className="score-number">{data.score}</p>
            <div className="score-meta">
              <span className={`band-badge band-badge--${BAND_TONE[data.band] ?? "fair"}`}>
                {data.band}
              </span>
              <span className="score-scale-caption">on a 300–900 scale</span>
            </div>
          </div>
          <ScoreScale score={data.score} band={data.band} />
          <p className="score-note">
            Illustrative only: built on our own assumed weights, not a bureau score. All data is
            fictional.
          </p>
        </div>
        <div className="trend-panel">
          <h2 className="trend-heading">6-month trend</h2>
          <TrendChart history={data.history} />
        </div>
      </div>
    </section>
  );
}
