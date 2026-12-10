import { test } from "node:test";
import assert from "node:assert/strict";
import { buildIcs, suggestedDays, isReminderDay } from "./reminders.ts";
import { mergeDemos, normName, techniqueSteps, unmatchedNames, demoIdFor } from "./demos.ts";
import { emptyData } from "./store.ts";

test("ics: um evento semanal por dia, com alarme e horário local", () => {
  const now = new Date(2026, 11, 10, 9, 0); // quinta
  const ics = buildIcs({ days: [1, 4], time: "07:30", alertMin: 15 }, 60, "https://x.io/app/", now);
  assert.equal(ics.match(/BEGIN:VEVENT/g)?.length, 2);
  assert.match(ics, /DTSTART:20261214T073000\r\n/); // próxima segunda
  assert.match(ics, /DTSTART:20261210T073000\r\n/); // hoje (quinta)
  assert.match(ics, /DTEND:20261210T083000/);
  assert.match(ics, /RRULE:FREQ=WEEKLY;BYDAY=MO/);
  assert.match(ics, /TRIGGER:-PT15M/);
  assert.ok(ics.includes("\r\n"));
  assert.ok(!/\n(?<!\r\n)/.test(ics.replace(/\r\n/g, "")));
});

test("dias sugeridos e dia de lembrete", () => {
  assert.deepEqual(suggestedDays(3), [1, 3, 5]);
  assert.equal(suggestedDays(9).length, 7);
  assert.equal(isReminderDay({ days: [4], time: "07:00", alertMin: 0 }, new Date(2026, 11, 10)), true);
  assert.equal(isReminderDay({ days: [1], time: "07:00", alertMin: 0 }, new Date(2026, 11, 10)), false);
});

test("demos: nomes pendentes, merge só com ids válidos", () => {
  const d = emptyData();
  const plan = {
    days: [{ exercises: [{ name: "Supino reto com halteres", substitutes: ["Supino na máquina", " supino reto com halteres "] }] }],
  } as any;
  const pending = unmatchedNames(d, plan);
  assert.deepEqual(pending, ["Supino reto com halteres", "Supino na máquina"]);
  const merged = mergeDemos(d, pending, [
    { name: "supino reto com halteres", catalogId: "Dumbbell_Bench_Press" },
    { name: "Supino na máquina", catalogId: "Inventado_XYZ" },
  ], new Set(["Dumbbell_Bench_Press"]));
  assert.equal(demoIdFor(merged, "Supino reto com halteres"), "Dumbbell_Bench_Press");
  assert.equal(demoIdFor(merged, "Supino na máquina"), "");
  assert.equal(demoIdFor(merged, "Agachamento"), null);
  assert.deepEqual(unmatchedNames(merged, plan), []);
  assert.equal(normName("  A  B "), "a b");
});

test("passos da técnica", () => {
  assert.deepEqual(techniqueSteps("Escápulas retraídas. Desça em 2–3 s; suba explosivo."), ["Escápulas retraídas", "Desça em 2–3 s", "suba explosivo"]);
});
