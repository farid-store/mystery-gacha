import type { Metadata, Viewport } from "next";
import { Playfair_Display, DM_Sans, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import "./brand.css";
import "@/styles/pwa-safe-area.css";
import { AuthProvider } from "@/lib/auth/AuthProvider";
import { ToastProvider } from "@/components/Toast";
import { SessionSync } from "@/components/SessionSync";
import { PushMessageHandler } from "@/components/PushMessageHandler";
import { PushOptInReminder } from "@/components/PushOptInReminder";
import { Nav } from "@/components/Nav";
import { GlobalNavigationLoading } from "@/components/GlobalNavigationLoading";
import { Footer } from "@/components/Footer";
import { LiveChatWidget } from "@/components/LiveChatWidget";
import { BRAND } from "@/lib/brand";

const playfair = Playfair_Display({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--font-serif",
  display: "swap",
});

const dmSans = DM_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: `${BRAND.name} - ${BRAND.suffix}`,
  description: BRAND.tagline,
  manifest: "/manifest.json",
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      { url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: BRAND.name,
  },
};

export const viewport: Viewport = {
  themeColor: "#101214",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="id"
      className={`${playfair.variable} ${dmSans.variable} ${jetbrainsMono.variable}`}
    >
      <body
        className={dmSans.className}
        style={{ backgroundColor: "#101214", color: "#F2EFE8" }}
      >
        <AuthProvider>
          <ToastProvider>
            <SessionSync />
            <PushMessageHandler />
            <PushOptInReminder />
            <GlobalNavigationLoading />
            <div className="gb-shell">
              <Nav />
              <main className="container gb-main">{children}</main>
              <Footer />
              <LiveChatWidget />
            </div>
          </ToastProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
