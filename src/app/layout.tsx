import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { ChupkeSeProvider } from "@/lib/store";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "ChupkeSe — Active Indian Money-Leak Auditor & Impulse Firewall",
  description:
    "Catch silent UPI AutoPay traps, quick-commerce convenience taxes, and bill overcharges. Fight back with RBI/CCPA Vasooli kits and a 10-language Voice Impulse Firewall powered by Sarvam AI.",
  manifest: "/manifest.json",
  icons: {
    icon: "/icon.svg",
    apple: "/icon.svg",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "ChupkeSe",
  },
};

export const viewport: Viewport = {
  themeColor: "#FAF9F6",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-[#FAF9F6] text-[#141413]">
        <ChupkeSeProvider>{children}</ChupkeSeProvider>
      </body>
    </html>
  );
}
