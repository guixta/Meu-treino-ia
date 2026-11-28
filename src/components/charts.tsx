// Gráficos em SVG puro (sem bibliotecas). Série única na cor de destaque,
// referências (metas/faixas) em cinza neutro. Toque ou passe o dedo para ver o valor.
import { useState, type ReactNode } from "react";
import { Icon } from "./icons.tsx";

export interface Pt {
  label: string;
  value: number | null;
}

const W = 320;

function niceMax(v: number) {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  const n = v / p;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10;
  return step * p;
}

/** Rótulo curto para eixos (10k, 2,5k). */
function tick(v: number) {
  if (Math.abs(v) >= 1000) return `${(v / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}k`;
  return v.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
}

export function fmt(v: number, unit = "") {
  const s = Math.abs(v) >= 10000 ? `${(v / 1000).toFixed(1).replace(".", ",")} mil` : v.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
  return unit ? `${s} ${unit}` : s;
}

/** Leitura do ponto selecionado (o "tooltip" fixo acima do gráfico). */
function Readout({ text }: { text: string }) {
  return <div className="readout">{text}</div>;
}

function useScrub(n: number, plotL: number, plotW: number) {
  const [sel, setSel] = useState<number | null>(null);
  const handler = (e: React.PointerEvent<SVGSVGElement>) => {
    const svg = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - svg.left) / svg.width) * W;
    const i = Math.round(((x - plotL) / plotW) * (n - 1));
    setSel(Math.max(0, Math.min(n - 1, n === 1 ? 0 : i)));
  };
  return { sel, setSel, handler };
}

/** Colunas com cantos arredondados no topo, base reta. */
export function ColumnChart({
  data,
  unit = "",
  height = 150,
  reference,
}: {
  data: Pt[];
  unit?: string;
  height?: number;
  reference?: { value: number; label: string };
}) {
  const P = { l: 34, r: 8, t: 12, b: 20 };
  const pw = W - P.l - P.r;
  const ph = height - P.t - P.b;
  const max = niceMax(Math.max(...data.map((d) => d.value ?? 0), reference?.value ?? 0));
  const band = pw / data.length;
  const bw = Math.min(24, band * 0.6);
  const y = (v: number) => P.t + ph - (v / max) * ph;
  const [sel, setSel] = useState<number | null>(null);
  const shown = sel ?? data.length - 1;
  const cur = data[shown];

  return (
    <div>
      <Readout text={`${cur.label}: ${cur.value != null ? fmt(cur.value, unit) : "sem dados"}`} />
      <svg
        className="chart"
        viewBox={`0 0 ${W} ${height}`}
        width="100%"
        role="img"
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const x = ((e.clientX - r.left) / r.width) * W;
          setSel(Math.max(0, Math.min(data.length - 1, Math.floor((x - P.l) / band))));
        }}
        onPointerLeave={() => setSel(null)}
      >
        {[0, max / 2, max].map((t) => (
          <g key={t}>
            <line className="grid" x1={P.l} x2={W - P.r} y1={y(t)} y2={y(t)} />
            <text x={P.l - 5} y={y(t) + 3} textAnchor="end">
              {tick(t)}
            </text>
          </g>
        ))}
        {data.map((d, i) => {
          const v = d.value ?? 0;
          const h = Math.max(0, (v / max) * ph);
          const x = P.l + i * band + (band - bw) / 2;
          const r = Math.min(4, h / 2);
          const top = P.t + ph - h;
          const path = h > 0 ? `M${x},${P.t + ph} V${top + r} Q${x},${top} ${x + r},${top} H${x + bw - r} Q${x + bw},${top} ${x + bw},${top + r} V${P.t + ph} Z` : "";
          return (
            <g key={i}>
              <rect x={P.l + i * band} y={P.t} width={band} height={ph} fill="transparent" onClick={() => setSel(i)} />
              {path && <path d={path} className={i === shown ? "bar on" : "bar"} />}
              {(i === 0 || i === data.length - 1 || i === Math.floor(data.length / 2)) && (
                <text x={P.l + i * band + band / 2} y={height - 5} textAnchor="middle">
                  {d.label}
                </text>
              )}
            </g>
          );
        })}
        {reference && (
          <g>
            <line className="ref" x1={P.l} x2={W - P.r} y1={y(reference.value)} y2={y(reference.value)} />
            <text x={W - P.r} y={y(reference.value) - 4} textAnchor="end" className="ref-label">
              {reference.label}
            </text>
          </g>
        )}
      </svg>
    </div>
  );
}

/** Linha com área suave, faixa de referência opcional e marcador no ponto selecionado. */
export function LineArea({
  data,
  unit = "",
  height = 150,
  band,
  domain,
}: {
  data: Pt[];
  unit?: string;
  height?: number;
  band?: { from: number; to: number; label: string };
  domain?: [number, number];
}) {
  const P = { l: 34, r: 10, t: 12, b: 20 };
  const pw = W - P.l - P.r;
  const ph = height - P.t - P.b;
  const vals = data.map((d) => d.value).filter((v): v is number => v != null);
  const { sel, setSel, handler } = useScrub(data.length, P.l, pw);
  if (vals.length < 2) return <p className="muted small">Ainda não há dados suficientes — continue registrando.</p>;
  let [min, max] = domain ?? [Math.min(...vals, band?.from ?? Infinity), Math.max(...vals, band?.to ?? -Infinity)];
  if (!domain) {
    const pad = Math.max(1, (max - min) * 0.15);
    min = Math.floor(min - pad);
    max = Math.ceil(max + pad);
  }
  const x = (i: number) => P.l + (data.length === 1 ? pw / 2 : (i * pw) / (data.length - 1));
  const y = (v: number) => P.t + (1 - (v - min) / (max - min)) * ph;
  const defined = data.map((d, i) => ({ ...d, i })).filter((d) => d.value != null) as (Pt & { i: number; value: number })[];
  const line = defined.map((d, k) => `${k ? "L" : "M"}${x(d.i).toFixed(1)},${y(d.value).toFixed(1)}`).join(" ");
  const area = `${line} L${x(defined.at(-1)!.i)},${P.t + ph} L${x(defined[0].i)},${P.t + ph} Z`;
  const shown = sel != null && data[sel].value != null ? sel : defined.at(-1)!.i;
  const cur = data[shown];

  return (
    <div>
      <Readout text={`${cur.label}: ${cur.value != null ? fmt(cur.value, unit) : "sem dados"}`} />
      <svg className="chart" viewBox={`0 0 ${W} ${height}`} width="100%" role="img" onPointerMove={handler} onPointerDown={handler} onPointerLeave={() => setSel(null)}>
        {band && (
          <g>
            <rect className="band" x={P.l} width={pw} y={y(Math.min(max, band.to))} height={Math.max(0, y(Math.max(min, band.from)) - y(Math.min(max, band.to)))} />
            <text x={W - P.r - 2} y={y(Math.min(max, band.to)) + 11} textAnchor="end" className="ref-label">
              {band.label}
            </text>
          </g>
        )}
        {[min, (min + max) / 2, max].map((t) => (
          <g key={t}>
            <line className="grid" x1={P.l} x2={W - P.r} y1={y(t)} y2={y(t)} />
            <text x={P.l - 5} y={y(t) + 3} textAnchor="end">
              {tick(Math.round(t * 10) / 10)}
            </text>
          </g>
        ))}
        <path className="area" d={area} />
        <path className="line" d={line} />
        <line className="cross" x1={x(shown)} x2={x(shown)} y1={P.t} y2={P.t + ph} />
        <circle className="dot" cx={x(shown)} cy={y(cur.value!)} r={5} />
        <text x={x(0)} y={height - 5}>
          {data[0].label}
        </text>
        <text x={x(data.length - 1)} y={height - 5} textAnchor="end">
          {data.at(-1)!.label}
        </text>
      </svg>
    </div>
  );
}

export function Sparkline({ values, width = 90, height = 28 }: { values: number[]; width?: number; height?: number }) {
  if (values.length < 2) return <svg width={width} height={height} />;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const x = (i: number) => 3 + (i * (width - 6)) / (values.length - 1);
  const y = (v: number) => 3 + (1 - (v - min) / span) * (height - 6);
  const d = values.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  return (
    <svg width={width} height={height} className="chart" aria-hidden>
      <path className="line spark" d={d} />
      <circle className="dot" cx={x(values.length - 1)} cy={y(values.at(-1)!)} r={3.5} />
    </svg>
  );
}

/** Anel de progresso (0-100). */
export function Ring({ pct, size = 72, children }: { pct: number; size?: number; children?: ReactNode }) {
  const r = size / 2 - 6;
  const c = 2 * Math.PI * r;
  return (
    <div className="ring" style={{ width: size, height: size }}>
      <svg width={size} height={size}>
        <circle className="ring-track" cx={size / 2} cy={size / 2} r={r} />
        <circle
          className="ring-fill"
          cx={size / 2}
          cy={size / 2}
          r={r}
          strokeDasharray={`${(Math.max(0, Math.min(100, pct)) / 100) * c} ${c}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <div className="ring-label">{children}</div>
    </div>
  );
}

/** Barra de progresso listrada em gradiente (estilo "seu plano está quase pronto"). */
export function StripedProgress({ pct }: { pct: number }) {
  return (
    <div className="striped" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
      <span style={{ width: `${Math.max(3, Math.min(100, pct))}%` }} />
    </div>
  );
}

/** Cartão de gráfico com título, base técnica e visualização em tabela. */
export function ChartCard({
  title,
  subtitle,
  info,
  table,
  children,
}: {
  title: string;
  subtitle?: string;
  info?: string;
  table?: { head: string[]; rows: (string | number)[][] };
  children: ReactNode;
}) {
  const [mode, setMode] = useState<"chart" | "info" | "table">("chart");
  return (
    <div className="card">
      <div className="spread" style={{ alignItems: "flex-start" }}>
        <div>
          <h3>{title}</h3>
          {subtitle && <p className="small muted" style={{ marginTop: 0 }}>{subtitle}</p>}
        </div>
        <div className="row" style={{ gap: 4 }}>
          {info && (
            <button className={`chip ${mode === "info" ? "on" : ""}`} onClick={() => setMode(mode === "info" ? "chart" : "info")} aria-label="Base técnica">
              <Icon name="info" size={16} />
            </button>
          )}
          {table && (
            <button className={`chip ${mode === "table" ? "on" : ""}`} onClick={() => setMode(mode === "table" ? "chart" : "table")} aria-label="Ver dados em tabela">
              <Icon name="table" size={16} />
            </button>
          )}
        </div>
      </div>
      {mode === "info" && <p className="small info-box">{info}</p>}
      {mode === "table" && table ? (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>{table.head.map((h) => <th key={h}>{h}</th>)}</tr>
            </thead>
            <tbody>
              {table.rows.map((r, i) => (
                <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        children
      )}
    </div>
  );
}
