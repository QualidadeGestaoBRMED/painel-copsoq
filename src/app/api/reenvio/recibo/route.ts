import { NextResponse } from "next/server";

import { slugify } from "@/src/core/utils/normalize";
import { withAuthenticatedRoute } from "@/src/lib/api-route";
import { canAccessReenvio } from "@/src/lib/reenvio-access";
import { gerarReciboPdf, type ReciboData } from "@/src/lib/reenvio-recibo";

export const runtime = "nodejs";

type ReciboBody = Partial<ReciboData>;

// Gera o PDF a partir dos dados que a tela já recebeu na confirmação do
// reenvio (não relê nada do Pipefy/API externa) — é só a materialização em
// documento do que já foi mostrado e registrado na auditoria.
export const POST = withAuthenticatedRoute(async (req, { email }) => {
  if (!canAccessReenvio(email)) {
    return NextResponse.json({ error: "Sem permissão para o reenvio." }, { status: 403 });
  }

  let body: ReciboBody;
  try {
    body = (await req.json()) as ReciboBody;
  } catch {
    return NextResponse.json({ error: "Payload JSON inválido." }, { status: 400 });
  }

  const cardId = String(body.cardId ?? "").trim();
  if (!cardId) {
    return NextResponse.json({ error: "Dados do recibo incompletos." }, { status: 400 });
  }

  const data: ReciboData = {
    protocolo: typeof body.protocolo === "string" && body.protocolo ? body.protocolo : null,
    nomeEmpresa: body.nomeEmpresa ?? null,
    cardId,
    solicitadoPor: body.solicitadoPor ?? null,
    enviadosPara: Number(body.enviadosPara ?? 0),
    enviadoEm: body.enviadoEm ?? new Date().toISOString(),
    title: body.title ?? cardId,
  };

  try {
    const pdfBytes = await gerarReciboPdf(data);
    const empresaSlug = slugify(data.nomeEmpresa);
    const filename = `recibo-reenvio-${empresaSlug ? `${empresaSlug}-` : ""}${data.protocolo ?? cardId}.pdf`;
    return new NextResponse(Buffer.from(pdfBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (error) {
    console.error("[reenvio-recibo] falha ao gerar PDF", error);
    return NextResponse.json({ error: "Falha ao gerar o recibo em PDF." }, { status: 500 });
  }
});
