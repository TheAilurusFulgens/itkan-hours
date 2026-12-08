import { Archivo, Martian_Mono } from "next/font/google";
import { config } from "@/lib/config";
import "./globals.css";

// Archivo's width axis gives the wide headings (font-stretch: 125%); Martian Mono is
// for times, codes and hours.
const archivo = Archivo({ subsets: ["latin"], axes: ["wdth"], variable: "--font-archivo" });
const mono = Martian_Mono({ subsets: ["latin"], axes: ["wdth"], variable: "--font-martian" });

export const metadata = {
  title: config.siteTitle,
  description: `Lab hours for ${config.teamName}`,
  icons: { icon: "/itkan-logo.png" },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`${archivo.variable} ${mono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
