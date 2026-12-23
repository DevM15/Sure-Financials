import type { HistoryPoint } from "@creditcoach/shared";
import { formatMonth, formatMonthShort } from "../format";

interface TrendChartProps {
  history: HistoryPoint[];
}

const WIDTH = 420;
const HEIGHT = 170;
const PAD_LEFT = 64;
const PAD_RIGHT = 24;
const PAD_TOP = 26;
const PAD_BOTTOM = 32;

function buildScale(scores: number[]): { min: number; max: number; ticks: number[] } {
  const dataMin = Math.min(...scores);
  const dataMax = Math.max(...scores);
  // Pad the range so gentle month-to-month changes stay visible.
  const padding = Math.max(15, Math.round((dataMax - dataMin) * 0.5));
  const lo = dataMin - padding;
  const hi = dataMax + padding;
  const steps = [10, 20, 25, 50, 100];
  const step = steps.find((candidate) => (hi - lo) / candidate <= 4) ?? 100;
  const min = Math.max(300, Math.floor(lo / step) * step);
  const max = Math.min(900, Math.ceil(hi / step) * step);
  const ticks: number[] = [];
  for (let value = min; value <= max; value += step) ticks.push(value);
  if (ticks[ticks.length - 1] !== max) ticks.push(max);
  return { min, max, ticks };
}

export function TrendChart({ history }: TrendChartProps) {
  if (history.length === 0) {
    return <p className="muted">No score history yet.</p>;
  }

  const { min: minScore, max: maxScore, ticks } = buildScale(history.map((h) => h.score));
  const innerWidth = WIDTH - PAD_LEFT - PAD_RIGHT;
  const innerHeight = HEIGHT - PAD_TOP - PAD_BOTTOM;
  const x = (index: number) =>
    history.length === 1
      ? PAD_LEFT + innerWidth / 2
      : PAD_LEFT + (index / (history.length - 1)) * innerWidth;
  const y = (score: number) =>
    PAD_TOP + innerHeight - ((score - minScore) / (maxScore - minScore)) * innerHeight;

  const points = history.map((h, i) => ({ ...h, cx: x(i), cy: y(h.score) }));
  const linePath = points.map((p, i) => `${i === 0 ? "M" : "L"}${p.cx},${p.cy}`).join(" ");
  const first = points[0];
  const last = points[points.length - 1];
  const change = last.score - first.score;

  return (
    <figure className="trend">
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-labelledby="trend-title trend-desc"
        className="trend-svg"
      >
        <title id="trend-title">Six-month score trend</title>
        <desc id="trend-desc">
          {history.map((h) => `${formatMonth(h.month)}: ${h.score}`).join(", ")}.
        </desc>

        {ticks.map((value) => (
          <g key={value}>
            <line
              x1={PAD_LEFT}
              x2={WIDTH - PAD_RIGHT}
              y1={y(value)}
              y2={y(value)}
              className="trend-grid"
            />
            <text
              x={PAD_LEFT - 12}
              y={y(value)}
              dy="0.35em"
              textAnchor="end"
              className="trend-axis"
            >
              {value}
            </text>
          </g>
        ))}

        <path d={linePath} className="trend-line" fill="none" />

        {points.map((p, i) => {
          const isFirst = i === 0;
          const isLast = i === points.length - 1;
          const valueAnchor = isFirst ? "start" : isLast ? "end" : "middle";
          return (
            <g key={p.month}>
              <circle
                cx={p.cx}
                cy={p.cy}
                r={isLast ? 5.5 : 4}
                className={isLast ? "trend-dot trend-dot--last" : "trend-dot"}
              />
              <text x={p.cx} y={p.cy - 12} textAnchor={valueAnchor} className="trend-value">
                {p.score}
              </text>
              <text x={p.cx} y={HEIGHT - 9} textAnchor="middle" className="trend-axis">
                {formatMonthShort(p.month)}
              </text>
            </g>
          );
        })}
      </svg>
      <figcaption className="trend-summary">
        {formatMonth(first.month)}: <strong>{first.score}</strong>
        {" to "}
        {formatMonth(last.month)}: <strong>{last.score}</strong>
        {" · "}
        {change === 0 ? "no change" : `${change > 0 ? "+" : ""}${change} points`}
      </figcaption>
    </figure>
  );
}
