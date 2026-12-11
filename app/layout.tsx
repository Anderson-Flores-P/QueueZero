import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "QueueZero — Turnos virtuales inteligentes en tiempo real",
  description:
    "Únete a la fila desde tu teléfono. QueueZero conecta clientes y negocios con turnos virtuales en tiempo real, validación por proximidad de 500 metros y horarios controlados.",
  applicationName: "QueueZero",
  icons: { icon: "/icon.svg", shortcut: "/icon.svg" },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
