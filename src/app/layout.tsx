import type { Metadata, Viewport } from "next";
import "./globals.css";
import { AuthProvider } from "@/lib/auth/AuthProvider";
import { ToastProvider } from "@/components/Toast";
import { Nav } from "@/components/Nav";

export const metadata: Metadata = {
  title: "Mystery Gacha",
  description: "Buka paket misteri, ikuti misi, dan klaim hadiah.",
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
            <Nav />
            <main className="container">{children}</main>
          </ToastProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
