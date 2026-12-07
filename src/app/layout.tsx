import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { Navbar, Footer } from "@/components/common/navbar";
import { MobileBottomNav } from "@/components/common/mobile-bottom-nav";
import ConnectivityBanner from "@/components/common/connectivity-banner";
import PwaRegistrar from "@/components/common/pwa-registrar";
import InstallPrompt from "@/components/common/install-prompt";

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
});

export const viewport: Viewport = {
  themeColor: "#0284C7",
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  title: "SomaUG Academic — Study Notes & Past Papers for Uganda Higher Education",
  description:
    "Lecture notes, past paper marking guides, and practical handbooks from Ugandan lecturers. Instant access with MTN MoMo and Airtel Money.",
  manifest: "/manifest.json",
  icons: {
    icon: [
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: "/icon-192.png",
  },
  appleWebApp: {
    capable: true,
    title: "SomaUG",
    statusBarStyle: "default",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={inter.variable} suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('somaug_theme');var d=window.matchMedia('(prefers-color-scheme: dark)').matches;if(t==='dark'||(!t&&d)){document.documentElement.classList.add('dark');}}catch(e){}})();`,
          }}
        />
      </head>
      <body className="flex min-h-screen flex-col bg-[#F7F8FA] dark:bg-[#0A0D14] text-slate-900 dark:text-slate-100 font-sans antialiased">
        <PwaRegistrar />
        <InstallPrompt />
        <ConnectivityBanner />
        <Navbar />
        <main className="flex-1 pb-16 md:pb-0">{children}</main>
        <Footer />
        <MobileBottomNav />
      </body>
    </html>
  );
}

