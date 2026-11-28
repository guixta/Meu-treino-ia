import { test } from "node:test";
import assert from "node:assert/strict";
import { e1rm, evaluateGoals, nextDay, suggestNext, weeklyVolume } from "./progression.ts";
import { applyReview, finishSession } from "./store.ts";
import type { AppData, LoggedExercise, Plan, PlanExercise, Session, WeekScheme } from "./types.ts";

const ex: PlanExercise = {
  id: "supino",
  name: "Supino reto",
  primaryMuscle: "peito",
  secondaryMuscles: ["tríceps", "ombros"],
  sets: 3,
  repMin: 6,
  repMax: 10,
  targetRir: 2,
  restSec: 150,
  loadIncrementKg: 2.5,
  suggestedStartKg: 40,
  technique: "",
  why: "",
  substitutes: [],
};
const week: WeekScheme = { week: 1, targetRir: 2, setsDelta: 0, isDeload: false, note: "" };
const logged = (w: number, reps: number[], rir: number | null = 2): LoggedExercise => ({
  exerciseId: "supino",
  name: "Supino reto",
  note: "",
  sets: reps.map((r) => ({ weightKg: w, reps: r, rir, done: true })),
});

test("e1rm considera RIR", () => {
  assert.equal(Math.round(e1rm(100, 10, 0)), 133);
  assert.ok(e1rm(100, 8, 2) > e1rm(100, 8, 0));
});

test("primeira vez usa carga sugerida", () => {
  const s = suggestNext(ex, undefined, week);
  assert.equal(s.kind, "descobrir");
  assert.equal(s.weightKg, 40);
});

test("bateu topo da faixa -> sobe carga", () => {
  const s = suggestNext(ex, logged(60, [10, 10, 10]), week);
  assert.equal(s.kind, "subir");
  assert.equal(s.weightKg, 62.5);
  assert.equal(s.targetReps, 6);
});

test("dentro da faixa -> mantém e busca +1 rep", () => {
  const s = suggestNext(ex, logged(60, [9, 8, 7]), week);
  assert.equal(s.kind, "manter");
  assert.equal(s.weightKg, 60);
  assert.equal(s.targetReps, 8);
});

test("abaixo do mínimo -> reduz", () => {
  const s = suggestNext(ex, logged(60, [6, 5, 4]), week);
  assert.equal(s.kind, "reduzir");
  assert.equal(s.weightKg, 57.5);
});

test("muito RIR sobrando -> sobe", () => {
  const s = suggestNext(ex, logged(60, [8, 8, 8], 5), week);
  assert.equal(s.kind, "subir");
});

test("carga do coach tem prioridade", () => {
  const s = suggestNext({ ...ex, coachLoadKg: 55 }, logged(60, [9, 8, 7]), week);
  assert.equal(s.weightKg, 55);
});

const plan: Plan = {
  id: "p1",
  createdAt: "2026-11-01T00:00:00Z",
  name: "Bloco",
  rationale: "",
  totalWeeks: 5,
  currentWeek: 1,
  days: [
    { id: "a", name: "A", focus: "", warmup: "", exercises: [ex] },
    { id: "b", name: "B", focus: "", warmup: "", exercises: [{ ...ex, id: "remada", name: "Remada", primaryMuscle: "costas", secondaryMuscles: ["bíceps"] }] },
  ],
  weekSchemes: [week, { week: 2, targetRir: 1, setsDelta: 1, isDeload: false, note: "" }],
  goals: [{ id: "g", description: "Supino 62.5x8", exerciseId: "supino", targetKg: 62.5, targetReps: 8, achieved: false }],
  coachNotes: "",
  status: "ativo",
};
const session = (dayId: string, exs: LoggedExercise[]): Session => ({
  id: "s-" + dayId,
  planId: "p1",
  week: 1,
  dayId,
  dayName: dayId,
  startedAt: "2026-11-02T10:00:00Z",
  finishedAt: "2026-11-02T11:00:00Z",
  exercises: exs,
  sessionRpe: 8,
  painNotes: "",
  notes: "",
});

test("volume semanal e próximo dia", () => {
  const v = weeklyVolume(plan);
  assert.equal(v["peito"], 3);
  assert.equal(v["tríceps"], 1.5);
  assert.equal(nextDay(plan, [session("a", [])])?.id, "b");
  assert.equal(nextDay(plan, [session("a", []), session("b", [])]), null);
});

test("metas são marcadas quando batidas", () => {
  const g = evaluateGoals(plan, [session("a", [logged(62.5, [8, 7, 6])])]);
  assert.equal(g[0].achieved, true);
});

test("finishSession limpa carga do coach e avalia metas; applyReview avança a semana", () => {
  const base: AppData = {
    version: 1,
    profile: null,
    plans: [{ ...plan, days: [{ ...plan.days[0], exercises: [{ ...ex, coachLoadKg: 50 }] }, plan.days[1]] }],
    sessions: [],
    checkins: [],
    memory: [],
    chat: [],
    bodyWeights: [],
    settings: { apiKey: "", model: "" },
    draft: null,
  };
  const d1 = finishSession(base, session("a", [logged(62.5, [8, 8, 8])]));
  assert.equal(d1.plans[0].days[0].exercises[0].coachLoadKg, null);
  assert.equal(d1.plans[0].goals[0].achieved, true);

  const ci = { id: "c", date: "2026-11-08", planId: "p1", week: 1, bodyWeightKg: 80, sleep: 3, stress: 3, energy: 3, soreness: 3, pain: "", notes: "" };
  const d2 = applyReview(d1, ci, {
    summary: "",
    wins: [],
    concerns: [],
    adjustments: [
      { exerciseId: "remada", action: "trocar_exercicio", newSets: 3, newRepMin: 8, newRepMax: 12, newExerciseName: "Puxada alta", loadChangeKg: 0, reason: "dor" },
    ],
    deloadNow: true,
    startNewBlock: false,
    newMemories: ["Sente o cotovelo na remada"],
    messageToUser: "",
  });
  const p = d2.plans[0];
  assert.equal(p.currentWeek, 2);
  assert.equal(p.days[1].exercises[0].name, "Puxada alta");
  assert.notEqual(p.days[1].exercises[0].id, "remada");
  assert.equal(p.weekSchemes.find((w) => w.week === 2)?.isDeload, true);
  assert.equal(d2.memory.length, 1);
  assert.equal(d2.bodyWeights[0].kg, 80);
});
