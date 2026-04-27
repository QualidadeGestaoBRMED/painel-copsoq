import NextAuth from "next-auth";
import Google from "next-auth/providers/google";

const ALLOWED_DOMAIN = "grupobrmed.com.br";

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
  session: { strategy: "jwt" },
  pages: { signIn: "/login" },
  callbacks: {
    async signIn({ user, account }) {
      if (account?.provider !== "google") return false;
      const email = String(user.email ?? "").toLowerCase();
      return email.endsWith(`@${ALLOWED_DOMAIN}`);
    },
  },
});
