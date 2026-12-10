// Modelos de dados do app. Tudo fica salvo no aparelho (localStorage).

export type Sex = "masculino" | "feminino" | "outro";
export type Experience = "iniciante" | "intermediario" | "avancado";
export type Goal =
  | "hipertrofia"
  | "forca"
  | "recomposicao"
  | "emagrecimento"
  | "saude_condicionamento";

export interface Profile {
  name: string;
  age: number;
  sex: Sex;
  heightCm: number;
  weightKg: number;
  experience: Experience;
  trainingMonths: number;
  goal: Goal;
  priorityMuscles: string; // ex.: "costas, ombros"
  daysPerWeek: number;
  availableDays: string; // ex.: "seg, ter, qui, sex"
  sessionMinutes: number;
  equipment: string; // ex.: "academia completa"
  limitations: string; // lesões, dores, restrições
  likes: string;
  dislikes: string;
  routine: string; // trabalho, sono, estresse, horários
  extraNotes: string;
}

export interface PlanExercise {
  id: string;
  name: string;
  primaryMuscle: string;
  secondaryMuscles: string[];
  sets: number;
  repMin: number;
  repMax: number;
  targetRir: number;
  restSec: number;
  loadIncrementKg: number; // menor salto de carga sensato para o exercício
  suggestedStartKg: number; // 0 = descobrir na primeira sessão
  technique: string; // dicas de execução
  why: string; // por que esse exercício está aqui (base técnica)
  substitutes: string[];
  coachLoadKg?: number | null; // carga definida pelo coach no check-in (vale para a próxima sessão)
  coachNote?: string;
}

export interface PlanDay {
  id: string;
  name: string; // ex.: "Superior A"
  focus: string;
  warmup: string;
  exercises: PlanExercise[];
}

export interface PlanGoal {
  id: string;
  description: string;
  exerciseId: string; // "" quando não é ligado a um exercício
  targetKg: number;
  targetReps: number;
  achieved: boolean;
  achievedAt?: string;
}

export interface WeekScheme {
  week: number;
  targetRir: number; // RIR alvo da semana (sobrescreve o do exercício)
  setsDelta: number; // séries a mais/menos em relação à base
  isDeload: boolean;
  note: string;
}

export interface Plan {
  id: string;
  createdAt: string;
  name: string;
  rationale: string; // explicação técnica do bloco
  totalWeeks: number;
  currentWeek: number;
  days: PlanDay[];
  weekSchemes: WeekScheme[];
  goals: PlanGoal[];
  coachNotes: string; // instruções gerais (aquecimento, cardio, nutrição básica)
  status: "ativo" | "concluido";
  endedAt?: string;
  endSummary?: string;
}

export interface LoggedSet {
  weightKg: number | null;
  reps: number | null;
  rir: number | null;
  done: boolean;
}

export interface LoggedExercise {
  exerciseId: string;
  name: string;
  substitutedFrom?: string;
  sets: LoggedSet[];
  note: string;
}

export interface Session {
  id: string;
  planId: string;
  week: number;
  dayId: string;
  dayName: string;
  startedAt: string;
  finishedAt?: string;
  exercises: LoggedExercise[];
  sessionRpe: number | null; // 1-10
  painNotes: string;
  notes: string;
}

export interface CheckIn {
  id: string;
  date: string;
  planId: string;
  week: number;
  bodyWeightKg: number | null;
  sleep: number; // 1-5
  stress: number; // 1-5 (5 = muito estresse)
  energy: number; // 1-5
  soreness: number; // 1-5 (5 = muito dolorido)
  pain: string;
  notes: string;
  review?: WeeklyReview;
}

export interface ExerciseAdjustment {
  exerciseId: string;
  action: "manter" | "aumentar_series" | "reduzir_series" | "trocar_exercicio" | "ajustar_reps" | "ajustar_carga";
  newSets: number;
  newRepMin: number;
  newRepMax: number;
  newExerciseName: string;
  loadChangeKg: number;
  reason: string;
}

export interface WeeklyReview {
  summary: string;
  wins: string[];
  concerns: string[];
  adjustments: ExerciseAdjustment[];
  deloadNow: boolean;
  startNewBlock: boolean;
  newMemories: string[];
  messageToUser: string;
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  at: string;
}

export interface Settings {
  apiKey: string;
  model: string;
}

export interface MemoryNote {
  id: string;
  text: string;
  at: string;
  source: "usuario" | "coach";
}

/** Lembretes de treino (exportados para o calendário do celular). */
export interface Reminders {
  days: number[]; // 0 = domingo … 6 = sábado
  time: string; // "HH:MM"
  alertMin: number; // minutos de antecedência do alerta
}

export interface AppData {
  version: 1;
  profile: Profile | null;
  plans: Plan[];
  sessions: Session[];
  checkins: CheckIn[];
  memory: MemoryNote[];
  chat: ChatMessage[];
  bodyWeights: { date: string; kg: number }[];
  settings: Settings;
  draft: Session | null; // treino em andamento (sobrevive se fechar o app)
  /** nome do exercício (normalizado) → id no catálogo de demonstrações ("" = sem correspondência) */
  demos: Record<string, string>;
  reminders: Reminders;
}
