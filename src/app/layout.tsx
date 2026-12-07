import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "African Farming Tycoon — From Small Seeds to Great Empires",
  description: "A fast, juicy 3D-style farming & business tycoon set in Ghana. Till, plant, harvest, trade, raise livestock and build an agricultural empire!",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: "#0d150d",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-[#0d150d] text-white antialiased overflow-hidden">{children}</body>
    </html>
  );
}
