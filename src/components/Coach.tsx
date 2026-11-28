import { useEffect, useRef, useState } from "react";
import { chat, friendlyError } from "../lib/ai.ts";
import { uid } from "../lib/store.ts";
import type { AppData } from "../lib/types.ts";
import { ErrorBox, type Update } from "./ui.tsx";
import { Icon } from "./icons.tsx";

const SUGGESTIONS = [
  "Como executar o agachamento sem sentir o joelho?",
  "Dormi mal hoje, treino ou não?",
  "Quanto de proteína eu deveria comer?",
  "Por que meu supino travou?",
];

export function Coach({ data, update }: { data: AppData; update: Update }) {
  const [text, setText] = useState("");
  const [streaming, setStreaming] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth" }); }, [data.chat.length, streaming]);

  async function send(msg: string) {
    if (!msg.trim() || streaming != null) return;
    setError(null);
    const userMsg = { role: "user" as const, content: msg.trim(), at: new Date().toISOString() };
    const history = [...data.chat, userMsg].slice(-20);
    update((d) => ({ ...d, chat: [...d.chat, userMsg] }));
    setText("");
    setStreaming("");
    try {
      const answer = await chat(data, history, (full) => setStreaming(full));
      update((d) => ({ ...d, chat: [...d.chat, { role: "assistant", content: answer, at: new Date().toISOString() }] }));
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setStreaming(null);
    }
  }

  const remember = (t: string) =>
    update((d) => ({ ...d, memory: [...d.memory, { id: uid(), text: t, at: new Date().toISOString(), source: "usuario" }] }));

  return (
    <div style={{ paddingBottom: 70 }}>
      <div className="spread">
        <h1>Coach</h1>
        {data.chat.length > 0 && (
          <button className="ghost small" onClick={() => confirm("Apagar a conversa?") && update((d) => ({ ...d, chat: [] }))}>
            Limpar
          </button>
        )}
      </div>
      {data.chat.length === 0 && (
        <div className="card">
          <p className="muted small">Pergunte qualquer coisa sobre seus treinos. O coach conhece seu perfil, plano e histórico.</p>
          <div className="stack">
            {SUGGESTIONS.map((s) => (
              <button key={s} className="block" style={{ justifyContent: "flex-start", textAlign: "left", fontWeight: 500, fontSize: 15, borderRadius: 18 }} onClick={() => send(s)}>
                {s}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="chat">
        {data.chat.map((m, i) => (
          <div key={i} className={`msg ${m.role}`}>
            {m.content}
            {m.role === "user" && (
              <div style={{ textAlign: "right" }}>
                <button className="ghost icon small" style={{ color: "inherit", borderColor: "rgba(0,0,0,.2)", marginTop: 6 }} onClick={() => remember(m.content)} title="Guardar na memória do coach">
                  <Icon name="plus" size={12} /> lembrar
                </button>
              </div>
            )}
          </div>
        ))}
        {streaming != null && <div className="msg assistant">{streaming || "…"}</div>}
        <div ref={end} />
      </div>
      <ErrorBox error={error} />
      <div className="chat-input">
        <div className="row">
          <textarea
            value={text}
            placeholder={data.settings.apiKey ? "Escreva para o coach…" : "Configure a chave da API no Perfil"}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send(text);
              }
            }}
          />
          <button className="primary" onClick={() => send(text)} disabled={streaming != null || !data.settings.apiKey}>
            <Icon name="arrowUp" size={22} strokeWidth={2.5} />
          </button>
        </div>
      </div>
    </div>
  );
}
