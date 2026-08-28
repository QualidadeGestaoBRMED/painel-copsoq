import { Button } from "@/src/components/ui/button";
import { signIn } from "@/auth";
import { auth } from "@/auth";
import { redirect } from "next/navigation";

type LoginPageProps = {
  searchParams?: Promise<{ error?: string }>;
};

function getLoginErrorMessage(error?: string) {
  if (!error) return null;

  if (error === "AccessDenied") {
    return "Acesso negado. Use uma conta @grupobrmed.com.br.";
  }

  if (error === "google" || error === "OAuthSignin" || error === "OAuthCallback") {
    return "Falha no login Google. Verifique AUTH_GOOGLE_ID, AUTH_GOOGLE_SECRET e NEXTAUTH_URL.";
  }

  if (error === "Configuration") {
    return "Configuração de autenticação inválida. Revise variáveis de ambiente do login.";
  }

  return `Falha ao autenticar (${error}).`;
}

function GoogleIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5 shrink-0">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.55-.21-2.27H12v4.3h6.44a5.5 5.5 0 0 1-2.39 3.61v3h3.86c2.26-2.08 3.58-5.14 3.58-8.64Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.94-2.9l-3.86-3c-1.07.72-2.44 1.15-4.08 1.15-3.14 0-5.8-2.12-6.75-4.96H1.27v3.09A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.25 14.29A7.2 7.2 0 0 1 4.87 12c0-.79.14-1.56.38-2.29V6.62H1.27A12 12 0 0 0 0 12c0 1.94.46 3.78 1.27 5.38l3.98-3.09Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.45-3.45C17.95 1.13 15.24 0 12 0A12 12 0 0 0 1.27 6.62l3.98 3.09c.95-2.84 3.61-4.96 6.75-4.96Z"
      />
    </svg>
  );
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const session = await auth();
  if (session) {
    redirect("/dashboard");
  }

  const params = (await searchParams) ?? {};
  const errorMessage = getLoginErrorMessage(params.error);

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden px-4 py-12">
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            "linear-gradient(150deg, rgba(25,59,79,0.22) 0%, rgba(0,120,145,0.16) 100%), url('/degrade.png')",
          backgroundPosition: "center",
          backgroundSize: "cover",
          backgroundRepeat: "no-repeat",
        }}
      />
      <div className="pointer-events-none absolute -left-12 top-[9%] h-60 w-60 rounded-full bg-white/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 -right-24 h-[24rem] w-[24rem] rounded-full bg-[#007891]/30 blur-3xl" />

      <section className="relative w-full max-w-md overflow-hidden rounded-2xl border border-white/30 bg-white/10 px-8 py-10 shadow-[0_18px_52px_rgba(10,25,35,0.22)] backdrop-blur-[24px] sm:px-12 sm:py-11">
        <div className="pointer-events-none absolute inset-px rounded-[15px] border border-white/35" />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-white/18 via-white/10 to-white/5" />

        <div className="relative mx-auto flex w-full max-w-sm flex-col items-center gap-8 text-center">
          <div className="flex flex-col items-center">
            <img
              src="/marca-principal-branco-small.png"
              alt="BR MED Saúde Corporativa"
              width={220}
              height={50}
              className="mb-8 h-11 w-auto"
            />
            <h1 className="mb-4 text-[24px] font-bold tracking-tight text-white">Entrar no Painel NR-01</h1>
            <p className="max-w-[34ch] text-sm leading-7 text-white/80">
              Faça login com sua conta Google.
            </p>
            {errorMessage ? <p className="mt-4 text-sm font-medium text-[#ffd8d8]">{errorMessage}</p> : null}
          </div>

          <form
            action={async () => {
              "use server";
              await signIn("google", { redirectTo: "/dashboard" });
            }}
            className="w-full"
          >
            <Button
              className="relative z-10 h-11 w-full rounded-lg border border-[#DADCE0] bg-white px-4 text-[14px] font-medium text-[#1F1F1F] shadow-sm transition hover:bg-[#F8F9FA]"
              type="submit"
            >
              <span className="flex items-center justify-center gap-3">
                <GoogleIcon />
                <span>Entrar com Google</span>
              </span>
            </Button>
          </form>
        </div>
      </section>

      <p className="absolute bottom-4 text-[10px] tracking-wide text-white/60">
        © 2026 BR MED - Todos os direitos reservados
      </p>
    </main>
  );
}
