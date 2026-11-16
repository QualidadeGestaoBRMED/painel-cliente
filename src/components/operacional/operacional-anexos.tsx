"use client";

import { useCallback, useEffect, useState } from "react";

import { Download, FileText, FileUp, Loader2, Paperclip, Plus, Trash2 } from "lucide-react";

import { dataHora } from "@/src/components/operacional/formato";
import { usePode } from "@/src/components/operacional/acesso-context";
import { Button } from "@/src/components/ui/button";
import { cn } from "@/src/lib/utils";
import type { ClienteUnidade } from "@/src/types/cliente";

// Arquivos da demanda, como a Jornada devolve (`GET /v1/staff/demands/{id}/documents`).
export type Documento = {
  id: string;
  kind: "visit_report" | "campaign_report" | "aep" | "attachment";
  filename: string;
  content_type: string;
  size: number;
  uploaded_by: string;
  at: string;
};

const tamanho = (bytes: number) =>
  bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
const quem = (actor: string) => actor.replace(/^(staff|client):/, "");

// Lista os arquivos; recarrega quando a unidade volta da Jornada (depois de uma ação).
export function useAnexos(unidade: ClienteUnidade | null) {
  const [documentos, setDocumentos] = useState<Documento[] | null>(null);
  const [versao, setVersao] = useState(0);
  const recarregar = useCallback(() => setVersao((atual) => atual + 1), []);
  useEffect(() => {
    if (!unidade) return;
    let cancelado = false;
    fetch(`/api/operacional/demandas/${unidade.id}/anexos`, { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((dados) => !cancelado && setDocumentos(Array.isArray(dados) ? dados : []))
      .catch(() => !cancelado && setDocumentos([]));
    return () => {
      cancelado = true;
    };
  }, [unidade, versao]);
  return { documentos, recarregar };
}

type Tom = "agir" | "feito" | "espera";
export type Item = {
  label: string;
  tom: Tom;
  // O passo de agora: o item fica em destaque e o formulário aberto.
  pendente: boolean;
  // Dá para anexar (ou substituir) agora; a Jornada recusa o que puxaria etapa.
  pode: boolean;
  nota?: string;
};

// Os três arquivos que fazem a AEP andar, na ordem do fluxo, com a situação de cada um.
export function itensDoFluxo(unidade: ClienteUnidade): { visita: Item; questionario: Item; aep: Item } {
  const { jornada } = unidade;
  const fase = jornada.fase ?? "com_cliente";
  const visitas = jornada.visitas ?? [];
  const aberta = visitas.some((visita) => visita.status !== "realizada");

  const visita: Item =
    visitas.length === 0
      ? fase === "triagem_st"
        ? { label: "Depende da visita", tom: "espera", pendente: false, pode: false, nota: "A ST ainda decide se há visita." }
        : { label: "Não se aplica", tom: "espera", pendente: false, pode: false, nota: "Sem visita: a AEP sai do relatório do questionário." }
      : aberta
        ? {
            label: "Após a visita",
            tom: "espera",
            pendente: false,
            pode: false,
            nota: jornada.relatorioVisitaEm ? "A visita nova pede um relatório novo, depois de realizada." : "Anexe depois da visita realizada.",
          }
        : jornada.elaboracao === "relatorio_visita"
          ? { label: "Pendente", tom: "agir", pendente: true, pode: true }
          : { label: "Anexado", tom: "feito", pendente: false, pode: true };

  const questionario: Item =
    jornada.questionario == null || jornada.questionario === "arquivado"
      ? {
          label: "Não se aplica",
          tom: "espera",
          pendente: false,
          pode: false,
          nota: jornada.questionario ? "O questionário foi arquivado." : "A demanda não tem questionário.",
        }
      : jornada.relatorioQuestionarioEm
        ? { label: "Anexado", tom: "feito", pendente: false, pode: true }
        : jornada.questionario === "agendado"
          ? { label: "Após o disparo", tom: "espera", pendente: false, pode: false, nota: "O questionário ainda não saiu." }
          : fase === "com_psicologia"
            ? { label: "Pendente", tom: "agir", pendente: true, pode: true }
            : { label: "Coleta em andamento", tom: "espera", pendente: false, pode: true, nota: "A psicologia anexa depois que a coleta encerrar." };

  const pronta = Boolean(jornada.aepProntaEm) && jornada.elaboracao !== "aep" && ["apresentacao", "concluida", "com_cliente"].includes(fase);
  const faltam = [
    visita.label === "Pendente" || visita.label === "Após a visita" ? "o relatório da visita" : null,
    questionario.label !== "Anexado" && questionario.label !== "Não se aplica" ? "o relatório do questionário" : null,
  ].filter(Boolean);
  const aep: Item =
    jornada.elaboracao === "aep"
      ? { label: "Pendente", tom: "agir", pendente: true, pode: true }
      : pronta && faltam.length === 0
        ? { label: "Pronta", tom: "feito", pendente: false, pode: true }
        : {
            label: "Após os relatórios",
            tom: "espera",
            pendente: false,
            pode: false,
            nota: faltam.length ? `Falta ${faltam.join(" e ")}.` : undefined,
          };

  return { visita, questionario, aep };
}

// O que está faltando nos anexos agora, para o aviso da aba Anexos.
export function pendenciaDosAnexos(unidade: ClienteUnidade): string | null {
  const { visita, questionario, aep } = itensDoFluxo(unidade);
  if (visita.pendente) return "Relatório da visita";
  if (questionario.pendente) return "Relatório do questionário";
  if (aep.pendente) return "AEP";
  return null;
}

// Escolher um arquivo e enviar: o relatório da visita ou um anexo qualquer.
function EnviarArquivo({
  url,
  rotulo,
  accept,
  onFeito,
  onCancelar,
}: {
  url: string;
  rotulo: string;
  accept?: string;
  onFeito: () => void;
  onCancelar?: () => void;
}) {
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const enviar = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!arquivo) return;
    setEnviando(true);
    setErro(null);
    const corpo = new FormData();
    corpo.set("arquivo", arquivo);
    try {
      const response = await fetch(url, { method: "POST", body: corpo });
      if (!response.ok) {
        const dados = await response.json().catch(() => ({}));
        setErro(dados?.error ?? dados?.detail ?? `Falha (${response.status}).`);
        return;
      }
      setArquivo(null);
      onFeito();
    } catch {
      setErro("A Jornada não respondeu.");
    } finally {
      setEnviando(false);
    }
  };

  return (
    <form onSubmit={enviar} className="space-y-2">
      <label className="flex h-10 cursor-pointer items-center gap-2 rounded-md border border-dashed border-input bg-muted/30 px-3 text-sm hover:bg-muted">
        <FileUp className="h-4 w-4 shrink-0 text-muted-foreground" />
        <span className={cn("truncate", !arquivo && "text-muted-foreground")}>{arquivo ? arquivo.name : "Escolher arquivo"}</span>
        <input type="file" accept={accept} className="sr-only" onChange={(event) => setArquivo(event.target.files?.[0] ?? null)} />
      </label>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" disabled={!arquivo || enviando}>
          {enviando ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileUp className="h-4 w-4" />}
          {rotulo}
        </Button>
        {onCancelar ? (
          <Button type="button" variant="ghost" size="sm" onClick={onCancelar}>
            Cancelar
          </Button>
        ) : null}
      </div>
      {erro ? <p className="text-xs text-destructive">{erro}</p> : null}
    </form>
  );
}

function LinhaArquivo({ documento, base, rotulo, onRemovido }: { documento: Documento; base: string; rotulo?: string; onRemovido?: () => void }) {
  const [confirmando, setConfirmando] = useState(false);
  const [removendo, setRemovendo] = useState(false);
  const remover = async () => {
    setRemovendo(true);
    const response = await fetch(`${base}/${documento.id}`, { method: "DELETE" }).catch(() => null);
    setRemovendo(false);
    setConfirmando(false);
    if (response?.ok) onRemovido?.();
  };
  return (
    <li className="flex items-center gap-3 py-2.5">
      <FileText className="h-5 w-5 shrink-0 text-muted-foreground" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium" title={documento.filename}>
          {documento.filename}
        </p>
        <p className="truncate text-xs text-muted-foreground">
          {[rotulo, tamanho(documento.size), dataHora(documento.at), quem(documento.uploaded_by)].filter(Boolean).join(" · ")}
        </p>
      </div>
      {confirmando ? (
        <>
          <Button size="sm" variant="ghost" onClick={() => setConfirmando(false)}>
            Manter
          </Button>
          <Button size="sm" variant="destructive" onClick={remover} disabled={removendo}>
            {removendo ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Remover
          </Button>
        </>
      ) : (
        <>
          <a
            href={`${base}/${documento.id}`}
            title="Baixar"
            aria-label={`Baixar ${documento.filename}`}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <Download className="h-4 w-4" />
          </a>
          {onRemovido ? (
            <button
              type="button"
              onClick={() => setConfirmando(true)}
              title="Remover"
              aria-label={`Remover ${documento.filename}`}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          ) : null}
        </>
      )}
    </li>
  );
}

function Secao({ titulo, acao, children }: { titulo: string; acao?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section aria-label={titulo}>
      <div className="mb-2 flex items-center gap-2">
        <h3 className="mr-auto text-xs font-semibold uppercase tracking-wide text-muted-foreground">{titulo}</h3>
        {acao}
      </div>
      {children}
    </section>
  );
}

const TOM: Record<Tom, string> = {
  agir: "bg-[#007891] text-white",
  feito: "bg-[#007891]/10 text-[#00627A]",
  espera: "bg-muted text-muted-foreground",
};

// Um dos arquivos do fluxo: quem anexa, a situação, o arquivo atual (e os anteriores) e o envio.
function ItemDoFluxo({
  numero,
  titulo,
  quem: responsavel,
  item,
  arquivos,
  url,
  rotuloEnviar,
  base,
  onAlterada,
}: {
  numero: number;
  titulo: string;
  quem: string;
  item: Item;
  arquivos: Documento[];
  url: string;
  rotuloEnviar: string;
  base: string;
  onAlterada: () => void;
}) {
  const [trocando, setTrocando] = useState(false);
  const [atual, ...anteriores] = arquivos;
  const formAberto = item.pode && (item.pendente || trocando || (!atual && item.label !== "Anexado"));
  return (
    <section
      aria-label={titulo}
      className={cn("rounded-xl border bg-card", item.pendente ? "border-[#007891] shadow-[0_0_0_3px_rgba(0,120,145,0.12)]" : "border-border")}
    >
      <header className="flex items-center gap-2.5 border-b border-border px-4 py-2.5">
        <span
          className={cn(
            "flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[0.6875rem] font-bold",
            item.pendente ? "bg-[#007891] text-white" : "bg-muted text-muted-foreground",
          )}
          aria-hidden="true"
        >
          {numero}
        </span>
        <h3 className="min-w-0 truncate font-display text-sm font-semibold">{titulo}</h3>
        <span className="shrink-0 text-xs text-muted-foreground">· {responsavel}</span>
        <span className={cn("ml-auto shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold", TOM[item.tom])}>{item.label}</span>
      </header>
      <div className="space-y-2 px-4 py-3">
        {item.nota ? <p className="text-sm text-muted-foreground">{item.nota}</p> : null}
        {atual ? (
          <ul>
            <LinhaArquivo documento={atual} base={base} />
          </ul>
        ) : null}
        {formAberto ? (
          <EnviarArquivo
            url={url}
            rotulo={atual && !item.pendente ? "Substituir" : rotuloEnviar}
            accept=".pdf,.doc,.docx"
            onCancelar={trocando ? () => setTrocando(false) : undefined}
            onFeito={() => {
              setTrocando(false);
              onAlterada();
            }}
          />
        ) : atual && item.pode ? (
          <Button variant="ghost" size="sm" onClick={() => setTrocando(true)}>
            <FileUp className="h-4 w-4" />
            Substituir
          </Button>
        ) : null}
        {anteriores.length ? (
          <details className="text-sm">
            <summary className="cursor-pointer text-xs font-medium text-muted-foreground hover:text-foreground">
              Versões anteriores ({anteriores.length})
            </summary>
            <ul className="divide-y divide-border">
              {anteriores.map((documento) => (
                <LinhaArquivo key={documento.id} documento={documento} base={base} rotulo="substituído" />
              ))}
            </ul>
          </details>
        ) : null}
      </div>
    </section>
  );
}

// Anexos da demanda, separados das datas: os três arquivos que fazem a AEP andar (relatório da
// visita pela ST, relatório do questionário pela psicologia, a AEP pela ST) e qualquer outro arquivo.
// Relatórios e AEP não se removem: anexa-se outra versão.
export function AnexosDaDemanda({
  unidade,
  documentos,
  onAlterada,
}: {
  unidade: ClienteUnidade;
  documentos: Documento[] | null;
  // Recarrega os arquivos e a demanda (os relatórios e a AEP mudam a fase).
  onAlterada: () => void;
}) {
  const [anexando, setAnexando] = useState(false);
  const pode = usePode();
  const demanda = `/api/operacional/demandas/${unidade.id}`;
  const base = `${demanda}/anexos`;
  const itens = itensDoFluxo(unidade);
  const doTipo = (kind: Documento["kind"]) => (documentos ?? []).filter((documento) => documento.kind === kind);
  const outros = doTipo("attachment");

  return (
    <div className="space-y-6">
      <section aria-label="Relatórios e AEP" className="space-y-3">
        <ItemDoFluxo
          numero={1}
          titulo="Relatório da visita"
          quem="ST"
          item={{ ...itens.visita, pode: itens.visita.pode && pode("visit_report") }}
          arquivos={doTipo("visit_report")}
          url={`${demanda}/relatorio-visita`}
          rotuloEnviar="Anexar relatório"
          base={base}
          onAlterada={onAlterada}
        />
        <ItemDoFluxo
          numero={2}
          titulo="Relatório do questionário"
          quem="Psicologia"
          item={{ ...itens.questionario, pode: itens.questionario.pode && pode("questionnaire_report") }}
          arquivos={doTipo("campaign_report")}
          url={`${demanda}/relatorio-questionario`}
          rotuloEnviar="Anexar relatório"
          base={base}
          onAlterada={onAlterada}
        />
        <ItemDoFluxo
          numero={3}
          titulo="AEP"
          quem="ST"
          item={{ ...itens.aep, pode: itens.aep.pode && pode("aep") }}
          arquivos={doTipo("aep")}
          url={`${demanda}/aep`}
          rotuloEnviar="Anexar e marcar AEP pronta"
          base={base}
          onAlterada={onAlterada}
        />
      </section>

      <Secao
        titulo="Outros anexos"
        acao={
          anexando || !pode("attachments") ? null : (
            <Button variant="outline" size="sm" onClick={() => setAnexando(true)}>
              <Plus className="h-4 w-4" />
              Anexar arquivo
            </Button>
          )
        }
      >
        {anexando ? (
          <div className="mb-3 rounded-xl border border-border p-3">
            <EnviarArquivo
              url={base}
              rotulo="Anexar"
              onCancelar={() => setAnexando(false)}
              onFeito={() => {
                setAnexando(false);
                onAlterada();
              }}
            />
          </div>
        ) : null}
        {documentos === null ? (
          <p className="text-sm text-muted-foreground">Carregando.</p>
        ) : outros.length === 0 ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Paperclip className="h-4 w-4" />
            Nenhum anexo ainda.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {outros.map((documento) => (
              <LinhaArquivo key={documento.id} documento={documento} base={base} onRemovido={pode("attachments") ? onAlterada : undefined} />
            ))}
          </ul>
        )}
      </Secao>
    </div>
  );
}
