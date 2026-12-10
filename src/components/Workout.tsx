import { useCallback, useEffect, useMemo, useState } from "react";
import { effectivePrescription, lastPerformance, schemeFor, suggestNext } from "../lib/progression.ts";
import { finishSession, uid } from "../lib/store.ts";
import type { AppData, LoggedExercise, Plan, PlanDay, PlanExercise, Session } from "../lib/types.ts";
import { Field, num, type Update } from "./ui.tsx";
import { Icon, type IconName } from "./icons.tsx";
import { DemoThumb, ExerciseSheet, type ExerciseInfo } from "./ExerciseSheet.tsx";

const KIND_ICON: Record<string, IconName> = { subir: "arrowUp", reduzir: "arrowDown", deload: "moon", manter: "target", descobrir: "sparkle" };

/** Exercício efetivo (considera troca por substituto feita durante o treino). */
function effectiveExercise(pe: PlanExercise, le: LoggedExercise): PlanExercise {
  if (!le.substitutedFrom) return pe;
  return { ...pe, id: "sub:" + le.name, name: le.name, suggestedStartKg: 0, coachLoadKg: null };
}

/** Dados da ficha de execução; para substitutos, mostra o nome trocado e as dicas do original. */
function infoFor(pe: PlanExercise, currentName: string): ExerciseInfo {
  const isSub = currentName.trim().toLowerCase() !== pe.name.trim().toLowerCase();
  return {
    name: currentName,
    primaryMuscle: pe.primaryMuscle,
    secondaryMuscles: pe.secondaryMuscles,
    technique: pe.technique,
    why: isSub ? undefined : pe.why,
    substituteOf: isSub ? pe.name : undefined,
  };
}

export function buildDraft(data: AppData, plan: Plan, day: PlanDay): Session {
  const scheme = schemeFor(plan);
  return {
    id: uid(),
    planId: plan.id,
    week: plan.currentWeek,
    dayId: day.id,
    dayName: day.name,
    startedAt: new Date().toISOString(),
    exercises: day.exercises.map((ex) => {
      const { sets } = effectivePrescription(ex, scheme);
      const sug = suggestNext(ex, lastPerformance(data.sessions, ex), scheme);
      return {
        exerciseId: ex.id,
        name: ex.name,
        note: "",
        sets: Array.from({ length: sets }, () => ({ weightKg: sug.weightKg, reps: null, rir: null, done: false })),
      };
    }),
    sessionRpe: null,
    painNotes: "",
    notes: "",
  };
}

function fmtTime(s: number) {
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, "0")}`;
}

export function Workout({ data, update, plan, draft }: { data: AppData; update: Update; plan: Plan; draft: Session }) {
  const day = plan.days.find((d) => d.id === draft.dayId);
  const scheme = schemeFor(plan, draft.week);
  const [restEnd, setRestEnd] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const [finishing, setFinishing] = useState(false);
  const [sheet, setSheet] = useState<ExerciseInfo | null>(null);
  const closeSheet = useCallback(() => setSheet(null), []);

  useEffect(() => {
    if (!restEnd) return;
    const t = setInterval(() => {
      setNow(Date.now());
      if (Date.now() >= restEnd) {
        setRestEnd(null);
        navigator.vibrate?.([200, 100, 200]);
      }
    }, 250);
    return () => clearInterval(t);
  }, [restEnd]);

  const setDraft = (fn: (s: Session) => Session) => update((d) => (d.draft ? { ...d, draft: fn(d.draft) } : d));
  const setEx = (i: number, fn: (e: LoggedExercise) => LoggedExercise) =>
    setDraft((s) => ({ ...s, exercises: s.exercises.map((e, j) => (j === i ? fn(e) : e)) }));

  const suggestions = useMemo(
    () =>
      draft.exercises.map((le) => {
        const pe = day?.exercises.find((x) => x.id === le.exerciseId);
        if (!pe) return null;
        const ex = effectiveExercise(pe, le);
        const last = lastPerformance(data.sessions, ex, draft.id);
        return { pe, ex, last, sug: suggestNext(ex, last, scheme) };
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [draft.exercises.map((e) => e.name).join("|"), data.sessions.length, plan.id],
  );

  if (!day) return <p>Treino não encontrado no plano.</p>;

  const doneSets = draft.exercises.reduce((a, e) => a + e.sets.filter((s) => s.done).length, 0);
  const totalSets = draft.exercises.reduce((a, e) => a + e.sets.length, 0);

  return (
    <div>
      <div className="workout-top">
        <div className="spread">
          <div style={{ minWidth: 0 }}>
            <div className="small muted">
              Semana {draft.week} · RIR alvo {scheme.targetRir}
              {scheme.isDeload ? " · deload" : ""}
            </div>
            <div className="ellipsis" style={{ fontSize: 22, fontWeight: 800, letterSpacing: "-0.03em" }}>{day.name}</div>
          </div>
          <div style={{ textAlign: "right" }}>
            <div style={{ fontWeight: 800, fontSize: 20 }}>{doneSets}/{totalSets}</div>
            <div className="small muted">séries</div>
          </div>
        </div>
        <div className="progress-thin"><span style={{ width: `${totalSets ? (doneSets / totalSets) * 100 : 0}%` }} /></div>
      </div>
      {scheme.note && <p className="small muted">{scheme.note}</p>}
      {day.warmup && (
        <details className="card">
          <summary><Icon name="flame" size={16} /> Aquecimento <Icon name="chevron" size={16} className="chev" /></summary>
          <p className="small">{day.warmup}</p>
        </details>
      )}

      {draft.exercises.map((le, i) => {
        const info = suggestions[i];
        if (!info) return null;
        const { pe, ex, last, sug } = info;
        const pres = effectivePrescription(pe, scheme);
        return (
          <div key={i} className="card">
            <div className="ex-head">
              <div className={`ex-num ${le.sets.length && le.sets.every((x) => x.done) ? "done" : ""}`}>
                {le.sets.length && le.sets.every((x) => x.done) ? <Icon name="check" size={18} /> : i + 1}
              </div>
              <div style={{ minWidth: 0, flex: 1 }}>
                <h3 className="ellipsis">{le.name}</h3>
                <div className="small muted">
                  {pres.sets} × {ex.repMin}-{ex.repMax} · RIR {pres.rir} · <Icon name="timer" size={12} /> {Math.round((ex.restSec / 60) * 10) / 10} min
                </div>
              </div>
              <button
                type="button"
                className="ex-open"
                aria-label={`Como fazer ${le.name}`}
                onClick={() => setSheet(infoFor(pe, le.name))}
              >
                <DemoThumb data={data} name={le.name} size={52} />
                <span className="play-dot"><Icon name="play" size={9} /></span>
              </button>
            </div>
            {le.substitutedFrom && <p className="small muted">No lugar de {le.substitutedFrom}</p>}
            <div className={`target ${sug.kind}`}>
              <Icon name={KIND_ICON[sug.kind] ?? "target"} size={16} />
              <span>{sug.message}</span>
            </div>
            {last && (
              <p className="small muted" style={{ marginTop: 6 }}>
                Última vez: {last.sets.filter((s) => s.done).map((s) => `${s.weightKg}×${s.reps}${s.rir != null ? "@" + s.rir : ""}`).join(", ")}
              </p>
            )}

            <div className="set-row head">
              <span>#</span>
              <span>kg</span>
              <span>reps</span>
              <span>RIR</span>
              <span />
            </div>
            {le.sets.map((s, k) => (
              <div key={k} className={`set-row ${s.done ? "done" : ""}`}>
                <span className="n">{k + 1}</span>
                <input
                  inputMode="decimal"
                  value={s.weightKg ?? ""}
                  placeholder={sug.weightKg != null ? String(sug.weightKg) : "kg"}
                  onChange={(e) => setEx(i, (x) => ({ ...x, sets: x.sets.map((y, z) => (z === k ? { ...y, weightKg: num(e.target.value) } : y)) }))}
                />
                <input
                  inputMode="numeric"
                  value={s.reps ?? ""}
                  placeholder={String(sug.targetReps)}
                  onChange={(e) => setEx(i, (x) => ({ ...x, sets: x.sets.map((y, z) => (z === k ? { ...y, reps: num(e.target.value) } : y)) }))}
                />
                <input
                  inputMode="numeric"
                  value={s.rir ?? ""}
                  placeholder={String(pres.rir)}
                  onChange={(e) => setEx(i, (x) => ({ ...x, sets: x.sets.map((y, z) => (z === k ? { ...y, rir: num(e.target.value) } : y)) }))}
                />
                <button
                  type="button"
                  className={`check ${s.done ? "on" : ""}`}
                  aria-label="Concluir série"
                  onClick={() => {
                    const willBeDone = !s.done;
                    setEx(i, (x) => ({
                      ...x,
                      sets: x.sets.map((y, z) =>
                        z === k
                          ? {
                              ...y,
                              done: willBeDone,
                              // tocar ✓ sem preencher = fez o que estava prescrito
                              weightKg: y.weightKg ?? sug.weightKg,
                              reps: y.reps ?? (willBeDone ? sug.targetReps : null),
                            }
                          : y,
                      ),
                    }));
                    if (willBeDone) setRestEnd(Date.now() + ex.restSec * 1000);
                  }}
                >
                  <Icon name="check" size={20} strokeWidth={2.5} />
                </button>
              </div>
            ))}
            <div className="ex-tools">
              <button
                type="button"
                className="ghost icon small"
                onClick={() => setEx(i, (x) => ({ ...x, sets: [...x.sets, { ...(x.sets.at(-1) ?? { weightKg: sug.weightKg, reps: null, rir: null }), done: false }] }))}
              >
                <Icon name="plus" size={14} /> série
              </button>
              {le.sets.length > 1 && (
                <button type="button" className="ghost icon small" onClick={() => setEx(i, (x) => ({ ...x, sets: x.sets.slice(0, -1) }))}>
                  <Icon name="minus" size={14} /> série
                </button>
              )}
              <button type="button" className="ghost icon small" onClick={() => setSheet(infoFor(pe, le.name))}>
                <Icon name="info" size={14} /> Como fazer
              </button>
              {pe.substitutes.length > 0 && (
                <select
                  aria-label="Trocar exercício"
                  value=""
                  onChange={(e) => {
                    const v = e.target.value;
                    if (!v) return;
                    setEx(i, (x) => ({
                      ...x,
                      name: v === pe.name ? pe.name : v,
                      substitutedFrom: v === pe.name ? undefined : pe.name,
                      sets: x.sets.map((y) => ({ ...y, weightKg: null, done: false })),
                    }));
                  }}
                >
                  <option value="">Trocar exercício…</option>
                  {[pe.name, ...pe.substitutes].filter((n) => n !== le.name).map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <input
              style={{ marginTop: 8 }}
              placeholder="Observação (dor, pegada, aparelho...)"
              value={le.note}
              onChange={(e) => setEx(i, (x) => ({ ...x, note: e.target.value }))}
            />
          </div>
        );
      })}

      {!finishing ? (
        <div className="stack">
          <button className="primary block" onClick={() => setFinishing(true)}>
            Finalizar treino
          </button>
          <button
            className="ghost block danger"
            onClick={() => confirm("Descartar este treino? Nada será salvo.") && update((d) => ({ ...d, draft: null }))}
          >
            Descartar treino
          </button>
        </div>
      ) : (
        <div className="card accent">
          <h3>Como foi?</h3>
          <Field label="Esforço geral da sessão (RPE 1-10)">
            <div className="scale">
              {[5, 6, 7, 8, 9, 10].map((n) => (
                <button key={n} type="button" className={draft.sessionRpe === n ? "on" : ""} onClick={() => setDraft((s) => ({ ...s, sessionRpe: n }))}>
                  {n}
                </button>
              ))}
            </div>
          </Field>
          <Field label="Sentiu alguma dor articular ou incômodo?">
            <input value={draft.painNotes} onChange={(e) => setDraft((s) => ({ ...s, painNotes: e.target.value }))} placeholder="ex.: ombro direito no desenvolvimento" />
          </Field>
          <Field label="Observações">
            <textarea value={draft.notes} onChange={(e) => setDraft((s) => ({ ...s, notes: e.target.value }))} placeholder="Energia, sono da noite anterior, academia cheia..." />
          </Field>
          <button
            className="primary block"
            onClick={() =>
              update((d) => {
                if (!d.draft) return d;
                const cleaned: Session = {
                  ...d.draft,
                  finishedAt: new Date().toISOString(),
                  exercises: d.draft.exercises.map((e) => ({ ...e, sets: e.sets.filter((s) => s.done) })),
                };
                return { ...finishSession(d, cleaned), draft: null };
              })
            }
          >
            Salvar treino
          </button>
        </div>
      )}

      {restEnd && (
        <div className="timer" role="timer">
          <Icon name="timer" size={20} />
          <span>{fmtTime(Math.max(0, Math.ceil((restEnd - now) / 1000)))}</span>
          <button onClick={() => setRestEnd(restEnd + 30_000)}>+30s</button>
          <button onClick={() => setRestEnd(null)} aria-label="Fechar timer"><Icon name="close" size={16} /></button>
        </div>
      )}
      {sheet && <ExerciseSheet data={data} info={sheet} onClose={closeSheet} />}
    </div>
  );
}
