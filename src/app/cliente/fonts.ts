import { Work_Sans } from "next/font/google";

// Fonte de títulos e números do relatório semanal COPSOQ. Fica num módulo
// próprio porque o relatório exportado abre num portal, fora da árvore do
// layout, e precisa aplicar a variável por conta própria.
export const workSans = Work_Sans({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600"],
  variable: "--font-display",
  display: "swap",
});
