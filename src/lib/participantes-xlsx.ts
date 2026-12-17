import type { ParticipanteListItem } from "@/src/types/participante";

// Planilha da listagem como ela chega da API: contato e documento já mascarados.
// Desativados ficam de fora: saíram da avaliação.
const COLUNAS: { titulo: string; largura: number; valor: (item: ParticipanteListItem) => string | null }[] = [
  { titulo: "Nome", largura: 40, valor: (item) => item.name },
  { titulo: "E-mail", largura: 28, valor: (item) => item.email_preview },
  { titulo: "Telefone", largura: 18, valor: (item) => item.phone_preview },
  { titulo: "Documento", largura: 14, valor: (item) => item.document_preview },
  { titulo: "GHE", largura: 8, valor: (item) => item.ghe },
  { titulo: "Setor", largura: 30, valor: (item) => item.sector },
  { titulo: "Função", largura: 30, valor: (item) => item.role },
];

export async function baixarParticipantesXlsx(items: ParticipanteListItem[], cardId: string) {
  // Import sob demanda: a lib só entra no bundle de quem clica em baixar.
  const { default: writeXlsxFile } = await import("write-excel-file/browser");
  const cabecalho = COLUNAS.map((coluna) => ({ value: coluna.titulo, fontWeight: "bold" as const }));
  const linhas = items
    .filter((item) => item.active)
    .map((item) => COLUNAS.map((coluna) => ({ value: coluna.valor(item) ?? "" })));
  await writeXlsxFile([cabecalho, ...linhas], {
    sheet: "Participantes",
    columns: COLUNAS.map((coluna) => ({ width: coluna.largura })),
    stickyRowsCount: 1,
  }).toFile(`participantes-${cardId}.xlsx`);
}
