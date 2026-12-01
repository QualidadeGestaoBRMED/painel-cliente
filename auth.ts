import NextAuth from "next-auth";
import Google from "next-auth/providers/google";

function cleanEnv(value: string | undefined) {
  const v = String(value ?? "").trim();
  if ((v.startsWith("\"") && v.endsWith("\"")) || (v.startsWith("'") && v.endsWith("'"))) {
    return v.slice(1, -1).trim();
  }
  return v;
}

const GOOGLE_CLIENT_ID = cleanEnv(process.env.AUTH_GOOGLE_ID ?? process.env.GOOGLE_CLIENT_ID);
const GOOGLE_CLIENT_SECRET = cleanEnv(process.env.AUTH_GOOGLE_SECRET ?? process.env.GOOGLE_CLIENT_SECRET);

if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET) {
  throw new Error(
    "Configuração Google OAuth ausente. Defina AUTH_GOOGLE_ID/AUTH_GOOGLE_SECRET (ou GOOGLE_CLIENT_ID/GOOGLE_CLIENT_SECRET).",
  );
}

if (!GOOGLE_CLIENT_ID.includes(".apps.googleusercontent.com")) {
  throw new Error("AUTH_GOOGLE_ID inválido: esperado formato '*.apps.googleusercontent.com'.");
}

if (GOOGLE_CLIENT_SECRET.length < 20) {
  throw new Error("AUTH_GOOGLE_SECRET inválido: valor parece curto/incompleto.");
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  secret: process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET,
  trustHost: true,
  debug: process.env.AUTH_DEBUG === "true",
  providers: [
    Google({
      clientId: GOOGLE_CLIENT_ID,
      clientSecret: GOOGLE_CLIENT_SECRET,
    }),
  ],
  // Sessão curta: app crítico e JWT não tem revogação server-side — expirar
  // rápido limita a janela de um token roubado.
  session: { strategy: "jwt", maxAge: 60 * 60 * 12 },
  pages: { signIn: "/login" },
  callbacks: {
    async signIn({ user, account, profile }) {
      if (account?.provider !== "google") return false;
      // Google sinaliza e-mails não verificados; sem essa checagem alguém entraria com o e-mail de outra pessoa.
      if (profile?.email_verified !== true) return false;
      const email = String(user.email ?? "").toLowerCase();
      // Entra o admin e quem tem acesso cadastrado na aba Admin. Import tardio: o banco só é
      // carregado no login, não em cada passagem pelo proxy.
      const { ehAdmin } = await import("@/src/lib/acesso");
      if (ehAdmin(email)) return true;
      const { acessosDoEmail } = await import("@/src/data/acessos.data");
      return (await acessosDoEmail(email)).length > 0;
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
