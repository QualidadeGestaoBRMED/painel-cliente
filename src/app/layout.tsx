import type { Metadata } from "next";

import { roboto, workSans } from "@/src/app/fonts";

import "./globals.css";

export const metadata: Metadata = {
  title: "Acompanhamento NR-01 | BR MED",
  description: "Acompanhamento das avaliações NR-01 do cliente",
  icons: {
    icon: "/logo_metadado.png",
    shortcut: "/logo_metadado.png",
    apple: "/logo_metadado.png",
  },
};

// O painel do cliente foi aprovado na escala de 110% (desktop). Em vez de `zoom` (que
// distorce vh e elementos fixed), a base tipográfica sobe 10% — tudo medido em rem
// acompanha. Na impressão volta a 100%. Só do md (768px) em diante: no celular a escala
// normal já ocupa a tela, e os 10% a mais apertavam tudo nas larguras de 360px.
const ESCALA = "@media (min-width:768px){html{font-size:110%}}@media print{html{font-size:100%}}";

// Roboto vai no <html>, não só num invólucro: os modais que abrem em portal herdam a mesma fonte.
export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR" className={`${roboto.className} ${workSans.variable}`}>
      <head>
        <style>{ESCALA}</style>
      </head>
      <body className="min-h-screen bg-background text-foreground">{children}</body>
    </html>
  );
}
