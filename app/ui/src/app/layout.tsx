import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Gatewise — Flight Delay & Passenger Rights Advisor",
  description:
    "Prediksi risiko delay keberangkatan (>=15 menit) dan panduan hak penumpang berbasis sumber resmi US DOT & EU 261/2004.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className="dark">
      <body className="min-h-screen antialiased selection:bg-amber-400/30 selection:text-amber-200">
        {children}
      </body>
    </html>
  );
}
