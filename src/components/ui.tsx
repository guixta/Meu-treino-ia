import type { ReactNode } from "react";
import type { AppData } from "../lib/types.ts";

export type Update = (fn: (d: AppData) => AppData) => void;

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="field">
      <label>{label}</label>
      {children}
    </div>
  );
}

export function Scale({
  value,
  onChange,
  low,
  high,
}: {
  value: number;
  onChange: (n: number) => void;
  low?: string;
  high?: string;
}) {
  return (
    <div>
      <div className="scale">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" className={n === value ? "on" : ""} onClick={() => onChange(n)}>
            {n}
          </button>
        ))}
      </div>
      {(low || high) && (
        <div className="spread small muted" style={{ marginTop: 4 }}>
          <span>{low}</span>
          <span>{high}</span>
        </div>
      )}
    </div>
  );
}

export function Loading({ text }: { text: string }) {
  return (
    <div className="loading card">
      <div className="spinner" />
      <span>{text}</span>
    </div>
  );
}

export function ErrorBox({ error }: { error: string | null }) {
  return error ? <div className="error">{error}</div> : null;
}

export function num(v: string): number | null {
  if (v.trim() === "") return null;
  const n = Number(v.replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

export function LineChart({ points, unit = "kg" }: { points: { date: string; value: number }[]; unit?: string }) {
  if (points.length < 2) return <p className="muted small">Registre pelo menos 2 sessões para ver o gráfico.</p>;
  const W = 320;
  const H = 140;
  const P = { l: 34, r: 10, t: 10, b: 20 };
  const vals = points.map((p) => p.value);
  let min = Math.min(...vals);
  let max = Math.max(...vals);
  if (max - min < 1) {
    min -= 1;
    max += 1;
  }
  const x = (i: number) => P.l + (i * (W - P.l - P.r)) / (points.length - 1);
  const y = (v: number) => P.t + (1 - (v - min) / (max - min)) * (H - P.t - P.b);
  const d = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(" ");
  const ticks = [min, (min + max) / 2, max];
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Gráfico de evolução">
      {ticks.map((t, i) => (
        <g key={i}>
          <line className="grid" x1={P.l} x2={W - P.r} y1={y(t)} y2={y(t)} />
          <text x={P.l - 4} y={y(t) + 3} textAnchor="end">
            {Math.round(t)}
          </text>
        </g>
      ))}
      <path className="line" d={d} />
      {points.map((p, i) => (
        <circle key={i} className="dot" cx={x(i)} cy={y(p.value)} r={3}>
          <title>
            {p.date}: {p.value} {unit}
          </title>
        </circle>
      ))}
      <text x={P.l} y={H - 4}>
        {points[0].date.slice(5)}
      </text>
      <text x={W - P.r} y={H - 4} textAnchor="end">
        {points[points.length - 1].date.slice(5)}
      </text>
    </svg>
  );
}
