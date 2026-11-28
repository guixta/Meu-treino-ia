import { sessionTonnage } from "../lib/progression.ts";
import type { AppData } from "../lib/types.ts";

/** Histórico de treinos (lista expansível). */
export function History({ data }: { data: AppData }) {
  const finished = data.sessions.filter((s) => s.finishedAt).sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  if (!finished.length) return null;
  return (
    <>
      <h2>Histórico de treinos</h2>
      {finished.slice(0, 40).map((s) => (
        <details key={s.id} className="card">
          <summary style={{ color: "var(--text)", margin: 0 }}>
            <strong>{s.dayName}</strong>{" "}
            <span className="muted small">
              · {new Date(s.startedAt).toLocaleDateString("pt-BR")} · sem {s.week} · {Math.round(sessionTonnage(s)).toLocaleString("pt-BR")} kg
            </span>
          </summary>
          <ul className="clean small">
            {s.exercises.map((e, i) => (
              <li key={i}>
                <strong>{e.name}</strong>: {e.sets.map((x) => `${x.weightKg}×${x.reps}${x.rir != null ? "@" + x.rir : ""}`).join(", ") || "—"}
              </li>
            ))}
          </ul>
          {s.painNotes && <p className="small" style={{ color: "var(--warn)" }}>Dor: {s.painNotes}</p>}
          {s.notes && <p className="small muted">{s.notes}</p>}
        </details>
      ))}
    </>
  );
}
