// Variáveis de ambiente do painel. O nome de cada variável só aparece aqui: para renomear uma, troque o
// valor em NOMES e o resto do código (e as mensagens de "Configure …") acompanha. Leitura sempre na hora
// da chamada, para scripts que carregam o .env.local antes de usar (sync, migrations).
//
// Exceção: NEXT_PUBLIC_BRNET_URL. O Next só embute no navegador o que é lido literalmente como
// process.env.NEXT_PUBLIC_…, então ela fica escrita por extenso em `brnetUrl` abaixo.

export const NOMES = {
  // Banco
  bancoUrl: "DATABASE_URL",
  // Login
  authSecret: "AUTH_SECRET",
  authSecretLegado: "NEXTAUTH_SECRET",
  authDebug: "AUTH_DEBUG",
  googleId: "AUTH_GOOGLE_ID",
  googleIdLegado: "GOOGLE_CLIENT_ID",
  googleSecret: "AUTH_GOOGLE_SECRET",
  googleSecretLegado: "GOOGLE_CLIENT_SECRET",
  superAdmins: "ALLOWED_EMAILS_NR_01",
  // Fontes
  copsoqUrl: "BASE_URL_API_NR_01",
  copsoqChave: "API_KEY_NR_01",
  pipefyToken: "PIPEFY_TOKEN",
  syncBancoRemoto: "SYNC_BANCO_REMOTO",
  // Quantos proxies confiáveis ficam na frente do painel (load balancer, CDN): o IP do cliente é o
  // x-forwarded-for contado da direita. 0 ignora o cabeçalho (acesso direto, sem proxy).
  proxiesConfiaveis: "PROXIES_CONFIAVEIS",
  // E-mail (os mesmos nomes do COPSOQ). No SMTP, o login é o próprio e-mail do remetente.
  emailProvedor: "EMAIL_PROVIDER",
  emailRemetente: "EMAIL_REMETENTE",
  nomeRemetente: "NOME_REMETENTE",
  mandrillChave: "MANDRILL_API_KEY",
  mandrillUrl: "MANDRILL_URL",
  smtpHost: "SMTP_SERVER",
  smtpPorta: "SMTP_PORT",
  smtpSenha: "SENHA_REMETENTE",
} as const;

// Sem espaços nas pontas e sem aspas em volta (valores colados com aspas no painel do provedor).
function limpar(valor: string | undefined): string {
  const v = String(valor ?? "").trim();
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) return v.slice(1, -1).trim();
  return v;
}

const ler = (nome: string) => limpar(process.env[nome]);
const lista = (nome: string) => ler(nome).split(",").map((item) => item.trim().toLowerCase()).filter(Boolean);

export const env = {
  emProducao: () => process.env.NODE_ENV === "production",

  bancoUrl: () => ler(NOMES.bancoUrl),

  authSecret: () => ler(NOMES.authSecret) || ler(NOMES.authSecretLegado),
  authDebug: () => ler(NOMES.authDebug) === "true",
  googleId: () => ler(NOMES.googleId) || ler(NOMES.googleIdLegado),
  googleSecret: () => ler(NOMES.googleSecret) || ler(NOMES.googleSecretLegado),
  superAdmins: () => lista(NOMES.superAdmins),

  copsoqUrl: () => ler(NOMES.copsoqUrl).replace(/\/+$/, ""),
  copsoqChave: () => ler(NOMES.copsoqChave),
  pipefyToken: () => ler(NOMES.pipefyToken),
  syncBancoRemotoPermitido: () => ler(NOMES.syncBancoRemoto) === "permitir",
  proxiesConfiaveis: () => {
    const valor = Number.parseInt(ler(NOMES.proxiesConfiaveis), 10);
    return Number.isFinite(valor) && valor >= 0 ? valor : 1;
  },

  emailProvedor: () => ler(NOMES.emailProvedor).toLowerCase(),
  emailRemetente: () => ler(NOMES.emailRemetente),
  nomeRemetente: () => ler(NOMES.nomeRemetente),
  mandrillChave: () => ler(NOMES.mandrillChave),
  mandrillUrl: () => ler(NOMES.mandrillUrl).replace(/\/+$/, ""),
  smtpHost: () => ler(NOMES.smtpHost),
  smtpPorta: () => Number(ler(NOMES.smtpPorta) || 587),
  smtpSenha: () => ler(NOMES.smtpSenha),

  brnetUrl: () => limpar(process.env.NEXT_PUBLIC_BRNET_URL),
};
