import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Gatewise — Flight Delay & Passenger Rights Advisor",
  description:
    "Prediksi risiko delay keberangkatan (>=15 menit) dan panduan hak penumpang berbasis sumber resmi US DOT & EU 261/2004.",
};

const THEME_INIT_SCRIPT = `
(function() {
  try {
    var saved = localStorage.getItem('gatewise_theme');
    var prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    var theme = saved === 'light' || saved === 'dark' ? saved : (prefersDark ? 'dark' : 'dark');
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen antialiased selection:bg-amber-400/30 selection:text-amber-900 dark:selection:text-amber-200">
        {children}
      </body>
    </html>
  );
}
