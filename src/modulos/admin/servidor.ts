import "server-only";

export function emailValido(valor: unknown): valor is string {
  return typeof valor === "string" && valor.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valor);
}

export function grupoIdValido(valor: unknown): valor is string {
  return typeof valor === "string" && /^\d{1,12}$/.test(valor);
}
