import { useState } from "react";
import { friendlyError, generatePlan } from "../lib/ai.ts";
import { activePlan, startPlan } from "../lib/store.ts";
import type { AppData } from "../lib/types.ts";
import { ErrorBox, Loading, type Update } from "./ui.tsx";

/** Gera um novo bloco com a IA e ativa no lugar do atual. */
export function PlanGenerator({ data, update, title, cta }: { data: AppData; update: Update; title: string; cta: string }) {
  const [req, setReq] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const current = activePlan(data);

  async function run() {
    setBusy(true);
    setError(null);
    try {
      const plan = await generatePlan(data, req);
      const achieved = current ? current.goals.filter((g) => g.achieved).length : 0;
      const summary = current ? `Encerrado na semana ${current.currentWeek}/${current.totalWeeks}; metas ${achieved}/${current.goals.length}.` : "";
      update((d) => startPlan(d, plan, summary));
      setReq("");
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  }

  if (busy) return <Loading text="O coach está analisando seu histórico e montando o bloco… (pode levar 1-2 min)" />;
  return (
    <div className="card accent">
      <h3>{title}</h3>
      <p className="small muted">
        A IA usa seu perfil, memória, treinos registrados e check-ins para montar um bloco de 4-6 semanas com metas.
      </p>
      <textarea
        value={req}
        onChange={(e) => setReq(e.target.value)}
        placeholder="Pedido especial (opcional): ex.: quero focar mais em ombros; essa semana só tenho 3 dias"
      />
      <ErrorBox error={error} />
      <button className="primary block" style={{ marginTop: 10 }} onClick={run} disabled={!data.settings.apiKey}>
        {cta}
      </button>
      {!data.settings.apiKey && <p className="small muted">Configure sua chave da API na aba Perfil primeiro.</p>}
    </div>
  );
}
