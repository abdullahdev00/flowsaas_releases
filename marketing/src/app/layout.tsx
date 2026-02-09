import type { Metadata } from "next";
import { Inter, Outfit } from "next/font/google";
import "./globals.css";
import { SmoothScroll } from "@/components/SmoothScroll";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const outfit = Outfit({
  variable: "--font-outfit",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Hafizsons | Premium Restaurant Management Ecosystem",
  description: "The next-generation restaurant OS with dedicated cloud infrastructure. Branded ordering portals, kitchen display systems, and enterprise-grade analytics.",
  keywords: ["restaurant software", "POS system", "kitchen display system", "branded ordering website", "dedicated cloud infrastructure"],
};

import { DashboardProvider } from "@/context/DashboardContext";

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="scroll-smooth">
      <body
        className={`${inter.variable} ${outfit.variable} antialiased selection:bg-brand-accent selection:text-brand-dark bg-[var(--background)] text-[var(--foreground)]`}
      >
        <script src="https://accounts.google.com/gsi/client" async defer></script>
        <DashboardProvider>
          <SmoothScroll>
            {children}
          </SmoothScroll>
        </DashboardProvider>
      </body>
    </html>
  );
}
