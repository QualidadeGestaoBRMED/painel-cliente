import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";

import { NOMES, env } from "@/src/config";

const GOOGLE_CLIENT_ID = env.googleId();
const GOOGLE_CLIENT_SECRET = env.googleSecret();

if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET) {
  throw new Error(
    `Configuração Google OAuth ausente. Defina ${NOMES.googleId}/${NOMES.googleSecret} (ou ${NOMES.googleIdLegado}/${NOMES.googleSecretLegado}).`,
  );
}

if (!GOOGLE_CLIENT_ID.includes(".apps.googleusercontent.com")) {
  throw new Error(`${NOMES.googleId} inválido: esperado formato '*.apps.googleusercontent.com'.`);
}

if (GOOGLE_CLIENT_SECRET.length < 20) {
  throw new Error(`${NOMES.googleSecret} inválido: valor parece curto/incompleto.`);
}

// Import tardio, como o do banco: o proxy carrega este arquivo e não precisa da trilha.
async function auditar(evento: { acao: string; email?: string | null; detalhes?: Record<string, unknown> }) {
  const [{ registrarEvento }, { contextoAtual }] = await Promise.all([import("@/src/infra/trilha"), import("@/src/infra/requisicao")]);
  await registrarEvento(evento, await contextoAtual());
}

async function recusar(email: string, motivo: string): Promise<false> {
  await auditar({ acao: "login.recusado", email, detalhes: { provedor: "google", motivo } });
  return false;
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  secret: env.authSecret() || undefined,
  trustHost: true,
  debug: env.authDebug(),
  providers: [
    Google({
      clientId: GOOGLE_CLIENT_ID,
      clientSecret: GOOGLE_CLIENT_SECRET,
    }),
    // Clientes (Ponto focal e Membro): código de 6 dígitos enviado por e-mail (src/modulos/login).
    Credentials({
      id: "codigo",
      name: "Código por e-mail",
      credentials: { email: {}, codigo: {} },
      async authorize(credenciais) {
        const { validarCodigo } = await import("@/src/modulos/login/servidor");
        const email = await validarCodigo(String(credenciais?.email ?? ""), String(credenciais?.codigo ?? ""));
        return email ? { id: email, email } : null;
      },
    }),
  ],
  // Sessão curta: app crítico e JWT não tem revogação server-side — expirar
  // rápido limita a janela de um token roubado.
  session: { strategy: "jwt", maxAge: 60 * 60 * 12 },
  // Erros do login (quase sempre do Google, da equipe) caem na tela da BR MED.
  pages: { signIn: "/login", error: "/login/brmed" },
  // Toda entrada (Google ou código) vai para a trilha de auditoria, com o IP.
  events: {
    async signIn({ user, account }) {
      await auditar({ acao: "login.entrou", email: user.email?.toLowerCase(), detalhes: { provedor: account?.provider } });
    },
    async signOut(mensagem) {
      const email = "token" in mensagem ? mensagem.token?.email : null;
      await auditar({ acao: "login.saiu", email: email?.toLowerCase() });
    },
  },
  callbacks: {
    async signIn({ user, account, profile }) {
      // O código já foi conferido no authorize, que só aceita os perfis de cliente.
      if (account?.provider === "codigo") return true;
      if (account?.provider !== "google") return false;
      // Google sinaliza e-mails não verificados; sem essa checagem alguém entraria com o e-mail de outra pessoa.
      const email = String(user.email ?? "").toLowerCase();
      if (profile?.email_verified !== true) return recusar(email, "email_nao_verificado");
      // Entra quem tem perfil: super_admin, customer ou client (acesso a algum grupo). Import tardio: o
      // banco só é carregado no login, não em cada passagem pelo proxy.
      const { perfilDe } = await import("@/src/modulos/acesso/servidor");
      if ((await perfilDe(email)) === null) return recusar(email, "sem_perfil");
      return true;
    },
    // Páginas sem sessão vão para o login: a regra está no src/proxy.ts (com função própria no proxy, o
    // Auth.js não aplica o callback `authorized`).
  },
});
