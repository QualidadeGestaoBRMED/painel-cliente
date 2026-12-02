"use client";

import { useCallback, useEffect, useState } from "react";

import { Loader2, Trash2 } from "lucide-react";

import { Button } from "@/src/compartilhado/ui/button";
import { Input } from "@/src/compartilhado/ui/input";
import { Label } from "@/src/compartilhado/ui/label";
import { ROTULO_DO_PERFIL } from "@/src/modulos/acesso/perfis";
import { TituloDaPagina } from "@/src/modulos/admin/tela/area";

type Usuario = { email: string; perfil: "member" | "customer"; criadoPor: string; criadoEm: string };

const data = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });

// Quem é da BR MED no painel: member (grupos, acessos, auditoria e usuários) e customer (sem usuários).
// Super admin é só quem está em ALLOWED_EMAILS_NR_01: aparece na lista, mas não se altera aqui.
// Os clientes não ficam aqui: entram pelo cadastro de acesso a um grupo.
export function Usuarios() {
  const [usuarios, setUsuarios] = useState<Usuario[] | null>(null);
  const [doEnv, setDoEnv] = useState<string[]>([]);
  const [email, setEmail] = useState("");
  const [perfil, setPerfil] = useState<Usuario["perfil"]>("customer");
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    const resposta = await fetch("/api/admin/usuarios", { cache: "no-store" });
    const corpo = (await resposta.json()) as { usuarios: Usuario[]; superAdminsDoEnv: string[]; error?: string };
    if (!resposta.ok) return setErro(corpo.error ?? "Falha ao carregar.");
    setUsuarios(corpo.usuarios);
    setDoEnv(corpo.superAdminsDoEnv);
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  const enviar = async (init: RequestInit, url = "/api/admin/usuarios") => {
    setErro(null);
    const resposta = await fetch(url, { ...init, headers: init.body ? { "Content-Type": "application/json" } : undefined });
    if (!resposta.ok) {
      setErro(((await resposta.json().catch(() => ({}))) as { error?: string }).error ?? "Falha ao salvar.");
      return false;
    }
    await carregar();
    return true;
  };

  return (
    <div className="mx-auto flex w-full max-w-[60rem] flex-col gap-5 p-4 sm:p-6 lg:p-8">
      <TituloDaPagina
        titulo="Usuários"
        descricao="Equipe da BR MED com acesso à área administrativa. Customer cadastra grupos e acessos e vê a auditoria; member também cadastra os usuários. Super admin vem da configuração do servidor (ALLOWED_EMAILS_NR_01) e é o único que altera as regras do sistema."
      />

      <section className="rounded-xl border border-[#DFE0E2] bg-white p-5">
        <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_12rem_auto] md:items-end">
          <div className="space-y-1.5">
            <Label htmlFor="usuario-email">E-mail</Label>
            <Input id="usuario-email" type="email" value={email} onChange={(evento) => setEmail(evento.target.value)} placeholder="pessoa@grupobrmed.com.br" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="usuario-perfil">Perfil</Label>
            <select
              id="usuario-perfil"
              value={perfil}
              onChange={(evento) => setPerfil(evento.target.value as Usuario["perfil"])}
              className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            >
              <option value="customer">{ROTULO_DO_PERFIL.customer}</option>
              <option value="member">{ROTULO_DO_PERFIL.member}</option>
            </select>
          </div>
          <Button
            onClick={async () => {
              if (await enviar({ method: "POST", body: JSON.stringify({ email, perfil }) })) setEmail("");
            }}
            disabled={!email}
          >
            Salvar
          </Button>
        </div>
        {erro ? <p className="mt-3 text-xs text-critico">{erro}</p> : null}
      </section>

      <section className="overflow-hidden rounded-xl border border-[#DFE0E2] bg-white">
        {!usuarios ? (
          <p className="flex items-center gap-2 px-5 py-6 text-sm text-[#767A7B]">
            <Loader2 className="size-4 animate-spin" /> Carregando…
          </p>
        ) : (
          <table className="w-full text-[13px]">
            <thead className="bg-[#F7F7F7] text-left text-[12px] text-[#767A7B]">
              <tr>
                <th className="px-5 py-2 font-medium">E-mail</th>
                <th className="px-3 py-2 font-medium">Perfil</th>
                <th className="px-3 py-2 font-medium">Cadastrado</th>
                <th className="w-12 px-5 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFEFEF]">
              {doEnv.map((item) => (
                <tr key={`env:${item}`}>
                  <td className="px-5 py-2 text-[#193B4F]">{item}</td>
                  <td className="px-3 py-2">{ROTULO_DO_PERFIL.super_admin}</td>
                  <td className="px-3 py-2 text-[#9EA2A3]">Configuração do servidor (ALLOWED_EMAILS_NR_01)</td>
                  <td />
                </tr>
              ))}
              {usuarios.map((usuario) => (
                <tr key={usuario.email}>
                  <td className="px-5 py-2 text-[#193B4F]">{usuario.email}</td>
                  <td className="px-3 py-2">{ROTULO_DO_PERFIL[usuario.perfil]}</td>
                  <td className="px-3 py-2 text-[#767A7B]">
                    {data.format(new Date(usuario.criadoEm))} · {usuario.criadoPor}
                  </td>
                  <td className="px-5 py-2 text-right">
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Remover ${usuario.email}`}
                      onClick={() => {
                        if (window.confirm(`Remover o acesso de ${usuario.email}?`)) {
                          void enviar({ method: "DELETE" }, `/api/admin/usuarios?email=${encodeURIComponent(usuario.email)}`);
                        }
                      }}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
