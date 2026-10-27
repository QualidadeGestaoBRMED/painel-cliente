const FUSO = "America/Sao_Paulo";
const dia = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit", timeZone: FUSO });
const hora = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: FUSO });
const campo = new Intl.DateTimeFormat("en-CA", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: FUSO,
});

// Datas da Jornada: ISO com hora (meio-dia em São Paulo para datas puras) ou `YYYY-MM-DD`.
export function data(iso: string | null) {
  if (!iso) return "—";
  const valor = /^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso}T12:00:00-03:00` : iso;
  return dia.format(new Date(valor));
}

export function dataHora(iso: string | null) {
  return iso ? `${data(iso)} às ${hora.format(new Date(iso))}` : "—";
}

// Valor de um `<input type="datetime-local">` no horário de São Paulo (`YYYY-MM-DDTHH:mm`).
export function campoDataHora(iso: string | null) {
  if (!iso) return "";
  const partes = Object.fromEntries(campo.formatToParts(new Date(iso)).map((parte) => [parte.type, parte.value]));
  return `${partes.year}-${partes.month}-${partes.day}T${partes.hour}:${partes.minute}`;
}
