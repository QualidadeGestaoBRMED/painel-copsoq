import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Painel NR-01",
  description: "Painel operacional NR-01 com rastreabilidade e auditoria",
  icons: {
    icon: "/logo_metadado.png",
    shortcut: "/logo_metadado.png",
    apple: "/logo_metadado.png",
  },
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
