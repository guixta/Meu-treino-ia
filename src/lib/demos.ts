// Demonstrações de exercícios: imagens do Free Exercise DB (domínio público, github.com/yuhonas/free-exercise-db).
// Cada exercício do catálogo tem duas fotos (posição inicial e final). A IA associa os nomes em português do plano
// a um id do catálogo uma única vez; o resultado fica salvo em data.demos.
import type { AppData, Plan } from "./types.ts";

const IMG_BASE = "https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises";

export const normName = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

export function demoImages(id: string): [string, string] {
  return [`${IMG_BASE}/${id}/0.jpg`, `${IMG_BASE}/${id}/1.jpg`];
}

/** id do catálogo para um nome de exercício; null = ainda não buscado; "" = sem demonstração. */
export function demoIdFor(data: AppData, name: string): string | null {
  const v = (data.demos ?? {})[normName(name)];
  return v === undefined ? null : v;
}

/** Todos os nomes (exercícios + substitutos) do plano que ainda não foram associados. */
export function unmatchedNames(data: AppData, plan: Plan | null): string[] {
  if (!plan) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const d of plan.days)
    for (const e of d.exercises)
      for (const n of [e.name, ...e.substitutes]) {
        const k = normName(n);
        if (!k || seen.has(k) || k in (data.demos ?? {})) continue;
        seen.add(k);
        out.push(n.trim());
      }
  return out;
}

/** Une as associações novas, aceitando só ids que existem no catálogo. */
export function mergeDemos(
  data: AppData,
  asked: string[],
  matches: { name: string; catalogId: string }[],
  validIds: Set<string>,
): AppData {
  const demos = { ...(data.demos ?? {}) };
  const byName = new Map(matches.map((m) => [normName(m.name), m.catalogId]));
  for (const n of asked) {
    const id = byName.get(normName(n)) ?? "";
    demos[normName(n)] = validIds.has(id) ? id : "";
  }
  return { ...data, demos };
}

/** Passos de execução a partir do texto corrido da técnica. */
export function techniqueSteps(text: string): string[] {
  return text
    .split(/(?<=[.;!])\s+|\n+/)
    .map((s) => s.trim().replace(/[;.]$/, ""))
    .filter((s) => s.length > 2);
}

export function videoSearchUrl(name: string): string {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(`${name} execução correta`)}`;
}
