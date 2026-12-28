import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Scholytics | Research discovery",
  description: "Search arXiv, compare papers, trace shared authors and explore summaries with linked sources.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning>
      <head>
        {/* Apply saved preferences before first paint, even on a direct route visit. */}
        <script dangerouslySetInnerHTML={{ __html:
          "try{if(localStorage.getItem('scholytics.theme')==='light')document.documentElement.dataset.theme='light'}catch{}",
        }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
