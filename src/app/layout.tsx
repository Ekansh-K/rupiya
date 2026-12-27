import type { Metadata, Viewport } from "next";
import { Fraunces, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { ChupkeSeProvider } from "@/lib/store";
import { SmoothScroll } from "@/components/SmoothScroll";
import { DevProfileSwitcher } from "@/components/DevProfileSwitcher";

const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
  weight: ["500", "600"],
});

const plusJakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: "Rupiya — Money-Leak Auditor & Impulse Firewall",
  description:
    "Catch silent UPI AutoPay traps, hidden checkout fees, and bill overcharges. Recover cash and pause impulse spends across 11 Indian languages.",
  manifest: "/manifest.json",
  icons: {
    icon: "/rupiya-logo-jade-192.png",
    apple: "/rupiya-logo-jade.png",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Rupiya",
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#DAD7CD" },
    { media: "(prefers-color-scheme: dark)", color: "#111A15" },
  ],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

const THEME_INIT_SCRIPT = `(function(){try{var p=localStorage.getItem('rupiya_palette');if(p&&p!=='jade'){document.documentElement.dataset.palette=p;}var w=localStorage.getItem('rupiya_width');if(w==='normal'||w==='wide'||w==='full'){document.documentElement.dataset.width=w;}var t=localStorage.getItem('rupiya_theme');if(t==='dark'||(t==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches)){document.documentElement.classList.add('dark');}}catch(e){}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${fraunces.variable} ${plusJakarta.variable} antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
        <ChupkeSeProvider>
          <SmoothScroll />
          {children}
          {process.env.NODE_ENV === "development" && <DevProfileSwitcher />}
        </ChupkeSeProvider>
      </body>
    </html>
  );
}
