import "server-only";

import { readFile } from "node:fs/promises";
import path from "node:path";

import { PDFDocument, PDFFont, PDFPage, StandardFonts, rgb } from "pdf-lib";

// Cores tiradas direto dos tokens do design system do painel (docs/DESIGN_SYSTEM.md
// §2.1), convertidas de HSL para RGB — o recibo usa a mesma paleta da tela, não
// uma paleta "de documento corporativo" à parte.
const FOREGROUND = rgb(0.098, 0.231, 0.31); // --foreground: 202 52% 20%
const PRIMARY = rgb(0, 0.4706, 0.5686); // --primary: 190 100% 28%
const MUTED_FOREGROUND = rgb(0.437, 0.486, 0.523); // --muted-foreground: 206 9% 48%
const BORDER = rgb(0.84, 0.84, 0.84); // --border: 0 0% 84%
const WHITE = rgb(1, 1, 1);

const PAGE_WIDTH = 320;
const MARGIN = 30;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;

export type ReciboData = {
  protocolo: string | null;
  nomeEmpresa: string | null;
  cardId: string;
  solicitadoPor: string | null;
  enviadosPara: number;
  enviadoEm: string;
  title: string;
};

// Quebra de texto genérica: primeiro tenta por palavra; se uma palavra
// sozinha (ex.: um e-mail, sem espaços) já estoura a largura disponível,
// quebra nos pontos naturais (@, ., -, _) para nunca vazar da margem.
function wrapText(font: PDFFont, text: string, size: number, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  const fits = (value: string) => font.widthOfTextAtSize(value, size) <= maxWidth;

  function splitLongToken(token: string): string[] {
    const parts = token.split(/(?<=[@._-])/);
    const chunks: string[] = [];
    let chunk = "";
    for (const part of parts) {
      const candidate = chunk + part;
      if (chunk && !fits(candidate)) {
        chunks.push(chunk);
        chunk = part;
      } else {
        chunk = candidate;
      }
    }
    if (chunk) chunks.push(chunk);
    return chunks;
  }

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (fits(candidate)) {
      current = candidate;
      continue;
    }
    if (current) {
      lines.push(current);
      current = "";
    }
    if (fits(word)) {
      current = word;
    } else {
      const parts = splitLongToken(word);
      parts.forEach((part, index) => {
        if (index < parts.length - 1) lines.push(part);
        else current = part;
      });
    }
  }
  if (current) lines.push(current);
  return lines.length ? lines : [""];
}

function textWidth(font: PDFFont, text: string, size: number) {
  return font.widthOfTextAtSize(text, size);
}

function drawDashedLine(page: PDFPage, y: number) {
  const dash = 3;
  const gap = 3;
  let x = MARGIN;
  while (x < PAGE_WIDTH - MARGIN) {
    const end = Math.min(x + dash, PAGE_WIDTH - MARGIN);
    page.drawLine({ start: { x, y }, end: { x: end, y }, thickness: 1, color: BORDER });
    x += dash + gap;
  }
}

// Borda serrilhada simulando papel destacado de um rolo de recibo.
function drawTornEdge(page: PDFPage, y: number, pointingDown: boolean) {
  const tooth = 8;
  const depth = 4;
  const teeth = Math.ceil(PAGE_WIDTH / tooth);
  const startX = (PAGE_WIDTH - teeth * tooth) / 2;
  for (let i = 0; i < teeth; i++) {
    const peak = i % 2 === 0 ? y + (pointingDown ? -depth : depth) : y;
    const nextPeak = i % 2 === 0 ? y : y + (pointingDown ? -depth : depth);
    page.drawLine({
      start: { x: startX + i * tooth, y: peak },
      end: { x: startX + (i + 1) * tooth, y: nextPeak },
      thickness: 1,
      color: BORDER,
    });
  }
}

async function loadLogoBytes() {
  const filePath = path.join(process.cwd(), "public", "marca-vertical-cor.png");
  return readFile(filePath);
}

type Field = { label: string; value: string };
type Fonts = { regular: PDFFont; bold: PDFFont; italic: PDFFont };
type Logo = { image: Awaited<ReturnType<PDFDocument["embedPng"]>>; width: number; height: number } | null;

// Monta o recibo inteiro numa única passada de código. Sem `page`, ela só
// acumula quanto de altura cada elemento ocupa (não desenha nada) — é assim
// que descobrimos a altura exata da página antes de criá-la. Com `page`,
// desenha de verdade nas MESMAS coordenadas calculadas. Por rodar o mesmo
// código nos dois casos, medição e desenho nunca podem dessincronizar (foi
// exatamente esse tipo de divergência, com números mantidos em duas listas
// separadas, que causou sobra de espaço em branco numa versão anterior).
function layoutRecibo(page: PDFPage | null, pageHeight: number, fonts: Fonts, logo: Logo, data: ReciboData): number {
  let cursor = 0;
  const yAt = () => pageHeight - cursor;
  const advance = (amount: number) => {
    cursor += amount;
  };

  function drawCentered(text: string, size: number, font: PDFFont, color: ReturnType<typeof rgb>) {
    if (!page) return;
    const width = textWidth(font, text, size);
    page.drawText(text, { x: (PAGE_WIDTH - width) / 2, y: yAt(), size, font, color });
  }

  // Tracking manual (letras espaçadas) — pdf-lib não tem letter-spacing
  // nativo; desenha caractere a caractere avançando o cursor horizontal.
  function drawTrackedCentered(text: string, size: number, font: PDFFont, tracking: number) {
    if (!page) return;
    const chars = text.split("");
    const totalWidth = chars.reduce((sum, char) => sum + textWidth(font, char, size), 0) + tracking * (chars.length - 1);
    let x = (PAGE_WIDTH - totalWidth) / 2;
    const y = yAt();
    for (const char of chars) {
      page.drawText(char, { x, y, size, font, color: FOREGROUND });
      x += textWidth(font, char, size) + tracking;
    }
  }

  function dashedDivider() {
    if (page) drawDashedLine(page, yAt());
    advance(24);
  }

  // --- topo ---
  if (page) drawTornEdge(page, yAt(), true);
  advance(34);

  if (logo) {
    if (page) {
      page.drawImage(logo.image, { x: (PAGE_WIDTH - logo.width) / 2, y: yAt() - logo.height, width: logo.width, height: logo.height });
    }
    advance(logo.height + 30);
  }

  drawTrackedCentered("RECIBO DE REENVIO", 13, fonts.bold, 1.6);
  advance(22);
  drawCentered("Pesquisa de Mapeamento Psicossocial", 9, fonts.regular, MUTED_FOREGROUND);
  advance(28);
  dashedDivider();

  // --- protocolo ---
  advance(6);
  drawCentered("PROTOCOLO", 8, fonts.bold, MUTED_FOREGROUND);
  advance(28); // espaço generoso: código grande logo abaixo precisa de espaço para a própria altura
  drawCentered(data.protocolo ?? "não disponível", 21, fonts.bold, PRIMARY);
  advance(28);
  dashedDivider();
  advance(6);

  // --- campos ---
  const fields: Field[] = [
    { label: "Empresa", value: data.nomeEmpresa ?? "-" },
    { label: "Card da pesquisa", value: data.cardId },
    { label: "Solicitado por", value: data.solicitadoPor ?? "-" },
    { label: "Participantes alcançados", value: String(data.enviadosPara) },
    { label: "Data/hora do envio", value: new Date(data.enviadoEm).toLocaleString("pt-BR") },
  ];
  const labelSize = 7.5;
  const valueSize = 11.5;
  const valueLineHeight = 14;

  for (const field of fields) {
    const lines = wrapText(fonts.regular, field.value, valueSize, CONTENT_WIDTH);
    if (page) {
      page.drawText(field.label.toUpperCase(), { x: MARGIN, y: yAt(), size: labelSize, font: fonts.bold, color: MUTED_FOREGROUND });
    }
    advance(13);
    for (const line of lines) {
      if (page) {
        page.drawText(line, { x: MARGIN, y: yAt(), size: valueSize, font: fonts.regular, color: FOREGROUND });
      }
      advance(valueLineHeight);
    }
    advance(12);
  }
  advance(2);

  dashedDivider();
  advance(6);

  // --- resumo ---
  const summary = `A pesquisa da ${data.nomeEmpresa ?? "empresa"} foi reenviada para ${data.enviadosPara} participante${
    data.enviadosPara === 1 ? "" : "s"
  } que ainda não tinha${data.enviadosPara === 1 ? "" : "m"} respondido.`;
  const summaryLines = wrapText(fonts.italic, summary, 9, CONTENT_WIDTH);
  for (const line of summaryLines) {
    drawCentered(line, 9, fonts.italic, MUTED_FOREGROUND);
    advance(13);
  }
  advance(8);
  dashedDivider();
  advance(2);

  // --- rodapé ---
  drawCentered("Painel NR-01 · BR MED Saúde Corporativa", 7.5, fonts.regular, MUTED_FOREGROUND);
  advance(12);
  drawCentered(`Gerado em ${new Date().toLocaleString("pt-BR")}`, 7.5, fonts.regular, MUTED_FOREGROUND);
  advance(30);

  if (page) drawTornEdge(page, yAt(), false);

  return cursor;
}

export async function gerarReciboPdf(data: ReciboData): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const fonts: Fonts = {
    regular: await doc.embedFont(StandardFonts.Helvetica),
    bold: await doc.embedFont(StandardFonts.HelveticaBold),
    italic: await doc.embedFont(StandardFonts.HelveticaOblique),
  };

  let logo: Logo = null;
  try {
    const image = await doc.embedPng(await loadLogoBytes());
    // Grande o suficiente para o "SAÚDE CORPORATIVA" da marca ficar legível.
    const height = 110;
    logo = { image, height, width: (image.width / image.height) * height };
  } catch {
    // Sem logo (ambiente sem acesso ao arquivo) — o recibo não pode falhar
    // por causa de um detalhe decorativo.
  }

  // 1ª passada: mede a altura total sem página nenhuma.
  const totalHeight = Math.ceil(layoutRecibo(null, 0, fonts, logo, data));

  // 2ª passada: cria a página do tamanho exato e desenha de verdade.
  const page = doc.addPage([PAGE_WIDTH, totalHeight]);
  page.drawRectangle({ x: 0, y: 0, width: PAGE_WIDTH, height: totalHeight, color: WHITE });
  layoutRecibo(page, totalHeight, fonts, logo, data);

  return doc.save();
}
