import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Offpeak | Melbourne dining deals",
  description: "Find your next favourite table. Discover off-peak dining offers in Melbourne.",
  other: {
    "codex-preview": "development",
  },
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
