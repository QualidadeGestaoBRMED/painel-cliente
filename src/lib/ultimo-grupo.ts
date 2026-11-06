// Último grupo que o operacional abriu na visão do cliente, só neste navegador. É conveniência:
// sem armazenamento (aba anônima, bloqueio), o seletor abre a visão do cliente sem grupo.
const CHAVE = "nr01:ultimo-grupo";

export function lembrarGrupo(grupo: string) {
  try {
    window.localStorage.setItem(CHAVE, grupo);
  } catch {
    // sem armazenamento: segue sem lembrar
  }
}

// O grupo lembrado deixou de existir na Jornada (banco recriado, seed novo): esquece, para o
// "ver como cliente" não voltar sempre para uma tela vazia.
export function esquecerGrupo(grupo: string) {
  try {
    if (window.localStorage.getItem(CHAVE) === grupo) window.localStorage.removeItem(CHAVE);
  } catch {
    // sem armazenamento: nada a esquecer
  }
}

export function ultimoGrupo(): string | null {
  try {
    return window.localStorage.getItem(CHAVE);
  } catch {
    return null;
  }
}

export function urlVisaoCliente(grupo: string | null) {
  return grupo ? `/?grupo=${encodeURIComponent(grupo)}` : "/?visao=cliente";
}
