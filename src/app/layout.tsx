import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Sinema Bileti Alacağım",
  description: "Paribu Cineverse'te yan yana boş koltuk bulucu",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="tr">
      <body>{children}</body>
    </html>
  );
}
