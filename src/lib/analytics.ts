// Métricas do painel de desempenho. Tudo calculado a partir dos seus registros,
// com faixas de referência da literatura (ver textos "Base técnica" em Dashboard.tsx).
import { e1rm, effectivePrescription, schemeFor, workingWeight } from "./progression.ts";
import type { AppData, Experience, Goal, Plan, Session } from "./types.ts";

const DAY = 864e5;

/** Início da semana (segunda-feira, 00:00 local) de uma data. */
export function weekStart(d: Date): Date {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const dow = (x.getDay() + 6) % 7; // 0 = segunda
  x.setDate(x.getDate() - dow);
  return x;
}

export const isoDay = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const finished = (sessions: Session[]) => sessions.filter((s) => s.finishedAt);

/** Série "dura": concluída e com RIR <= 4 (ou RIR não informado). */
export function isHardSet(s: { done: boolean; rir: number | null; reps: number | null }) {
  return s.done && (s.reps ?? 0) > 0 && (s.rir == null || s.rir <= 4);
}

export interface WeekStat {
  week: string; // data ISO da segunda-feira
  label: string; // dd/mm
  sessions: number;
  hardSets: number;
  tonnage: number;
  avgRir: number | null;
  avgRpe: number | null;
}

export function weeklyStats(data: AppData, nWeeks = 8, now = new Date()): WeekStat[] {
  const start0 = weekStart(now);
  const out: WeekStat[] = [];
  for (let i = nWeeks - 1; i >= 0; i--) {
    const start = new Date(start0.getTime() - i * 7 * DAY);
    const end = new Date(start.getTime() + 7 * DAY);
    const ss = finished(data.sessions).filter((s) => {
      const t = new Date(s.startedAt).getTime();
      return t >= start.getTime() && t < end.getTime();
    });
    let hard = 0;
    let ton = 0;
    const rirs: number[] = [];
    for (const s of ss)
      for (const e of s.exercises)
        for (const st of e.sets) {
          if (!st.done) continue;
          if (isHardSet(st)) hard++;
          ton += (st.weightKg ?? 0) * (st.reps ?? 0);
          if (st.rir != null) rirs.push(st.rir);
        }
    const rpes = ss.map((s) => s.sessionRpe).filter((x): x is number => x != null);
    out.push({
      week: isoDay(start),
      label: `${String(start.getDate()).padStart(2, "0")}/${String(start.getMonth() + 1).padStart(2, "0")}`,
      sessions: ss.length,
      hardSets: hard,
      tonnage: Math.round(ton),
      avgRir: rirs.length ? Math.round((rirs.reduce((a, b) => a + b, 0) / rirs.length) * 10) / 10 : null,
      avgRpe: rpes.length ? Math.round((rpes.reduce((a, b) => a + b, 0) / rpes.length) * 10) / 10 : null,
    });
  }
  return out;
}

/** Faixa de séries semanais por músculo recomendada para o nível (prioritários usam o topo). */
export function volumeRange(exp: Experience): [number, number] {
  return exp === "iniciante" ? [6, 10] : exp === "intermediario" ? [10, 16] : [12, 20];
}

export interface MuscleVolume {
  muscle: string;
  done: number;
  planned: number;
  range: [number, number];
  status: "abaixo" | "na_faixa" | "acima";
}

/** Séries duras feitas vs planejadas por músculo na semana atual do bloco. */
export function muscleVolume(data: AppData, plan: Plan): MuscleVolume[] {
  const exp = data.profile?.experience ?? "intermediario";
  const range = volumeRange(exp);
  const scheme = schemeFor(plan);
  const planned: Record<string, number> = {};
  const muscleOf = new Map<string, { p: string; sec: string[] }>();
  for (const d of plan.days)
    for (const ex of d.exercises) {
      const p = ex.primaryMuscle.trim().toLowerCase();
      planned[p] = (planned[p] ?? 0) + effectivePrescription(ex, scheme).sets;
      muscleOf.set(ex.id, { p, sec: ex.secondaryMuscles.map((m) => m.trim().toLowerCase()) });
    }
  const done: Record<string, number> = {};
  for (const s of finished(data.sessions)) {
    if (s.planId !== plan.id || s.week !== plan.currentWeek) continue;
    for (const e of s.exercises) {
      const m = muscleOf.get(e.exerciseId);
      if (!m) continue;
      const n = e.sets.filter(isHardSet).length;
      done[m.p] = (done[m.p] ?? 0) + n;
    }
  }
  const prio = (data.profile?.priorityMuscles ?? "").toLowerCase();
  return Object.keys(planned)
    .map((muscle) => {
      const r: [number, number] = prio.includes(muscle) ? [range[0] + 2, range[1] + 4] : range;
      const plannedN = planned[muscle];
      const status: MuscleVolume["status"] = plannedN < r[0] ? "abaixo" : plannedN > r[1] ? "acima" : "na_faixa";
      return { muscle, done: done[muscle] ?? 0, planned: plannedN, range: r, status };
    })
    .sort((a, b) => b.planned - a.planned);
}

export interface LiftTrend {
  name: string;
  points: { date: string; value: number }[];
  first: number;
  last: number;
  best: number;
  changePct: number;
  relative: number | null; // melhor 1RM / peso corporal
}

/** Tendência de 1RM estimado dos exercícios mais frequentes. */
export function liftTrends(data: AppData, limit = 6): LiftTrend[] {
  const map = new Map<string, { date: string; value: number }[]>();
  const sorted = finished(data.sessions).sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  for (const s of sorted)
    for (const e of s.exercises) {
      if (workingWeight(e) == null) continue;
      const best = Math.max(0, ...e.sets.filter((x) => x.done).map((x) => e1rm(x.weightKg ?? 0, x.reps ?? 0, x.rir)));
      if (best <= 0) continue;
      const arr = map.get(e.name) ?? [];
      arr.push({ date: s.startedAt.slice(0, 10), value: Math.round(best * 10) / 10 });
      map.set(e.name, arr);
    }
  const bw = latestBodyWeight(data);
  return [...map.entries()]
    .sort((a, b) => b[1].length - a[1].length)
    .slice(0, limit)
    .map(([name, points]) => {
      const first = points[0].value;
      const last = points[points.length - 1].value;
      const best = Math.max(...points.map((p) => p.value));
      return {
        name,
        points,
        first,
        last,
        best,
        changePct: first > 0 ? Math.round(((last - first) / first) * 1000) / 10 : 0,
        relative: bw ? Math.round((best / bw) * 100) / 100 : null,
      };
    });
}

export interface PR {
  date: string;
  name: string;
  e1rm: number;
  set: string;
}

/** Recordes pessoais (1RM estimado acima de todos os anteriores do mesmo exercício). */
export function personalRecords(data: AppData, limit = 5): PR[] {
  const best = new Map<string, number>();
  const prs: PR[] = [];
  const sorted = finished(data.sessions).sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  for (const s of sorted)
    for (const e of s.exercises) {
      let top = 0;
      let label = "";
      for (const x of e.sets.filter((y) => y.done)) {
        const v = e1rm(x.weightKg ?? 0, x.reps ?? 0, x.rir);
        if (v > top) {
          top = v;
          label = `${x.weightKg}×${x.reps}${x.rir != null ? " @" + x.rir : ""}`;
        }
      }
      if (top <= 0) continue;
      const prev = best.get(e.name);
      if (prev != null && top > prev + 0.05) prs.push({ date: s.startedAt.slice(0, 10), name: e.name, e1rm: Math.round(top * 10) / 10, set: label });
      if (prev == null || top > prev) best.set(e.name, top);
    }
  return prs.reverse().slice(0, limit);
}

export const sortedWeights = (data: AppData) => [...data.bodyWeights].sort((a, b) => a.date.localeCompare(b.date));

export function latestBodyWeight(data: AppData): number | null {
  const last = sortedWeights(data).at(-1)?.kg;
  return last ?? data.profile?.weightKg ?? null;
}

/** Adesão: treinos feitos / planejados nas últimas N semanas completas + a atual. */
export function adherence(data: AppData, weeks = 4, now = new Date()) {
  const perWeek = data.profile?.daysPerWeek ?? 3;
  const stats = weeklyStats(data, weeks, now);
  const done = stats.reduce((a, w) => a + Math.min(w.sessions, perWeek), 0);
  const planned = perWeek * weeks;
  // sequência de semanas cumpridas (da mais recente completa para trás)
  const long = weeklyStats(data, 26, now);
  let streak = 0;
  for (let i = long.length - 2; i >= 0; i--) {
    if (long[i].sessions >= perWeek) streak++;
    else break;
  }
  if (long.at(-1)!.sessions >= perWeek) streak++;
  return { pct: planned ? Math.round((done / planned) * 100) : 0, done, planned, streak };
}

/** Prontidão semanal (0-100) a partir do check-in: sono, energia, estresse e dor muscular. */
export function readinessSeries(data: AppData) {
  return [...data.checkins].sort((a, b) => a.date.localeCompare(b.date)).map((c) => ({
    date: c.date.slice(0, 10),
    value: Math.round(((c.sleep + c.energy + (6 - c.stress) + (6 - c.soreness) - 4) / 16) * 100),
  }));
}

/** Taxa de variação do peso corporal (%/semana), regressão linear simples. */
export function bodyWeightRate(data: AppData): number | null {
  const pts = sortedWeights(data).map((b) => ({ t: new Date(b.date).getTime() / (7 * DAY), y: b.kg }));
  if (pts.length < 2) return null;
  const n = pts.length;
  const mt = pts.reduce((a, p) => a + p.t, 0) / n;
  const my = pts.reduce((a, p) => a + p.y, 0) / n;
  const num = pts.reduce((a, p) => a + (p.t - mt) * (p.y - my), 0);
  const den = pts.reduce((a, p) => a + (p.t - mt) ** 2, 0);
  if (den === 0) return null;
  return Math.round(((num / den) / my) * 1000) / 10;
}

/** Faixa recomendada de variação de peso (%/semana) por objetivo. */
export function bodyWeightTarget(goal: Goal, exp: Experience): [number, number] | null {
  switch (goal) {
    case "hipertrofia":
      return exp === "iniciante" ? [0.25, 0.75] : [0.1, 0.5];
    case "emagrecimento":
      return [-1, -0.5];
    case "recomposicao":
      return [-0.5, 0];
    default:
      return null;
  }
}

export interface GoalProgress {
  id: string;
  description: string;
  pct: number;
  status: "concluida" | "progresso" | "nao_iniciada";
  current: string;
}

/** Progresso de cada meta: melhor 1RM estimado no exercício vs 1RM equivalente da meta. */
export function goalProgress(data: AppData, plan: Plan): GoalProgress[] {
  return plan.goals.map((g) => {
    if (g.achieved) return { id: g.id, description: g.description, pct: 100, status: "concluida", current: "batida" };
    const target = e1rm(g.targetKg, g.targetReps, 0);
    let best = 0;
    let label = "";
    for (const s of finished(data.sessions)) {
      if (s.planId !== plan.id) continue;
      for (const e of s.exercises) {
        if (e.exerciseId !== g.exerciseId || e.substitutedFrom) continue;
        for (const x of e.sets.filter((y) => y.done)) {
          if ((x.weightKg ?? 0) >= g.targetKg && (x.reps ?? 0) >= g.targetReps)
            return { id: g.id, description: g.description, pct: 100, status: "concluida" as const, current: `${x.weightKg}×${x.reps}` };
          const v = e1rm(x.weightKg ?? 0, x.reps ?? 0, 0);
          if (v > best) {
            best = v;
            label = `${x.weightKg}×${x.reps}`;
          }
        }
      }
    }
    if (!best || !target) return { id: g.id, description: g.description, pct: 0, status: "nao_iniciada", current: "sem registro" };
    return {
      id: g.id,
      description: g.description,
      pct: Math.min(99, Math.round((best / target) * 100)),
      status: "progresso",
      current: `melhor: ${label}`,
    };
  });
}

/** % do bloco concluído (treinos feitos / treinos previstos no bloco). */
export function blockProgress(data: AppData, plan: Plan) {
  const total = plan.days.length * plan.totalWeeks;
  const done = finished(data.sessions).filter((s) => s.planId === plan.id).length;
  return { pct: total ? Math.min(100, Math.round((done / total) * 100)) : 0, done, total };
}

/** Dias treinados na semana corrente (para a faixa de dias da tela inicial). */
export function trainedDaysThisWeek(data: AppData, now = new Date()) {
  const start = weekStart(now);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(start.getTime() + i * DAY);
    const key = isoDay(d);
    const trained = finished(data.sessions).some((s) => isoDay(new Date(s.startedAt)) === key);
    return { date: d, key, trained, isToday: key === isoDay(now) };
  });
}
