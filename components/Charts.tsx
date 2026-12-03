"use client";

type Series = { name: string; values: number[]; color: string };
type Props = { title: string; xLabel: string; yLabel: string; series: Series[]; logarithmic?: boolean; xStart?: number };

const W = 640;
const H = 280;
const margin = { top: 24, right: 24, bottom: 46, left: 76 };

function bounds(values: number[]) {
  let min = Math.min(...values);
  let max = Math.max(...values);
  if (!Number.isFinite(min) || !Number.isFinite(max)) return [0, 1];
  if (min === max) {
    const pad = Math.abs(min) * 0.1 || 1;
    min -= pad;
    max += pad;
  } else {
    const pad = (max - min) * 0.08;
    min -= pad;
    max += pad;
  }
  return [min, max];
}

export function Chart({ title, xLabel, yLabel, series, logarithmic = false, xStart = 0 }: Props) {
  const rawY = series.flatMap((item) => item.values).filter(Number.isFinite);
  const yValues = logarithmic ? rawY.filter((value) => value > 0).map(Math.log10) : rawY;
  const xMax = Math.max(xStart + 1, ...series.map((item) => xStart + item.values.length - 1));
  const [yMin, yMax] = bounds(yValues.length ? yValues : [0, 1]);
  const plotW = W - margin.left - margin.right;
  const plotH = H - margin.top - margin.bottom;
  const x = (coordinate: number) => margin.left + ((coordinate - xStart) / (xMax - xStart)) * plotW;
  const y = (value: number) => {
    const transformed = logarithmic ? (value > 0 ? Math.max(Math.log10(value), yMin) : yMin) : value;
    const bounded = Math.min(yMax, Math.max(yMin, transformed));
    return margin.top + (1 - (bounded - yMin) / (yMax - yMin)) * plotH;
  };
  const yTicks = Array.from({ length: 5 }, (_, i) => yMin + ((yMax - yMin) * i) / 4).reverse();
  return (
    <figure className="chart-card">
      <figcaption>{title}</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title}>
        {Array.from({ length: 5 }, (_, i) => {
          const value = xStart + ((xMax - xStart) * i) / 4;
          return <text key={i} x={margin.left + (plotW * i) / 4} y={H - margin.bottom + 16} textAnchor="middle" className="tick">{Math.round(value)}</text>;
        })}
        {yTicks.map((tick, i) => {
          const value = logarithmic ? 10 ** tick : tick;
          return (
            <g key={i}>
              <line x1={margin.left} x2={W - margin.right} y1={y(value)} y2={y(value)} className="gridline" />
              <text x={margin.left - 10} y={y(value) + 4} textAnchor="end" className="tick">{logarithmic ? value.toExponential(0) : value.toPrecision(3)}</text>
            </g>
          );
        })}
        <line x1={margin.left} x2={W - margin.right} y1={H - margin.bottom} y2={H - margin.bottom} className="axis" />
        <line x1={margin.left} x2={margin.left} y1={margin.top} y2={H - margin.bottom} className="axis" />
        <text x={W / 2} y={H - 8} textAnchor="middle" className="axis-label">{xLabel}</text>
        <text x={17} y={H / 2} textAnchor="middle" transform={`rotate(-90 17 ${H / 2})`} className="axis-label">{yLabel}</text>
        {series.map((item) => {
          const points = item.values.map((value, index) => `${x(index + xStart)},${y(value)}`).join(" ");
          return item.values.length > 1 ? <polyline key={item.name} points={points} fill="none" stroke={item.color} strokeWidth="2.5" strokeLinejoin="round" /> : null;
        })}
      </svg>
      <div className="legend">{series.map((item) => <span key={item.name}><i style={{ backgroundColor: item.color }} />{item.name}</span>)}</div>
    </figure>
  );
}
