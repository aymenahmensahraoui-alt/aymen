import type { Metadata, Viewport } from "next";
import "./globals.css";
import { SwRegister } from "@/components/sw-register";

export const metadata: Metadata = {
  title: "RestaurantVoice – KI-Telefonassistentin für Restaurants",
  description: "Nimmt rund um die Uhr Anrufe an, Bestellungen und Reservierungen – auf Deutsch, Englisch, Französisch, Arabisch und Türkisch.",
    appleWebApp: { capable: true, title: "RestaurantVoice", statusBarStyle: "default" },
  icons: { icon: "/icons/icon.svg", apple: "/icons/icon-192.png" },
};
export const viewport: Viewport = { themeColor: "#059669", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="de">
      <body className="min-h-screen antialiased">{children}<SwRegister /></body>
    </html>
  );
}
