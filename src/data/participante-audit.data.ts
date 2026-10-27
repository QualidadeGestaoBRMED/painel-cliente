import "server-only";

import type { ParticipanteAuditOutcome, UltimaModificacaoParticipante } from "@/src/types/participante";

// Trilha de alterações em participantes. No painel interno ela mora numa tabela do Neon
// (`reenvio_audit`); este projeto não tem banco próprio, e a trilha passa a ser evento da
// Jornada (`events`, com `actor = staff:<email>`). Até a rota existir no back, a alteração vai
// para o log do servidor e a tela mostra o participante sem "última modificação".

export async function insertParticipanteAudit(entry: {
  email: string;
  cardId: string;
  participanteId: string;
  outcome: ParticipanteAuditOutcome;
}) {
  console.info(
    `[participantes] audit outcome=${entry.outcome} card=${entry.cardId} participante=${entry.participanteId} por=${entry.email}`,
  );
}

export async function selectUltimaModificacaoParticipante(
  _participanteId: string,
): Promise<UltimaModificacaoParticipante | null> {
  return null;
}
