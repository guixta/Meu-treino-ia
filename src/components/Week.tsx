import { useCallback, useState } from "react";
import { friendlyError, weeklyReview } from "../lib/ai.ts";
import { schemeFor, weekDoneDays, weeklyVolume } from "../lib/progression.ts";
import { activePlan, applyReview, blockFinished, uid } from "../lib/store.ts";
import type { AppData, CheckIn, WeeklyReview } from "../lib/types.ts";
import { PlanGenerator } from "./PlanGenerator.tsx";
import { ErrorBox, Field, Loading, num, Scale, type Update } from "./ui.tsx";
import { Icon } from "./icons.tsx";
import { DemoThumb, ExerciseSheet, type ExerciseInfo } from "./ExerciseSheet.tsx";

function ReviewCard({ r }: { r: WeeklyReview }) {
  return (
    <div className="card accent">
      <h3>Análise do coach</h3>
      <p>{r.summary}</p>
      {r.wins.length > 0 && (
        <>
          <p className="small muted">Pontos positivos</p>
          <ul className="small">{r.wins.map((w, i) => <li key={i}>{w}</li>)}</ul>
        </>
      )}
      {r.concerns.length > 0 && (
        <>
          <p className="small muted">Atenção</p>
          <ul className="small">{r.concerns.map((w, i) => <li key={i}>{w}</li>)}</ul>
        </>
      )}
      {r.adjustments.filter((a) => a.action !== "manter").length > 0 && (
        <>
          <p className="small muted">Ajustes aplicados</p>
          <ul className="small">
            {r.adjustments.filter((a) => a.action !== "manter").map((a, i) => (
              <li key={i}>
                <strong>{a.action.replace("_", " ")}</strong>
                {a.newExerciseName ? ` → ${a.newExerciseName}` : ""}: {a.reason}
              </li>
            ))}
          </ul>
        </>
      )}
      {r.deloadNow && <p className="pill warn">Próxima semana: deload</p>}
      <p style={{ marginTop: 10 }}>
        <strong>{r.messageToUser}</strong>
      </p>
    </div>
  );
}

function CheckInForm({ data, update }: { data: AppData; update: Update }) {
  const plan = activePlan(data)!;
  const [c, setC] = useState({ bodyWeight: "", sleep: 3, stress: 3, energy: 3, soreness: 3, pain: "", notes: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    const checkin: CheckIn = {
      id: uid(),
      date: new Date().toISOString(),
      planId: plan.id,
      week: plan.currentWeek,
      bodyWeightKg: num(c.bodyWeight),
      sleep: c.sleep,
      stress: c.stress,
      energy: c.energy,
      soreness: c.soreness,
      pain: c.pain,
      notes: c.notes,
    };
    setBusy(true);
    setError(null);
    try {
      const review = await weeklyReview(data, checkin);
      update((d) => applyReview(d, checkin, review));
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  }

  if (busy) return <Loading text="O coach está analisando sua semana…" />;
  return (
    <div className="card accent">
      <h3>Check-in da semana {plan.currentWeek}</h3>
      <Field label="Peso corporal (kg)">
        <input inputMode="decimal" value={c.bodyWeight} onChange={(e) => setC({ ...c, bodyWeight: e.target.value })} placeholder="opcional" />
      </Field>
      <Field label="Sono">
        <Scale value={c.sleep} onChange={(n) => setC({ ...c, sleep: n })} low="péssimo" high="ótimo" />
      </Field>
      <Field label="Estresse">
        <Scale value={c.stress} onChange={(n) => setC({ ...c, stress: n })} low="tranquilo" high="muito alto" />
      </Field>
      <Field label="Energia nos treinos">
        <Scale value={c.energy} onChange={(n) => setC({ ...c, energy: n })} low="baixa" high="alta" />
      </Field>
      <Field label="Dor muscular (DOMS)">
        <Scale value={c.soreness} onChange={(n) => setC({ ...c, soreness: n })} low="nenhuma" high="muita" />
      </Field>
      <Field label="Dores articulares / incômodos">
        <input value={c.pain} onChange={(e) => setC({ ...c, pain: e.target.value })} placeholder="ex.: joelho esquerdo no agachamento" />
      </Field>
      <Field label="Como foi a semana?">
        <textarea value={c.notes} onChange={(e) => setC({ ...c, notes: e.target.value })} placeholder="Rotina, alimentação, o que achou dos treinos…" />
      </Field>
      <ErrorBox error={error} />
      <button className="primary block" onClick={submit} disabled={!data.settings.apiKey}>
        Enviar check-in para o coach
      </button>
    </div>
  );
}

export function Week({ data, update }: { data: AppData; update: Update }) {
  const plan = activePlan(data);
  const [showCheckin, setShowCheckin] = useState(false);
  const [sheet, setSheet] = useState<ExerciseInfo | null>(null);
  const closeSheet = useCallback(() => setSheet(null), []);
  if (!plan) return <PlanGenerator data={data} update={update} title="Nenhum bloco ativo" cta="Gerar plano" />;

  const scheme = schemeFor(plan);
  const done = weekDoneDays(plan, data.sessions);
  const finished = blockFinished(plan);
  const vol = Object.entries(weeklyVolume(plan)).sort((a, b) => b[1] - a[1]);
  const maxVol = Math.max(...vol.map((v) => v[1]), 1);
  const lastReview = [...data.checkins].reverse().find((c) => c.planId === plan.id && c.review)?.review;
  const achieved = plan.goals.filter((g) => g.achieved).length;

  return (
    <div>
      <h1>{plan.name}</h1>
      <p className="muted">
        Semana {Math.min(plan.currentWeek, plan.totalWeeks)} de {plan.totalWeeks} · RIR alvo {scheme.targetRir}
        {scheme.isDeload ? " · deload" : ""}
      </p>
      <div className="bar" style={{ margin: "8px 0 16px" }}>
        <span style={{ width: `${(Math.min(plan.currentWeek - 1, plan.totalWeeks) / plan.totalWeeks) * 100}%` }} />
      </div>

      {(finished || lastReview?.startNewBlock) && (
        <PlanGenerator
          data={data}
          update={update}
          title={finished ? "Bloco concluído — gerar o próximo" : "O coach recomenda um novo bloco"}
          cta="Gerar próximo bloco"
        />
      )}

      {!finished && (
        <>
          {!showCheckin ? (
            <div className="card">
              <div className="spread">
                <div>
                  <h3>Check-in semanal</h3>
                  <p className="small muted">
                    {done.size}/{plan.days.length} treinos feitos nesta semana
                  </p>
                </div>
                <button className={done.size >= plan.days.length ? "primary" : ""} onClick={() => setShowCheckin(true)}>
                  Fazer check-in
                </button>
              </div>
              <p className="small muted">Feche a semana com o check-in: o coach ajusta volume, exercícios e decide deload.</p>
            </div>
          ) : (
            <CheckInForm data={data} update={(fn) => { update(fn); setShowCheckin(false); }} />
          )}
        </>
      )}

      {lastReview && <ReviewCard r={lastReview} />}

      <h2>Metas do bloco ({achieved}/{plan.goals.length})</h2>
      <div className="card">
        <ul className="clean">
          {plan.goals.map((g) => (
            <li key={g.id} className="spread">
              <span>{g.description}</span>
              <span className={`pill ${g.achieved ? "ok" : ""}`}>{g.achieved ? "batida" : "em andamento"}</span>
            </li>
          ))}
        </ul>
      </div>

      <h2>Treinos</h2>
      {plan.days.map((d) => (
        <details key={d.id} className="card">
          <summary style={{ color: "var(--text)", fontSize: 15, margin: 0 }}>
            {done.has(d.id) && <Icon name="check" size={16} style={{ color: "var(--accent)", verticalAlign: -3, marginRight: 4 }} />}
            <strong>{d.name}</strong> <span className="muted">· {d.focus}</span>
          </summary>
          <ul className="clean">
            {d.exercises.map((e) => (
              <li key={e.id}>
                <button type="button" className="link-row ex-line" onClick={() => setSheet({ name: e.name, primaryMuscle: e.primaryMuscle, secondaryMuscles: e.secondaryMuscles, technique: e.technique, why: e.why })}>
                  <DemoThumb data={data} name={e.name} size={44} />
                  <span style={{ minWidth: 0, flex: 1 }}>
                    <strong style={{ display: "block" }}>{e.name}</strong>
                    <span className="small muted">
                      {e.sets}×{e.repMin}-{e.repMax} · RIR {e.targetRir} · {e.primaryMuscle}
                    </span>
                  </span>
                  <Icon name="chevron" size={16} style={{ color: "var(--muted)", flex: "none" }} />
                </button>
              </li>
            ))}
          </ul>
        </details>
      ))}

      <h2>Volume semanal por músculo</h2>
      <div className="card">
        {vol.map(([m, v]) => (
          <div key={m} style={{ marginBottom: 8 }}>
            <div className="spread small">
              <span>{m}</span>
              <span className="muted">{v} séries</span>
            </div>
            <div className="bar">
              <span style={{ width: `${(v / maxVol) * 100}%` }} />
            </div>
          </div>
        ))}
        <p className="small muted">Secundários contam como meia série.</p>
      </div>

      <h2>Por que esse bloco</h2>
      <div className="card">
        <p className="small">{plan.rationale}</p>
        {plan.coachNotes && <p className="small muted">{plan.coachNotes}</p>}
        <p className="small muted">
          Semanas:{" "}
          {plan.weekSchemes.map((w) => `S${w.week} RIR ${w.targetRir}${w.isDeload ? " (deload)" : ""}`).join(" · ")}
        </p>
      </div>

      {!finished && !lastReview?.startNewBlock && (
        <details className="card">
          <summary>Quero um bloco novo agora</summary>
          <PlanGenerator data={data} update={update} title="Gerar novo bloco" cta="Substituir bloco atual" />
        </details>
      )}
      {sheet && <ExerciseSheet data={data} info={sheet} onClose={closeSheet} />}
    </div>
  );
}
