import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./brand.css";
import { AuthProvider } from "@/lib/auth/AuthProvider";
import { ToastProvider } from "@/components/Toast";
import { SessionSync } from "@/components/SessionSync";
import { Nav } from "@/components/Nav";
import { BRAND } from "@/lib/brand";

export const metadata: Metadata = {
  title: `${BRAND.name} · ${BRAND.suffix}`,
  description: BRAND.tagline,
};

export const viewport: Viewport = {
  themeColor: "#09090b",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body>
        <AuthProvider>
          <ToastProvider>
            <SessionSync />
            <Nav />
            <main className="container">{children}</main>
          </ToastProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
