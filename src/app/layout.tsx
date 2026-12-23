import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@fontsource/source-sans-3/latin-400.css";
import "@fontsource/source-sans-3/latin-600.css";
import "@fontsource/source-sans-3/latin-700.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "CreditCoach",
  description:
    "CreditCoach: understand your illustrative credit score and what to do next. Demo with fictional data.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
