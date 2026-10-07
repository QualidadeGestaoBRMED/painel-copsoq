import { Roboto, Work_Sans } from "next/font/google";

// Fonte de títulos e números do relatório semanal COPSOQ. Fica num módulo
// próprio porque o relatório exportado abre num portal, fora da árvore do
// layout, e precisa aplicar a variável por conta própria.
export const workSans = Work_Sans({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-display",
  display: "swap",
});

// Fonte do texto corrido do painel do cliente (a mesma do protótipo em HTML).
export const roboto = Roboto({
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  display: "swap",
});
