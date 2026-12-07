import type { Metadata } from "next";
import { cookies } from "next/headers";
import { ThemeProvider } from "@/app/ops/components/ThemeProvider";
import { THEME_COOKIE } from "@/lib/theme";
import "./globals.css";

export const metadata: Metadata = {
  title: "ConferenceX Ops · UofT AI",
  description: "ConferenceX internal payment tracking for UofT AI.",
  robots: { index: false, follow: false },
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const theme = (await cookies()).get(THEME_COOKIE)?.value === "light" ? "light" : "dark";
  return (
    <html lang="en" data-theme={theme}>
      <body><ThemeProvider initialTheme={theme}>{children}</ThemeProvider></body>
    </html>
  );
}
