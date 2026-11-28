import { useCallback, useEffect, useState } from "react";
import { Coach } from "./components/Coach.tsx";
import { EMPTY_PROFILE, ProfileForm } from "./components/ProfileForm.tsx";
import { ProfileTab } from "./components/ProfileTab.tsx";
import { Dashboard } from "./components/Dashboard.tsx";
import { Today } from "./components/Today.tsx";
import { Week } from "./components/Week.tsx";
import { loadData, saveData } from "./lib/store.ts";
import type { AppData } from "./lib/types.ts";

type Tab = "hoje" | "semana" | "painel" | "coach" | "perfil";
const TABS: { id: Tab; label: string; ico: string }[] = [
  { id: "hoje", label: "Início", ico: "🏠" },
  { id: "semana", label: "Bloco", ico: "📅" },
  { id: "painel", label: "Painel", ico: "📊" },
  { id: "coach", label: "Coach", ico: "💬" },
  { id: "perfil", label: "Perfil", ico: "👤" },
];

export function App() {
  const [data, setData] = useState<AppData>(loadData);
  const [tab, setTab] = useState<Tab>("hoje");
  const [started, setStarted] = useState(false);
  const update = useCallback((fn: (d: AppData) => AppData) => setData((d) => fn(d)), []);

  useEffect(() => { saveData(data); }, [data]);
  useEffect(() => { window.scrollTo({ top: 0 }); }, [tab]);

  if (!data.profile && !started) {
    return (
      <div className="welcome">
        <div className="big-ico" aria-hidden>🏋️</div>
        <h1>Construa seu melhor físico, um treino de cada vez</h1>
        <p className="muted">Um treinador com IA que entende seu corpo, sua rotina e suas limitações — e ajusta seus treinos com base em ciência e nos seus dados.</p>
        <button className="primary block" style={{ marginTop: 24 }} onClick={() => setStarted(true)}>
          Começar
        </button>
      </div>
    );
  }

  if (!data.profile) {
    return (
      <div className="app">
        <h1>Meu Treino IA</h1>
        <p className="muted">
          Seu treinador pessoal com inteligência artificial. Conte sobre você — corpo, rotina, limitações e objetivos — e o coach monta
          blocos de treino baseados em ciência, que evoluem conforme você registra os treinos.
        </p>
        <ProfileForm initial={EMPTY_PROFILE} submitLabel="Continuar" onSubmit={(p) => { update((d) => ({ ...d, profile: p })); setTab(data.settings.apiKey ? "hoje" : "perfil"); }} />
      </div>
    );
  }

  return (
    <>
      <div className="app">
        {tab === "hoje" && <Today data={data} update={update} goTo={setTab} />}
        {tab === "semana" && <Week data={data} update={update} />}
        {tab === "painel" && <Dashboard data={data} />}
        {tab === "coach" && <Coach data={data} update={update} />}
        {tab === "perfil" && <ProfileTab data={data} update={update} />}
      </div>
      <nav className="nav">
        <div className="nav-inner">
          {TABS.map((t) => (
            <button key={t.id} className={tab === t.id ? "active" : ""} onClick={() => setTab(t.id)}>
              <span className="ico">{t.ico}</span>
              <span className="lbl">{t.label}</span>
              {t.id === "hoje" && data.draft ? " •" : ""}
            </button>
          ))}
        </div>
      </nav>
    </>
  );
}
