"use client";

import React from "react";
import Link from "next/link";
import { loadGraphSelection } from "./graphSelection";
import ThemeToggle from "./ThemeToggle";

type NavProps = {
  selectedIds: string[];
  rankings?: boolean;
  search?: string;
  savedCount?: number;
  onHome?: () => void;
  onOpenSaved?: () => void;
};

export default function Nav({ selectedIds, savedCount, onOpenSaved, onHome, rankings, search }: NavProps) {
  const [stored, setStored] = React.useState<string[]>([]);
  React.useEffect(() => {
    if (rankings) setStored(loadGraphSelection());
  }, [rankings]);

  function handleHome(event: React.MouseEvent<HTMLAnchorElement>) {
    if (!onHome || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    // Results and comparisons share the home route, so navigation alone keeps them open.
    event.preventDefault();
    onHome();
    window.scrollTo(0, 0);
  }

  const cleanedIds = Array.from(
    new Set((rankings ? stored : selectedIds).map((id) => id.trim()).filter((id) => id.length > 0)),
  );
  const graphPath =
    cleanedIds.length > 0
      ? `/graph?ids=${cleanedIds.map((id) => encodeURIComponent(id)).join(",")}`
      : "/graph";
  const graphHref = search ? graphPath + (cleanedIds.length ? "&" : "?") + search : graphPath;

  return (
    <header className="masthead">
      <nav className="page-container" aria-label="Main">
        <Link href="/" className="brand" onClick={handleHome}>
          <svg width="31" height="32" viewBox="0 0 32 32" aria-hidden="true">
            <path fill="currentColor" d="M0 9 16 1l16 8-16 8zM0 16l5-2.5L16 19l11-5.5 5 2.5-16 8zM0 23l5-2.5L16 26l11-5.5 5 2.5-16 8z"/>
          </svg>
          Scholytics
        </Link>
        <Link className="nav-item discover" href="/" onClick={handleHome} aria-current={onOpenSaved ? "page" : undefined}>Discover</Link>
        <Link className="nav-item" href="/rankings" aria-current={rankings ? "page" : undefined}>
          Rankings
        </Link>
        <Link className="nav-item" href={graphHref} aria-current={onOpenSaved || rankings ? undefined : "page"}>
          <svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            <circle cx="5" cy="10" r="3"/><circle cx="15" cy="4" r="2.5"/><circle cx="15" cy="16" r="2.5"/><path d="M7 8l6-3M7 12l6 3"/>
          </svg>
          Graph <span>{cleanedIds.length}</span>
        </Link>
        {onOpenSaved && (
          <button className="nav-item" onClick={onOpenSaved} aria-label={`Reading list (${savedCount} saved)`}>
            <svg width="16" height="17" viewBox="0 0 16 18" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
              <path d="M2 2h12v14l-6-4-6 4z"/>
            </svg>
            Saved <span>{savedCount}</span>
          </button>
        )}
        <ThemeToggle />
      </nav>
    </header>
  );
}
