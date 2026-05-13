import "server-only";

import { NextResponse } from "next/server";

import { auth } from "@/auth";

export type AuthenticatedContext = { email: string };

// Wrapper para rotas de API que exigem sessão NextAuth autenticada.
// Padroniza a resposta 401 e centraliza a leitura da sessão.
//
// Uso:
//   export const POST = withAuthenticatedRoute(async (req, { email }) => {
//     // sua lógica aqui — email já é válido
//   });
//
// Para rotas que precisam de stream (Response cru), o handler pode retornar
// Response em vez de NextResponse — o wrapper aceita ambos.
export function withAuthenticatedRoute(
  handler: (req: Request, ctx: AuthenticatedContext) => Promise<Response>,
) {
  return async (req: Request): Promise<Response> => {
    const session = await auth();
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }
    return handler(req, { email: session.user.email });
  };
}
