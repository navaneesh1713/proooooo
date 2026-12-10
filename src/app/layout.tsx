import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "RECOVER//AI — Agentic Lost & Found Command Center",
  description:
    "Unified agentic pipeline for lost & found intake, autonomous matching, and ownership verification.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-950 text-slate-100 antialiased">
        {children}
      </body>
    </html>
  );
}
