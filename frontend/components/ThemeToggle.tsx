"use client";

import React, { useEffect, useState } from "react";

const key = "scholytics.theme";

export default function ThemeToggle() {
  const [dark, setDark] = useState(true);

  useEffect(() => {
    setDark(document.documentElement.dataset.theme !== "light");
    function sync(event: StorageEvent) {
      if (event.key !== key && event.key !== null) return;
      const light = event.newValue === "light";
      document.documentElement.dataset.theme = light ? "light" : "dark";
      setDark(!light);
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);

  function toggle() {
    const apply = () => {
      const root = document.documentElement;
      const next = root.dataset.theme === "light" ? "dark" : "light";
      root.dataset.theme = next;
      setDark(next === "dark");
      try { localStorage.setItem(key, next); } catch { /* Session only */ }
    };
    if (document.startViewTransition && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      document.startViewTransition(apply);
    } else {
      apply();
    }
  }

  const label = dark ? "Switch to light mode" : "Switch to dark mode";
  return (
    <button className="theme-toggle" type="button" title={label} aria-label={label} onClick={toggle}>
      <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
        <g className="sun">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" />
        </g>
        <path className="moon" d="M20.6 14.8A9 9 0 0 1 9.2 3.4a9 9 0 1 0 11.4 11.4Z" />
      </svg>
    </button>
  );
}
