import { useState } from "react";
import type { Profile } from "../lib/types.ts";
import { Field } from "./ui.tsx";

export const EMPTY_PROFILE: Profile = {
  name: "",
  age: 30,
  sex: "masculino",
  heightCm: 175,
  weightKg: 75,
  experience: "intermediario",
  trainingMonths: 12,
  goal: "hipertrofia",
  priorityMuscles: "",
  daysPerWeek: 4,
  availableDays: "",
  sessionMinutes: 60,
  equipment: "Academia completa (máquinas, halteres, barras, polias)",
  limitations: "",
  likes: "",
  dislikes: "",
  routine: "",
  extraNotes: "",
};

/** Formulário do perfil (usado no onboarding e na aba Perfil). */
export function ProfileForm({
  initial,
  submitLabel,
  onSubmit,
}: {
  initial: Profile;
  submitLabel: string;
  onSubmit: (p: Profile) => void;
}) {
  const [p, setP] = useState<Profile>(initial);
  const set = <K extends keyof Profile>(k: K, v: Profile[K]) => setP((x) => ({ ...x, [k]: v }));
  const n = (k: keyof Profile) => (e: React.ChangeEvent<HTMLInputElement>) => set(k, Number(e.target.value) as never);
  const t = (k: keyof Profile) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => set(k, e.target.value as never);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(p);
      }}
    >
      <div className="card">
        <h3>Sobre você</h3>
        <Field label="Nome">
          <input value={p.name} onChange={t("name")} placeholder="Como o coach te chama" />
        </Field>
        <div className="grid2">
          <Field label="Idade">
            <input type="number" inputMode="numeric" value={p.age} onChange={n("age")} />
          </Field>
          <Field label="Sexo">
            <select value={p.sex} onChange={(e) => set("sex", e.target.value as Profile["sex"])}>
              <option value="masculino">Masculino</option>
              <option value="feminino">Feminino</option>
              <option value="outro">Outro</option>
            </select>
          </Field>
          <Field label="Altura (cm)">
            <input type="number" inputMode="numeric" value={p.heightCm} onChange={n("heightCm")} />
          </Field>
          <Field label="Peso (kg)">
            <input type="number" inputMode="decimal" step="0.1" value={p.weightKg} onChange={n("weightKg")} />
          </Field>
        </div>
      </div>

      <div className="card">
        <h3>Treino</h3>
        <div className="grid2">
          <Field label="Nível">
            <select value={p.experience} onChange={(e) => set("experience", e.target.value as Profile["experience"])}>
              <option value="iniciante">Iniciante</option>
              <option value="intermediario">Intermediário</option>
              <option value="avancado">Avançado</option>
            </select>
          </Field>
          <Field label="Meses treinando">
            <input type="number" inputMode="numeric" value={p.trainingMonths} onChange={n("trainingMonths")} />
          </Field>
        </div>
        <Field label="Objetivo principal">
          <select value={p.goal} onChange={(e) => set("goal", e.target.value as Profile["goal"])}>
            <option value="hipertrofia">Hipertrofia (ganhar músculo)</option>
            <option value="forca">Força</option>
            <option value="recomposicao">Recomposição (perder gordura + ganhar músculo)</option>
            <option value="emagrecimento">Emagrecimento</option>
            <option value="saude_condicionamento">Saúde e condicionamento</option>
          </select>
        </Field>
        <Field label="Músculos que quer priorizar">
          <input value={p.priorityMuscles} onChange={t("priorityMuscles")} placeholder="ex.: costas, ombros, glúteos" />
        </Field>
        <div className="grid2">
          <Field label="Dias por semana">
            <input type="number" inputMode="numeric" min={1} max={7} value={p.daysPerWeek} onChange={n("daysPerWeek")} />
          </Field>
          <Field label="Minutos por treino">
            <input type="number" inputMode="numeric" value={p.sessionMinutes} onChange={n("sessionMinutes")} />
          </Field>
        </div>
        <Field label="Quais dias você consegue treinar">
          <input value={p.availableDays} onChange={t("availableDays")} placeholder="ex.: seg, ter, qui, sex" />
        </Field>
        <Field label="Equipamento disponível">
          <input value={p.equipment} onChange={t("equipment")} />
        </Field>
      </div>

      <div className="card">
        <h3>Seu corpo e sua rotina</h3>
        <p className="muted small">Quanto mais detalhe, melhor a IA adapta os treinos.</p>
        <Field label="Lesões, dores ou limitações">
          <textarea value={p.limitations} onChange={t("limitations")} placeholder="ex.: dor no ombro direito em supino com barra; hérnia lombar L5 (sem sintomas hoje)" />
        </Field>
        <Field label="Exercícios / estilos que você gosta">
          <textarea value={p.likes} onChange={t("likes")} placeholder="ex.: gosto de máquinas, treinos rápidos, agachamento livre" />
        </Field>
        <Field label="Exercícios que não gosta ou não consegue fazer">
          <textarea value={p.dislikes} onChange={t("dislikes")} placeholder="ex.: stiff, barra fixa (ainda não consigo)" />
        </Field>
        <Field label="Rotina (trabalho, sono, estresse, horário do treino)">
          <textarea value={p.routine} onChange={t("routine")} placeholder="ex.: trabalho sentado 9h-18h, durmo ~6h, treino às 19h" />
        </Field>
        <Field label="Algo mais que o coach deveria saber">
          <textarea value={p.extraNotes} onChange={t("extraNotes")} placeholder="ex.: jogo futebol aos sábados; alimentação, cardio..." />
        </Field>
      </div>

      <button type="submit" className="primary block">
        {submitLabel}
      </button>
    </form>
  );
}
