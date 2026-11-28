import { useState } from "react";
import { effectivePrescription, lastPerformance, nextDay, schemeFor, suggestNext, weekDoneDays } from "../lib/progression.ts";
import { activePlan, blockFinished } from "../lib/store.ts";
import { blockProgress, trainedDaysThisWeek } from "../lib/analytics.ts";
import { StripedProgress } from "./charts.tsx";
import type { AppData } from "../lib/types.ts";
import { PlanGenerator } from "./PlanGenerator.tsx";
import { buildDraft, Workout } from "./Workout.tsx";
import type { Update } from "./ui.tsx";

const WD = ["S", "T", "Q", "Q", "S", "S", "D"];

function Header({ data, goTo }: { data: AppData; goTo: (tab: "perfil" | "coach") => void }) {
  const h = new Date().getHours();
  const greet = h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite";
  const name = data.profile?.name?.trim() || "atleta";
  return (
    <div className="header">
      <button className="avatar" style={{ border: "none" }} onClick={() => goTo("perfil")} aria-label="Perfil">
        {name[0].toUpperCase()}
      </button>
      <div style={{ flex: 1 }}>
        <div className="small muted">{greet}</div>
        <div style={{ fontWeight: 700, fontSize: 17 }}>{name}</div>
      </div>
      <button className="round-btn" onClick={() => goTo("coach")} aria-label="Falar com o coach">
        💬
      </button>
    </div>
  );
}

function DayStrip({ data }: { data: AppData }) {
  return (
    <div className="daystrip">
      {trainedDaysThisWeek(data).map((d, i) => (
        <div key={d.key} className={d.isToday ? "today" : ""}>
          {WD[i]}
          <b>{d.date.getDate()}</b>
          <div className={`dot ${d.trained ? "" : "off"}`} />
        </div>
      ))}
    </div>
  );
}

export function Today({ data, update, goTo }: { data: AppData; update: Update; goTo: (tab: "semana" | "perfil" | "coach" | "painel") => void }) {
  const plan = activePlan(data);
  const [pickedDay, setPickedDay] = useState<string | null>(null);

  if (data.draft && plan && data.draft.planId === plan.id) {
    return <Workout data={data} update={update} plan={plan} draft={data.draft} />;
  }

  if (!plan) {
    return (
      <div>
        <Header data={data} goTo={goTo} />
        {!data.settings.apiKey && (
          <div className="card">
            <p>Para a IA montar seus treinos, adicione sua chave da API do Claude.</p>
            <button onClick={() => goTo("perfil")}>Ir para configurações</button>
          </div>
        )}
        <PlanGenerator data={data} update={update} title="Vamos montar seu primeiro bloco" cta="Gerar meu plano" />
      </div>
    );
  }

  const scheme = schemeFor(plan);
  const finished = blockFinished(plan);
  const next = nextDay(plan, data.sessions);
  const done = weekDoneDays(plan, data.sessions);
  const day = plan.days.find((d) => d.id === pickedDay) ?? next ?? null;

  return (
    <div>
      <Header data={data} goTo={goTo} />
      <DayStrip data={data} />

      {finished && (
        <div className="card accent">
          <h3>{plan.goals.every((g) => g.achieved) ? "🎯 Metas do bloco batidas!" : "Bloco concluído!"}</h3>
          <p className="small">Hora de evoluir: gere o próximo bloco com base no que você conquistou.</p>
          <button className="primary" onClick={() => goTo("semana")}>
            Ver bloco e gerar o próximo
          </button>
        </div>
      )}

      {!next && !finished && (
        <div className="card accent">
          <h3>Semana completa ✅</h3>
          <p className="small">Faça o check-in semanal para o coach ajustar a próxima semana.</p>
          <button className="primary" onClick={() => goTo("semana")}>
            Fazer check-in
          </button>
        </div>
      )}

      {day && !finished && (
        <div className="challenge">
          <div className="deco" aria-hidden>🏋️</div>
          <div className="small muted">
            {day.id === next?.id ? "Treino de hoje" : "Treino escolhido"} · semana {plan.currentWeek}/{plan.totalWeeks}
            {scheme.isDeload ? " · deload" : ""}
          </div>
          <h2>{day.name}</h2>
          <div className="small muted">
            {day.exercises.length} exercícios · ~{Math.round(day.exercises.reduce((a, e) => a + effectivePrescription(e, scheme).sets * (e.restSec + 45), 0) / 60)} min · RIR {scheme.targetRir}
          </div>
          <button className="dark" style={{ marginTop: 14, borderRadius: 999 }} onClick={() => update((d) => ({ ...d, draft: buildDraft(d, plan, day) }))}>
            Começar treino →
          </button>
        </div>
      )}

      {day && !finished && (
        <div className="card">
          <div className="spread">
            <h3>{day.focus}</h3>
          </div>
          <ul className="clean">
            {day.exercises.map((ex) => {
              const p = effectivePrescription(ex, scheme);
              const s = suggestNext(ex, lastPerformance(data.sessions, ex), scheme);
              return (
                <li key={ex.id}>
                  <div className="spread">
                    <strong>{ex.name}</strong>
                    <span className="small muted">
                      {p.sets}×{ex.repMin}-{ex.repMax}
                    </span>
                  </div>
                  <div className="small muted">
                    {s.weightKg != null ? `${s.weightKg} kg · ` : ""}
                    {s.kind === "subir" ? "↑ subir carga" : s.kind === "reduzir" ? "↓ reduzir" : s.kind === "descobrir" ? "primeira vez" : s.kind === "deload" ? "deload" : `meta ${s.targetReps}+ reps`}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {(() => {
        const bp = blockProgress(data, plan);
        return (
          <div className="hero" onClick={() => goTo("painel")} style={{ cursor: "pointer" }}>
            <div className="spread" style={{ alignItems: "flex-end" }}>
              <div>
                <div className="muted small">{plan.name}</div>
                <div className="hero-title">{bp.pct >= 100 ? "Bloco concluído" : bp.pct >= 75 ? "Seu bloco está quase pronto" : "Progresso do bloco"}</div>
              </div>
              <div className="hero-num">{bp.pct}%</div>
            </div>
            <StripedProgress pct={bp.pct} />
            <div className="small muted" style={{ marginTop: 6 }}>Toque para ver o painel completo →</div>
          </div>
        );
      })()}

      {!finished && (
        <div className="card">
          <h3>Treinos da semana</h3>
          <div className="row wrap">
            {plan.days.map((d) => (
              <button key={d.id} className={day?.id === d.id ? "primary" : ""} onClick={() => setPickedDay(d.id)}>
                {done.has(d.id) ? "✓ " : ""}
                {d.name}
              </button>
            ))}
          </div>
          <p className="small muted" style={{ marginTop: 8 }}>
            Pode trocar a ordem conforme sua semana — o app acompanha o que já foi feito.
          </p>
        </div>
      )}
    </div>
  );
}
