// Motor de progressão local (sem IA): dupla progressão + RIR.
// Roda em toda sessão para dizer "qual carga e quantas reps hoje".
// A IA entra semanalmente para ajustes maiores (volume, troca de exercício, deload, novo bloco).

import type { LoggedExercise, Plan, PlanExercise, Session, WeekScheme } from "./types.ts";

/** 1RM estimado (Epley), contando as reps que "sobraram" (RIR). */
export function e1rm(weightKg: number, reps: number, rir: number | null = 0): number {
  if (weightKg <= 0 || reps <= 0) return 0;
  const effReps = reps + Math.max(0, rir ?? 0);
  if (effReps <= 1) return weightKg;
  return weightKg * (1 + effReps / 30);
}

export function roundTo(x: number, step: number): number {
  if (step <= 0) return Math.round(x * 10) / 10;
  return Math.round(x / step) * step;
}

export function schemeFor(plan: Plan, week = plan.currentWeek): WeekScheme {
  return (
    plan.weekSchemes.find((w) => w.week === week) ?? {
      week,
      targetRir: 2,
      setsDelta: 0,
      isDeload: false,
      note: "",
    }
  );
}

/** Séries e RIR efetivos do exercício nesta semana do bloco. */
export function effectivePrescription(ex: PlanExercise, scheme: WeekScheme) {
  if (scheme.isDeload) {
    return { sets: Math.max(1, Math.ceil(ex.sets / 2)), rir: Math.max(4, scheme.targetRir) };
  }
  // RIR da semana manda, mas isoladores podem ir um pouco mais perto da falha que o planejado.
  const rir = Math.min(ex.targetRir, scheme.targetRir);
  return { sets: Math.max(1, ex.sets + scheme.setsDelta), rir };
}

export type SuggestionKind = "descobrir" | "subir" | "manter" | "reduzir" | "deload";

export interface Suggestion {
  kind: SuggestionKind;
  weightKg: number | null;
  targetReps: number;
  message: string;
}

function workingSets(le: LoggedExercise) {
  return le.sets.filter((s) => s.done && (s.reps ?? 0) > 0 && s.weightKg != null);
}

/** Carga de trabalho = a mais usada (moda) entre as séries feitas; empate -> a maior. */
export function workingWeight(le: LoggedExercise): number | null {
  const sets = workingSets(le);
  if (!sets.length) return null;
  const count = new Map<number, number>();
  for (const s of sets) count.set(s.weightKg!, (count.get(s.weightKg!) ?? 0) + 1);
  let best: number | null = null;
  let bestN = 0;
  for (const [w, n] of count) {
    if (n > bestN || (n === bestN && best != null && w > best)) {
      best = w;
      bestN = n;
    }
  }
  return best;
}

/**
 * Dupla progressão:
 * - Todas as séries no topo da faixa (ou muitas reps sobrando) -> sobe a carga e volta pro início da faixa.
 * - Metade ou mais das séries abaixo do mínimo -> reduz a carga.
 * - Caso contrário -> mesma carga, buscar +1 rep.
 */
export function suggestNext(
  ex: PlanExercise,
  last: LoggedExercise | undefined,
  scheme: WeekScheme,
): Suggestion {
  const { rir } = effectivePrescription(ex, scheme);
  const inc = ex.loadIncrementKg > 0 ? ex.loadIncrementKg : 2.5;

  if (ex.coachLoadKg != null && ex.coachLoadKg > 0 && !scheme.isDeload) {
    return {
      kind: "manter",
      weightKg: ex.coachLoadKg,
      targetReps: ex.repMin,
      message: `Ajuste do coach: ${ex.coachLoadKg} kg, ${ex.repMin}-${ex.repMax} reps, RIR ~${rir}.${ex.coachNote ? " " + ex.coachNote : ""}`,
    };
  }

  if (!last || workingWeight(last) == null) {
    const start = ex.suggestedStartKg > 0 ? ex.suggestedStartKg : null;
    return {
      kind: "descobrir",
      weightKg: start,
      targetReps: ex.repMin,
      message: start
        ? `Primeira vez: comece com ~${start} kg e ajuste para terminar ${ex.repMin}-${ex.repMax} reps deixando ~${rir} reps no tanque.`
        : `Primeira vez: encontre uma carga em que você faça ${ex.repMin}-${ex.repMax} reps deixando ~${rir} reps no tanque. Anote tudo.`,
    };
  }

  const w = workingWeight(last)!;
  const sets = workingSets(last).filter((s) => s.weightKg === w);
  const reps = sets.map((s) => s.reps!);
  const minReps = Math.min(...reps);
  const rirs = sets.map((s) => s.rir).filter((r): r is number => r != null);
  const avgRir = rirs.length ? rirs.reduce((a, b) => a + b, 0) / rirs.length : null;

  if (scheme.isDeload) {
    return {
      kind: "deload",
      weightKg: roundTo(w * 0.9, inc),
      targetReps: ex.repMin,
      message: `Semana de deload: carga ~10% menor, menos séries, bem longe da falha (RIR ${rir}+). Foco em técnica e recuperação.`,
    };
  }

  const allTop = reps.every((r) => r >= ex.repMax);
  const tooEasy = avgRir != null && avgRir >= rir + 3 && minReps >= ex.repMin;
  if (allTop || tooEasy) {
    const nw = roundTo(w + inc, inc);
    return {
      kind: "subir",
      weightKg: nw,
      targetReps: ex.repMin,
      message: allTop
        ? `Você bateu ${ex.repMax} reps em todas as séries com ${w} kg. Subir para ${nw} kg e buscar ${ex.repMin}+ reps.`
        : `Sobrou muita rep no tanque (RIR médio ${avgRir!.toFixed(1)}). Subir para ${nw} kg.`,
    };
  }

  const below = reps.filter((r) => r < ex.repMin).length;
  if (below >= Math.ceil(reps.length / 2)) {
    const nw = Math.max(0, roundTo(w - Math.max(inc, w * 0.05), inc));
    return {
      kind: "reduzir",
      weightKg: nw,
      targetReps: ex.repMin,
      message: `Ficou abaixo de ${ex.repMin} reps na maioria das séries com ${w} kg. Reduzir para ${nw} kg e reconstruir.`,
    };
  }

  const target = Math.min(ex.repMax, minReps + 1);
  return {
    kind: "manter",
    weightKg: w,
    targetReps: target,
    message: `Mesma carga (${w} kg). Meta: ${target}+ reps em cada série com RIR ~${rir}.`,
  };
}

/** Último registro de um exercício (pelo id do plano ou pelo nome), antes da sessão atual. */
export function lastPerformance(
  sessions: Session[],
  ex: Pick<PlanExercise, "id" | "name">,
  excludeSessionId?: string,
): LoggedExercise | undefined {
  const sorted = [...sessions]
    .filter((s) => s.finishedAt && s.id !== excludeSessionId)
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  const norm = (s: string) => s.trim().toLowerCase();
  for (const s of sorted) {
    const found = s.exercises.find(
      (e) => (e.exerciseId === ex.id && !e.substitutedFrom) || norm(e.name) === norm(ex.name),
    );
    if (found && workingWeight(found) != null) return found;
  }
  return undefined;
}

/** Próximo treino da semana: o primeiro dia do plano ainda não concluído nesta semana. */
export function nextDay(plan: Plan, sessions: Session[]) {
  const done = new Set(
    sessions
      .filter((s) => s.planId === plan.id && s.week === plan.currentWeek && s.finishedAt)
      .map((s) => s.dayId),
  );
  return plan.days.find((d) => !done.has(d.id)) ?? null;
}

export function weekDoneDays(plan: Plan, sessions: Session[]) {
  return new Set(
    sessions
      .filter((s) => s.planId === plan.id && s.week === plan.currentWeek && s.finishedAt)
      .map((s) => s.dayId),
  );
}

/** Séries semanais por músculo (primário = 1, secundário = 0,5). */
export function weeklyVolume(plan: Plan, week = plan.currentWeek): Record<string, number> {
  const scheme = schemeFor(plan, week);
  const vol: Record<string, number> = {};
  for (const d of plan.days) {
    for (const ex of d.exercises) {
      const { sets } = effectivePrescription(ex, scheme);
      const p = ex.primaryMuscle.trim().toLowerCase();
      vol[p] = (vol[p] ?? 0) + sets;
      for (const m of ex.secondaryMuscles) {
        const k = m.trim().toLowerCase();
        if (k && k !== p) vol[k] = (vol[k] ?? 0) + sets * 0.5;
      }
    }
  }
  return vol;
}

/** Marca metas batidas: pelo menos uma série com carga >= alvo e reps >= alvo. */
export function evaluateGoals(plan: Plan, sessions: Session[]): Plan["goals"] {
  const mine = sessions.filter((s) => s.planId === plan.id && s.finishedAt);
  return plan.goals.map((g) => {
    if (g.achieved || !g.exerciseId) return g;
    for (const s of mine) {
      for (const e of s.exercises) {
        if (e.exerciseId !== g.exerciseId || e.substitutedFrom) continue;
        const hit = e.sets.some(
          (st) => st.done && (st.weightKg ?? 0) >= g.targetKg && (st.reps ?? 0) >= g.targetReps,
        );
        if (hit) return { ...g, achieved: true, achievedAt: s.finishedAt };
      }
    }
    return g;
  });
}

/** Melhor 1RM estimado por sessão para um exercício (para gráficos). */
export function e1rmHistory(sessions: Session[], name: string) {
  const norm = name.trim().toLowerCase();
  return sessions
    .filter((s) => s.finishedAt)
    .sort((a, b) => a.startedAt.localeCompare(b.startedAt))
    .flatMap((s) => {
      const e = s.exercises.find((x) => x.name.trim().toLowerCase() === norm);
      if (!e) return [];
      const best = Math.max(
        0,
        ...e.sets.filter((st) => st.done).map((st) => e1rm(st.weightKg ?? 0, st.reps ?? 0, st.rir)),
      );
      return best > 0 ? [{ date: s.startedAt.slice(0, 10), value: Math.round(best * 10) / 10 }] : [];
    });
}

export function sessionTonnage(s: Session): number {
  return s.exercises.reduce(
    (acc, e) =>
      acc + e.sets.filter((x) => x.done).reduce((a, x) => a + (x.weightKg ?? 0) * (x.reps ?? 0), 0),
    0,
  );
}
