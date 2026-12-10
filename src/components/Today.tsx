import { useCallback, useState } from "react";
import { adherence, blockProgress, goalProgress, liftTrends, trainedDaysThisWeek, weeklyStats } from "../lib/analytics.ts";
import { effectivePrescription, lastPerformance, nextDay, schemeFor, sessionTonnage, suggestNext, weekDoneDays } from "../lib/progression.ts";
import { activePlan, blockFinished } from "../lib/store.ts";
import { isReminderDay } from "../lib/reminders.ts";
import type { AppData, Plan, PlanDay } from "../lib/types.ts";
import { Ring, Sparkline, StripedProgress } from "./charts.tsx";
import { Icon } from "./icons.tsx";
import { PlanGenerator } from "./PlanGenerator.tsx";
import { buildDraft, Workout } from "./Workout.tsx";
import { DemoThumb, ExerciseSheet, type ExerciseInfo } from "./ExerciseSheet.tsx";
import type { Update } from "./ui.tsx";

type GoTo = (tab: "semana" | "perfil" | "coach" | "painel") => void;
const WD = ["S", "T", "Q", "Q", "S", "S", "D"];

/** Duração estimada: ~45 s por série + descanso prescrito. */
export function estimateMinutes(day: PlanDay, plan: Plan) {
  const scheme = schemeFor(plan);
  return Math.round(day.exercises.reduce((a, e) => a + effectivePrescription(e, scheme).sets * (e.restSec + 45), 0) / 60);
}

function Header({ data, goTo }: { data: AppData; goTo: GoTo }) {
  const h = new Date().getHours();
  const greet = h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite";
  const name = data.profile?.name?.trim() || "atleta";
  return (
    <div className="header">
      <button className="avatar" onClick={() => goTo("perfil")} aria-label="Perfil">
        {name[0].toUpperCase()}
      </button>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div className="small muted">{greet} 👋</div>
        <div className="ellipsis" style={{ fontSize: 18 }}>{name}</div>
      </div>
      <button className="round-btn" onClick={() => goTo("coach")} aria-label="Falar com o coach">
        <Icon name="sparkle" />
      </button>
      <button className="round-btn" onClick={() => goTo("perfil")} aria-label="Configurações">
        <Icon name="settings" />
      </button>
    </div>
  );
}

function DayStrip({ data }: { data: AppData }) {
  return (
    <div className="daystrip">
      {trainedDaysThisWeek(data).map((d, i) => (
        <div key={d.key} className={d.isToday ? "today" : ""}>
          <span>{WD[i]}</span>
          <b>{d.date.getDate()}</b>
          <i className={d.trained ? "on" : ""} />
        </div>
      ))}
    </div>
  );
}

function SectionTitle({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <div className="section-title">
      <h2>{title}</h2>
      {action && (
        <button className="link" onClick={onAction}>
          {action}
        </button>
      )}
    </div>
  );
}

export function Today({ data, update, goTo }: { data: AppData; update: Update; goTo: GoTo }) {
  const plan = activePlan(data);
  const [pickedDay, setPickedDay] = useState<string | null>(null);
  const [showList, setShowList] = useState(false);
  const [sheet, setSheet] = useState<ExerciseInfo | null>(null);
  const closeSheet = useCallback(() => setSheet(null), []);
  const todayIso = new Date().toDateString();
  const reminderToday = isReminderDay(data.reminders) && !data.sessions.some((x) => new Date(x.startedAt).toDateString() === todayIso);

  if (data.draft && plan && data.draft.planId === plan.id) {
    return <Workout data={data} update={update} plan={plan} draft={data.draft} />;
  }

  if (!plan) {
    return (
      <div>
        <Header data={data} goTo={goTo} />
        {!data.settings.apiKey && (
          <div className="card row" style={{ gap: 12 }}>
            <div className="icon-bubble"><Icon name="sparkle" /></div>
            <div style={{ flex: 1 }}>
              <strong>Conecte a IA</strong>
              <p className="small muted" style={{ margin: 0 }}>Adicione sua chave do Claude para o coach montar seus treinos.</p>
            </div>
            <button className="round-btn" onClick={() => goTo("perfil")} aria-label="Configurar"><Icon name="chevron" /></button>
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
  const start = (d: PlanDay) => update((x) => ({ ...x, draft: buildDraft(x, plan, d) }));

  const adh = adherence(data, 4);
  const week = weeklyStats(data, 1)[0];
  const bp = blockProgress(data, plan);
  const goals = goalProgress(data, plan);
  const topLift = liftTrends(data, 6).filter((l) => l.points.length >= 2).sort((a, b) => b.changePct - a.changePct)[0];
  const last = data.sessions.filter((s) => s.finishedAt).sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0];

  return (
    <div>
      <Header data={data} goTo={goTo} />
      <DayStrip data={data} />

      {/* ---------- Início rápido ---------- */}
      {finished ? (
        <div className="quick">
          <span className="tag">Bloco concluído</span>
          <h2 className="quick-title">{plan.goals.every((g) => g.achieved) ? "Metas batidas! 🎯" : "Hora de evoluir"}</h2>
          <p className="quick-sub">Gere o próximo bloco com base no que você conquistou.</p>
          <button className="quick-cta" onClick={() => goTo("semana")}>
            Gerar próximo bloco <Icon name="chevron" size={18} />
          </button>
        </div>
      ) : !next && !pickedDay ? (
        <div className="quick">
          <span className="tag">Semana {plan.currentWeek} completa</span>
          <h2 className="quick-title">Faça seu check-in</h2>
          <p className="quick-sub">O coach analisa a semana e ajusta a próxima.</p>
          <button className="quick-cta" onClick={() => goTo("semana")}>
            Fazer check-in <Icon name="chevron" size={18} />
          </button>
        </div>
      ) : (
        day && (
          <div className="quick">
            <div className="spread" style={{ alignItems: "flex-start" }}>
              <div style={{ minWidth: 0 }}>
                <span className="tag">
                  {day.id === next?.id ? (reminderToday ? `Hoje é dia de treino · ${data.reminders.time}` : "Próximo treino") : "Treino escolhido"} · S{plan.currentWeek}/{plan.totalWeeks}
                  {scheme.isDeload ? " · deload" : ""}
                </span>
                <h2 className="quick-title">{day.name}</h2>
                <p className="quick-sub">{day.focus}</p>
              </div>
              <button className="play" onClick={() => start(day)} aria-label={`Iniciar ${day.name}`}>
                <Icon name="play" size={26} />
              </button>
            </div>
            <div className="quick-meta">
              <span><Icon name="timer" size={16} /> ~{estimateMinutes(day, plan)} min</span>
              <span><Icon name="dumbbell" size={16} /> {day.exercises.length} exercícios</span>
              <span><Icon name="bolt" size={16} /> RIR {scheme.targetRir}</span>
            </div>
            <button className="quick-cta" onClick={() => start(day)}>
              Iniciar treino <Icon name="chevron" size={18} />
            </button>
          </div>
        )
      )}

      {/* ---------- Resumo rápido ---------- */}
      <div className="tiles3">
        <div className="tile-flat">
          <Icon name="flame" className="tile-ico" />
          <b>{adh.streak}</b>
          <span>sem. seguidas</span>
        </div>
        <div className="tile-flat">
          <Ring pct={plan.days.length ? (done.size / plan.days.length) * 100 : 0} size={40}>
            <span style={{ fontSize: 11 }}>{done.size}/{plan.days.length}</span>
          </Ring>
          <span>treinos na semana</span>
        </div>
        <div className="tile-flat">
          <Icon name="chart" className="tile-ico" />
          <b>{week.hardSets}</b>
          <span>séries duras</span>
        </div>
      </div>

      {/* ---------- Treinos da semana ---------- */}
      {!finished && (
        <>
          <SectionTitle title="Treinos da semana" action="Ver bloco" onAction={() => goTo("semana")} />
          <div className="hscroll">
            {plan.days.map((d) => (
              <button key={d.id} className={`day-card ${day?.id === d.id ? "on" : ""} ${done.has(d.id) ? "done" : ""}`} onClick={() => setPickedDay(d.id)}>
                <span className="day-ico">{done.has(d.id) ? <Icon name="check" size={16} /> : <Icon name="dumbbell" size={16} />}</span>
                <b>{d.name}</b>
                <small>{d.exercises.length} exerc. · ~{estimateMinutes(d, plan)} min</small>
              </button>
            ))}
          </div>
        </>
      )}

      {/* ---------- Prévia do treino ---------- */}
      {day && !finished && (
        <div className="card">
          <button className="spread link-row" onClick={() => setShowList(!showList)}>
            <span>
              <strong>Prévia · {day.name}</strong>
              <span className="small muted"> — cargas de hoje</span>
            </span>
            <Icon name="chevron" style={{ transform: showList ? "rotate(90deg)" : "none", transition: "transform .2s" }} />
          </button>
          {showList && (
            <ul className="clean" style={{ marginTop: 6 }}>
              {day.exercises.map((ex) => {
                const p = effectivePrescription(ex, scheme);
                const s = suggestNext(ex, lastPerformance(data.sessions, ex), scheme);
                return (
                  <li key={ex.id} className="ex-row">
                    <button
                      type="button"
                      className="ex-open"
                      aria-label={`Como fazer ${ex.name}`}
                      onClick={() => setSheet({ name: ex.name, primaryMuscle: ex.primaryMuscle, secondaryMuscles: ex.secondaryMuscles, technique: ex.technique, why: ex.why })}
                    >
                      <DemoThumb data={data} name={ex.name} size={42} />
                    </button>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div className="ellipsis">{ex.name}</div>
                      <div className="small muted">
                        {p.sets} × {ex.repMin}-{ex.repMax} · {ex.primaryMuscle}
                      </div>
                    </div>
                    <div className={`load ${s.kind}`}>
                      {s.kind === "subir" && <Icon name="arrowUp" size={14} />}
                      {s.kind === "reduzir" && <Icon name="arrowDown" size={14} />}
                      {s.weightKg != null ? `${s.weightKg} kg` : "testar"}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {/* ---------- Progresso ---------- */}
      <SectionTitle title="Seu progresso" action="Painel" onAction={() => goTo("painel")} />
      <div className="card" onClick={() => goTo("painel")} style={{ cursor: "pointer" }}>
        <div className="spread" style={{ alignItems: "flex-end" }}>
          <div>
            <div className="small muted">{plan.name}</div>
            <div style={{ fontWeight: 700, fontSize: 17 }}>
              {bp.pct >= 100 ? "Bloco concluído" : bp.pct >= 75 ? "Bloco quase pronto" : "Progresso do bloco"}
            </div>
          </div>
          <div className="big-num">{bp.pct}%</div>
        </div>
        <StripedProgress pct={bp.pct} />
      </div>

      <div className="grid2">
        {goals.slice(0, 2).map((g) => (
          <div key={g.id} className="card goal-mini">
            <div className="row" style={{ gap: 6 }}>
              <Icon name={g.status === "concluida" ? "check" : "target"} size={16} className="tile-ico" />
              <span className="small muted">Meta</span>
            </div>
            <div className="goal-name">{g.description}</div>
            <div className="bar"><span style={{ width: `${g.pct}%` }} /></div>
            <div className="small muted" style={{ marginTop: 4 }}>{g.pct}%</div>
          </div>
        ))}
      </div>

      {topLift && (
        <div className="card row" style={{ gap: 12 }}>
          <div className="icon-bubble"><Icon name="trophy" /></div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="small muted">Destaque de força</div>
            <div className="ellipsis">{topLift.name}</div>
            <div className="small muted">1RM est. {topLift.last} kg</div>
          </div>
          <div style={{ textAlign: "right" }}>
            <Sparkline values={topLift.points.map((p) => p.value)} width={70} />
            <div className={`delta ${topLift.changePct >= 0 ? "up" : "down"}`}>
              {topLift.changePct >= 0 ? "+" : ""}
              {topLift.changePct}%
            </div>
          </div>
        </div>
      )}

      {last && (
        <div className="card row" style={{ gap: 12 }}>
          <div className="icon-bubble muted-bubble"><Icon name="calendar" /></div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="small muted">Último treino · {new Date(last.startedAt).toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit" })}</div>
            <div className="ellipsis">{last.dayName}</div>
            <div className="small muted">
              {last.exercises.reduce((a, e) => a + e.sets.length, 0)} séries · {Math.round(sessionTonnage(last)).toLocaleString("pt-BR")} kg
              {last.sessionRpe ? ` · RPE ${last.sessionRpe}` : ""}
            </div>
          </div>
        </div>
      )}
      {sheet && <ExerciseSheet data={data} info={sheet} onClose={closeSheet} />}
    </div>
  );
}
