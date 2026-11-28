import { test } from "node:test";
import assert from "node:assert/strict";
import { adherence, bodyWeightRate, goalProgress, personalRecords, readinessSeries, weekStart, weeklyStats } from "./analytics.ts";
import { emptyData } from "./store.ts";
import type { AppData, Session } from "./types.ts";

const sess = (date: string, w: number, reps: number, rir: number | null = 2): Session => ({
  id: date, planId: "p", week: 1, dayId: "a", dayName: "A", startedAt: date + "T10:00:00", finishedAt: date + "T11:00:00",
  exercises: [{ exerciseId: "x", name: "Supino", note: "", sets: [{ weightKg: w, reps, rir, done: true }, { weightKg: w, reps, rir: 6, done: true }] }],
  sessionRpe: 8, painNotes: "", notes: "",
});

test("weekStart cai na segunda", () => {
  assert.equal(weekStart(new Date("2026-11-28T12:00:00")).getDay(), 1); // sábado -> segunda 23/11
});

test("estatísticas semanais contam séries duras e tonelagem", () => {
  const d: AppData = { ...emptyData(), sessions: [sess("2026-11-24", 60, 8)] };
  const w = weeklyStats(d, 2, new Date("2026-11-28T12:00:00"));
  assert.equal(w[1].sessions, 1);
  assert.equal(w[1].hardSets, 1); // RIR 6 não conta
  assert.equal(w[1].tonnage, 960);
  assert.equal(w[0].sessions, 0);
});

test("PRs, adesão, prontidão, peso e metas", () => {
  const d: AppData = {
    ...emptyData(),
    profile: { daysPerWeek: 1 } as AppData["profile"],
    sessions: [sess("2026-11-10", 60, 8), sess("2026-11-17", 62.5, 8), sess("2026-11-24", 62.5, 7)],
    checkins: [{ id: "c", date: "2026-11-20", planId: "p", week: 1, bodyWeightKg: 80, sleep: 5, stress: 1, energy: 5, soreness: 1, pain: "", notes: "" }],
    bodyWeights: [{ date: "2026-11-01", kg: 80 }, { date: "2026-11-15", kg: 80.8 }],
  };
  const prs = personalRecords(d);
  assert.equal(prs.length, 1);
  assert.equal(prs[0].date, "2026-11-17");
  const a = adherence(d, 4, new Date("2026-11-28T12:00:00"));
  assert.equal(a.pct, 75);
  assert.equal(a.streak, 3);
  assert.equal(readinessSeries(d)[0].value, 100);
  assert.equal(bodyWeightRate(d), 0.5);
  const plan = { id: "p", goals: [{ id: "g", description: "", exerciseId: "x", targetKg: 70, targetReps: 8, achieved: false }] } as unknown as Parameters<typeof goalProgress>[1];
  const gp = goalProgress(d, plan);
  assert.equal(gp[0].status, "progresso");
  assert.ok(gp[0].pct > 85 && gp[0].pct < 95);
});
