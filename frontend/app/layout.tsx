import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Scholytics | Research discovery",
  description: "Search arXiv, compare papers, trace shared authors and explore summaries with linked sources.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
