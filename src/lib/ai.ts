// Integração com o Claude (Anthropic API), chamada direto do navegador com a chave do próprio usuário.
import Anthropic from "@anthropic-ai/sdk";
import { COACH_KNOWLEDGE } from "./knowledge.ts";
import { e1rmHistory, schemeFor, weeklyVolume, workingWeight } from "./progression.ts";
import type {
  AppData,
  CheckIn,
  Plan,
  PlanDay,
  PlanExercise,
  Profile,
  WeeklyReview,
} from "./types.ts";
import { uid } from "./store.ts";

export const MODELS = [
  { id: "claude-opus-5-5", label: "Claude Opus 5.5 (mais inteligente)" },
  { id: "claude-sonnet-5-5", label: "Claude Sonnet 5.5 (mais barato)" },
  { id: "claude-haiku-5-5", label: "Claude Haiku 5.5 (bem barato, mais simples)" },
];
export const DEFAULT_MODEL = "claude-opus-5-5";

type Effort = "low" | "medium" | "high";

function client(data: AppData) {
  if (!data.settings.apiKey) throw new Error("Configure sua chave da API do Claude em Perfil → Configurações.");
  return new Anthropic({
    apiKey: data.settings.apiKey,
    // App pessoal: a chave fica só no seu aparelho e vai direto para a Anthropic.
    dangerouslyAllowBrowser: true,
  });
}

/** Parâmetros comuns: modelo, fallback em caso de recusa, effort. */
function baseParams(data: AppData, effort: Effort) {
  const model = data.settings.model || DEFAULT_MODEL;
  const supportsFallback = !model.startsWith("claude-haiku");
  return {
    model,
    output_config: { effort } as Anthropic.Beta.BetaOutputConfig,
    ...(supportsFallback
      ? { betas: ["server-side-fallback-2026-07-01"] as Anthropic.Beta.AnthropicBeta[], fallbacks: "default" as const }
      : {}),
  };
}

export function friendlyError(err: unknown): string {
  if (err instanceof Anthropic.AuthenticationError) return "Chave da API inválida. Confira em Perfil → Configurações.";
  if (err instanceof Anthropic.PermissionDeniedError) return "Sua chave não tem permissão para esse modelo.";
  if (err instanceof Anthropic.RateLimitError) return "Limite de uso atingido. Espere um pouco e tente de novo.";
  if (err instanceof Anthropic.BadRequestError) return `Requisição recusada pela API: ${err.message}`;
  if (err instanceof Anthropic.APIConnectionError) return "Sem conexão com a API. Verifique sua internet.";
  if (err instanceof Anthropic.APIError) return `Erro da API (${err.status ?? "?"}): ${err.message}`;
  if (err instanceof Error) return err.message;
  return String(err);
}

// ---------------------------------------------------------------- contexto

const GOAL_LABEL: Record<Profile["goal"], string> = {
  hipertrofia: "hipertrofia (ganhar massa muscular)",
  forca: "força",
  recomposicao: "recomposição corporal (perder gordura e ganhar músculo)",
  emagrecimento: "emagrecimento preservando massa magra",
  saude_condicionamento: "saúde e condicionamento geral",
};

function profileText(p: Profile): string {
  return [
    `Nome: ${p.name || "-"}; idade ${p.age}; sexo ${p.sex}; altura ${p.heightCm} cm; peso ${p.weightKg} kg.`,
    `Experiência: ${p.experience} (${p.trainingMonths} meses de treino).`,
    `Objetivo: ${GOAL_LABEL[p.goal]}. Músculos prioritários: ${p.priorityMuscles || "nenhum em especial"}.`,
    `Disponibilidade: ${p.daysPerWeek} dias/semana (${p.availableDays || "dias flexíveis"}), ~${p.sessionMinutes} min por sessão.`,
    `Equipamento: ${p.equipment}.`,
    `Lesões/limitações: ${p.limitations || "nenhuma informada"}.`,
    `Gosta de: ${p.likes || "-"}. Não gosta de: ${p.dislikes || "-"}.`,
    `Rotina (trabalho, sono, estresse): ${p.routine || "-"}.`,
    p.extraNotes ? `Outras observações: ${p.extraNotes}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

function planText(plan: Plan): string {
  const sch = schemeFor(plan);
  const vol = Object.entries(weeklyVolume(plan))
    .sort((a, b) => b[1] - a[1])
    .map(([m, v]) => `${m} ${v}`)
    .join(", ");
  const days = plan.days
    .map(
      (d) =>
        `- ${d.name} [dayId=${d.id}] (${d.focus}):\n` +
        d.exercises
          .map(
            (e) =>
              `   • ${e.name} [exerciseId=${e.id}] — ${e.sets}x${e.repMin}-${e.repMax} RIR ${e.targetRir}, desc ${e.restSec}s, músculo ${e.primaryMuscle}`,
          )
          .join("\n"),
    )
    .join("\n");
  const goals = plan.goals
    .map((g) => `- ${g.description} ${g.achieved ? "(BATIDA)" : "(em andamento)"}`)
    .join("\n");
  return `Bloco atual: "${plan.name}" — semana ${plan.currentWeek} de ${plan.totalWeeks} (RIR alvo da semana ${sch.targetRir}${sch.isDeload ? ", DELOAD" : ""}).
Volume semanal estimado (séries): ${vol}
Treinos:
${days}
Metas do bloco:
${goals || "- (nenhuma)"}`;
}

function sessionsText(data: AppData, limit = 24): string {
  const list = data.sessions
    .filter((s) => s.finishedAt)
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
    .slice(0, limit)
    .reverse();
  if (!list.length) return "(nenhum treino registrado ainda)";
  return list
    .map((s) => {
      const ex = s.exercises
        .map((e) => {
          const sets = e.sets
            .filter((x) => x.done)
            .map((x) => `${x.weightKg ?? "?"}x${x.reps ?? "?"}${x.rir != null ? "@" + x.rir : ""}`)
            .join(", ");
          return `${e.name}${e.substitutedFrom ? ` (no lugar de ${e.substitutedFrom})` : ""}: ${sets || "não feito"}${e.note ? ` [${e.note}]` : ""}`;
        })
        .join(" | ");
      return `${s.startedAt.slice(0, 10)} sem${s.week} ${s.dayName} — ${ex}${s.sessionRpe ? ` — RPE sessão ${s.sessionRpe}` : ""}${s.painNotes ? ` — DOR: ${s.painNotes}` : ""}${s.notes ? ` — obs: ${s.notes}` : ""}`;
    })
    .join("\n");
}

function trendsText(data: AppData): string {
  const names = new Set<string>();
  data.sessions.forEach((s) => s.exercises.forEach((e) => workingWeight(e) != null && names.add(e.name)));
  const lines: string[] = [];
  for (const n of names) {
    const h = e1rmHistory(data.sessions, n);
    if (h.length < 2) continue;
    const first = h[0];
    const last = h[h.length - 1];
    lines.push(`${n}: 1RM est. ${first.value} kg (${first.date}) → ${last.value} kg (${last.date}), ${h.length} sessões`);
  }
  return lines.length ? lines.join("\n") : "(dados insuficientes)";
}

function checkinsText(data: AppData, limit = 6): string {
  const list = data.checkins.slice(-limit);
  if (!list.length) return "(nenhum check-in ainda)";
  return list
    .map(
      (c) =>
        `${c.date.slice(0, 10)} sem${c.week}: peso ${c.bodyWeightKg ?? "-"} kg, sono ${c.sleep}/5, estresse ${c.stress}/5, energia ${c.energy}/5, dor muscular ${c.soreness}/5${c.pain ? `, dores: ${c.pain}` : ""}${c.notes ? `, obs: ${c.notes}` : ""}`,
    )
    .join("\n");
}

function pastPlansText(data: AppData): string {
  const done = data.plans.filter((p) => p.status === "concluido").slice(-4);
  if (!done.length) return "(nenhum bloco anterior)";
  return done
    .map(
      (p) =>
        `- "${p.name}" (${p.createdAt.slice(0, 10)} → ${p.endedAt?.slice(0, 10) ?? "?"}): metas batidas ${p.goals.filter((g) => g.achieved).length}/${p.goals.length}. ${p.endSummary ?? ""}`,
    )
    .join("\n");
}

export function buildContext(data: AppData): string {
  const active = data.plans.find((p) => p.status === "ativo");
  const memory = data.memory.map((m) => `- ${m.text}`).join("\n") || "(vazio)";
  return `Data de hoje: ${new Date().toISOString().slice(0, 10)}

# PERFIL
${data.profile ? profileText(data.profile) : "(sem perfil)"}

# MEMÓRIA (o que você já aprendeu sobre o usuário)
${memory}

# ${active ? planText(active) : "Sem bloco ativo."}

# BLOCOS ANTERIORES
${pastPlansText(data)}

# TENDÊNCIAS DE FORÇA
${trendsText(data)}

# CHECK-INS RECENTES
${checkinsText(data)}

# TREINOS RECENTES (carga x reps @RIR)
${sessionsText(data)}`;
}

// ---------------------------------------------------------------- schemas (structured outputs)

const str = { type: "string" };
const int = { type: "integer" };
const num = { type: "number" };
const bool = { type: "boolean" };
const strArr = { type: "array", items: str };
function obj(props: Record<string, unknown>) {
  return { type: "object", properties: props, required: Object.keys(props), additionalProperties: false };
}

const PLAN_SCHEMA = obj({
  name: { ...str, description: "Nome curto do bloco, ex.: 'Bloco 1 — Upper/Lower base'" },
  rationale: { ...str, description: "Explicação técnica do bloco: divisão, volume por músculo, por que serve ao usuário (4-8 frases)" },
  totalWeeks: { ...int, description: "Duração do bloco em semanas incluindo deload (4 a 6)" },
  coachNotes: { ...str, description: "Orientações gerais: aquecimento, cardio, sono, proteína, como registrar RIR" },
  days: {
    type: "array",
    items: obj({
      name: { ...str, description: "ex.: 'Superior A'" },
      focus: str,
      warmup: { ...str, description: "Aquecimento específico do dia" },
      exercises: {
        type: "array",
        items: obj({
          name: str,
          primaryMuscle: { ...str, description: "Um destes: peito, costas, ombros, bíceps, tríceps, antebraço, quadríceps, posteriores, glúteos, panturrilha, abdômen, lombar, trapézio, adutores" },
          secondaryMuscles: strArr,
          sets: int,
          repMin: int,
          repMax: int,
          targetRir: int,
          restSec: int,
          loadIncrementKg: { ...num, description: "Menor salto de carga sensato (ex.: 2.5 compostos superiores, 5 leg press, 1 a 2 isoladores)" },
          suggestedStartKg: { ...num, description: "Carga inicial estimada pelo histórico; 0 se não há como estimar" },
          technique: { ...str, description: "Dicas de execução objetivas (2-4 pontos)" },
          why: { ...str, description: "Por que esse exercício (base técnica, 1 frase)" },
          substitutes: { ...strArr, description: "2-3 substitutos equivalentes caso o aparelho esteja ocupado ou dê dor" },
        }),
      },
    }),
  },
  weekSchemes: {
    type: "array",
    description: "Uma entrada por semana do bloco (1..totalWeeks). Última costuma ser deload.",
    items: obj({ week: int, targetRir: int, setsDelta: int, isDeload: bool, note: str }),
  },
  goals: {
    type: "array",
    description: "3-5 metas mensuráveis para o fim do bloco, em exercícios do plano, realistas para o nível do usuário",
    items: obj({
      description: { ...str, description: "ex.: 'Supino reto: 70 kg x 8'" },
      exerciseName: { ...str, description: "Nome EXATO de um exercício do plano" },
      targetKg: num,
      targetReps: int,
    }),
  },
});

const REVIEW_SCHEMA = obj({
  summary: { ...str, description: "Análise da semana em 2-4 frases" },
  wins: strArr,
  concerns: strArr,
  adjustments: {
    type: "array",
    description: "Só os exercícios que precisam mudar para a próxima semana. Use exerciseId do plano.",
    items: obj({
      exerciseId: str,
      action: { type: "string", enum: ["manter", "aumentar_series", "reduzir_series", "trocar_exercicio", "ajustar_reps", "ajustar_carga"] },
      newSets: { ...int, description: "Séries base novas (repita a atual se não muda)" },
      newRepMin: int,
      newRepMax: int,
      newExerciseName: { ...str, description: "Só em trocar_exercicio; senão string vazia" },
      loadChangeKg: { ...num, description: "Carga absoluta para a próxima sessão em ajustar_carga; senão 0" },
      reason: str,
    }),
  },
  deloadNow: { ...bool, description: "true se a próxima semana deve virar deload por fadiga" },
  startNewBlock: { ...bool, description: "true se as metas foram batidas/estagnou e vale gerar um novo bloco agora" },
  newMemories: { ...strArr, description: "Fatos novos e duradouros sobre o usuário (lesões, preferências, como responde ao treino). Pode ser vazio." },
  messageToUser: { ...str, description: "Mensagem curta e motivadora com o foco da próxima semana" },
});

// ---------------------------------------------------------------- chamadas

async function structuredCall<T>(data: AppData, effort: Effort, instruction: string, schema: object): Promise<T> {
  const c = client(data);
  const stream = c.beta.messages.stream({
    ...baseParams(data, effort),
    max_tokens: 32000,
    system: COACH_KNOWLEDGE,
    output_config: { effort, format: { type: "json_schema", schema: schema as Record<string, unknown> } },
    messages: [{ role: "user", content: `${buildContext(data)}\n\n---\n\n${instruction}` }],
  });
  const msg = await stream.finalMessage();
  if (msg.stop_reason === "refusal") throw new Error("O modelo recusou a solicitação. Tente reformular.");
  if (msg.stop_reason === "max_tokens") throw new Error("Resposta muito longa e foi cortada. Tente de novo.");
  const text = msg.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
  return JSON.parse(text) as T;
}

interface RawPlan {
  name: string;
  rationale: string;
  totalWeeks: number;
  coachNotes: string;
  days: (Omit<PlanDay, "id" | "exercises"> & { exercises: Omit<PlanExercise, "id">[] })[];
  weekSchemes: Plan["weekSchemes"];
  goals: { description: string; exerciseName: string; targetKg: number; targetReps: number }[];
}

export async function generatePlan(data: AppData, userRequest: string): Promise<Plan> {
  const active = data.plans.find((p) => p.status === "ativo");
  const instruction = `Monte o PRÓXIMO BLOCO de treino (mesociclo) para o usuário.
${active ? "Ele vai substituir o bloco atual: use o desempenho dele para decidir o que manter, o que trocar e como subir o desafio. Mantenha exercícios que estão progredindo bem." : "É o primeiro bloco: priorize técnica, exercícios seguros e volume no limite inferior adequado ao nível."}
Regras:
- Exatamente ${data.profile?.daysPerWeek ?? 3} treinos (dias) por semana, cabendo em ~${data.profile?.sessionMinutes ?? 60} min cada.
- Respeite lesões, equipamento e preferências. Use cargas iniciais baseadas no histórico quando houver.
- weekSchemes cobrindo todas as semanas: RIR caindo ao longo do bloco, última semana deload.
- Metas mensuráveis e realistas (exerciseName idêntico ao nome do exercício no plano).
${userRequest ? `Pedido do usuário: ${userRequest}` : ""}`;
  const raw = await structuredCall<RawPlan>(data, "high", instruction, PLAN_SCHEMA);
  return materializePlan(raw);
}

export function materializePlan(raw: RawPlan): Plan {
  const days: PlanDay[] = raw.days.map((d) => ({
    id: uid(),
    name: d.name,
    focus: d.focus,
    warmup: d.warmup,
    exercises: d.exercises.map((e) => ({ ...e, id: uid() })),
  }));
  const all = days.flatMap((d) => d.exercises);
  const norm = (s: string) => s.trim().toLowerCase();
  const totalWeeks = Math.max(1, Math.min(8, raw.totalWeeks || raw.weekSchemes.length || 5));
  return {
    id: uid(),
    createdAt: new Date().toISOString(),
    name: raw.name,
    rationale: raw.rationale,
    totalWeeks,
    currentWeek: 1,
    days,
    weekSchemes: raw.weekSchemes,
    goals: raw.goals.map((g) => ({
      id: uid(),
      description: g.description,
      exerciseId: all.find((e) => norm(e.name) === norm(g.exerciseName))?.id ?? "",
      targetKg: g.targetKg,
      targetReps: g.targetReps,
      achieved: false,
    })),
    coachNotes: raw.coachNotes,
    status: "ativo",
  };
}

export async function weeklyReview(data: AppData, checkin: CheckIn): Promise<WeeklyReview> {
  const instruction = `CHECK-IN SEMANAL (semana ${checkin.week} acabou de terminar):
peso ${checkin.bodyWeightKg ?? "-"} kg; sono ${checkin.sleep}/5; estresse ${checkin.stress}/5; energia ${checkin.energy}/5; dor muscular ${checkin.soreness}/5.
Dores/incômodos: ${checkin.pain || "nenhum"}. Observações: ${checkin.notes || "-"}.

Analise os treinos desta semana vs. as semanas anteriores (cargas, reps, RIR, RPE, dores, aderência) e decida os ajustes para a PRÓXIMA semana.
- A progressão de carga/reps comum já é automática (dupla progressão). Só proponha ajuste quando algo fugir do padrão:
  estagnação por 2+ semanas, dor, exercício muito fácil/difícil, volume excessivo ou insuficiente para a recuperação.
- Se houver fadiga acumulada (desempenho caindo + sono/estresse ruins), recomende deload.
- Se as metas do bloco foram batidas ou o progresso travou, recomende um novo bloco.
- Registre novas memórias duradouras.`;
  return structuredCall<WeeklyReview>(data, "medium", instruction, REVIEW_SCHEMA);
}

export async function chat(
  data: AppData,
  history: { role: "user" | "assistant"; content: string }[],
  onText: (full: string) => void,
): Promise<string> {
  const c = client(data);
  const system = `${COACH_KNOWLEDGE}

## Modo conversa
Responda dúvidas sobre treino, execução, dor, nutrição básica e o plano do usuário. Seja breve (até ~150 palavras, salvo pedido)
e use o contexto abaixo. Se o usuário pedir mudanças no plano, explique o que mudaria e sugira usar "Novo bloco" ou o check-in.

${buildContext(data)}`;
  const stream = c.beta.messages.stream({
    ...baseParams(data, "low"),
    max_tokens: 8000,
    system,
    messages: history.map((m) => ({ role: m.role, content: m.content })),
  });
  let full = "";
  stream.on("text", (delta) => {
    full += delta;
    onText(full);
  });
  const msg = await stream.finalMessage();
  if (msg.stop_reason === "refusal") return full || "Não consigo responder isso.";
  return full;
}

/**
 * Teste rápido da integração: faz uma chamada mínima com exatamente os mesmos parâmetros
 * das chamadas reais (streaming, fallback, effort e saída estruturada). Custa frações de centavo.
 */
export async function testConnection(data: AppData): Promise<{ model: string; ms: number; fellBack: boolean; reply: string }> {
  const c = client(data);
  const t0 = performance.now();
  const stream = c.beta.messages.stream({
    ...baseParams(data, "low"),
    max_tokens: 4000,
    output_config: {
      effort: "low",
      format: {
        type: "json_schema",
        schema: {
          type: "object",
          properties: { ok: { type: "boolean" }, message: { type: "string" } },
          required: ["ok", "message"],
          additionalProperties: false,
        },
      },
    },
    messages: [{ role: "user", content: 'Teste de conexão de um app de treino. Responda ok=true e uma frase curta de incentivo em português no campo "message".' }],
  });
  const msg = await stream.finalMessage();
  if (msg.stop_reason === "refusal") throw new Error("A API respondeu, mas recusou o teste.");
  const text = msg.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
  const parsed = JSON.parse(text) as { ok: boolean; message: string };
  const fellBack = (msg.usage.iterations ?? []).some((it) => it.type === "fallback_message");
  return { model: msg.model, ms: Math.round(performance.now() - t0), fellBack, reply: parsed.message };
}

// ---------------------------------------------------------------- demonstrações

const DEMO_SCHEMA = obj({
  matches: {
    type: "array",
    items: obj({
      name: { ...str, description: "Nome do exercício exatamente como recebido" },
      catalogId: { ...str, description: 'id do catálogo com o MESMO movimento e equipamento, ou "" se nenhum for equivalente' },
    }),
  },
});

/** Associa nomes de exercícios (em português) às demonstrações do catálogo. */
export async function matchDemos(data: AppData, names: string[]): Promise<{ matches: { name: string; catalogId: string }[]; validIds: Set<string> }> {
  const catalog = (await import("../data/exercise-catalog.json")).default as [string, string, string, string][];
  const c = client(data);
  const list = catalog.map(([id, , equip]) => `${id} (${equip || "-"})`).join("\n");
  const stream = c.beta.messages.stream({
    ...baseParams(data, "low"),
    max_tokens: 16000,
    system:
      "Você associa nomes de exercícios de musculação em português a ids de um catálogo em inglês. " +
      "Só associe quando for o mesmo movimento com o mesmo equipamento (ou variação visualmente idêntica). " +
      'Na dúvida, use "". Nunca invente ids.\n\nCatálogo (id (equipamento)):\n' + list,
    output_config: { effort: "low", format: { type: "json_schema", schema: DEMO_SCHEMA as Record<string, unknown> } },
    messages: [{ role: "user", content: `Exercícios:\n${names.map((n) => `- ${n}`).join("\n")}` }],
  });
  const msg = await stream.finalMessage();
  if (msg.stop_reason === "refusal" || msg.stop_reason === "max_tokens") throw new Error("Não foi possível buscar as demonstrações.");
  const text = msg.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
  const parsed = JSON.parse(text) as { matches: { name: string; catalogId: string }[] };
  return { matches: parsed.matches, validIds: new Set(catalog.map(([id]) => id)) };
}
