import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SST Roadmap Dashboard",
  description: "Painel operacional NR-01 com rastreabilidade e auditoria",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR">
      <body className="min-h-screen bg-background text-foreground">{children}</body>
    </html>
  );
}
