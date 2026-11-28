import { useState } from "react";
import {
  adherence,
  blockProgress,
  bodyWeightRate,
  bodyWeightTarget,
  goalProgress,
  liftTrends,
  muscleVolume,
  personalRecords,
  readinessSeries,
  sortedWeights,
  weeklyStats,
} from "../lib/analytics.ts";
import { effectivePrescription, schemeFor } from "../lib/progression.ts";
import { activePlan } from "../lib/store.ts";
import type { AppData } from "../lib/types.ts";
import { History } from "./Progress.tsx";
import { Icon } from "./icons.tsx";
import { ChartCard, ColumnChart, fmt, LineArea, Ring, Sparkline, StripedProgress } from "./charts.tsx";

const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

const STATUS = {
  concluida: { cls: "ok", label: "Concluída", ico: "✓" },
  progresso: { cls: "warn", label: "Em progresso", ico: "◐" },
  nao_iniciada: { cls: "bad", label: "Não iniciada", ico: "○" },
} as const;

export function Dashboard({ data }: { data: AppData }) {
  const plan = activePlan(data);
  const weeks = weeklyStats(data, 8);
  const adh = adherence(data, 4);
  const lifts = liftTrends(data, 6);
  const [liftSel, setLiftSel] = useState(0);
  const prs = personalRecords(data, 5);
  const readiness = readinessSeries(data);
  const bwRate = bodyWeightRate(data);
  const bwTarget = data.profile ? bodyWeightTarget(data.profile.goal, data.profile.experience) : null;
  const thisWeek = weeks.at(-1)!;
  const hasData = data.sessions.some((s) => s.finishedAt);

  const plannedHard = plan
    ? plan.days.reduce((a, d) => a + d.exercises.reduce((b, e) => b + effectivePrescription(e, schemeFor(plan)).sets, 0), 0)
    : 0;

  return (
    <div>
      <h1>Painel</h1>
      {!hasData && (
        <div className="card">
          <p className="muted small">Os gráficos aparecem conforme você registra treinos e check-ins. Comece pelo treino de hoje!</p>
        </div>
      )}

      {plan && (() => {
        const bp = blockProgress(data, plan);
        return (
          <div className="hero">
            <div className="spread" style={{ alignItems: "flex-end" }}>
              <div>
                <div className="muted small">{plan.name}</div>
                <div className="hero-title">{bp.pct >= 100 ? "Bloco concluído" : bp.pct >= 75 ? "Seu bloco está quase pronto" : "Progresso do bloco"}</div>
              </div>
              <div className="hero-num">{bp.pct}%</div>
            </div>
            <StripedProgress pct={bp.pct} />
            <div className="small muted" style={{ marginTop: 6 }}>
              {bp.done} de {bp.total} treinos · semana {Math.min(plan.currentWeek, plan.totalWeeks)}/{plan.totalWeeks}
            </div>
          </div>
        );
      })()}

      <div className="grid2">
        <div className="card tile">
          <div className="spread">
            <div>
              <div className="tile-value">{adh.pct}%</div>
              <div className="muted small">Adesão (4 sem.)</div>
            </div>
            <Ring pct={adh.pct} size={56}>
              <span className="small">{adh.done}/{adh.planned}</span>
            </Ring>
          </div>
        </div>
        <div className="card tile">
          <div className="tile-value">
            {adh.streak} <span className="tile-unit">sem.</span>
          </div>
          <div className="muted small">Semanas completas seguidas</div>
        </div>
        <div className="card tile">
          <div className="tile-value">
            {thisWeek.hardSets}
            {plannedHard ? <span className="tile-unit">/{plannedHard}</span> : null}
          </div>
          <div className="muted small">Séries duras na semana</div>
        </div>
        <div className="card tile">
          <div className="tile-value">
            {thisWeek.avgRir ?? "–"} <span className="tile-unit">RIR</span>
          </div>
          <div className="muted small">Esforço médio (semana){plan ? ` · alvo ${schemeFor(plan).targetRir}` : ""}</div>
        </div>
      </div>

      {plan && plan.goals.length > 0 && (
        <ChartCard
          title="Metas do bloco"
          subtitle="Progresso medido pelo 1RM estimado"
          info="Cada meta (ex.: 70 kg × 8) é convertida num 1RM equivalente pela fórmula de Epley. O progresso compara seu melhor 1RM estimado no exercício com esse alvo — assim, mesmo sem repetir exatamente a carga da meta, você vê quanto falta. Ao bater a meta real (carga e reps), ela é marcada como concluída e o coach usa isso para montar o próximo bloco."
        >
          <ul className="clean">
            {goalProgress(data, plan).map((g) => {
              const st = STATUS[g.status];
              return (
                <li key={g.id}>
                  <div className="spread">
                    <span>{g.description}</span>
                    <span className={`status ${st.cls}`}>
                      {st.ico} {st.label}
                    </span>
                  </div>
                  <div className="spread small muted" style={{ marginTop: 4 }}>
                    <div className="bar" style={{ flex: 1 }}>
                      <span style={{ width: `${g.pct}%` }} />
                    </div>
                    <span style={{ minWidth: 92, textAlign: "right" }}>
                      {g.pct}% · {g.current}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        </ChartCard>
      )}

      {plan && (() => {
        const mv = muscleVolume(data, plan);
        const scaleMax = Math.max(...mv.map((m) => Math.max(m.range[1], m.planned, m.done)), 1) + 2;
        return (
          <ChartCard
            title="Volume por músculo"
            subtitle={`Semana ${plan.currentWeek}: séries duras feitas · traço = planejado · faixa = recomendado`}
            info="Hipertrofia tem relação dose-resposta com o número de séries duras por músculo por semana, com retornos decrescentes (Schoenfeld et al. 2017; Pelland et al. 2024). Faixas usadas: iniciante 6–10, intermediário 10–16, avançado 12–20 séries; músculos prioritários ganham uma faixa mais alta. Conta como série dura a série concluída com RIR ≤ 4. Aqui conta só o músculo principal de cada exercício."
            table={{ head: ["Músculo", "Feitas", "Planejadas", "Faixa"], rows: mv.map((m) => [m.muscle, m.done, m.planned, `${m.range[0]}–${m.range[1]}`]) }}
          >
            <div className="stack">
              {mv.map((m) => (
                <div key={m.muscle}>
                  <div className="spread small">
                    <span style={{ textTransform: "capitalize" }}>{m.muscle}</span>
                    <span className="muted">
                      {m.done}/{m.planned} séries
                      {m.status === "abaixo" ? " · abaixo da faixa" : m.status === "acima" ? " · acima da faixa" : ""}
                    </span>
                  </div>
                  <div className="range-bar">
                    <span className="range" style={{ left: `${(m.range[0] / scaleMax) * 100}%`, width: `${((m.range[1] - m.range[0]) / scaleMax) * 100}%` }} />
                    <span className="fill" style={{ width: `${(Math.min(m.done, scaleMax) / scaleMax) * 100}%` }} />
                    <span className="tick" style={{ left: `${(m.planned / scaleMax) * 100}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </ChartCard>
        );
      })()}

      <ChartCard
        title="Séries duras por semana"
        subtitle="Últimas 8 semanas"
        info="Volume efetivo = séries levadas perto da falha (RIR ≤ 4). É o principal motor da hipertrofia que você controla. Queda brusca sem deload planejado costuma indicar faltas ou fadiga; aumento gradual ao longo do bloco é o esperado."
        table={{ head: ["Semana", "Treinos", "Séries duras"], rows: weeks.map((w) => [w.label, w.sessions, w.hardSets]) }}
      >
        <ColumnChart
          data={weeks.map((w) => ({ label: w.label, value: w.hardSets }))}
          unit="séries"
          reference={plannedHard ? { value: plannedHard, label: `plano ${plannedHard}` } : undefined}
        />
      </ChartCard>

      <ChartCard
        title="Tonelagem semanal"
        subtitle="Carga × repetições somadas"
        info="Tonelagem (volume-load) = soma de carga × reps. Mostra o trabalho total; sobe com progressão de carga e de reps. Não compare entre blocos com exercícios muito diferentes — use junto com o 1RM estimado."
        table={{ head: ["Semana", "Tonelagem (kg)"], rows: weeks.map((w) => [w.label, w.tonnage]) }}
      >
        <ColumnChart data={weeks.map((w) => ({ label: w.label, value: w.tonnage }))} unit="kg" />
      </ChartCard>

      {lifts.length > 0 && (
        <ChartCard
          title="Força (1RM estimado)"
          subtitle="Toque num exercício para ver a curva"
          info="1RM estimado pela fórmula de Epley ajustada pelo RIR: carga × (1 + (reps + RIR)/30). Permite comparar sessões com cargas e reps diferentes. É a melhor métrica única de evolução de força; ganho constante ao longo das semanas indica que a progressão está funcionando. Força relativa = 1RM ÷ peso corporal."
          table={{ head: ["Exercício", "Início", "Atual", "Var.", "×PC"], rows: lifts.map((l) => [l.name, l.first, l.last, `${l.changePct}%`, l.relative ?? "–"]) }}
        >
          <ul className="clean">
            {lifts.map((l, i) => (
              <li key={l.name} className={`lift ${i === liftSel ? "on" : ""}`} onClick={() => setLiftSel(i)}>
                <div style={{ minWidth: 0 }}>
                  <div className="ellipsis">{l.name}</div>
                  <div className="small muted">
                    {fmt(l.last, "kg")}
                    {l.relative ? ` · ${l.relative}× peso` : ""}
                  </div>
                </div>
                <Sparkline values={l.points.map((p) => p.value)} />
                <span className={`delta ${l.changePct > 0 ? "up" : l.changePct < 0 ? "down" : ""}`}>
                  {l.changePct > 0 ? "▲" : l.changePct < 0 ? "▼" : "•"} {Math.abs(l.changePct)}%
                </span>
              </li>
            ))}
          </ul>
          {lifts[liftSel] && (
            <div style={{ marginTop: 10 }}>
              <LineArea data={lifts[liftSel].points.map((p) => ({ label: ddmm(p.date), value: p.value }))} unit="kg" />
            </div>
          )}
        </ChartCard>
      )}

      {prs.length > 0 && (
        <ChartCard title="Recordes recentes" info="Um recorde é registrado quando o 1RM estimado de uma sessão supera todos os anteriores do mesmo exercício.">
          <ul className="clean">
            {prs.map((p, i) => (
              <li key={i} className="spread">
                <div className="row" style={{ gap: 10 }}>
                  <div className="icon-bubble" style={{ width: 36, height: 36, borderRadius: 12 }}><Icon name="trophy" size={18} /></div>
                  <div>
                  <div>{p.name}</div>
                  <div className="small muted">
                    {ddmm(p.date)} · {p.set}
                  </div>
                  </div>
                </div>
                <strong>{fmt(p.e1rm, "kg")}</strong>
              </li>
            ))}
          </ul>
        </ChartCard>
      )}

      <ChartCard
        title="Proximidade da falha"
        subtitle="RIR médio registrado por semana · faixa = zona produtiva"
        info="RIR = repetições na reserva. Séries entre 0 e 3 RIR geram estímulo hipertrófico semelhante ou maior; quanto mais perto da falha, maior o estímulo e também a fadiga (Robinson et al. 2024; Refalo et al. 2023). RIR médio acima de 3–4 sugere que você está deixando estímulo na mesa; perto de 0 o tempo todo aumenta o risco de fadiga excessiva. Registre o RIR com honestidade — o coach usa esse dado."
        table={{ head: ["Semana", "RIR médio", "RPE sessão"], rows: weeks.map((w) => [w.label, w.avgRir ?? "–", w.avgRpe ?? "–"]) }}
      >
        <LineArea data={weeks.map((w) => ({ label: w.label, value: w.avgRir }))} unit="RIR" band={{ from: 0, to: 3, label: "0–3 RIR" }} domain={[0, 6]} />
      </ChartCard>

      <ChartCard
        title="Prontidão / recuperação"
        subtitle="Índice 0–100 dos check-ins (sono, energia, estresse, dor)"
        info="Combina sono, energia, estresse e dor muscular do check-in semanal. Sono ruim e estresse alto reduzem a capacidade de recuperação; quando o índice cai por 2+ semanas junto com o desempenho, é sinal de fadiga acumulada e o coach tende a antecipar o deload (Bell et al. 2023)."
        table={{ head: ["Data", "Índice"], rows: readiness.map((r) => [ddmm(r.date), r.value]) }}
      >
        <LineArea data={readiness.map((r) => ({ label: ddmm(r.date), value: r.value }))} band={{ from: 60, to: 100, label: "boa" }} domain={[0, 100]} />
      </ChartCard>

      <ChartCard
        title="Peso corporal"
        subtitle={
          bwRate != null
            ? `Tendência: ${bwRate > 0 ? "+" : ""}${bwRate}%/semana${bwTarget ? ` · alvo ${bwTarget[0]} a ${bwTarget[1]}%` : ""}`
            : "Registrado nos check-ins"
        }
        info="A tendência usa regressão linear sobre todos os registros (menos ruído que comparar dois dias). Referências: ganho de massa ~0,25–0,5% do peso/semana (iniciantes podem ir um pouco além) para limitar ganho de gordura; emagrecimento ~0,5–1%/semana para preservar massa magra (Helms et al. 2014); recomposição perto da manutenção."
        table={{ head: ["Data", "Peso (kg)"], rows: sortedWeights(data).map((b) => [ddmm(b.date), b.kg]) }}
      >
        <LineArea data={sortedWeights(data).map((b) => ({ label: ddmm(b.date), value: b.kg }))} unit="kg" />
        {bwRate != null && bwTarget && (
          <p className="small" style={{ marginTop: 6 }}>
            {bwRate < bwTarget[0] ? (
              <span className="status warn">◐ abaixo do ritmo ideal</span>
            ) : bwRate > bwTarget[1] ? (
              <span className="status warn">◐ acima do ritmo ideal</span>
            ) : (
              <span className="status ok">✓ no ritmo ideal</span>
            )}
          </p>
        )}
      </ChartCard>

      <History data={data} />
    </div>
  );
}
