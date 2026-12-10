import { useState } from "react";
import { friendlyError, MODELS, testConnection } from "../lib/ai.ts";
import { emptyData, exportJson, importJson, uid } from "../lib/store.ts";
import type { AppData, Reminders } from "../lib/types.ts";
import { buildIcs, suggestedDays, WEEKDAYS } from "../lib/reminders.ts";
import { EMPTY_PROFILE, ProfileForm } from "./ProfileForm.tsx";
import { Field, type Update } from "./ui.tsx";

export function ProfileTab({ data, update }: { data: AppData; update: Update }) {
  const [section, setSection] = useState<"perfil" | "memoria" | "config">(data.settings.apiKey ? "perfil" : "config");
  const [saved, setSaved] = useState(false);
  const [newMem, setNewMem] = useState("");
  const [key, setKey] = useState(data.settings.apiKey);
  const [test, setTest] = useState<{ state: "idle" | "running" | "ok" | "error"; text: string }>({ state: "idle", text: "" });

  async function runTest() {
    setTest({ state: "running", text: "" });
    try {
      const r = await testConnection(data);
      setTest({
        state: "ok",
        text: `Funcionando com ${r.model} em ${(r.ms / 1000).toFixed(1)} s${r.fellBack ? " (via modelo reserva)" : ""}. “${r.reply}”`,
      });
    } catch (err) {
      setTest({ state: "error", text: friendlyError(err) });
    }
  }

  return (
    <div>
      <h1>Perfil</h1>
      <div className="segmented">
        {(["perfil", "memoria", "config"] as const).map((s) => (
          <button key={s} className={section === s ? "primary" : ""} onClick={() => setSection(s)}>
            {s === "perfil" ? "Meus dados" : s === "memoria" ? "Memória" : "Configurações"}
          </button>
        ))}
      </div>

      {section === "perfil" && (
        <>
          {saved && <div className="card accent small">Perfil salvo. O coach vai considerar no próximo check-in/bloco.</div>}
          <ProfileForm
            initial={data.profile ?? EMPTY_PROFILE}
            submitLabel="Salvar perfil"
            onSubmit={(p) => {
              update((d) => ({ ...d, profile: p }));
              setSaved(true);
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          />
        </>
      )}

      {section === "memoria" && (
        <div>
          <p className="small muted">
            Fatos que o coach aprendeu sobre você (pelos check-ins) ou que você pediu para ele lembrar. Tudo isso entra no contexto da IA.
          </p>
          <div className="card">
            <div className="row">
              <input value={newMem} onChange={(e) => setNewMem(e.target.value)} placeholder="ex.: Prefiro terminar o treino com abdômen" />
              <button
                className="primary"
                onClick={() => {
                  if (!newMem.trim()) return;
                  update((d) => ({ ...d, memory: [...d.memory, { id: uid(), text: newMem.trim(), at: new Date().toISOString(), source: "usuario" }] }));
                  setNewMem("");
                }}
              >
                +
              </button>
            </div>
          </div>
          <div className="card">
            {data.memory.length === 0 && <p className="muted small">Nada ainda.</p>}
            <ul className="clean">
              {[...data.memory].reverse().map((m) => (
                <li key={m.id} className="spread">
                  <span>
                    {m.text}{" "}
                    <span className="pill">{m.source === "coach" ? "coach" : "você"}</span>
                  </span>
                  <button className="ghost icon danger" onClick={() => update((d) => ({ ...d, memory: d.memory.filter((x) => x.id !== m.id) }))}>
                    ✕
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {section === "config" && (
        <div>
          <div className="card">
            <h3>Inteligência artificial</h3>
            <p className="small muted">
              O app usa o Claude (Anthropic). Crie uma chave em console.anthropic.com → API Keys. Ela fica salva só neste aparelho e é enviada
              direto para a Anthropic. Cada geração de bloco custa centavos.
            </p>
            <Field label="Chave da API">
              <input type="password" value={key} onChange={(e) => setKey(e.target.value)} placeholder="sk-ant-..." autoComplete="off" />
            </Field>
            <Field label="Modelo">
              <select value={data.settings.model} onChange={(e) => update((d) => ({ ...d, settings: { ...d.settings, model: e.target.value } }))}>
                {MODELS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </Field>
            <button className="primary" onClick={() => update((d) => ({ ...d, settings: { ...d.settings, apiKey: key.trim() } }))}>
              Salvar chave
            </button>
            {data.settings.apiKey && <span className="pill ok" style={{ marginLeft: 10 }}>chave configurada</span>}
            {data.settings.apiKey && (
              <div style={{ marginTop: 14 }}>
                <button onClick={runTest} disabled={test.state === "running"}>
                  {test.state === "running" ? "Testando…" : "Testar conexão com a IA"}
                </button>
                {test.state === "ok" && <p className="small" style={{ color: "var(--good, #0aac23)", marginTop: 8 }}>✓ {test.text}</p>}
                {test.state === "error" && <p className="small" style={{ color: "var(--bad, #e5484d)", marginTop: 8 }}>✗ {test.text}</p>}
              </div>
            )}
          </div>

          <RemindersCard data={data} update={update} />

          <div className="card">
            <h3>Backup</h3>
            <p className="small muted">Seus dados ficam no navegador deste aparelho. Exporte de vez em quando para não perder nada.</p>
            <div className="row wrap">
              <button
                onClick={() => {
                  const blob = new Blob([exportJson(data)], { type: "application/json" });
                  const a = document.createElement("a");
                  a.href = URL.createObjectURL(blob);
                  a.download = `treino-ia-backup-${new Date().toISOString().slice(0, 10)}.json`;
                  a.click();
                  URL.revokeObjectURL(a.href);
                }}
              >
                Exportar backup
              </button>
              <label style={{ margin: 0 }}>
                <span className="pill" style={{ padding: "10px 14px", cursor: "pointer", fontSize: 14 }}>Importar backup</span>
                <input
                  type="file"
                  accept="application/json"
                  style={{ display: "none" }}
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    try {
                      const next = importJson(await f.text(), data);
                      if (confirm("Substituir todos os dados atuais pelo backup?")) update(() => next);
                    } catch (err) {
                      alert(err instanceof Error ? err.message : String(err));
                    }
                  }}
                />
              </label>
            </div>
          </div>

          <div className="card">
            <h3>Zerar app</h3>
            <button
              className="danger"
              onClick={() => confirm("Apagar TODOS os dados (perfil, treinos, histórico)? Isso não pode ser desfeito.") && update(() => emptyData())}
            >
              Apagar tudo
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

const ALERTS = [
  { v: 0, label: "Na hora" },
  { v: 15, label: "15 min antes" },
  { v: 30, label: "30 min antes" },
  { v: 60, label: "1 h antes" },
];

/** Abre o arquivo de calendário: no iPhone o Safari mostra "Adicionar tudo" ao Calendário. */
function openCalendarFile(ics: string) {
  const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const isIos = /iPhone|iPad|iPod/.test(navigator.userAgent);
  if (isIos) {
    window.location.href = url;
  } else {
    const a = document.createElement("a");
    a.href = url;
    a.download = "treinos.ics";
    a.click();
  }
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

function RemindersCard({ data, update }: { data: AppData; update: Update }) {
  const saved = data.reminders;
  const r: Reminders = saved.days.length ? saved : { ...saved, days: suggestedDays(data.profile?.daysPerWeek ?? 3) };
  const [added, setAdded] = useState(false);
  const set = (patch: Partial<Reminders>) => {
    setAdded(false);
    update((d) => ({ ...d, reminders: { ...r, ...patch } }));
  };
  const toggle = (day: number) => set({ days: r.days.includes(day) ? r.days.filter((x) => x !== day) : [...r.days, day].sort() });
  return (
    <div className="card">
      <h3>Lembretes de treino</h3>
      <p className="small muted">
        Escolha os dias e o horário. O app cria eventos semanais no calendário do seu celular, e é o calendário que te avisa, mesmo com o app fechado.
      </p>
      <label>Dias</label>
      <div className="row" style={{ gap: 6, marginBottom: 14 }}>
        {WEEKDAYS.map((w, i) => (
          <button key={w} type="button" className={`chip day-chip ${r.days.includes(i) ? "on" : ""}`} onClick={() => toggle(i)} aria-pressed={r.days.includes(i)}>
            {w}
          </button>
        ))}
      </div>
      <div className="grid2" style={{ gap: 10 }}>
        <Field label="Horário">
          <input type="time" value={r.time} onChange={(e) => set({ time: e.target.value || "18:00" })} />
        </Field>
        <Field label="Avisar">
          <select value={r.alertMin} onChange={(e) => set({ alertMin: Number(e.target.value) })}>
            {ALERTS.map((a) => <option key={a.v} value={a.v}>{a.label}</option>)}
          </select>
        </Field>
      </div>
      <button
        className="primary block"
        disabled={!r.days.length}
        onClick={() => {
          update((d) => ({ ...d, reminders: r }));
          openCalendarFile(buildIcs(r, data.profile?.sessionMinutes ?? 60, location.href.split("#")[0]));
          setAdded(true);
        }}
      >
        Adicionar ao calendário
      </button>
      {added && (
        <p className="small muted" style={{ marginTop: 8 }}>
          No iPhone, toque em <b>Adicionar tudo</b> na tela que abrir. Se mudar dias ou horário, apague os eventos antigos “🏋️ Treino” no Calendário e adicione de novo.
        </p>
      )}
    </div>
  );
}
