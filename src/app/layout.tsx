import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { Navbar, Footer } from "@/components/common/navbar";
import { MobileBottomNav } from "@/components/common/mobile-bottom-nav";
import ConnectivityBanner from "@/components/common/connectivity-banner";
import PwaRegistrar from "@/components/common/pwa-registrar";
import InstallPrompt from "@/components/common/install-prompt";
import { ToastProvider } from "@/components/common/toast-provider";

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

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://study-tool-lime.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "SomaUG Academic — Study Notes & Past Papers for Uganda Higher Education",
    template: "%s | SomaUG Academic",
  },
  description:
    "Lecture notes, past paper marking guides, and practical handbooks from Ugandan lecturers. Instant access with MTN MoMo and Airtel Money.",
  keywords: [
    "SomaUG Academic",
    "Uganda university study notes",
    "Makerere past papers",
    "Kyambogo lecture notes",
    "MUBS revision guides",
    "MTN MoMo study materials",
    "Airtel Money academic notes",
  ],
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    locale: "en_UG",
    url: siteUrl,
    siteName: "SomaUG Academic",
    title: "SomaUG Academic — Study Notes & Past Papers for Uganda Higher Education",
    description:
      "Preview verified lecture notes, past paper solutions, and revision guides from Ugandan lecturers. Unlock instantly with Mobile Money and read offline.",
    images: [
      {
        url: "/images/hero-students.jpg",
        width: 1200,
        height: 630,
        alt: "SomaUG Academic — Ugandan university students studying with verified lecture notes",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "SomaUG Academic — Study Notes & Past Papers for Uganda Higher Education",
    description:
      "Verified lecture notes and past paper guides for Ugandan universities. Instant Mobile Money unlock & offline reading.",
    images: ["/images/hero-students.jpg"],
  },
  robots: {
    index: true,
    follow: true,
  },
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
        <link rel="preload" as="image" href="/images/somaug-logo.png" />
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('somaug_theme');var d=window.matchMedia('(prefers-color-scheme: dark)').matches;if(t==='dark'||(!t&&d)){document.documentElement.classList.add('dark');}}catch(e){}})();`,
          }}
        />
      </head>
      <body className="flex min-h-[100svh] flex-col bg-[#F7F8FA] dark:bg-[#080B12] text-slate-900 dark:text-slate-100 font-sans antialiased">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:rounded-xl focus:bg-sky-700 focus:px-4 focus:py-2.5 focus:text-xs focus:font-bold focus:text-white focus:shadow-lg"
        >
          Skip to main content
        </a>
        <PwaRegistrar />
        <InstallPrompt />
        <ToastProvider>
          <ConnectivityBanner />
          <Navbar />
          <main id="main-content" tabIndex={-1} className="flex-1 outline-none">
            {children}
          </main>
          <Footer />
          <MobileBottomNav />
        </ToastProvider>
      </body>
    </html>
  );
}

