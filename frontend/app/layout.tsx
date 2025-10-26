import type { Metadata } from "next";
import "./globals.css";
import { ThemeProvider } from "@/components/theme-provider";
import { Toaster } from "sonner";

export const metadata: Metadata = {
  title: "siruthaniyam.ecom - Organic Millet Shop (Insecure Demo)",
  description: "Intentionally vulnerable ecommerce demo for security scanners."
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="bg-gradient-to-br from-emerald-50 to-emerald-100 dark:from-emerald-950 dark:to-black">
        <ThemeProvider>
          <div className="mx-auto flex min-h-screen max-w-6xl flex-col px-6 py-10">
            {children}
          </div>
          <Toaster richColors closeButton position="bottom-right" />
        </ThemeProvider>
      </body>
    </html>
  );
}
