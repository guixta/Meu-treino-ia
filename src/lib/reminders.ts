// Lembretes de treino: gera um arquivo de calendário (.ics) com eventos semanais e alerta.
// Funciona sem servidor: o calendário do celular é quem dispara a notificação.
import type { Reminders } from "./types.ts";

export const WEEKDAYS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const ICS_DAYS = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];

const pad = (n: number) => String(n).padStart(2, "0");

/** Próxima data (a partir de hoje, inclusive) que cai no dia da semana pedido. */
function nextWeekday(from: Date, weekday: number): Date {
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  d.setDate(d.getDate() + ((weekday - d.getDay() + 7) % 7));
  return d;
}

const escapeText = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");

/** Arquivo .ics com um evento recorrente por dia escolhido (horário local "flutuante"). */
export function buildIcs(r: Reminders, durationMin: number, appUrl: string, now = new Date()): string {
  const [hh, mm] = r.time.split(":").map((x) => Number(x) || 0);
  const stamp = `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}T${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}00Z`;
  const fmt = (d: Date) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Meu Treino IA//PT-BR", "CALSCALE:GREGORIAN", "METHOD:PUBLISH"];
  for (const day of [...r.days].sort()) {
    const start = nextWeekday(now, day);
    start.setHours(hh, mm, 0, 0);
    const end = new Date(start.getTime() + Math.max(15, durationMin) * 60000);
    lines.push(
      "BEGIN:VEVENT",
      `UID:treino-${ICS_DAYS[day]}-${pad(hh)}${pad(mm)}@meu-treino-ia`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${fmt(start)}`,
      `DTEND:${fmt(end)}`,
      `RRULE:FREQ=WEEKLY;BYDAY=${ICS_DAYS[day]}`,
      "SUMMARY:🏋️ Treino",
      `DESCRIPTION:${escapeText(`Hora do treino! Abra o Meu Treino IA: ${appUrl}`)}`,
      `URL:${appUrl}`,
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      "DESCRIPTION:Hora do treino",
      `TRIGGER:-PT${Math.max(0, r.alertMin)}M`,
      "END:VALARM",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n") + "\r\n";
}

/** Dias sugeridos espalhados na semana para N treinos (seg = 1). */
export function suggestedDays(n: number): number[] {
  const table: Record<number, number[]> = {
    1: [3], 2: [1, 4], 3: [1, 3, 5], 4: [1, 2, 4, 5], 5: [1, 2, 3, 5, 6], 6: [1, 2, 3, 4, 5, 6], 7: [0, 1, 2, 3, 4, 5, 6],
  };
  return table[Math.max(1, Math.min(7, n))];
}

export function isReminderDay(r: Reminders | undefined, d = new Date()): boolean {
  return !!r && r.days.includes(d.getDay());
}
