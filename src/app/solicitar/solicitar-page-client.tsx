"use client";

import { useEffect, useRef, useState } from "react";

import Link from "next/link";

import { AlertTriangle, Building2, CalendarDays, Check, ChevronLeft, FileSpreadsheet, Loader2, Send, Upload, X } from "lucide-react";

import { ClienteTopbar } from "@/src/app/cliente-page-client";
import { Button } from "@/src/components/ui/button";
import { cn } from "@/src/lib/utils";

const PASSOS = [
  { titulo: "Envie a solicitação", texto: "Escolha a unidade e anexe a lista de colaboradores." },
  { titulo: "Nosso suporte aprova o pedido", texto: "Confirmamos o início da avaliação e a data do questionário." },
  { titulo: "Acompanhe por aqui", texto: "Quando precisarmos de algo de você, avisaremos nesta página." },
  { titulo: "Receba sua AEP", texto: "Apresentamos o resultado e o documento fica disponível aqui." },
];

const CAMPO =
  "h-11 w-full rounded-lg border border-input bg-card px-3 text-[0.9375rem] transition-colors focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30";

type Unidade = { id: string; name: string };

// Relatório do COPSOQ (`validar-planilha`), repassado pela Jornada. Só o que a tela usa.
type Relatorio = {
  status: "sucesso" | "atualizacao" | "pendente" | "bloqueado";
  message: string;
  total_rows: number;
  details: { row: number; problems: { message: string }[] }[];
};

type Validacao =
  | { estado: "validando" }
  | { estado: "ok"; relatorio: Relatorio }
  | { estado: "bloqueada"; relatorio: Relatorio }
  | { estado: "erro"; mensagem: string };

const MAX_PROBLEMAS = 5;

async function validarPlanilha(arquivo: File): Promise<Validacao> {
  const body = new FormData();
  body.set("planilha", arquivo);
  try {
    const response = await fetch("/api/solicitacoes/validar", { method: "POST", body });
    const dados = await response.json().catch(() => ({}));
    if (response.ok) return { estado: "ok", relatorio: dados as Relatorio };
    if (response.status === 422 && dados?.status === "bloqueado") return { estado: "bloqueada", relatorio: dados as Relatorio };
    return { estado: "erro", mensagem: dados?.error ?? dados?.detail ?? "Não conseguimos conferir a planilha agora." };
  } catch {
    return { estado: "erro", mensagem: "Não conseguimos conferir a planilha agora." };
  }
}

function tamanho(bytes: number) {
  return bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} MB`;
}

// Um passo do formulário: o número vira check quando o passo está resolvido, na mesma
// linguagem dos nós do rastreio (âmbar = com você, verde = feito).
function Passo({
  numero,
  titulo,
  opcional,
  feito,
  Icone,
  children,
}: {
  numero: number;
  titulo: string;
  opcional?: boolean;
  feito: boolean;
  Icone: typeof Building2;
  children: React.ReactNode;
}) {
  return (
    <li className="grid grid-cols-[2.5rem_minmax(0,1fr)] gap-x-4">
      <span className="flex flex-col items-center">
        <span
          className={cn(
            "flex h-10 w-10 shrink-0 items-center justify-center rounded-full font-display text-sm font-bold transition-colors duration-300",
            feito
              ? "bg-[#2CAD6E] text-white"
              : opcional
                ? "border-2 border-dashed border-border text-muted-foreground"
                : "border-[3px] border-aviso text-critico",
          )}
        >
          {feito ? <Check className="h-5 w-5 animate-estouro motion-reduce:animate-none" strokeWidth={3} /> : numero}
        </span>
        <span className="my-2 w-0.5 flex-1 rounded-full bg-border" />
      </span>
      <div className="min-w-0 pb-8">
        <p className="flex items-center gap-2 pt-2 font-display text-base font-semibold">
          <Icone className="h-4 w-4 text-muted-foreground" />
          {titulo}
          {opcional ? <span className="font-sans text-sm font-normal text-muted-foreground">(opcional)</span> : null}
        </p>
        <div className="mt-3">{children}</div>
      </div>
    </li>
  );
}

// Abertura pelo cliente: a unidade, a data de início sugerida (opcional) e a lista de
// colaboradores. A planilha é conferida ao anexar; a Jornada confere de novo no envio.
// Aberta pelo suporte (`operacional`), a mesma tela cria a solicitação em nome do cliente: ela entra
// na fila do operacional para aprovar, como qualquer outra.
export default function SolicitarPageClient({
  grupo,
  nomeGrupo = null,
  operacional = false,
  usuario,
}: {
  grupo: string | null;
  nomeGrupo?: string | null;
  operacional?: boolean;
  usuario?: string;
}) {
  const [unidades, setUnidades] = useState<Unidade[]>([]);
  const [unidade, setUnidade] = useState("");
  const [inicio, setInicio] = useState("");
  const [disparo, setDisparo] = useState("");
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [arrastando, setArrastando] = useState(false);
  const [validacao, setValidacao] = useState<Validacao | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [erroEnvio, setErroEnvio] = useState<string | null>(null);
  const [enviada, setEnviada] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const voltar = operacional ? "/operacional" : grupo ? `/?grupo=${encodeURIComponent(grupo)}` : "/";
  const planilhaOk = validacao?.estado === "ok";
  const pronta = Boolean(unidade && arquivo && planilhaOk);
  const feitos = [unidade, planilhaOk].filter(Boolean).length;

  useEffect(() => {
    if (!grupo) return;
    fetch(`/api/unidades?grupo=${encodeURIComponent(grupo)}`, { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : []))
      .then((dados: Unidade[]) => setUnidades(Array.isArray(dados) ? dados : []))
      .catch(() => setUnidades([]));
  }, [grupo]);

  const receber = (lista: FileList | null) => {
    const escolhido = lista?.[0];
    if (!escolhido || !escolhido.name.toLowerCase().endsWith(".xlsx")) return;
    setArquivo(escolhido);
    setErroEnvio(null);
    setValidacao({ estado: "validando" });
    void validarPlanilha(escolhido).then(setValidacao);
  };

  const remover = () => {
    setArquivo(null);
    setValidacao(null);
    if (input.current) input.current.value = "";
  };

  const enviar = async () => {
    if (!pronta || !grupo || !arquivo) return;
    setEnviando(true);
    setErroEnvio(null);
    const body = new FormData();
    body.set("grupo", grupo);
    body.set("unidade", unidade);
    if (inicio) body.set("inicio", inicio);
    if (disparo) body.set("disparo", disparo);
    body.set("planilha", arquivo);
    try {
      const response = await fetch("/api/solicitacoes", { method: "POST", body });
      const dados = await response.json().catch(() => ({}));
      if (response.ok) {
        setEnviada(true);
      } else if (response.status === 422 && dados?.status === "bloqueado") {
        setValidacao({ estado: "bloqueada", relatorio: dados as Relatorio });
      } else {
        setErroEnvio(dados?.error ?? dados?.detail ?? "Não conseguimos enviar agora. Tente de novo.");
      }
    } catch {
      setErroEnvio("Não conseguimos enviar agora. Tente de novo.");
    } finally {
      setEnviando(false);
    }
  };

  if (enviada) {
    return (
      <main className="min-h-screen bg-background">
        <ClienteTopbar usuario={usuario} />
        <div className="container py-10">
          <div className="mx-auto flex max-w-xl flex-col items-center gap-4 rounded-2xl border border-border bg-card p-8 text-center shadow-sm">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[#2CAD6E] text-white">
              <Check className="h-7 w-7 animate-estouro motion-reduce:animate-none" strokeWidth={3} />
            </span>
            <h1 className="font-display text-xl font-semibold">{operacional ? "Solicitação criada" : "Solicitação enviada"}</h1>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {operacional
                ? `Ela está na fila de solicitações${nomeGrupo ? ` de ${nomeGrupo}` : ""}, aguardando aprovação, e já aparece na home do cliente.`
                : "Nosso suporte vai analisar o pedido e confirmar as datas. Quando precisarmos de algo de você, avisaremos no painel."}
            </p>
            <Button asChild>
              <Link href={operacional ? "/operacional?fila=1" : voltar}>
                {operacional ? "Ver a fila de solicitações" : "Voltar para minhas avaliações"}
              </Link>
            </Button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-background">
      <ClienteTopbar usuario={usuario} />
      <div className="container py-6 sm:py-8">
        <div className="mx-auto flex w-full max-w-[76rem] flex-col gap-5">
          <div>
            <Link href={voltar} className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
              <ChevronLeft className="h-4 w-4" />
              {operacional ? "Painel operacional" : "Minhas avaliações"}
            </Link>
            <h1 className="mt-2 font-display text-xl font-semibold tracking-tight sm:text-[1.625rem]">
              {operacional ? "Nova solicitação de AEP" : "Solicitar avaliação AEP"}
            </h1>
            {operacional ? (
              <p className="mt-1 text-[0.9375rem] font-medium text-muted-foreground">
                Em nome de {nomeGrupo ?? "cliente"} · BR NET {grupo}
              </p>
            ) : null}
          </div>

          <div className="flex flex-wrap items-start gap-6">
            <form
              className="min-w-0 flex-[999_1_34rem] space-y-6 rounded-2xl border border-border bg-card p-6 shadow-sm sm:p-8"
              aria-labelledby="solicitacao-titulo"
              onSubmit={(event) => {
                event.preventDefault();
                void enviar();
              }}
            >
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h2 id="solicitacao-titulo" className="font-display text-lg font-semibold">
                    {operacional ? "Solicitação do cliente" : "Sua solicitação"}
                  </h2>
                  <p className="mt-1 text-sm text-muted-foreground">Escolha a unidade e envie a lista de colaboradores.</p>
                </div>
                <div className="w-56" aria-live="polite">
                  <p className="mb-1.5 flex justify-between text-sm">
                    <span className="text-muted-foreground">Obrigatórios</span>
                    <span className="font-display font-semibold tabular-nums">{feitos} de 2</span>
                  </p>
                  <span className="block h-2 overflow-hidden rounded-full bg-muted">
                    <span
                      className={cn(
                        "block h-full rounded-full transition-all duration-500",
                        pronta ? "bg-[#2CAD6E]" : "bg-aviso",
                      )}
                      style={{ width: `${(feitos / 2) * 100}%` }}
                    />
                  </span>
                </div>
              </div>

              <ol className="border-t border-border pt-6 [&>li:last-child>span>span:last-child]:hidden">
                <Passo numero={1} titulo="Unidade" feito={Boolean(unidade)} Icone={Building2}>
                  <select
                    id="unidade"
                    aria-label="Unidade"
                    value={unidade}
                    onChange={(event) => setUnidade(event.target.value)}
                    className={cn(CAMPO, "max-w-xl")}
                  >
                    <option value="">Selecione a unidade</option>
                    {unidades.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                  </select>
                </Passo>

                <Passo numero={2} titulo="Lista de colaboradores" feito={planilhaOk} Icone={FileSpreadsheet}>
                  {arquivo ? (
                    <div className="flex max-w-xl animate-modal-pop items-center gap-3 rounded-xl border border-[#2CAD6E]/40 bg-[#E4F3EA] px-4 py-3 motion-reduce:animate-none">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#2CAD6E] text-white">
                        <FileSpreadsheet className="h-5 w-5" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-display text-sm font-semibold">{arquivo.name}</span>
                        <span className="block text-[0.8125rem] text-[#1E7A4A]">
                          {tamanho(arquivo.size)} · {rotuloValidacao(validacao)}
                        </span>
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label="Remover planilha"
                        onClick={remover}
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => input.current?.click()}
                      onDragOver={(event) => {
                        event.preventDefault();
                        setArrastando(true);
                      }}
                      onDragLeave={() => setArrastando(false)}
                      onDrop={(event) => {
                        event.preventDefault();
                        setArrastando(false);
                        receber(event.dataTransfer.files);
                      }}
                      className={cn(
                        "flex w-full max-w-xl flex-col items-center gap-2 rounded-xl border-2 border-dashed px-5 py-8 text-center transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        arrastando
                          ? "scale-[1.01] border-primary bg-primary/10"
                          : "border-aviso/60 bg-aviso/5 hover:border-aviso hover:bg-aviso/10",
                      )}
                    >
                      <span
                        className={cn(
                          "flex h-12 w-12 items-center justify-center rounded-full bg-card shadow-sm transition-transform",
                          arrastando && "-translate-y-1",
                        )}
                      >
                        <Upload className="h-5 w-5 text-primary" />
                      </span>
                      <span className="font-display text-[0.9375rem] font-semibold">
                        {arrastando ? "Solte a planilha aqui" : "Arraste a planilha aqui ou escolha o arquivo"}
                      </span>
                      <span className="text-[0.8125rem] text-muted-foreground">Excel (.xlsx), uma linha por colaborador</span>
                    </button>
                  )}
                  {validacao ? <ResultadoValidacao validacao={validacao} /> : null}
                  <input
                    ref={input}
                    type="file"
                    accept=".xlsx"
                    className="sr-only"
                    onChange={(event) => receber(event.target.files)}
                  />
                </Passo>

                <Passo numero={3} titulo="Data de início sugerida" opcional feito={Boolean(inicio)} Icone={CalendarDays}>
                  <input
                    id="inicio"
                    type="date"
                    aria-label="Data de início sugerida"
                    value={inicio}
                    onChange={(event) => setInicio(event.target.value)}
                    className={cn(CAMPO, "max-w-xs")}
                  />
                  <p className="mt-1.5 text-[0.8125rem] text-muted-foreground">Sem data, a avaliação começa hoje. Nossa equipe confirma ao aprovar.</p>
                </Passo>

                <Passo numero={4} titulo="Envio do questionário" opcional feito={Boolean(disparo)} Icone={Send}>
                  <input
                    id="disparo"
                    type="datetime-local"
                    aria-label="Data e hora sugeridas para enviar o questionário"
                    value={disparo}
                    min={inicio ? `${inicio}T00:00` : undefined}
                    onChange={(event) => setDisparo(event.target.value)}
                    className={cn(CAMPO, "max-w-xs")}
                  />
                  <p className="mt-1.5 text-[0.8125rem] text-muted-foreground">
                    Quando seus colaboradores devem receber o questionário (horário de Brasília). O suporte confirma ao aprovar.
                  </p>
                </Passo>
              </ol>

              <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border pt-5">
                <p className="mr-auto text-[0.8125rem] text-critico" role="alert">
                  {erroEnvio}
                </p>
                <Button asChild variant="outline">
                  <Link href={voltar}>Cancelar</Link>
                </Button>
                <Button type="submit" disabled={!pronta || enviando}>
                  {enviando ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  Enviar solicitação
                </Button>
              </div>
            </form>

            <aside
              className="min-w-0 flex-[1_1_18rem] rounded-2xl border border-border bg-card p-6 shadow-sm"
              aria-labelledby="como-funciona"
            >
              <h2 id="como-funciona" className="mb-5 font-display text-lg font-semibold">
                Como funciona
              </h2>
              <ol>
                {PASSOS.map((passo, index) => (
                  <li key={passo.titulo} className="grid grid-cols-[2rem_1fr] gap-x-3.5">
                    <span className="flex flex-col items-center">
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 font-display text-sm font-semibold text-primary">
                        {index + 1}
                      </span>
                      {index < PASSOS.length - 1 ? <span className="my-1.5 w-0.5 flex-1 rounded-full bg-border" /> : null}
                    </span>
                    <span className="block pb-5 pt-1">
                      <span className="block font-display text-[0.9375rem] font-semibold">{passo.titulo}</span>
                      <span className="mt-0.5 block text-sm leading-relaxed text-muted-foreground">{passo.texto}</span>
                    </span>
                  </li>
                ))}
              </ol>
            </aside>
          </div>
        </div>
      </div>
    </main>
  );
}

function rotuloValidacao(validacao: Validacao | null) {
  switch (validacao?.estado) {
    case "validando":
      return "conferindo a planilha…";
    case "ok":
      return "pronta para enviar";
    case "bloqueada":
      return "precisa de ajustes";
    case "erro":
      return "não conferida";
    default:
      return "";
  }
}

// O que a conferência encontrou. Linha pendente não impede o envio (o colaborador entra sem o
// contato com problema); planilha bloqueada precisa ser corrigida e anexada de novo.
function ResultadoValidacao({ validacao }: { validacao: Validacao }) {
  if (validacao.estado === "validando") {
    return (
      <p className="mt-2 flex items-center gap-2 text-[0.8125rem] text-muted-foreground" aria-live="polite">
        <Loader2 className="h-3.5 w-3.5 animate-spin" /> Conferindo a planilha…
      </p>
    );
  }
  if (validacao.estado === "erro") {
    return (
      <p className="mt-2 text-[0.8125rem] text-critico" role="alert">
        {validacao.mensagem}
      </p>
    );
  }
  const { relatorio } = validacao;
  const problemas = relatorio.details.flatMap((linha) =>
    linha.problems.map((problema) => `Linha ${linha.row}: ${problema.message}`),
  );
  const bloqueada = validacao.estado === "bloqueada";
  if (!bloqueada && !problemas.length) {
    return (
      <p className="mt-2 text-[0.8125rem] text-[#1E7A4A]" aria-live="polite">
        {relatorio.total_rows} colaborador(es) conferido(s).
      </p>
    );
  }
  return (
    <div
      className={cn(
        "mt-3 max-w-xl rounded-xl border px-4 py-3 text-[0.8125rem]",
        bloqueada ? "border-critico/40 bg-critico/5" : "border-aviso/50 bg-aviso/5",
      )}
      role={bloqueada ? "alert" : "status"}
    >
      <p className="flex items-start gap-2 font-medium">
        <AlertTriangle className={cn("mt-0.5 h-4 w-4 shrink-0", bloqueada ? "text-critico" : "text-aviso")} />
        {relatorio.message}
      </p>
      {problemas.length ? (
        <ul className="mt-2 space-y-1 pl-6 text-muted-foreground">
          {problemas.slice(0, MAX_PROBLEMAS).map((texto) => (
            <li key={texto} className="list-disc">
              {texto}
            </li>
          ))}
          {problemas.length > MAX_PROBLEMAS ? <li>e mais {problemas.length - MAX_PROBLEMAS} ajuste(s).</li> : null}
        </ul>
      ) : null}
    </div>
  );
}
