import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { cookies } from "next/headers";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages } from "next-intl/server";
import { ToastProvider } from "@/components/ui/toast";
import {
  DEFAULT_THEME,
  THEME_COOKIE_NAME,
  isValidSarbonTheme,
} from "@/lib/theme";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "IELTS MOCK TESTS — By Sarbon Learning Center",
  description:
    "Exclusive computer-delivered IELTS mock testing and academic assessment platform for Sarbon Learning Center.",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [locale, messages, cookieStore] = await Promise.all([
    getLocale(),
    getMessages(),
    cookies(),
  ]);
  const rawTheme = cookieStore.get(THEME_COOKIE_NAME)?.value;
  const activeTheme = isValidSarbonTheme(rawTheme) ? rawTheme : DEFAULT_THEME;

  return (
    <html
      lang={locale}
      data-theme={activeTheme}
      className={`${inter.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-[var(--bg-canvas)] text-[var(--text-ink)]">
        <NextIntlClientProvider key={locale} locale={locale} messages={messages}>
          <ToastProvider>{children}</ToastProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
