import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SpeakAI - Jornada",
  description: "Treinador de fluência gamificado",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-br">
      <head>
        {/* Ícones usados no seu design */}
        <script src="https://unpkg.com/@phosphor-icons/web" async></script>
      </head>
      <body>
        {children}
      </body>
    </html>
  );
}