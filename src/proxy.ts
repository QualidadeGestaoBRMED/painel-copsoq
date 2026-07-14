export { auth as proxy } from "@/auth";

export const config = {
  // Exclui arquivos estáticos (logos/imagens em /public) para o login não
  // quebrar; rotas /api se protegem sozinhas via withAuthenticatedRoute.
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|svg|webp|ico)).*)"],
};
