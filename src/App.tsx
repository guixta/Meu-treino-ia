import { useCallback, useEffect, useRef, useState } from "react";
import { Coach } from "./components/Coach.tsx";
import { EMPTY_PROFILE, ProfileForm } from "./components/ProfileForm.tsx";
import { ProfileTab } from "./components/ProfileTab.tsx";
import { Dashboard } from "./components/Dashboard.tsx";
import { Today } from "./components/Today.tsx";
import { Week } from "./components/Week.tsx";
import { activePlan, loadData, saveData } from "./lib/store.ts";
import { matchDemos } from "./lib/ai.ts";
import { mergeDemos, unmatchedNames } from "./lib/demos.ts";
import { Icon, type IconName } from "./components/icons.tsx";
import type { AppData } from "./lib/types.ts";

type Tab = "hoje" | "semana" | "painel" | "coach" | "perfil";
const TABS: { id: Tab; label: string; ico: IconName }[] = [
  { id: "hoje", label: "Início", ico: "home" },
  { id: "semana", label: "Bloco", ico: "calendar" },
  { id: "painel", label: "Painel", ico: "chart" },
  { id: "coach", label: "Coach", ico: "chat" },
  { id: "perfil", label: "Perfil", ico: "user" },
];

export function App() {
  const [data, setData] = useState<AppData>(loadData);
  const [tab, setTab] = useState<Tab>("hoje");
  const [started, setStarted] = useState(false);
  const update = useCallback((fn: (d: AppData) => AppData) => setData((d) => fn(d)), []);

  useEffect(() => { saveData(data); }, [data]);
  useEffect(() => { window.scrollTo({ top: 0 }); }, [tab]);

  // Busca, em segundo plano, as demonstrações dos exercícios do bloco ativo que ainda não têm imagem associada.
  const demoSync = useRef(false);
  const plan = activePlan(data);
  const pendingDemos = unmatchedNames(data, plan).join("|");
  useEffect(() => {
    if (!pendingDemos || !data.settings.apiKey || demoSync.current) return;
    const names = pendingDemos.split("|");
    demoSync.current = true;
    matchDemos(data, names)
      .then(({ matches, validIds }) => update((d) => mergeDemos(d, names, matches, validIds)))
      .catch((e) => console.warn("Demonstrações indisponíveis agora:", e))
      .finally(() => { demoSync.current = false; });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingDemos, data.settings.apiKey]);

  if (!data.profile && !started) {
    return (
      <div className="welcome">
        <svg className="welcome-art" width="180" height="180" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" aria-hidden>
          <path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11" />
        </svg>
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
            <button key={t.id} className={tab === t.id ? "active" : ""} onClick={() => setTab(t.id)} aria-label={t.label}>
              <Icon name={t.ico} />
              <span className="lbl">{t.label}</span>
              {t.id === "hoje" && data.draft && <span className="badge" />}
            </button>
          ))}
        </div>
      </nav>
    </>
  );
}
