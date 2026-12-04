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
  callbacks: {
    async signIn({ user, account, profile }) {
      // O código já foi conferido no authorize, que só aceita os perfis de cliente.
      if (account?.provider === "codigo") return true;
      if (account?.provider !== "google") return false;
      // Google sinaliza e-mails não verificados; sem essa checagem alguém entraria com o e-mail de outra pessoa.
      if (profile?.email_verified !== true) return false;
      const email = String(user.email ?? "").toLowerCase();
      // Entra quem tem perfil: super_admin, customer ou client (acesso a algum grupo). Import tardio: o
      // banco só é carregado no login, não em cada passagem pelo proxy.
      const { perfilDe } = await import("@/src/modulos/acesso/servidor");
      return (await perfilDe(email)) !== null;
    },
    // Usado pelo middleware: páginas só renderizam com sessão válida.
    // Sem isso o painel abre para qualquer visitante.
    authorized({ auth, request }) {
      const { pathname } = request.nextUrl;
      if (pathname.startsWith("/login")) return true;
      return Boolean(auth?.user);
    },
  },
});
