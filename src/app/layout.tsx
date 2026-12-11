import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Sinema Bileti Alacağım",
  description: "Paribu Cineverse'te yan yana boş koltuk bulucu",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="tr">
      <head>
        <script
          defer
          data-website-id="dfid_5aB2PHkDef18ZOIbv2q7H"
          data-domain="sinemabiletialacagim.aardabayram.workers.dev"
          src="https://datafa.st/js/script.js"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
