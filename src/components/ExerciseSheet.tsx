// Ficha do exercício: demonstração animada (posição inicial ↔ final), passos de execução, porquê e vídeo.
import { useEffect, useState } from "react";
import { demoIdFor, demoImages, techniqueSteps, videoSearchUrl } from "../lib/demos.ts";
import type { AppData } from "../lib/types.ts";
import { Icon } from "./icons.tsx";

export interface ExerciseInfo {
  name: string;
  primaryMuscle?: string;
  secondaryMuscles?: string[];
  technique?: string;
  why?: string;
  /** exercício original quando este é um substituto (a técnica descrita é do original) */
  substituteOf?: string;
}

/** Miniatura da demonstração (foto da posição inicial) ou um ícone quando não há. */
export function DemoThumb({ data, name, size = 48 }: { data: AppData; name: string; size?: number }) {
  const id = demoIdFor(data, name);
  const [failed, setFailed] = useState(false);
  if (!id || failed)
    return (
      <div className="demo-thumb empty" style={{ width: size, height: size }}>
        <Icon name="dumbbell" size={Math.round(size * 0.45)} />
      </div>
    );
  return <img className="demo-thumb" src={demoImages(id)[0]} alt="" width={size} height={size} loading="lazy" onError={() => setFailed(true)} />;
}

function DemoPlayer({ id, name }: { id: string; name: string }) {
  const [frame, setFrame] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [failed, setFailed] = useState(false);
  const imgs = demoImages(id);
  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => setFrame((f) => 1 - f), 1100);
    return () => { clearInterval(t); };
  }, [playing]);
  if (failed) return <p className="small muted">Não foi possível carregar a imagem agora (sem internet?).</p>;
  return (
    <button type="button" className="demo-player" onClick={() => setPlaying((p) => !p)} aria-label={playing ? "Pausar demonstração" : "Animar demonstração"}>
      {imgs.map((src, i) => (
        <img key={src} src={src} alt={`${name} — ${i ? "posição final" : "posição inicial"}`} style={{ opacity: frame === i ? 1 : 0 }} onError={() => setFailed(true)} />
      ))}
      <span className="demo-badge">{frame ? "Fim" : "Início"}{!playing && " · pausado"}</span>
    </button>
  );
}

export function ExerciseSheet({ data, info, onClose }: { data: AppData; info: ExerciseInfo; onClose: () => void }) {
  const id = demoIdFor(data, info.name);
  const steps = info.technique ? techniqueSteps(info.technique) : [];
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener("keydown", onKey); };
  }, [onClose]);

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={info.name} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-grip" />
        <div className="spread" style={{ alignItems: "flex-start" }}>
          <h2 style={{ margin: "4px 0 0" }}>{info.name}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Fechar"><Icon name="close" /></button>
        </div>
        {(info.primaryMuscle || info.secondaryMuscles?.length) && (
          <div className="row wrap" style={{ marginTop: 8 }}>
            {info.primaryMuscle && <span className="pill accent">{info.primaryMuscle}</span>}
            {info.secondaryMuscles?.map((m) => <span key={m} className="pill">{m}</span>)}
          </div>
        )}

        <div style={{ marginTop: 14 }}>
          {id ? (
            <DemoPlayer id={id} name={info.name} />
          ) : (
            <div className="demo-empty">
              <Icon name="dumbbell" size={28} />
              <span className="small muted">
                {id === null && data.settings.apiKey ? "Buscando a demonstração deste exercício…" : "Sem imagem de demonstração para este exercício. Veja o vídeo abaixo."}
              </span>
            </div>
          )}
        </div>

        <a className="btn-link primary block" href={videoSearchUrl(info.name)} target="_blank" rel="noreferrer" style={{ marginTop: 12 }}>
          <Icon name="play" size={16} /> Ver vídeos de execução
        </a>

        {info.substituteOf && <p className="small muted" style={{ marginTop: 14 }}>Substituto de {info.substituteOf}. As dicas abaixo são do exercício original e valem para o padrão de movimento.</p>}
        {steps.length > 0 && (
          <>
            <h3 style={{ marginTop: 18 }}>Como fazer</h3>
            <ol className="steps">
              {steps.map((s, i) => <li key={i}>{s}</li>)}
            </ol>
          </>
        )}
        {info.why && (
          <>
            <h3 style={{ marginTop: 16 }}>Por que está no seu treino</h3>
            <p className="small muted">{info.why}</p>
          </>
        )}
        {id && <p className="tiny muted" style={{ marginTop: 16 }}>Imagens: Free Exercise DB (domínio público).</p>}
      </div>
    </div>
  );
}
