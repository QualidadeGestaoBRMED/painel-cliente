import type { Frase } from "@/src/modulos/painel/dominio/narrativa";
import type { ClienteSituacao, ClienteUnidade } from "@/src/modulos/painel/tipos";

// Informativo executivo do grupo: o contrato inteiro numa folha. Quantas AEPs saíram, onde está cada
// unidade e o que depende do cliente. Puro, para testar sem tela.

const DIA = 86_400_000;
const plural = (n: number, um: string, varios: string) => `${n.toLocaleString("pt-BR")} ${n === 1 ? um : varios}`;

export type PendenciaDoGrupo = { unidade: ClienteUnidade; desde: string | null; percentual: number | null; faltam: number | null };

export type ResumoDoGrupo = {
  total: number;
  entregues: number;
  comVoce: number;
  comBrmed: number;
  naoIniciadas: number;
  // Questionários em coleta e quantos deles já bateram o quórum.
  emColeta: number;
  comQuorum: number;
  visitas: PendenciaDoGrupo[];
  questionarios: PendenciaDoGrupo[];
  // Dias da pendência mais antiga do cliente.
  maisAntigaDias: number | null;
  unidades: ClienteUnidade[];
};

// Ordem da tabela: o que depende do cliente primeiro, depois o que está com a BR MED, as que não
// começaram e, por último, as entregues.
const ORDEM: Record<ClienteSituacao, number> = { aguardando_cliente: 0, com_brmed: 1, nao_iniciada: 2, concluida: 3 };

export function resumoDoGrupo(unidades: ClienteUnidade[], agora = Date.now()): ResumoDoGrupo {
  const conta = (situacao: ClienteSituacao) => unidades.filter((unidade) => unidade.jornada.situacao === situacao).length;
  const visitas: PendenciaDoGrupo[] = [];
  const questionarios: PendenciaDoGrupo[] = [];
  for (const unidade of unidades) {
    for (const atividade of unidade.jornada.atividades) {
      if (atividade.tipo === "visita") {
        visitas.push({ unidade, desde: atividade.desde, percentual: null, faltam: null });
      } else {
        const quorum = unidade.pesquisaEmColeta?.quorum ?? null;
        questionarios.push({
          unidade,
          desde: atividade.desde,
          percentual: quorum?.percentual ?? null,
          faltam: quorum ? Math.max(0, quorum.respostasNecessarias - quorum.respostasConsideradas) : null,
        });
      }
    }
  }
  const porAntiguidade = (a: PendenciaDoGrupo, b: PendenciaDoGrupo) => String(a.desde ?? "9").localeCompare(String(b.desde ?? "9"));
  visitas.sort(porAntiguidade);
  questionarios.sort(porAntiguidade);
  const datas = [...visitas, ...questionarios].flatMap((item) => (item.desde ? [new Date(item.desde).getTime()] : [])).filter((t) => !Number.isNaN(t));
  const emColeta = unidades.filter((unidade) => unidade.pesquisaEmColeta?.coletaAberta);
  return {
    total: unidades.length,
    entregues: conta("concluida"),
    comVoce: conta("aguardando_cliente"),
    comBrmed: conta("com_brmed"),
    naoIniciadas: conta("nao_iniciada"),
    emColeta: emColeta.length,
    comQuorum: emColeta.filter((unidade) => unidade.pesquisaEmColeta?.quorum?.atingido).length,
    visitas,
    questionarios,
    maisAntigaDias: datas.length > 0 ? Math.max(0, Math.round((agora - Math.min(...datas)) / DIA)) : null,
    unidades: [...unidades].sort((a, b) => ORDEM[a.jornada.situacao] - ORDEM[b.jornada.situacao] || a.nome.localeCompare(b.nome, "pt-BR")),
  };
}

export function sinteseDoGrupo(resumo: ResumoDoGrupo): Frase & { lead: string } {
  const { total, entregues, comVoce, comBrmed, naoIniciadas } = resumo;
  if (total === 0) return { texto: "Nenhuma unidade", destaque: "no contrato ainda.", lead: "" };
  if (entregues === total) {
    return { texto: "Todas as AEPs", destaque: "foram entregues.", lead: `${plural(total, "unidade avaliada", "unidades avaliadas")} do contrato.` };
  }
  const partes = [
    comVoce > 0 ? `${plural(comVoce, "unidade depende", "unidades dependem")} de você` : null,
    comBrmed > 0 ? `${plural(comBrmed, "está", "estão")} com a BR MED` : null,
    naoIniciadas > 0 ? `${plural(naoIniciadas, "ainda não começou", "ainda não começaram")}` : null,
  ].filter(Boolean);
  return {
    texto: `${entregues} de ${total}`,
    destaque: `${total === 1 ? "AEP entregue" : "AEPs entregues"}.`,
    lead: partes.length > 0 ? `Das demais, ${partes.join("; ")}.` : "",
  };
}

export function proximaAcaoDoGrupo(resumo: ResumoDoGrupo): Frase {
  const { visitas, questionarios } = resumo;
  if (resumo.total > 0 && resumo.entregues === resumo.total) return { texto: "Contrato concluído.", destaque: "Nenhuma ação pendente do seu lado." };
  if (visitas.length > 0 && questionarios.length > 0) {
    return {
      texto: `Agende ${plural(visitas.length, "visita técnica", "visitas técnicas")} e mobilize a equipe em ${plural(questionarios.length, "unidade", "unidades")} sem quórum.`,
      destaque: "A elaboração de cada AEP só começa quando a visita e o questionário terminam.",
    };
  }
  if (visitas.length > 0) {
    return { texto: `Combine com a BR MED ${plural(visitas.length, "visita técnica", "visitas técnicas")} em aberto.`, destaque: "Sem a visita, a elaboração da AEP não começa." };
  }
  if (questionarios.length > 0) {
    return {
      texto: `Mobilize a equipe em ${plural(questionarios.length, "unidade", "unidades")} que ainda não chegaram ao quórum.`,
      destaque: "Um responsável por grupo e uma janela curta de resposta dentro da jornada.",
    };
  }
  return { texto: "A BR MED está com as próximas etapas.", destaque: "Nenhuma ação é necessária do seu lado neste momento." };
}
