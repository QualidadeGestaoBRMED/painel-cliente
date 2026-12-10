import { describe, expect, it } from "vitest";

import { nuncaHouveEnvio, recebeuConvite, reenviosDaPesquisa, ultimoEnvio } from "@/src/modulos/painel/dominio/envio";
import type { ParticipanteListItem } from "@/src/fontes/copsoq/tipos";

const listItem = (overrides: Partial<ParticipanteListItem> = {}): ParticipanteListItem => ({
  id: "3f2b1c44-0000-4000-8000-000000000000",
  avaliacao_id: 1234,
  identifier_type: "dt",
  name: "Maria Silva",
  email_preview: "m***@empresa.com",
  phone_preview: "***9999",
  document_preview: null,
  ghe: "1",
  sector: "Produção",
  role: "Operadora",
  channels: ["email"],
  active: true,
  responded: false,
  created_at: "2026-08-03T12:00:00Z",
  ...overrides,
});

describe("recebeuConvite pelo status por canal", () => {
  // A regressão que motivou a mudança: `invites_sent` conta a ordem que produziu
  // mensagem, inclusive a que voltou com endereço inexistente. Quem levou bounce
  // aparecia em "Receberam" e saía de "Não receberam" — o recorte que o painel
  // abre por padrão.
  it("não conta como recebido quem levou falha permanente", () => {
    const item = listItem({
      invites_sent: 1,
      last_notification: [
        { channel: "email", status: "PERMANENT_FAILURE", failure_code: "invalid_address", retriable: false },
      ],
    });
    expect(recebeuConvite(item)).toBe(false);
  });

  it("aceita SENT como recebido — no e-mail é o teto observável", () => {
    expect(
      recebeuConvite(listItem({ invites_sent: 1, last_notification: [{ channel: "email", status: "SENT" }] })),
    ).toBe(true);
    expect(
      recebeuConvite(listItem({ invites_sent: 1, last_notification: [{ channel: "whatsapp", status: "DELIVERED" }] })),
    ).toBe(true);
  });

  it("basta um canal ter chegado", () => {
    expect(
      recebeuConvite(
        listItem({
          invites_sent: 1,
          last_notification: [
            { channel: "email", status: "PERMANENT_FAILURE", failure_code: "invalid_address" },
            { channel: "whatsapp", status: "DELIVERED" },
          ],
        }),
      ),
    ).toBe(true);
  });

  it("lista vazia é 'nunca notificada', não ausência de dado", () => {
    expect(recebeuConvite(listItem({ last_notification: [] }))).toBe(false);
  });

  it("só coisa em curso ainda não é resposta", () => {
    expect(
      recebeuConvite(listItem({ invites_sent: 1, last_notification: [{ channel: "email", status: "PENDING" }] })),
    ).toBeNull();
  });

  it("não quebra em status desconhecido — string aberta", () => {
    expect(
      recebeuConvite(listItem({ invites_sent: 1, last_notification: [{ channel: "email", status: "QUEUED_V2" }] })),
    ).toBe(false);
  });
});

// Responder é a única prova direta de que a mensagem chegou, e ela não depende
// de a API ter registrado o disparo. Campanha antiga, disparada antes de existir
// rastreamento de notificação, chega aqui com `invites_sent: 0` e
// `last_notification: []` — que é ausência de REGISTRO, não ausência de envio.

describe("responded manda na leitura de envio", () => {
  const semRegistro: Partial<ParticipanteListItem> = { invites_sent: 0, last_notification: [] };

  it("quem respondeu não é 'nunca enviado', mesmo sem registro nenhum", () => {
    expect(nuncaHouveEnvio(listItem({ ...semRegistro, responded: true }))).toBe(false);
    // E quem não respondeu continua caindo no que a API diz.
    expect(nuncaHouveEnvio(listItem({ ...semRegistro, responded: false }))).toBe(true);
  });

  it("quem respondeu recebeu, contra qualquer silêncio da trilha", () => {
    expect(recebeuConvite(listItem({ ...semRegistro, responded: true }))).toBe(true);
    expect(recebeuConvite(listItem({ responded: true }))).toBe(true);
    expect(recebeuConvite(listItem({ ...semRegistro, responded: false }))).toBe(false);
  });

  it("a resposta ganha até de NOT_SENT em todo canal", () => {
    const item = listItem({
      responded: true,
      invites_sent: 0,
      last_notification: [{ channel: "email", status: "NOT_SENT" }],
    });
    expect(nuncaHouveEnvio(item)).toBe(false);
    expect(recebeuConvite(item)).toBe(true);
  });

  // Se contasse quem respondeu, o subfiltro ligaria em toda pesquisa com uma
  // resposta sequer — inclusive naquelas em que a API não informa nada sobre
  // quem ainda falta, que são exatamente as pessoas que ele recorta.
});

// `coverage_reliable: false` = a API não tem dado suficiente sobre esta pessoa
// (avaliação de antes do rastreio de notificação, sem nenhum registro).
// Afirmar "não recebeu" nesse caso seria potencialmente falso, então o
// resultado é `null` — o mesmo "cedo para dizer" de quem só tem coisa em
// curso —, e não `false`.

describe("nuncaHouveEnvio", () => {
  it("é verdade quando o contador está em zero", () => {
    expect(nuncaHouveEnvio(listItem({ invites_sent: 0 }))).toBe(true);
    expect(nuncaHouveEnvio(listItem({ invites_sent: 0, last_notification: [] }))).toBe(true);
  });

  it("o contador desmente NOT_SENT no último status", () => {
    // Rodada anterior produziu mensagem (contador 1) e a última não saiu: a pessoa
    // já recebeu tentativa, então não é "nunca".
    expect(
      nuncaHouveEnvio(listItem({ invites_sent: 1, last_notification: [{ channel: "email", status: "NOT_SENT" }] })),
    ).toBe(false);
  });

  it("sem contador, cai no status por canal", () => {
    expect(nuncaHouveEnvio(listItem({ last_notification: [] }))).toBe(true);
    expect(nuncaHouveEnvio(listItem({ last_notification: [{ channel: "email", status: "NOT_SENT" }] }))).toBe(true);
    expect(
      nuncaHouveEnvio(listItem({ last_notification: [{ channel: "email", status: "PERMANENT_FAILURE" }] })),
    ).toBe(false);
    expect(nuncaHouveEnvio(listItem({ last_notification: [{ channel: "email", status: "SENT" }] }))).toBe(false);
  });

  it("não afirma nada sem dado", () => {
    expect(nuncaHouveEnvio(listItem())).toBe(false);
    expect(nuncaHouveEnvio(listItem({ invites_sent: null }))).toBe(false);
  });
});

describe("ultimoEnvio", () => {
  it("pega a mensagem mais recente entre todos, ignorando o que não saiu", () => {
    const participantes = [
      listItem({ last_notification: [{ channel: "email", status: "SENT", status_at: "2026-08-20T10:00:00Z" }] }),
      listItem({
        last_notification: [
          { channel: "email", status: "PERMANENT_FAILURE", status_at: "2026-08-28T13:51:07Z" },
          { channel: "whatsapp", status: "NOT_SENT", status_at: "2026-09-01T10:00:00Z" },
        ],
      }),
      listItem({ last_notification: [] }),
    ];
    expect(ultimoEnvio(participantes)).toBe("2026-08-28T13:51:07Z");
  });

  it("sem registro de envio, não inventa data", () => {
    expect(ultimoEnvio([listItem({ last_notification: [] }), listItem({ last_notification: null })])).toBeNull();
  });
});

describe("reenviosDaPesquisa", () => {
  it("é o maior número de convites de alguém, menos o primeiro envio", () => {
    expect(reenviosDaPesquisa([{ invites_sent: 1 }, { invites_sent: 3 }, { invites_sent: 2 }])).toBe(2);
  });

  it("só o disparo, sem reenvio, dá zero", () => {
    expect(reenviosDaPesquisa([{ invites_sent: 1 }, { invites_sent: 0 }])).toBe(0);
  });

  it("sem o contador em ninguém, não afirma nada", () => {
    expect(reenviosDaPesquisa([{ invites_sent: null }, {}])).toBeNull();
  });
});
