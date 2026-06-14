import type { Metadata } from "next";
import "./globals.css";
import { Nav } from "@/components/Nav";

export const metadata: Metadata = {
  title: "Price Tracker — Smart Deal Alerts",
  description:
    "Track product prices, see price history, and get alerted when prices drop.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="fr">
      <body>
        <Nav />
        <main className="mx-auto w-full max-w-4xl px-4 pb-16 pt-6">
          {children}
        </main>
      </body>
    </html>
  );
}
