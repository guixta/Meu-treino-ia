// Persistência local (localStorage) + operações de alto nível sobre os dados.
import type { AppData, CheckIn, Plan, Session, WeeklyReview } from "./types.ts";
import { evaluateGoals } from "./progression.ts";

const KEY = "app-fitness:data:v1";

export function uid(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

export function emptyData(): AppData {
  return {
    version: 1,
    profile: null,
    plans: [],
    sessions: [],
    checkins: [],
    memory: [],
    chat: [],
    bodyWeights: [],
    settings: { apiKey: "", model: "claude-opus-5-5" },
    draft: null,
    demos: {},
    reminders: { days: [], time: "18:00", alertMin: 15 },
  };
}

export function loadData(): AppData {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return emptyData();
    return { ...emptyData(), ...JSON.parse(raw) };
  } catch {
    return emptyData();
  }
}

export function saveData(d: AppData) {
  try {
    localStorage.setItem(KEY, JSON.stringify(d));
  } catch (e) {
    console.error("Falha ao salvar", e);
  }
}

/** Backup sem a chave da API. */
export function exportJson(d: AppData): string {
  return JSON.stringify({ ...d, settings: { ...d.settings, apiKey: "" } }, null, 2);
}

export function importJson(text: string, current: AppData): AppData {
  const parsed = JSON.parse(text);
  if (parsed?.version !== 1) throw new Error("Arquivo de backup inválido.");
  return { ...emptyData(), ...parsed, settings: { ...parsed.settings, apiKey: current.settings.apiKey } };
}

export const activePlan = (d: AppData) => d.plans.find((p) => p.status === "ativo") ?? null;

function replacePlan(d: AppData, plan: Plan): AppData {
  return { ...d, plans: d.plans.map((p) => (p.id === plan.id ? plan : p)) };
}

/** Ativa um novo bloco e encerra o anterior. */
export function startPlan(d: AppData, plan: Plan, endSummary = ""): AppData {
  const now = new Date().toISOString();
  const plans = d.plans.map((p) =>
    p.status === "ativo" ? { ...p, status: "concluido" as const, endedAt: now, endSummary: endSummary || p.endSummary } : p,
  );
  return { ...d, plans: [...plans, plan] };
}

/** Salva uma sessão concluída, atualiza metas e limpa cargas pontuais do coach. */
export function finishSession(d: AppData, s: Session): AppData {
  const sessions = [...d.sessions.filter((x) => x.id !== s.id), { ...s, finishedAt: s.finishedAt ?? new Date().toISOString() }];
  let next: AppData = { ...d, sessions };
  const plan = d.plans.find((p) => p.id === s.planId);
  if (plan) {
    const loggedIds = new Set(s.exercises.filter((e) => e.sets.some((x) => x.done)).map((e) => e.exerciseId));
    const updated: Plan = {
      ...plan,
      days: plan.days.map((day) => ({
        ...day,
        exercises: day.exercises.map((ex) =>
          loggedIds.has(ex.id) && ex.coachLoadKg != null ? { ...ex, coachLoadKg: null, coachNote: "" } : ex,
        ),
      })),
    };
    updated.goals = evaluateGoals(updated, sessions);
    next = replacePlan(next, updated);
  }
  return next;
}

/** Aplica a revisão da IA e avança a semana do bloco. */
export function applyReview(d: AppData, checkin: CheckIn, review: WeeklyReview): AppData {
  const plan = d.plans.find((p) => p.id === checkin.planId);
  let next: AppData = {
    ...d,
    checkins: [...d.checkins.filter((c) => c.id !== checkin.id), { ...checkin, review }],
    bodyWeights:
      checkin.bodyWeightKg != null
        ? [...d.bodyWeights, { date: checkin.date, kg: checkin.bodyWeightKg }]
        : d.bodyWeights,
    memory: [
      ...d.memory,
      ...review.newMemories
        .filter((t) => t.trim())
        .map((text) => ({ id: uid(), text, at: checkin.date, source: "coach" as const })),
    ],
  };
  if (!plan) return next;

  const adj = new Map(review.adjustments.map((a) => [a.exerciseId, a]));
  const days = plan.days.map((day) => ({
    ...day,
    exercises: day.exercises.map((ex) => {
      const a = adj.get(ex.id);
      if (!a || a.action === "manter") return ex;
      switch (a.action) {
        case "aumentar_series":
        case "reduzir_series":
          return { ...ex, sets: Math.max(1, a.newSets || ex.sets) };
        case "ajustar_reps":
          return {
            ...ex,
            repMin: a.newRepMin || ex.repMin,
            repMax: Math.max(a.newRepMin || ex.repMin, a.newRepMax || ex.repMax),
          };
        case "ajustar_carga":
          return a.loadChangeKg > 0 ? { ...ex, coachLoadKg: a.loadChangeKg, coachNote: a.reason } : ex;
        case "trocar_exercicio":
          return a.newExerciseName.trim()
            ? {
                ...ex,
                id: uid(),
                name: a.newExerciseName.trim(),
                suggestedStartKg: 0,
                coachLoadKg: null,
                technique: `${a.reason}`,
                why: `Troca do coach no lugar de ${ex.name}.`,
                substitutes: [ex.name, ...ex.substitutes].slice(0, 3),
              }
            : ex;
        default:
          return ex;
      }
    }),
  }));

  const nextWeek = plan.currentWeek + 1;
  let weekSchemes = plan.weekSchemes;
  if (review.deloadNow && nextWeek <= plan.totalWeeks) {
    weekSchemes = plan.weekSchemes.map((w) =>
      w.week === nextWeek ? { ...w, isDeload: true, targetRir: Math.max(4, w.targetRir), note: "Deload antecipado pelo coach (fadiga)." } : w,
    );
    if (!weekSchemes.some((w) => w.week === nextWeek)) {
      weekSchemes = [...weekSchemes, { week: nextWeek, targetRir: 4, setsDelta: 0, isDeload: true, note: "Deload antecipado pelo coach." }];
    }
  }

  next = replacePlan(next, {
    ...plan,
    days,
    weekSchemes,
    currentWeek: Math.min(nextWeek, plan.totalWeeks + 1),
  });
  return next;
}

/** true quando o bloco acabou (passou da última semana) ou todas as metas foram batidas. */
export function blockFinished(plan: Plan): boolean {
  return plan.currentWeek > plan.totalWeeks || (plan.goals.length > 0 && plan.goals.every((g) => g.achieved));
}
