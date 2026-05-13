// Utilitários de data e tempo em dias úteis.
//
// Toda a aritmética de SLA do painel é em dias úteis (segunda a sexta; feriados
// não são tratados ainda). Centralizar essas funções aqui evita variantes sutilmente
// diferentes que apareceram quando o projeto cresceu.

export function startOfDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function isBusinessDay(date: Date) {
  const day = date.getDay();
  return day !== 0 && day !== 6;
}

// Conta dias úteis entre dois Date (já parseados). Inclui exclusivo do start.
export function businessDaysBetweenDates(start: Date, end: Date) {
  const startDay = startOfDay(start);
  const endDay = startOfDay(end);
  if (endDay.getTime() <= startDay.getTime()) return 0;

  let days = 0;
  const cursor = new Date(startDay);
  cursor.setDate(cursor.getDate() + 1);
  while (cursor.getTime() <= endDay.getTime()) {
    if (isBusinessDay(cursor)) days += 1;
    cursor.setDate(cursor.getDate() + 1);
  }
  return days;
}

// Versão tolerante a strings null/undefined que retorna null se algum parse falhar.
// Usada em todo lugar onde recebemos datas do Pipefy (que podem vir vazias).
export function diffBusinessDays(
  startValue: string | null | undefined,
  endValue: string | null | undefined,
) {
  if (!startValue || !endValue) return null;
  const startDate = new Date(startValue);
  const endDate = new Date(endValue);
  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) return null;
  return businessDaysBetweenDates(startDate, endDate);
}

// Alias semântico: dias úteis de uma data até hoje.
export function dateToDays(dateValue: string | null | undefined) {
  if (!dateValue) return null;
  const parsed = new Date(dateValue);
  if (Number.isNaN(parsed.getTime())) return null;
  return businessDaysBetweenDates(parsed, new Date());
}

// Wrapper antigo mantido por compatibilidade dos imports existentes (= diffBusinessDays).
export const diffDaysBetween = diffBusinessDays;

const MONTH_PT_BR_TO_NUMBER: Record<string, string> = {
  janeiro: "01",
  fevereiro: "02",
  marco: "03",
  abril: "04",
  maio: "05",
  junho: "06",
  julho: "07",
  agosto: "08",
  setembro: "09",
  outubro: "10",
  novembro: "11",
  dezembro: "12",
};

// Aceita ISO 8601, "DD/MM/YYYY" e o textual em PT-BR vindo do Pipefy
// ("5 de maio de 2026, 14:30"). Retorna null se nenhum formato bater.
export function parseDate(value: string | null) {
  if (!value) return null;
  const raw = value.trim();
  const dt = new Date(raw);
  if (!Number.isNaN(dt.getTime())) return dt;

  const lower = raw
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
  const monthMatch = lower.match(/(\d{1,2})\s+de\s+([a-z]+)\s+de\s+(\d{4})(?:,\s*(\d{1,2}):(\d{2}))?/);
  if (monthMatch) {
    const [, d, monthName, y, h = "00", m = "00"] = monthMatch;
    const mm = MONTH_PT_BR_TO_NUMBER[monthName];
    if (mm) {
      const isoLike = `${y}-${mm}-${d.padStart(2, "0")}T${h.padStart(2, "0")}:${m}:00`;
      const parsed = new Date(isoLike);
      if (!Number.isNaN(parsed.getTime())) return parsed;
    }
  }

  const parts = value.split("/");
  if (parts.length === 3) {
    const [dd, mm, yyyy] = parts;
    const converted = new Date(`${yyyy}-${mm}-${dd}T00:00:00`);
    if (!Number.isNaN(converted.getTime())) return converted;
  }
  return null;
}

export function formatDate(value: string | null) {
  if (!value) return "-";
  const parsed = parseDate(value);
  if (!parsed) return value;
  return parsed.toLocaleDateString("pt-BR");
}

export function formatDays(value: number | null) {
  if (value === null) return "-";
  return `${value} dia${value === 1 ? " útil" : "s úteis"}`;
}
